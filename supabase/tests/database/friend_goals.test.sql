-- Milestone 2, part 1: friend goals. Proposing, voting, read rules, resolving.
begin;
create extension if not exists pgtap with schema extensions;
select plan(49);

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

grant execute on all functions in schema tests to anon, authenticated;

select tests.create_user(u) from unnest(array['alice', 'bob', 'carol', 'dave']) u;

-- A game with alice (host), bob and carol, moved to friend goals. Dave is an outsider.
select tests.claims('alice');
select tests.save('game', bingo.create_game('Friend goals', 2027));
select set_config('tests.code', (select invite_code from bingo.games where id = tests.id('game')), false);
select tests.claims('bob');
select bingo.join_game(current_setting('tests.code'));
select tests.claims('carol');
select bingo.join_game(current_setting('tests.code'));

select tests.claims('bob');
set local role authenticated;
select throws_ok($$ select bingo.propose_friend_goal(tests.id('game'), tests.id('alice'), 'Too soon') $$,
  'P0001', 'wrong_phase', 'cannot suggest before the friend goals phase');
reset role;

select tests.claims('alice');
select bingo.advance_phase(tests.id('game'));
select bingo.advance_phase(tests.id('game'), true);

-- ---------------------------------------------------------------------------
-- Proposing
-- ---------------------------------------------------------------------------
select tests.claims('bob');
set local role authenticated;
select lives_ok($$ select bingo.propose_friend_goal(tests.id('game'), tests.id('alice'), 'First idea') $$,
  'bob suggests a goal for alice');
select tests.save('bob_for_alice',
  bingo.propose_friend_goal(tests.id('game'), tests.id('alice'), '  Run a 10k ', 'Any race'));
select results_eq($$ select title, details from bingo.friend_goal_proposals $$,
  $$ values ('Run a 10k', 'Any race') $$, 'suggesting again replaces the first suggestion');
select throws_ok($$ select bingo.propose_friend_goal(tests.id('game'), tests.id('bob'), 'Mine') $$,
  'P0001', 'not_allowed', 'cannot suggest for yourself');
select throws_ok($$ select bingo.propose_friend_goal(tests.id('game'), tests.id('dave'), 'Hi') $$,
  'P0001', 'not_found', 'cannot suggest for someone outside the game');
select throws_ok($$ select bingo.propose_friend_goal(tests.id('game'), tests.id('alice'), '  ') $$,
  'P0001', 'invalid_input', 'a suggestion needs a title');
select throws_ok($$ select bingo.vote_friend_goal(tests.id('game'), tests.id('bob_for_alice')) $$,
  'P0001', 'wrong_phase', 'cannot vote before voting opens');
select throws_ok($$ select bingo.open_friend_voting(tests.id('game')) $$,
  'P0001', 'not_host', 'only the host can open voting');
select bingo.propose_friend_goal(tests.id('game'), tests.id('carol'), 'Oops');
select lives_ok($$ select bingo.withdraw_friend_goal(tests.id('game'), tests.id('carol')) $$,
  'bob withdraws a suggestion');
select is((select count(*)::int from bingo.friend_goal_proposals), 1, 'the withdrawn suggestion is gone');
select throws_ok($$ insert into bingo.friend_goal_votes (game_id, target_id, voter_id, proposal_id)
  values (tests.id('game'), tests.id('alice'), tests.id('bob'), tests.id('bob_for_alice')) $$,
  '42501', null, 'cannot insert votes directly');
reset role;

select tests.claims('carol');
set local role authenticated;
select tests.save('carol_for_alice',
  bingo.propose_friend_goal(tests.id('game'), tests.id('alice'), 'Learn the ukulele'));
select tests.save('carol_for_bob',
  bingo.propose_friend_goal(tests.id('game'), tests.id('bob'), 'Bake bread'));
reset role;

select tests.claims('dave');
set local role authenticated;
select is_empty($$ select * from bingo.friend_goal_proposals $$, 'outsiders see no suggestions');
select throws_ok($$ select * from bingo.friend_goal_progress(tests.id('game')) $$,
  'P0001', 'not_member', 'outsiders cannot read progress');
select throws_ok($$ select bingo.propose_friend_goal(tests.id('game'), tests.id('alice'), 'Hi') $$,
  'P0001', 'not_member', 'outsiders cannot suggest');
reset role;

