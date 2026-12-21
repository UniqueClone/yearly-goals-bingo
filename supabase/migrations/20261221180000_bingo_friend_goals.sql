-- Milestone 2, part 1: friend goals. Propose, open voting, vote, resolve.
--
-- One `friend_goals` phase with two steps: proposing until the host sets
-- games.friend_voting_opened_at, then voting. Leaving the phase resolves each
-- player's winning suggestion into a goal of kind 'friend'.

-- Checks shared by the player RPCs. Locks the game so a write can't slip in
-- while the host is opening voting or moving on.
create function bingo.load_friend_goals_step(p_game_id uuid, p_user_id uuid, p_voting boolean) returns bingo.games
language plpgsql set search_path = '' as $$
declare v_game bingo.games := bingo.load_game(p_game_id, true);
begin
  perform bingo.require_member(p_game_id, p_user_id);
  if v_game.phase <> 'friend_goals' then
    perform bingo.fail('wrong_phase', 'Friend goals are not open.');
  end if;
  if p_voting and v_game.friend_voting_opened_at is null then
    perform bingo.fail('wrong_phase', 'Voting has not opened yet.');
  end if;
  if not p_voting and v_game.friend_voting_opened_at is not null then
    perform bingo.fail('wrong_phase', 'Voting has started, so suggestions are closed.');
  end if;
  return v_game;
end $$;

