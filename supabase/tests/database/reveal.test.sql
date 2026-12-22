-- Milestone 3, part 1: the reveal. Dealing boards, leaving review, read rules.
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

create schema tests;
grant usage on schema tests to anon, authenticated;

create function tests.create_user(p_name text) returns uuid language plpgsql as $$
declare v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  values (v_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
          p_name || '@pgtap.test', jsonb_build_object('display_name', p_name), now(), now());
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

-- The friendly text advance_phase fails with; several failures share a code.
create function tests.advance_error(p_force boolean) returns text language plpgsql as $$
declare v_detail text;
begin
  perform bingo.advance_phase(tests.id('game'), p_force);
  return null;
exception when others then
  get stacked diagnostics v_detail = pg_exception_detail;
  return v_detail;
end $$;

-- Makes a two-player game in review with the given rules, bypassing the RPCs
-- (create_game only allows 5x5 for now), and returns its id.
create function tests.review_game(p_size int, p_free boolean, p_random boolean, p_friend boolean) returns uuid
language plpgsql as $$
declare
  v_game bingo.games;
begin
  insert into bingo.games (name, season_year, host_id, phase, invite_code, grid_size, free_square,
                           free_square_random, friend_goal, win_target, season_ends_at)
  values ('Deal', 2027, tests.id('alice'), 'review', bingo.new_invite_code(), p_size, p_free,
          p_random, p_friend, 3, now() + interval '1 year')
  returning * into v_game;
  insert into bingo.game_players (game_id, user_id, role)
  values (v_game.id, tests.id('alice'), 'host'), (v_game.id, tests.id('bob'), 'player');
  insert into bingo.goals (game_id, owner_id, author_id, kind, title, status, position)
  select v_game.id, p.user_id, p.user_id, 'own', 'Goal ' || n, 'submitted', n - 1
  from bingo.game_players p, generate_series(1, bingo.own_goal_count(v_game)) n where p.game_id = v_game.id;
  if p_friend then
    insert into bingo.goals (game_id, owner_id, author_id, kind, title, status, position)
    select v_game.id, user_id, tests.id('alice'), 'friend', 'Friend goal', 'submitted', 99
    from bingo.game_players where game_id = v_game.id;
  end if;
  return v_game.id;
end $$;

-- Every player's board covers the grid once and holds exactly their live goals.
create function tests.board_ok(p_game uuid) returns boolean language sql as $$
  select bool_and(
    (select count(*) from bingo.board_cells c where c.game_id = g.id and c.player_id = p.user_id
       and c."row" < g.grid_size and c.col < g.grid_size) = g.grid_size * g.grid_size
    and (select count(*) from bingo.board_cells c where c.game_id = g.id and c.player_id = p.user_id
       and c.is_free) = g.free_square::int
    and not exists (
      (select id from bingo.goals where game_id = g.id and owner_id = p.user_id and status <> 'replaced'
       except select goal_id from bingo.board_cells where game_id = g.id and player_id = p.user_id)
      union all
      (select goal_id from bingo.board_cells where game_id = g.id and player_id = p.user_id and not is_free
       except select id from bingo.goals where game_id = g.id and owner_id = p.user_id and status <> 'replaced')))
  from bingo.games g join bingo.game_players p on p.game_id = g.id
  where g.id = p_game
$$;

-- A board as one comparable value.
create function tests.board(p_game uuid) returns text language sql as $$
  select string_agg(concat_ws(':', player_id, "row", col, goal_id), ',' order by player_id, "row", col)
  from bingo.board_cells where game_id = p_game
$$;

grant execute on all functions in schema tests to anon, authenticated;

select tests.create_user(u) from unnest(array['alice', 'bob', 'carol', 'erin']) u;

-- ---------------------------------------------------------------------------
-- Dealing, for every grid size and rule combination
-- ---------------------------------------------------------------------------
select tests.claims('alice');
create temp table deals as
select size, free, random, friend, tests.review_game(size, free, random, friend) as game
from generate_series(3, 5) size, (values (true, false), (true, true), (false, false)) f(free, random),
     (values (true), (false)) g(friend);
select lives_ok($$ select bingo.reveal_boards(game) from deals $$, 'every kind of game can be dealt');
select ok(tests.board_ok(game), format('%sx%s free=%s random=%s friend=%s: each goal is placed once',
  size, size, free, random, friend))
from deals order by size, free, random, friend;
select is_empty($$ select 1 from deals d join bingo.board_cells c on c.game_id = d.game
  where d.free and not d.random and c.is_free and (c."row", c.col) <> (d.size / 2, d.size / 2) $$,
  'a fixed free square is in the centre (row 2, col 2 on 4x4)');

