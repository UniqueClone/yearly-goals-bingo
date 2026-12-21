-- Milestone 2, part 2: review. Flags, threshold, replacing, placeholders, exit check.
begin;
create extension if not exists pgtap with schema extensions;
select plan(44);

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

grant execute on all functions in schema tests to anon, authenticated;

select tests.create_user(u) from unnest(array['alice', 'bob', 'carol', 'dave', 'erin']) u;

-- Alice hosts bob, carol and dave; erin is an outsider. Alice and Bob submit,
-- Carol has 2 real drafts, Dave writes nothing. Only Bob has a friend goal.
select tests.claims('alice');
select tests.save('game', bingo.create_game('Review', 2027));
select set_config('tests.code', (select invite_code from bingo.games where id = tests.id('game')), false);
select tests.claims('bob');
select bingo.join_game(current_setting('tests.code'));
select tests.claims('carol');
select bingo.join_game(current_setting('tests.code'));
select tests.claims('dave');
select bingo.join_game(current_setting('tests.code'));
select tests.claims('alice');
select bingo.advance_phase(tests.id('game'));
select count(*) from bingo.save_goals(tests.id('game'), tests.goals_json(23, 'Alice'));
select bingo.submit_goals(tests.id('game'));
select tests.claims('bob');
select count(*) from bingo.save_goals(tests.id('game'), tests.goals_json(23, 'Bob'));
select bingo.submit_goals(tests.id('game'));
select tests.claims('carol');
select count(*) from bingo.save_goals(tests.id('game'), tests.goals_json(2, 'Carol'));

select tests.save('bob_goal', (select id from bingo.goals where owner_id = tests.id('bob') and title = 'Bob 1'));
select tests.save('alice_goal', (select id from bingo.goals where owner_id = tests.id('alice') and title = 'Alice 1'));

select tests.claims('alice');
set local role authenticated;
select throws_ok($$ select bingo.flag_goal(tests.id('bob_goal')) $$,
  'P0001', 'wrong_phase', 'cannot flag before review');
reset role;

select bingo.advance_phase(tests.id('game'), true);
select bingo.propose_friend_goal(tests.id('game'), tests.id('bob'), 'Bake bread');
select is(bingo.advance_phase(tests.id('game'), true)::text, 'review', 'the game reaches review');

-- ---------------------------------------------------------------------------
-- Placeholders are told apart from real drafts
-- ---------------------------------------------------------------------------
select is((select count(*)::int from bingo.goals where owner_id = tests.id('carol') and kind = 'own' and is_placeholder),
  21, 'carol has 21 placeholders');
select is((select count(*)::int from bingo.goals where owner_id = tests.id('carol') and kind = 'own' and not is_placeholder),
  2, 'her 2 real drafts are not placeholders');
select tests.save('carol_ph', (select id from bingo.goals
  where owner_id = tests.id('carol') and kind = 'own' and is_placeholder order by position limit 1));
select tests.save('carol_draft', (select id from bingo.goals
  where owner_id = tests.id('carol') and title = 'Carol 1'));
select tests.save('bob_friend', (select id from bingo.goals where owner_id = tests.id('bob') and kind = 'friend'));
select tests.save('alice_friend', (select id from bingo.goals where owner_id = tests.id('alice') and kind = 'friend'));

-- ---------------------------------------------------------------------------
-- Read rules
-- ---------------------------------------------------------------------------
select tests.claims('alice');
set local role authenticated;
select is((select count(*)::int from bingo.goals where owner_id = tests.id('bob') and kind = 'own'), 23,
  'everyone can read each other''s goals in review');
select is_empty($$ select * from bingo.goals where owner_id = tests.id('alice') and kind = 'friend' $$,
  'but not their own secret friend goal');
select results_eq($$ select user_id, to_replace, friend_goal_missing from bingo.review_progress(tests.id('game'))
  order by to_replace, friend_goal_missing $$,
  $$ values (tests.id('bob'), 0, false), (tests.id('alice'), 0, true),
            (tests.id('carol'), 21, true), (tests.id('dave'), 23, true) $$,
  'progress counts what is left, including the host''s own missing friend goal');
reset role;

select tests.claims('erin');
set local role authenticated;
select throws_ok($$ select bingo.flag_goal(tests.id('bob_goal')) $$, 'P0001', 'not_member', 'outsiders cannot flag');
select throws_ok($$ select bingo.unflag_goal(tests.id('bob_goal')) $$, 'P0001', 'not_member', 'outsiders cannot unflag');
select throws_ok($$ select bingo.replace_goal(tests.id('bob_goal'), 'Hi') $$,
  'P0001', 'not_member', 'outsiders cannot replace');
select throws_ok($$ select * from bingo.review_progress(tests.id('game')) $$,
  'P0001', 'not_member', 'outsiders cannot read progress');
reset role;

-- ---------------------------------------------------------------------------
-- Flagging. Three other players, so a majority is 2.
-- ---------------------------------------------------------------------------
select tests.claims('alice');
set local role authenticated;
select throws_ok($$ select bingo.flag_goal(gen_random_uuid()) $$, 'P0001', 'not_found', 'unknown goals are refused');
select throws_ok($$ select bingo.flag_goal(tests.id('alice_goal')) $$,
  'P0001', 'not_allowed', 'cannot flag your own goal');
select throws_ok($$ select bingo.flag_goal(tests.id('bob_friend')) $$,
  'P0001', 'not_allowed', 'cannot flag a friend goal');
select throws_ok($$ select bingo.flag_goal(tests.id('carol_ph')) $$,
  'P0001', 'not_allowed', 'cannot flag a placeholder');
select throws_ok($$ insert into bingo.goal_flags (goal_id, flagger_id) values (tests.id('bob_goal'), tests.id('alice')) $$,
  '42501', null, 'cannot insert flags directly');