-- ---------------------------------------------------------------------------
-- The target never sees suggestions or votes about themselves, host included
-- ---------------------------------------------------------------------------
select tests.claims('alice');
set local role authenticated;
select results_eq($$ select title from bingo.friend_goal_proposals $$, $$ values ('Bake bread') $$,
  'alice sees the suggestion for bob but none for herself');
select is((select has_suggestion from bingo.friend_goal_progress(tests.id('game'))
  where user_id = tests.id('alice')), true, 'progress says alice is covered without showing how');
select throws_ok($$ select bingo.open_friend_voting(tests.id('game')) $$,
  'P0001', 'not_allowed', 'voting needs a suggestion for everyone (carol has none)');
select throws_ok($$ select bingo.advance_phase(tests.id('game')) $$,
  'P0001', 'not_allowed', 'cannot skip voting without forcing');
select lives_ok($$ select bingo.open_friend_voting(tests.id('game'), true) $$, 'host force-opens voting');
select throws_ok($$ select bingo.open_friend_voting(tests.id('game'), true) $$,
  'P0001', 'wrong_phase', 'voting opens once');
select throws_ok($$ select bingo.vote_friend_goal(tests.id('game'), tests.id('bob_for_alice')) $$,
  'P0001', 'not_found', 'alice cannot vote on a goal for herself');
reset role;

-- ---------------------------------------------------------------------------
-- Voting
-- ---------------------------------------------------------------------------
select tests.claims('bob');
set local role authenticated;
select throws_ok($$ select bingo.propose_friend_goal(tests.id('game'), tests.id('alice'), 'Late') $$,
  'P0001', 'wrong_phase', 'cannot suggest once voting is open');
select is((select votes_needed from bingo.friend_goal_progress(tests.id('game'))
  where user_id = tests.id('bob')), 1, 'only contested friends need a vote');
select lives_ok($$ select bingo.vote_friend_goal(tests.id('game'), tests.id('bob_for_alice')) $$, 'bob votes');
select lives_ok($$ select bingo.vote_friend_goal(tests.id('game'), tests.id('carol_for_alice')) $$,
  'bob changes his vote');
select is((select count(*)::int from bingo.friend_goal_votes), 1, 'changing a vote keeps one vote');
reset role;

select tests.claims('carol');
set local role authenticated;
select bingo.vote_friend_goal(tests.id('game'), tests.id('carol_for_alice'));
reset role;

select tests.claims('alice');
set local role authenticated;
select is_empty($$ select * from bingo.friend_goal_votes $$, 'alice cannot see votes about her');
select throws_ok($$ select bingo.advance_phase(tests.id('game')) $$,
  'P0001', 'not_allowed', 'cannot move on while carol has no suggestion');
select is(bingo.advance_phase(tests.id('game'), true)::text, 'review', 'host force-advances to review');
select is_empty($$ select * from bingo.goals where owner_id = tests.id('alice') and kind = 'friend' $$,
  'alice cannot see her hidden friend goal');
reset role;

select results_eq($$ select title, author_id from bingo.goals
  where game_id = tests.id('game') and owner_id = tests.id('alice') and kind = 'friend' $$,
  $$ values ('Learn the ukulele', tests.id('carol')) $$, 'the most-voted suggestion wins');
select is((select title from bingo.goals where game_id = tests.id('game') and owner_id = tests.id('bob')
  and kind = 'friend'), 'Bake bread', 'a lone suggestion wins without votes');
select is((select title from bingo.goals where game_id = tests.id('game') and owner_id = tests.id('carol')
  and kind = 'friend'), 'Friend goal (placeholder)', 'a player with no suggestion gets a placeholder');

