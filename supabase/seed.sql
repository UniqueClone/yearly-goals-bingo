-- Local development seed: six players and one game per phase (or step) built so far.
-- Runs on `supabase db reset`. Sign in locally as any of
-- alice|bob|carol|dave|erin|frank @example.test and read the code in Mailpit
-- (http://127.0.0.1:54324).
--
-- Games are created by calling the real RPCs as each player, so seed data
-- follows the same rules as real data.

create schema if not exists seed;

create function seed.as_user(p_name text) returns uuid language plpgsql as $$
declare v_id uuid;
begin
  select id into v_id from auth.users where email = p_name || '@example.test';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_id, 'role', 'authenticated')::text, false);
  return v_id;
end $$;

create function seed.goals(p_name text, p_count int) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('title', format('%s goal %s', initcap(p_name), n)) order by n)
  from generate_series(1, p_count) n
$$;

-- Users (the auth trigger creates bingo profiles). Supabase Auth expects the
-- token columns to be empty strings, not NULL, or sign-in fails.
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data,
                        raw_app_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change_token_new, email_change,
                        email_change_token_current, phone_change, phone_change_token, reauthentication_token)
select gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       name || '@example.test', now(), jsonb_build_object('display_name', initcap(name)),
       '{"provider": "email", "providers": ["email"]}', now(), now(),
       '', '', '', '', '', '', '', ''
from unnest(array['alice', 'bob', 'carol', 'dave', 'erin', 'frank']) name;

insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at, last_sign_in_at)
select gen_random_uuid(), id, id::text, 'email',
       jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true), now(), now(), now()
from auth.users where email like '%@example.test';

grant usage on schema seed to authenticated;
grant execute on all functions in schema seed to authenticated;

do $$
declare
  v_game uuid;
  v_code text;
  v_name text;
  v_players text[] := array['alice', 'bob', 'carol', 'dave', 'erin', 'frank'];
  v_titles text[] := array['Lobby crew', 'Writing crew', 'Friend goals crew', 'Voting crew', 'Review crew', 'Playing crew'];
  v_target text;
  v_goal uuid;
  i int;
begin
  for i in 1..6 loop
    perform seed.as_user('alice');
    set local role authenticated;
    v_game := bingo.create_game(v_titles[i], 2027,
      p_writing_deadline => now() + interval '3 days', p_review_deadline => now() + interval '8 days');
    reset role;
    select invite_code into v_code from bingo.games where id = v_game;

    foreach v_name in array v_players[2:6] loop
      perform seed.as_user(v_name);
      set local role authenticated;
      perform bingo.join_game(v_code);
      reset role;
    end loop;

    if i >= 2 then
      perform seed.as_user('alice');
      set local role authenticated;
      perform bingo.advance_phase(v_game);           -- lobby -> writing
      reset role;
      -- Alice, Bob and Carol submit; Dave has a draft; Erin and Frank haven't started.
      foreach v_name in array v_players[1:3] loop
        perform seed.as_user(v_name);
        set local role authenticated;
        perform bingo.save_goals(v_game, seed.goals(v_name, 23));
        perform bingo.submit_goals(v_game);
        reset role;
      end loop;
      perform seed.as_user('dave');
      set local role authenticated;
      perform bingo.save_goals(v_game, seed.goals('dave', 9));
      reset role;
    end if;

    if i >= 3 then
      perform seed.as_user('alice');
      set local role authenticated;
      perform bingo.advance_phase(v_game, true);     -- writing -> friend_goals (forced)
      reset role;
    end if;

    if i >= 4 then
      -- Bob, Carol and Dave suggest a goal for everyone else, then voting opens.
      foreach v_name in array v_players[2:4] loop
        foreach v_target in array v_players loop
          continue when v_target = v_name;
          perform seed.as_user(v_name);
          set local role authenticated;
          perform bingo.propose_friend_goal(v_game,
            (select id from bingo.profiles where display_name = initcap(v_target)),
            format('%s''s idea for %s', initcap(v_name), initcap(v_target)));
          reset role;
        end loop;
      end loop;
      perform seed.as_user('alice');
      set local role authenticated;
      perform bingo.open_friend_voting(v_game);
      reset role;
    end if;

    if i >= 5 then
      -- No votes were cast, so closing the vote leaves ties; force past them.
      perform seed.as_user('alice');
      set local role authenticated;
      perform bingo.advance_phase(v_game, true);
      perform bingo.advance_phase(v_game, true);     -- friend_goals -> review
      reset role;
      -- Three of the five others flag Alice's first goal, so she has to replace
      -- it; Bob's first goal has one flag. Dave, Erin and Frank have placeholders.
      select id into v_goal from bingo.goals
      where game_id = v_game and title = 'Alice goal 1' and kind = 'own';
      foreach v_name in array v_players[2:4] loop
        perform seed.as_user(v_name);
        set local role authenticated;
        perform bingo.flag_goal(v_goal, case when v_name = 'bob' then 'You did this last year!' end);
        reset role;
      end loop;
      select id into v_goal from bingo.goals
      where game_id = v_game and title = 'Bob goal 1' and kind = 'own';
      perform seed.as_user('carol');
      set local role authenticated;
      perform bingo.flag_goal(v_goal);
      reset role;
    end if;

    if i >= 6 then
      perform seed.as_user('alice');
      set local role authenticated;
      perform bingo.advance_phase(v_game, true);     -- review -> active (forced)
      reset role;
    end if;
  end loop;
end $$;

reset role;
select set_config('request.jwt.claims', '', false);
drop schema seed cascade;
