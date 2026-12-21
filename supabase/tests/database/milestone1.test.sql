-- Milestone 1: profiles, games, joining, read rules, writing goals, early phases.
begin;
create extension if not exists pgtap with schema extensions;
select plan(44);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create schema tests;
grant usage on schema tests to anon, authenticated;

create function tests.create_user(p_name text) returns uuid language plpgsql as $$
declare v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  values (v_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
          p_name || '@example.test', jsonb_build_object('display_name', p_name), now(), now());
  perform set_config('tests.' || p_name, v_id::text, false);
  return v_id;
end $$;

-- Id of a named test user or saved value.
create function tests.id(p_name text) returns uuid language sql stable as $$
  select current_setting('tests.' || p_name)::uuid
$$;

create function tests.save(p_name text, p_id uuid) returns uuid language sql as $$
  select set_config('tests.' || p_name, p_id::text, false)::uuid
$$;

-- Act as a user for following statements (role switch happens in the test body).
create function tests.claims(p_name text) returns void language sql as $$
  select set_config('request.jwt.claims',
    jsonb_build_object('sub', tests.id(p_name), 'role', 'authenticated')::text, false)
$$;

create function tests.goals_json(p_count int, p_prefix text default 'Goal') returns jsonb
language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object('title', p_prefix || ' ' || n) order by n), '[]')
  from generate_series(1, p_count) n
$$;

grant execute on all functions in schema tests to anon, authenticated;

select tests.create_user(u) from unnest(array['alice', 'bob', 'carol', 'dave']) u;

-- ---------------------------------------------------------------------------
-- Profiles and entitlements
-- ---------------------------------------------------------------------------
select is((select display_name from bingo.profiles where id = tests.id('bob')), 'bob',
  'profile is created on sign-up with the display name');
select is((select plan::text from bingo.entitlements where user_id = tests.id('bob') and season_year = 2027),
  'host_pass', 'everyone gets the 2027 launch Host Pass');
select isnt((select name_set_at from bingo.profiles where id = tests.id('bob')), null,
  'a name from sign-up metadata counts as chosen');

-- Email-only sign-up: placeholder name from the email, still to be chosen.
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
        'eve.smith@example.test', '{}', now(), now())
returning tests.save('eve', id);
select is((select display_name from bingo.profiles where id = tests.id('eve')), 'eve.smith',
  'email-only sign-up gets the email prefix as a placeholder name');
select is((select name_set_at from bingo.profiles where id = tests.id('eve')), null,
  'email-only sign-up has not chosen a name yet');
select tests.claims('eve');
set local role authenticated;
select bingo.update_profile('Eve');
reset role;
select isnt((select name_set_at from bingo.profiles where id = tests.id('eve')), null,
  'saving a name marks it as chosen');

-- ---------------------------------------------------------------------------
-- Create and join: bob plays in two games at once
-- ---------------------------------------------------------------------------
select tests.claims('alice');
set local role authenticated;
select tests.save('game1', bingo.create_game('Alice crew', 2027));
select is((select phase::text from bingo.games where id = tests.id('game1')), 'lobby', 'new game starts in lobby');
select is((select own_goal_count from bingo.games g, bingo.own_goal_count(g) where g.id = tests.id('game1')), 23,
  'default rules give 23 own goals');
reset role;
select set_config('tests.code1', (select invite_code from bingo.games where id = tests.id('game1')), false);

select tests.claims('carol');
set local role authenticated;
select tests.save('game2', bingo.create_game('Carol crew', 2027));
reset role;
select set_config('tests.code2', (select invite_code from bingo.games where id = tests.id('game2')), false);

-- Anonymous preview of the invite.
select set_config('request.jwt.claims', '{"role": "anon"}', false);
set local role anon;
select is((select name from bingo.preview_game(current_setting('tests.code1'))), 'Alice crew',
  'anon can preview a game by invite code');
select is((select player_count from bingo.preview_game(lower(current_setting('tests.code1')))), 1,
  'preview is case-insensitive and counts players');
select is_empty($$ select * from bingo.preview_game('NOPE0000') $$, 'unknown code previews nothing');
select throws_ok($$ select bingo.join_game(current_setting('tests.code1')) $$, '42501', null,
  'anon cannot call join_game');
reset role;

select tests.claims('bob');
set local role authenticated;
select is(bingo.join_game(current_setting('tests.code1')), tests.id('game1'), 'bob joins game 1');
select is(bingo.join_game(current_setting('tests.code2')), tests.id('game2'), 'bob joins game 2');
select is(bingo.join_game(current_setting('tests.code1')), tests.id('game1'), 'joining twice is a no-op');
select is((select count(*)::int from bingo.games), 2, 'bob sees both of his games');
select is((select count(*)::int from bingo.game_players where game_id = tests.id('game1')), 2,
  'bob sees game 1 players');