create temp table random_deals as
select tests.review_game(5, true, true, true) as game from generate_series(1, 30);
select count(bingo.reveal_boards(game)) from random_deals;
select cmp_ok((select count(distinct ("row", col))::int from random_deals join bingo.board_cells on game_id = game
  where is_free), '>', 5, 'a random free square moves around');
select cmp_ok((select count(distinct (g.position))::int from random_deals join bingo.board_cells c on c.game_id = game
  join bingo.goals g on g.id = c.goal_id where c."row" = 0 and c.col = 0), '>', 5, 'goals are shuffled');

select tests.save('short', tests.review_game(5, true, false, true));
delete from bingo.goals where game_id = tests.id('short') and owner_id = tests.id('bob') and position = 0;
select throws_ok($$ select bingo.reveal_boards(tests.id('short')) $$,
  'P0001', 'not_allowed', 'a player with a goal missing stops the deal');

-- ---------------------------------------------------------------------------
-- Leaving review. Bob has a replaced goal and a goal still flagged; Carol
-- wrote nothing.
-- ---------------------------------------------------------------------------
select tests.save('game', bingo.create_game('Reveal', 2027));
select set_config('tests.code', (select invite_code from bingo.games where id = tests.id('game')), false);
select tests.claims('bob');
select bingo.join_game(current_setting('tests.code'));
select tests.claims('carol');
select bingo.join_game(current_setting('tests.code'));
select tests.claims('alice');
select bingo.advance_phase(tests.id('game'));
select count(*) from bingo.save_goals(tests.id('game'), tests.goals_json(23, 'Alice'));
select bingo.submit_goals(tests.id('game'));
select tests.claims('bob');
select count(*) from bingo.save_goals(tests.id('game'), tests.goals_json(23, 'Bob'));
select bingo.submit_goals(tests.id('game'));
select tests.claims('alice');
select bingo.advance_phase(tests.id('game'), true);
select bingo.advance_phase(tests.id('game'), true);
select tests.save('bob_1', (select id from bingo.goals where game_id = tests.id('game') and title = 'Bob 1'));
select tests.save('bob_2', (select id from bingo.goals where game_id = tests.id('game') and title = 'Bob 2'));
select bingo.flag_goal(tests.id('bob_1'));
select bingo.flag_goal(tests.id('bob_2'));
select tests.claims('carol');
select bingo.flag_goal(tests.id('bob_1'));
select bingo.flag_goal(tests.id('bob_2'));
select tests.claims('bob');
select bingo.replace_goal(tests.id('bob_1'), 'Run a marathon');

set local role authenticated;
select throws_ok($$ select bingo.advance_phase(tests.id('game'), true) $$,
  'P0001', 'not_host', 'only the host can reveal');
reset role;
select tests.claims('alice');
set local role authenticated;
select throws_ok($$ select bingo.reveal_boards(tests.id('game')) $$,
  '42501', null, 'reveal_boards cannot be called directly');
select throws_ok($$ select bingo.mark_reveal_seen(tests.id('game')) $$,
  'P0001', 'wrong_phase', 'nothing to have seen before the reveal');
select is(tests.advance_error(false), '3 player(s) still have goals to replace.',
  'the reveal waits for unsettled goals');
select is(bingo.advance_phase(tests.id('game'), true)::text, 'active', 'the host can force the reveal');
reset role;

select ok(tests.board_ok(tests.id('game')), 'boards hold the replacement, not the goal it replaced');
select results_eq($$ select status::text, count(*)::int from bingo.goals where game_id = tests.id('game')
  group by status order by 1 $$, $$ values ('final', 72), ('replaced', 1) $$, 'every goal in play is final');
select set_config('tests.before', tests.board(tests.id('game')), false);
select bingo.reveal_boards(tests.id('game'));
select is(tests.board(tests.id('game')), current_setting('tests.before'), 'revealing again changes nothing');

-- ---------------------------------------------------------------------------
-- Read rules
-- ---------------------------------------------------------------------------
select tests.claims('bob');
set local role authenticated;
select is((select count(*)::int from bingo.board_cells where game_id = tests.id('game')), 75,
  'players can read every board');
select is((select count(*)::int from bingo.goals where game_id = tests.id('game')
  and owner_id = tests.id('bob') and kind = 'friend'), 1, 'and their own friend goal is no longer secret');
select lives_ok($$ select bingo.mark_reveal_seen(tests.id('game')) $$, 'bob watches his reveal');
select results_eq($$ select user_id from bingo.game_players where game_id = tests.id('game')
  and reveal_seen_at is not null $$, $$ values (tests.id('bob')) $$, 'which marks only his');
reset role;
select tests.claims('erin');
set local role authenticated;
select throws_ok($$ select bingo.mark_reveal_seen(tests.id('game')) $$,
  'P0001', 'not_member', 'outsiders have no reveal');
select is_empty($$ select * from bingo.board_cells $$, 'outsiders cannot read boards');
reset role;

select * from finish();
rollback;
