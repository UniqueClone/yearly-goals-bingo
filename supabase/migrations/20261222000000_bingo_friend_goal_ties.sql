-- Friend goal ties go to the player the goal is for, and votes update live.
--
-- Closing the vote settles every clear winner. If anyone is tied, the game
-- stays in `friend_goals` (friend_voting_closed_at set) until they have picked.

alter table bingo.games add column friend_voting_closed_at timestamptz;
alter type bingo.activity_type add value 'friend_goal_picked';

-- Live vote counts. RLS applies, so players get no events about themselves.
alter publication supabase_realtime add table bingo.friend_goal_votes;

create or replace function bingo.load_friend_goals_step(p_game_id uuid, p_user_id uuid, p_voting boolean) returns bingo.games
language plpgsql set search_path = '' as $$
declare v_game bingo.games := bingo.load_game(p_game_id, true);
begin
  perform bingo.require_member(p_game_id, p_user_id);
  if v_game.phase <> 'friend_goals' then
    perform bingo.fail('wrong_phase', 'Friend goals are not open.');
  end if;
  if v_game.friend_voting_closed_at is not null then
    perform bingo.fail('wrong_phase', 'Voting has closed.');
  end if;
  if p_voting and v_game.friend_voting_opened_at is null then
    perform bingo.fail('wrong_phase', 'Voting has not opened yet.');
  end if;
  if not p_voting and v_game.friend_voting_opened_at is not null then
    perform bingo.fail('wrong_phase', 'Voting has started, so suggestions are closed.');
  end if;
  return v_game;
end $$;

-- The most-voted suggestions for a player: one id for a clear winner, several
-- for a tie, null for none.
create function bingo.top_friend_goals(p_game_id uuid, p_target_id uuid) returns uuid[]
language sql stable set search_path = '' as $$
  select array_agg(t.id) from (
    select p.id, rank() over (order by count(v.voter_id) desc) as place
    from bingo.friend_goal_proposals p
    left join bingo.friend_goal_votes v on v.proposal_id = p.id
    where p.game_id = p_game_id and p.target_id = p_target_id
    group by p.id
  ) t where t.place = 1
$$;

create function bingo.add_friend_goal(p_game bingo.games, p_proposal_id uuid) returns void
language sql set search_path = '' as $$
  insert into bingo.goals (game_id, owner_id, author_id, kind, title, details, status, position)
  select p_game.id, target_id, proposer_id, 'friend', title, details, 'submitted', bingo.own_goal_count(p_game)
  from bingo.friend_goal_proposals where id = p_proposal_id
$$;

-- Gives every player without a friend goal their winning suggestion, or a
-- placeholder if there were none. Ties are left alone and counted, unless
-- p_break_ties, which settles them at random (the host moved on without them).
drop function bingo.resolve_friend_goals(bingo.games);
create function bingo.resolve_friend_goals(p_game bingo.games, p_break_ties boolean) returns int
language plpgsql set search_path = '' as $$
declare
  v_player uuid;
  v_top uuid[];
  v_pick int;
  v_ties int := 0;
begin
  for v_player in
    select gp.user_id from bingo.game_players gp
    where gp.game_id = p_game.id and not exists (
      select 1 from bingo.goals g
      where g.game_id = gp.game_id and g.owner_id = gp.user_id and g.kind = 'friend')
  loop
    v_top := bingo.top_friend_goals(p_game.id, v_player);
    if v_top is null then
      insert into bingo.goals (game_id, owner_id, author_id, kind, title, status, position)
      values (p_game.id, v_player, p_game.host_id, 'friend', 'Friend goal (placeholder)',
              'draft', bingo.own_goal_count(p_game));
    elsif cardinality(v_top) = 1 or p_break_ties then
      v_pick := bingo.random_int(cardinality(v_top)) + 1;
      perform bingo.add_friend_goal(p_game, v_top[v_pick]);
    else
      v_ties := v_ties + 1;
    end if;
  end loop;
  return v_ties;
end $$;