reset role;

select tests.claims('alice');
set local role authenticated;
select is((select count(*)::int from bingo.games), 1, 'alice sees only her game');
select is_empty($$ select * from bingo.game_players where game_id = tests.id('game2') $$,
  'alice cannot see players of a game she is not in');
select is((select count(*)::int from bingo.profiles), 2, 'alice sees her own and co-players'' profiles only');
reset role;

select tests.claims('dave');
set local role authenticated;
select is_empty($$ select * from bingo.games $$, 'non-member sees no games');
select is_empty($$ select * from bingo.activity_events $$, 'non-member sees no activity');

-- ---------------------------------------------------------------------------
-- Direct writes are revoked
-- ---------------------------------------------------------------------------
select throws_ok($$ insert into bingo.games (name, season_year, host_id, invite_code, season_ends_at)
  values ('x', 2027, tests.id('dave'), 'ABCDEFGH', now()) $$, '42501', null, 'cannot insert games directly');
select throws_ok($$ update bingo.profiles set display_name = 'hacked' where id = tests.id('dave') $$,
  '42501', null, 'cannot update profiles directly');
select throws_ok($$ select bingo.grant_api() $$, '42501', null, 'internal functions are not callable');
select throws_ok($$ select bingo.random_int(10) $$, '42501', null, 'internal helpers are not callable');
select throws_ok($$ insert into bingo.entitlements (user_id, season_year, plan, source)
  values (tests.id('dave'), 2028, 'host_pass', 'grant') $$, '42501', null, 'cannot grant yourself a pass');
reset role;

-- ---------------------------------------------------------------------------
-- Phase guards and writing goals
-- ---------------------------------------------------------------------------
select tests.claims('bob');
set local role authenticated;
select throws_ok($$ select bingo.save_goals(tests.id('game1'), tests.goals_json(3)) $$,
  'P0001', 'wrong_phase', 'cannot write goals in the lobby');
select throws_ok($$ select bingo.advance_phase(tests.id('game1')) $$,
  'P0001', 'not_host', 'only the host can advance');
reset role;

select tests.claims('alice');
set local role authenticated;
select is(bingo.advance_phase(tests.id('game1'))::text, 'writing', 'host opens goal writing');
select throws_ok($$ select bingo.update_game(tests.id('game1'), '{"win_target": 3}') $$,
  'P0001', 'wrong_phase', 'rules are locked once writing starts');
select lives_ok($$ select bingo.update_game(tests.id('game1'), '{"name": "Alice crew 2027"}') $$,
  'name can still change during writing');
select lives_ok($$ select bingo.save_goals(tests.id('game1'), tests.goals_json(23, 'Alice')) $$,
  'host saves 23 goals');
select lives_ok($$ select bingo.submit_goals(tests.id('game1')) $$, 'host submits');
reset role;

select tests.claims('bob');
set local role authenticated;
select is((select count(*)::int from bingo.save_goals(tests.id('game1'), tests.goals_json(3, 'Bob'))), 3,
  'bob autosaves a partial list');
select throws_ok($$ select bingo.save_goals(tests.id('game1'), tests.goals_json(24)) $$,
  'P0001', 'limit_reached', 'cannot save more than 23 goals');
select throws_ok($$ select bingo.submit_goals(tests.id('game1')) $$,
  'P0001', 'invalid_input', 'cannot submit an incomplete list');
select is_empty($$ select * from bingo.goals where owner_id = tests.id('alice') $$,
  'own goals are private to their owner before review');
select is((select bingo.game_phase(tests.id('game2'))::text), 'lobby',
  'bob''s other game is unaffected');
reset role;

select tests.claims('alice');
set local role authenticated;
select throws_ok($$ select bingo.advance_phase(tests.id('game1')) $$,
  'P0001', 'not_allowed', 'cannot advance while a player has not submitted');
select is(bingo.advance_phase(tests.id('game1'), true)::text, 'friend_goals',
  'host can force-advance to friend goals');
reset role;

select is((select count(*)::int from bingo.goals where game_id = tests.id('game1') and owner_id = tests.id('bob')), 23,
  'force-advance pads unfinished players with placeholder goals');
select is((select count(*)::int from bingo.goals where game_id = tests.id('game1') and owner_id = tests.id('bob')
  and title like '%(placeholder)'), 20, 'the padded goals are marked as placeholders');

select tests.claims('dave');
set local role authenticated;
select throws_ok($$ select bingo.join_game(current_setting('tests.code1')) $$,
  'P0001', 'wrong_phase', 'cannot join after writing has closed');
reset role;

select * from finish();
rollback;