-- One suggestion per proposer and target; calling again replaces it.
create function bingo.propose_friend_goal(
  p_game_id uuid, p_target_id uuid, p_title text, p_details text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := bingo.require_user();
  v_title text := trim(coalesce(p_title, ''));
  v_details text := nullif(trim(coalesce(p_details, '')), '');
  v_id uuid;
begin
  perform bingo.load_friend_goals_step(p_game_id, v_uid, false);
  if p_target_id = v_uid then
    perform bingo.fail('not_allowed', 'You cannot suggest a goal for yourself.');
  end if;
  if not exists (select 1 from bingo.game_players where game_id = p_game_id and user_id = p_target_id) then
    perform bingo.fail('not_found', 'That player is not in this game.');
  end if;
  if char_length(v_title) not between 1 and 200 then
    perform bingo.fail('invalid_input', 'A goal must be 1 to 200 characters.');
  end if;
  if char_length(v_details) > 1000 then
    perform bingo.fail('invalid_input', 'Details can be at most 1000 characters.');
  end if;
  insert into bingo.friend_goal_proposals (game_id, target_id, proposer_id, title, details)
  values (p_game_id, p_target_id, v_uid, v_title, v_details)
  on conflict (game_id, target_id, proposer_id)
    do update set title = excluded.title, details = excluded.details
  returning id into v_id;
  return v_id;
end $$;

create function bingo.withdraw_friend_goal(p_game_id uuid, p_target_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := bingo.require_user();
begin
  perform bingo.load_friend_goals_step(p_game_id, v_uid, false);
  delete from bingo.friend_goal_proposals
  where game_id = p_game_id and target_id = p_target_id and proposer_id = v_uid;
end $$;

-- One vote per voter and target; voting again moves it.
create function bingo.vote_friend_goal(p_game_id uuid, p_proposal_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := bingo.require_user();
  v_target uuid;
begin
  perform bingo.load_friend_goals_step(p_game_id, v_uid, true);
  -- Suggestions for the caller look the same as unknown ones, so probing
  -- ids reveals nothing.
  select target_id into v_target from bingo.friend_goal_proposals
  where id = p_proposal_id and game_id = p_game_id and target_id <> v_uid;
  if not found then
    perform bingo.fail('not_found', 'That suggestion no longer exists.');
  end if;
  insert into bingo.friend_goal_votes (game_id, target_id, voter_id, proposal_id)
  values (p_game_id, v_target, v_uid, p_proposal_id)
  on conflict (game_id, target_id, voter_id) do update set proposal_id = excluded.proposal_id;
end $$;

-- Per-player counts, never the suggestions themselves. Players can't read rows
-- about themselves, so the host needs this to know whether everyone is covered.
-- Only targets with two or more suggestions need votes.
create function bingo.friend_goal_counts(p_game_id uuid)
returns table (user_id uuid, suggested int, has_suggestion boolean, votes_cast int, votes_needed int)
language sql stable set search_path = '' as $$
  with contested as (
    select target_id from bingo.friend_goal_proposals
    where game_id = p_game_id group by target_id having count(*) > 1
  )
  select
    gp.user_id,
    (select count(*)::int from bingo.friend_goal_proposals p
      where p.game_id = p_game_id and p.proposer_id = gp.user_id),
    exists (select 1 from bingo.friend_goal_proposals p
      where p.game_id = p_game_id and p.target_id = gp.user_id),
    (select count(*)::int from bingo.friend_goal_votes v join contested c using (target_id)
      where v.game_id = p_game_id and v.voter_id = gp.user_id),
    (select count(*)::int from contested c where c.target_id <> gp.user_id)
  from bingo.game_players gp
  where gp.game_id = p_game_id
  order by gp.joined_at, gp.user_id
$$;

create function bingo.friend_goal_progress(p_game_id uuid)
returns table (user_id uuid, suggested int, has_suggestion boolean, votes_cast int, votes_needed int)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform bingo.require_member(p_game_id, bingo.require_user());
  return query select * from bingo.friend_goal_counts(p_game_id);
end $$;

create function bingo.open_friend_voting(p_game_id uuid, p_force boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := bingo.require_user();
  v_game bingo.games := bingo.load_game(p_game_id, true);
  v_missing int;
begin
  perform bingo.require_host(v_game, v_uid);
  perform bingo.load_friend_goals_step(p_game_id, v_uid, false);
  select count(*) into v_missing from bingo.friend_goal_counts(p_game_id) c where not c.has_suggestion;
  if v_missing > 0 and not coalesce(p_force, false) then
    perform bingo.fail('not_allowed', format('%s player(s) have no suggestions yet.', v_missing));
  end if;
  update bingo.games set friend_voting_opened_at = now() where id = p_game_id;
  perform bingo.log_event(p_game_id, 'phase_changed',
    jsonb_build_object('from', 'friend_goals', 'to', 'friend_goals', 'step', 'voting', 'forced', v_missing > 0));
end $$;

-- Turns each player's most-voted suggestion into their friend goal. Ties are
-- broken at random; players with no suggestion get a placeholder.
create function bingo.resolve_friend_goals(p_game bingo.games) returns void
language plpgsql set search_path = '' as $$
declare
  v_player record;
  v_top uuid[];
  v_pick_id uuid;
  v_pick bingo.friend_goal_proposals;
begin
  for v_player in select user_id from bingo.game_players where game_id = p_game.id loop
    select array_agg(t.id) into v_top from (
      select p.id, rank() over (order by count(v.voter_id) desc) as place
      from bingo.friend_goal_proposals p
      left join bingo.friend_goal_votes v on v.proposal_id = p.id
      where p.game_id = p_game.id and p.target_id = v_player.user_id
      group by p.id
    ) t where t.place = 1;

    if v_top is null then
      insert into bingo.goals (game_id, owner_id, author_id, kind, title, status, position)
      values (p_game.id, v_player.user_id, p_game.host_id, 'friend', 'Friend goal (placeholder)',
              'draft', bingo.own_goal_count(p_game));
    else
      -- Pick before the lookup: in a WHERE clause it would re-roll for every row.
      v_pick_id := v_top[bingo.random_int(cardinality(v_top)) + 1];
      select * into strict v_pick from bingo.friend_goal_proposals where id = v_pick_id;
      insert into bingo.goals (game_id, owner_id, author_id, kind, title, details, status, position)
      values (p_game.id, v_player.user_id, v_pick.proposer_id, 'friend', v_pick.title, v_pick.details,
              'submitted', bingo.own_goal_count(p_game));
    end if;
  end loop;
end $$;

-- Adds friend_goals -> review.
create or replace function bingo.advance_phase(p_game_id uuid, p_force boolean default false)
returns bingo.game_phase
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := bingo.require_user();
  v_game bingo.games := bingo.load_game(p_game_id, true);
  v_next bingo.game_phase;
  v_players int;
  v_pending int;
begin
  perform bingo.require_host(v_game, v_uid);
  select count(*), count(*) filter (where goals_submitted_at is null)
    into v_players, v_pending
  from bingo.game_players where game_id = p_game_id;

  case v_game.phase
    when 'lobby' then
      if v_players < 2 then
        perform bingo.fail('not_allowed', 'You need at least 2 players to start.');
      end if;
      v_next := 'writing';
    when 'writing' then
      if v_pending > 0 then
        if not p_force then
          perform bingo.fail('not_allowed',
            format('%s player(s) have not submitted their goals yet.', v_pending));
        end if;
        perform bingo.fill_placeholder_goals(v_game);
      end if;
      v_next := case when v_game.friend_goal then 'friend_goals' else 'review' end::bingo.game_phase;
    when 'friend_goals' then
      select count(*) into v_pending from bingo.friend_goal_counts(p_game_id) c
      where c.votes_cast < c.votes_needed or not c.has_suggestion;
      if not p_force then
        if v_game.friend_voting_opened_at is null then
          perform bingo.fail('not_allowed', 'Open voting on friend goals first.');
        elsif v_pending > 0 then
          perform bingo.fail('not_allowed',
            format('%s player(s) still have votes to cast or no suggestion.', v_pending));
        end if;
      end if;
      perform bingo.resolve_friend_goals(v_game);
      v_next := 'review';
    else
      perform bingo.fail('not_allowed', 'This step is not available yet.');
  end case;

  update bingo.games set phase = v_next where id = p_game_id;
  perform bingo.log_event(p_game_id, 'phase_changed',
    jsonb_build_object('from', v_game.phase, 'to', v_next, 'forced', p_force and v_pending > 0));
  return v_next;
end $$;

-- Function access: previous list plus the friend goal functions.
create or replace function bingo.grant_api() returns void
language plpgsql set search_path = '' as $$
begin
  revoke execute on all functions in schema bingo from public, anon, authenticated;
  grant execute on all functions in schema bingo to service_role;

  -- Used inside RLS policies, so callers need EXECUTE.
  grant execute on function
    bingo.is_member(uuid), bingo.game_phase(uuid), bingo.shares_game_with(uuid),
    bingo.friend_goal_visible_to_owner(uuid), bingo.completion_game(uuid), bingo.can_see_play(uuid)
  to authenticated;

  -- Client API.
  grant execute on function
    bingo.me(),
    bingo.update_profile(text),
    bingo.my_limits(int),
    bingo.own_goal_count(bingo.games),
    bingo.create_game(text, int, timestamptz, timestamptz, timestamptz, boolean, boolean, boolean,
                      bingo.win_condition, int, boolean, int, boolean),
    bingo.update_game(uuid, jsonb),
    bingo.regenerate_invite_code(uuid),
    bingo.join_game(text),
    bingo.leave_game(uuid),
    bingo.save_goals(uuid, jsonb),
    bingo.submit_goals(uuid),
    bingo.advance_phase(uuid, boolean),
    bingo.propose_friend_goal(uuid, uuid, text, text),
    bingo.withdraw_friend_goal(uuid, uuid),
    bingo.vote_friend_goal(uuid, uuid),
    bingo.friend_goal_progress(uuid),
    bingo.open_friend_voting(uuid, boolean)
  to authenticated;

  grant execute on function bingo.preview_game(text) to anon, authenticated;
end $$;

select bingo.grant_api();