-- The tied suggestions the caller has to choose between; empty if none. The
-- only time a player sees suggestions for themselves.
create function bingo.my_tied_suggestions(p_game_id uuid) returns table (id uuid, title text, details text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := bingo.require_user();
  v_game bingo.games := bingo.load_game(p_game_id);
begin
  perform bingo.require_member(p_game_id, v_uid);
  if v_game.phase <> 'friend_goals' or v_game.friend_voting_closed_at is null or exists (
    select 1 from bingo.goals g where g.game_id = p_game_id and g.owner_id = v_uid and g.kind = 'friend'
  ) then
    return;
  end if;
  return query
    select p.id, p.title, p.details from bingo.friend_goal_proposals p
    where p.id = any (bingo.top_friend_goals(p_game_id, v_uid)) order by p.id;
end $$;

create function bingo.pick_friend_goal(p_game_id uuid, p_proposal_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := bingo.require_user();
  v_game bingo.games := bingo.load_game(p_game_id, true);
begin
  perform bingo.require_member(p_game_id, v_uid);
  if v_game.phase <> 'friend_goals' or v_game.friend_voting_closed_at is null then
    perform bingo.fail('wrong_phase', 'There is nothing to pick right now.');
  end if;
  if not exists (select 1 from bingo.my_tied_suggestions(p_game_id) t where t.id = p_proposal_id) then
    perform bingo.fail('not_allowed', 'You can only pick from your tied suggestions, once.');
  end if;
  perform bingo.add_friend_goal(v_game, p_proposal_id);
  perform bingo.log_event(p_game_id, 'friend_goal_picked');
end $$;

-- Progress gains needs_pick.
drop function bingo.friend_goal_progress(uuid);
drop function bingo.friend_goal_counts(uuid);
create function bingo.friend_goal_counts(p_game_id uuid)
returns table (user_id uuid, suggested int, has_suggestion boolean, votes_cast int, votes_needed int, needs_pick boolean)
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
    (select count(*)::int from contested c where c.target_id <> gp.user_id),
    g.friend_voting_closed_at is not null and not exists (select 1 from bingo.goals fg
      where fg.game_id = p_game_id and fg.owner_id = gp.user_id and fg.kind = 'friend')
  from bingo.game_players gp
  join bingo.games g on g.id = gp.game_id
  where gp.game_id = p_game_id
  order by gp.joined_at, gp.user_id
$$;

create function bingo.friend_goal_progress(p_game_id uuid)
returns table (user_id uuid, suggested int, has_suggestion boolean, votes_cast int, votes_needed int, needs_pick boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform bingo.require_member(p_game_id, bingo.require_user());
  return query select * from bingo.friend_goal_counts(p_game_id);
end $$;

-- friend_goals now closes the vote, waits for tied players, then goes to review.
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
      if v_game.friend_voting_closed_at is null then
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
        -- Closing the vote. Any ties hold the phase until those players pick.
        update bingo.games
          set friend_voting_opened_at = coalesce(friend_voting_opened_at, now()), friend_voting_closed_at = now()
        where id = p_game_id;
        if bingo.resolve_friend_goals(v_game, false) > 0 then
          perform bingo.log_event(p_game_id, 'phase_changed', jsonb_build_object(
            'from', 'friend_goals', 'to', 'friend_goals', 'step', 'picking', 'forced', p_force and v_pending > 0));
          return 'friend_goals';
        end if;
      else
        select count(*) into v_pending from bingo.friend_goal_counts(p_game_id) c where c.needs_pick;
        if v_pending > 0 and not p_force then
          perform bingo.fail('not_allowed', format('%s player(s) still have to pick from a tie.', v_pending));
        end if;
        perform bingo.resolve_friend_goals(v_game, true);
      end if;
      v_next := 'review';
    else
      perform bingo.fail('not_allowed', 'This step is not available yet.');
  end case;

  update bingo.games set phase = v_next where id = p_game_id;
  perform bingo.log_event(p_game_id, 'phase_changed',
    jsonb_build_object('from', v_game.phase, 'to', v_next, 'forced', p_force and v_pending > 0));
  return v_next;
end $$;

-- Function access: previous list plus the tie functions.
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
    bingo.open_friend_voting(uuid, boolean),
    bingo.my_tied_suggestions(uuid),
    bingo.pick_friend_goal(uuid, uuid)
  to authenticated;

  grant execute on function bingo.preview_game(text) to anon, authenticated;
end $$;

select bingo.grant_api();