-- ---------------------------------------------------------------------------
-- Ties: the player picks, from the top-voted suggestions only
-- ---------------------------------------------------------------------------
select tests.claims('alice');
select tests.save('tie', bingo.create_game('Ties', 2027));
select set_config('tests.tie_code', (select invite_code from bingo.games where id = tests.id('tie')), false);
select tests.claims(u), bingo.join_game(current_setting('tests.tie_code')) from unnest(array['bob']) u;
select tests.claims(u), bingo.join_game(current_setting('tests.tie_code')) from unnest(array['carol']) u;
select tests.claims(u), bingo.join_game(current_setting('tests.tie_code')) from unnest(array['dave']) u;
select tests.claims('alice');
select bingo.advance_phase(tests.id('tie'));
select bingo.advance_phase(tests.id('tie'), true);
select tests.claims('bob');
select tests.save('t_bob', bingo.propose_friend_goal(tests.id('tie'), tests.id('alice'), 'Bob idea'));
select tests.claims('carol');
select tests.save('t_carol', bingo.propose_friend_goal(tests.id('tie'), tests.id('alice'), 'Carol idea'));
select bingo.propose_friend_goal(tests.id('tie'), tests.id('bob'), 'Only idea');
select tests.claims('dave');
select tests.save('t_dave', bingo.propose_friend_goal(tests.id('tie'), tests.id('alice'), 'Dave idea'));
select tests.claims('alice');
select bingo.open_friend_voting(tests.id('tie'), true);
select tests.claims('bob');
select bingo.vote_friend_goal(tests.id('tie'), tests.id('t_bob'));
select tests.claims('carol');
select bingo.vote_friend_goal(tests.id('tie'), tests.id('t_carol'));

select tests.claims('alice');
set local role authenticated;
select is_empty($$ select * from bingo.my_tied_suggestions(tests.id('tie')) $$, 'nothing to pick while voting is open');
select throws_ok($$ select bingo.pick_friend_goal(tests.id('tie'), tests.id('t_bob')) $$,
  'P0001', 'wrong_phase', 'cannot pick while voting is open');
select is(bingo.advance_phase(tests.id('tie'), true)::text, 'friend_goals', 'a tie holds the phase');
select results_eq($$ select title from bingo.my_tied_suggestions(tests.id('tie')) order by title $$,
  $$ values ('Bob idea'), ('Carol idea') $$, 'alice sees only her tied suggestions');
select is_empty($$ select * from bingo.friend_goal_proposals where target_id = tests.id('alice') $$,
  'the rest stay hidden from her');
select results_eq($$ select user_id from bingo.friend_goal_progress(tests.id('tie')) where needs_pick $$,
  $$ values (tests.id('alice')) $$, 'only alice has a pick to make');
select throws_ok($$ select bingo.advance_phase(tests.id('tie')) $$,
  'P0001', 'not_allowed', 'cannot move on before alice picks');
select throws_ok($$ select bingo.pick_friend_goal(tests.id('tie'), tests.id('t_dave')) $$,
  'P0001', 'not_allowed', 'cannot pick a suggestion that lost the vote');
reset role;

select tests.claims('bob');
set local role authenticated;
select throws_ok($$ select bingo.vote_friend_goal(tests.id('tie'), tests.id('t_carol')) $$,
  'P0001', 'wrong_phase', 'cannot vote after voting closes');
select is_empty($$ select * from bingo.my_tied_suggestions(tests.id('tie')) $$, 'bob has no tie to settle');
select throws_ok($$ select bingo.pick_friend_goal(tests.id('tie'), tests.id('t_bob')) $$,
  'P0001', 'not_allowed', 'bob cannot pick for alice');
reset role;

-- Forcing past a tie settles it at random, between the top suggestions only.
create function tests.break_tie(p_runs int) returns text[] language plpgsql as $$
declare
  v_game bingo.games;
  v_seen text[] := '{}';
begin
  select * into v_game from bingo.games where id = tests.id('tie');
  for i in 1..p_runs loop
    perform bingo.resolve_friend_goals(v_game, true);
    v_seen := v_seen || (select title from bingo.goals
      where game_id = v_game.id and owner_id = tests.id('alice') and kind = 'friend');
    delete from bingo.goals where game_id = v_game.id and owner_id = tests.id('alice') and kind = 'friend';
  end loop;
  return (select array_agg(distinct t order by t) from unnest(v_seen) t);
end $$;
select is(tests.break_tie(60), array['Bob idea', 'Carol idea'], 'a forced tie is broken at random');

select tests.claims('alice');
set local role authenticated;
select lives_ok($$ select bingo.pick_friend_goal(tests.id('tie'), tests.id('t_carol')) $$, 'alice picks');
select throws_ok($$ select bingo.pick_friend_goal(tests.id('tie'), tests.id('t_bob')) $$,
  'P0001', 'not_allowed', 'a pick is final');
select is(bingo.advance_phase(tests.id('tie'))::text, 'review', 'the game moves on once ties are settled');
reset role;
select is((select title from bingo.goals where game_id = tests.id('tie') and owner_id = tests.id('alice')
  and kind = 'friend'), 'Carol idea', 'her pick becomes her friend goal');

select * from finish();
rollback;