select lives_ok($$ select bingo.flag_goal(tests.id('bob_goal'), ' Too soft ') $$, 'alice flags a goal');
select lives_ok($$ select bingo.flag_goal(tests.id('bob_goal'), 'Way too soft') $$, 'flagging again is fine');
select results_eq($$ select note from bingo.goal_flags $$, $$ values ('Way too soft') $$,
  'and only updates the note');
select is((select status::text from bingo.goals where id = tests.id('bob_goal')), 'submitted',
  'one flag of two changes nothing');
reset role;

select tests.claims('bob');
set local role authenticated;
select throws_ok($$ select bingo.replace_goal(tests.id('bob_goal'), 'New') $$,
  'P0001', 'not_allowed', 'cannot replace a goal below the threshold');
reset role;

select tests.claims('carol');
set local role authenticated;
select bingo.flag_goal(tests.id('bob_goal'));
select is((select status::text from bingo.goals where id = tests.id('bob_goal')), 'needs_replacement',
  'the second flag reaches the majority');
select bingo.unflag_goal(tests.id('bob_goal'));
select is((select status::text from bingo.goals where id = tests.id('bob_goal')), 'submitted',
  'taking a flag back lifts it');
select bingo.flag_goal(tests.id('bob_goal'));
select throws_ok($$ select bingo.replace_goal(tests.id('bob_goal'), 'New') $$,
  'P0001', 'not_allowed', 'cannot replace someone else''s goal');
reset role;

-- ---------------------------------------------------------------------------
-- Replacing a flagged goal
-- ---------------------------------------------------------------------------
select tests.claims('bob');
set local role authenticated;
select is((select count(*)::int from bingo.goal_flags), 2, 'bob can read the flags on his goal');
select throws_ok($$ select bingo.replace_goal(tests.id('bob_goal'), '  ') $$,
  'P0001', 'invalid_input', 'a replacement needs a title');
select throws_ok($$ select bingo.replace_goal(tests.id('bob_goal'), 'bob 1') $$,
  'P0001', 'invalid_input', 'a replacement has to be different');
select tests.save('bob_new', bingo.replace_goal(tests.id('bob_goal'), ' Run a marathon ', 'Under 5 hours'));
select results_eq($$ select title, details, status::text, position, replaced_goal_id from bingo.goals
  where id = tests.id('bob_new') $$,
  $$ values ('Run a marathon', 'Under 5 hours', 'submitted', 0, tests.id('bob_goal')) $$,
  'the new goal takes the old one''s place');
select is((select status::text from bingo.goals where id = tests.id('bob_goal')), 'replaced', 'the old goal is kept');
select is((select count(*)::int from bingo.goals where owner_id = tests.id('bob') and kind = 'own'
  and status <> 'replaced'), 23, 'bob still has 23 goals');
select throws_ok($$ select bingo.replace_goal(tests.id('bob_goal'), 'Again') $$,
  'P0001', 'not_allowed', 'a goal is replaced once');
reset role;

-- ---------------------------------------------------------------------------
-- Filling placeholders
-- ---------------------------------------------------------------------------
select tests.claims('carol');
set local role authenticated;
select throws_ok($$ select bingo.replace_goal(tests.id('carol_draft'), 'New') $$,
  'P0001', 'not_allowed', 'a real draft is not a placeholder');
select is(bingo.replace_goal(tests.id('carol_ph'), 'Learn to juggle'), tests.id('carol_ph'),
  'a placeholder is filled in place');
select is((select to_replace from bingo.review_progress(tests.id('game')) where user_id = tests.id('carol')), 20,
  'and no longer counts');
reset role;

select tests.claims('alice');
set local role authenticated;
select throws_ok($$ select bingo.replace_goal(tests.id('alice_friend'), 'Easy one') $$,
  'P0001', 'not_allowed', 'cannot write your own friend goal');
reset role;
select tests.claims('bob');
set local role authenticated;
select lives_ok($$ select bingo.replace_goal(tests.id('alice_friend'), 'Sing in public') $$,
  'a friend fills in a missing friend goal');
select throws_ok($$ select bingo.replace_goal(tests.id('alice_friend'), 'Changed my mind') $$,
  'P0001', 'not_allowed', 'which can only be done once');
reset role;
select tests.claims('alice');
set local role authenticated;
select is_empty($$ select * from bingo.activity_events where actor_id = tests.id('bob')
  and type = 'goal_replaced' and payload ->> 'owner_id' = tests.id('alice')::text $$,
  'alice cannot tell who wrote it');

-- ---------------------------------------------------------------------------
-- Leaving review
-- ---------------------------------------------------------------------------
select is(tests.advance_error(false), '2 player(s) still have goals to replace.',
  'cannot move on while goals need replacing');
select is(tests.advance_error(true), 'Revealing the boards is not available yet.',
  'the host can force past that (the reveal itself is Milestone 3)');
reset role;
update bingo.goals set is_placeholder = false where game_id = tests.id('game');
set local role authenticated;
select is(tests.advance_error(false), 'Revealing the boards is not available yet.',
  'nothing to force once every goal is settled');
reset role;

-- ---------------------------------------------------------------------------
-- Threshold
-- ---------------------------------------------------------------------------
create function tests.threshold(p_fixed int) returns int language plpgsql as $$
declare v_game bingo.games;
begin
  select * into v_game from bingo.games where id = tests.id('game');
  v_game.challenge_threshold := p_fixed;
  return bingo.flags_to_replace(v_game);
end $$;
select is(tests.threshold(null), 2, 'majority of three other players is 2');
select is(tests.threshold(1), 1, 'a fixed threshold is used as is');
select is(tests.threshold(9), 3, 'and capped at the number of other players');

select * from finish();
rollback;
