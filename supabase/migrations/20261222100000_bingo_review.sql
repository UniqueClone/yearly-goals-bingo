-- Milestone 2, part 2: review. Flag goals that look too easy, replace them, and
-- fill in placeholders.

-- Placeholders and real goals from players who never submitted are both
-- `draft`, so placeholders get their own marker.
alter table bingo.goals add column is_placeholder boolean not null default false;
update bingo.goals set is_placeholder = true
where status = 'draft' and (
  (kind = 'own' and title ~ '^Goal [0-9]+ \(placeholder\)$')
  or (kind = 'friend' and title = 'Friend goal (placeholder)')
);

alter type bingo.activity_type add value 'goal_unflagged';

create or replace function bingo.fill_placeholder_goals(p_game bingo.games) returns void
language plpgsql set search_path = '' as $$
declare
  v_max int := bingo.own_goal_count(p_game);
  v_player record;
  v_have int;
begin
  for v_player in
    select user_id from bingo.game_players where game_id = p_game.id and goals_submitted_at is null
  loop
    update bingo.goals
      set title = format('Goal %s (placeholder)', position + 1), is_placeholder = true
    where game_id = p_game.id and owner_id = v_player.user_id and kind = 'own' and title = '';
    select count(*) into v_have
    from bingo.goals where game_id = p_game.id and owner_id = v_player.user_id and kind = 'own';
    insert into bingo.goals (game_id, owner_id, author_id, kind, title, status, position, is_placeholder)
    select p_game.id, v_player.user_id, v_player.user_id, 'own',
           format('Goal %s (placeholder)', n + 1), 'draft', n, true
    from generate_series(v_have, v_max - 1) as n;
  end loop;
end $$;

create or replace function bingo.resolve_friend_goals(p_game bingo.games, p_break_ties boolean) returns int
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
      insert into bingo.goals (game_id, owner_id, author_id, kind, title, status, position, is_placeholder)
      values (p_game.id, v_player, p_game.host_id, 'friend', 'Friend goal (placeholder)',
              'draft', bingo.own_goal_count(p_game), true);
    elsif cardinality(v_top) = 1 or p_break_ties then
      v_pick := bingo.random_int(cardinality(v_top)) + 1;
      perform bingo.add_friend_goal(p_game, v_top[v_pick]);
    else
      v_ties := v_ties + 1;
    end if;
  end loop;
  return v_ties;
end $$;

-- Flags that force a replacement: a majority of the other players, or the
-- game's fixed number, capped so it can always be reached. Mirrored by
-- flagsToReplace() in lib/game/rules.ts.
create function bingo.flags_to_replace(p_game bingo.games) returns int
language sql stable set search_path = '' as $$
  select greatest(1, least(coalesce(p_game.challenge_threshold, o.others / 2 + 1), o.others))
  from (select count(*)::int - 1 as others from bingo.game_players where game_id = p_game.id) o
$$;

-- Locks the game, so flags are counted one at a time and nothing slips in
-- while the host moves on, then checks the caller can act on the goal.
create function bingo.load_review_goal(p_goal_id uuid, p_user_id uuid) returns bingo.goals
language plpgsql set search_path = '' as $$
declare
  v_goal bingo.goals;
  v_game bingo.games;
begin
  select * into v_goal from bingo.goals where id = p_goal_id;
  if not found then
    perform bingo.fail('not_found', 'That goal no longer exists.');
  end if;
  v_game := bingo.load_game(v_goal.game_id, true);
  perform bingo.require_member(v_game.id, p_user_id);
  if v_game.phase <> 'review' then
    perform bingo.fail('wrong_phase', 'Review is not open.');
  end if;
  -- Read again now the game is locked.
  select * into v_goal from bingo.goals where id = p_goal_id;
  if v_goal.status = 'replaced' then
    perform bingo.fail('not_allowed', 'That goal has already been replaced.');
  end if;
  return v_goal;
end $$;

-- Sets the goal's status from its flag count. Returns whether it must be replaced.
create function bingo.apply_flags(p_goal bingo.goals) returns boolean
language plpgsql set search_path = '' as $$
declare
  v_game bingo.games := bingo.load_game(p_goal.game_id);
  v_replace boolean;
begin
  select count(*) >= bingo.flags_to_replace(v_game) into v_replace
  from bingo.goal_flags where goal_id = p_goal.id;
  update bingo.goals
    set status = case when v_replace then 'needs_replacement' else 'submitted' end::bingo.goal_status
  where id = p_goal.id;
  return v_replace;
end $$;

-- One flag per player and goal; flagging again updates the note.
create function bingo.flag_goal(p_goal_id uuid, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := bingo.require_user();
  v_goal bingo.goals := bingo.load_review_goal(p_goal_id, v_uid);
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if v_goal.owner_id = v_uid then
    perform bingo.fail('not_allowed', 'You cannot flag your own goals.');
  end if;
  if v_goal.kind = 'friend' then
    perform bingo.fail('not_allowed', 'The group chose this goal, so it cannot be flagged.');
  end if;
  if v_goal.is_placeholder then
    perform bingo.fail('not_allowed', 'This is a placeholder, so it already has to be replaced.');
  end if;
  if char_length(v_note) > 500 then
    perform bingo.fail('invalid_input', 'A note can be at most 500 characters.');
  end if;
  insert into bingo.goal_flags (goal_id, flagger_id, note) values (p_goal_id, v_uid, v_note)
  on conflict (goal_id, flagger_id) do update set note = excluded.note;
  perform bingo.log_event(v_goal.game_id, 'goal_flagged', jsonb_build_object(
    'goal_id', p_goal_id, 'owner_id', v_goal.owner_id, 'needs_replacement', bingo.apply_flags(v_goal)));
end $$;

create function bingo.unflag_goal(p_goal_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := bingo.require_user();
  v_goal bingo.goals := bingo.load_review_goal(p_goal_id, v_uid);
begin
  delete from bingo.goal_flags where goal_id = p_goal_id and flagger_id = v_uid;
  if not found then
    return;
  end if;
  perform bingo.log_event(v_goal.game_id, 'goal_unflagged', jsonb_build_object(
    'goal_id', p_goal_id, 'owner_id', v_goal.owner_id, 'needs_replacement', bingo.apply_flags(v_goal)));
end $$;

-- Swaps in a new goal and returns its id. Placeholders are filled in place;
-- a flagged goal is kept as `replaced` and the new one points back to it.
-- Players replace their own goals. A missing friend goal is written by anyone
-- except the player it is for.
create function bingo.replace_goal(p_goal_id uuid, p_title text, p_details text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := bingo.require_user();
  v_goal bingo.goals := bingo.load_review_goal(p_goal_id, v_uid);
  v_title text := trim(coalesce(p_title, ''));
  v_details text := nullif(trim(coalesce(p_details, '')), '');
  v_id uuid := p_goal_id;
begin
  if v_goal.kind = 'own' and v_goal.owner_id <> v_uid then
    perform bingo.fail('not_allowed', 'You can only replace your own goals.');
  end if;
  if v_goal.kind = 'friend' and v_goal.owner_id = v_uid then
    perform bingo.fail('not_allowed', 'Your friends write this goal for you.');
  end if;
  if not v_goal.is_placeholder and v_goal.status <> 'needs_replacement' then
    perform bingo.fail('not_allowed', 'This goal does not need replacing.');
  end if;
  if char_length(v_title) not between 1 and 200 then
    perform bingo.fail('invalid_input', 'A goal must be 1 to 200 characters.');
  end if;
  if char_length(v_details) > 1000 then
    perform bingo.fail('invalid_input', 'Details can be at most 1000 characters.');
  end if;
  if lower(v_title) = lower(v_goal.title) then
    perform bingo.fail('invalid_input', 'Write a different goal from the one you are replacing.');
  end if;

  if v_goal.is_placeholder then
    update bingo.goals
      set title = v_title, details = v_details, author_id = v_uid, status = 'submitted', is_placeholder = false
    where id = p_goal_id;
  else
    update bingo.goals set status = 'replaced' where id = p_goal_id;
    insert into bingo.goals (game_id, owner_id, author_id, kind, title, details, status, position, replaced_goal_id)
    values (v_goal.game_id, v_goal.owner_id, v_uid, v_goal.kind, v_title, v_details, 'submitted',
            v_goal.position, p_goal_id)
    returning id into v_id;
  end if;

  -- No actor for friend goals: the player it is for can read events.
  perform bingo.log_event(v_goal.game_id, 'goal_replaced',
    jsonb_build_object('goal_id', v_id, 'owner_id', v_goal.owner_id, 'kind', v_goal.kind),
    case when v_goal.kind = 'own' then v_uid end);
  return v_id;
end $$;

-- What still holds up the reveal, per player. Counts only, because players
-- (the host included) can't read their own secret friend goal.
create function bingo.review_counts(p_game_id uuid)
returns table (user_id uuid, to_replace int, friend_goal_missing boolean)
language sql stable set search_path = '' as $$
  select
    gp.user_id,
    (count(g.id) filter (where g.kind = 'own'
      and (g.is_placeholder or g.status = 'needs_replacement')))::int,
    coalesce(bool_or(g.kind = 'friend' and g.is_placeholder), false)
  from bingo.game_players gp
  left join bingo.goals g on g.game_id = gp.game_id and g.owner_id = gp.user_id
  where gp.game_id = p_game_id
  group by gp.user_id, gp.joined_at
  order by gp.joined_at, gp.user_id
$$;

create function bingo.review_progress(p_game_id uuid)
returns table (user_id uuid, to_replace int, friend_goal_missing boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform bingo.require_member(p_game_id, bingo.require_user());
  return query select * from bingo.review_counts(p_game_id);
end $$;

-- Adds the review exit check.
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
    when 'review' then
      select count(*) into v_pending from bingo.review_counts(p_game_id) c
      where c.to_replace > 0 or c.friend_goal_missing;
      if v_pending > 0 and not p_force then
        perform bingo.fail('not_allowed',
          format('%s player(s) still have goals to replace.', v_pending));
      end if;
      -- Milestone 3 replaces this with reveal_boards() and v_next := 'active'.
      -- Moving on without boards would leave the game stuck.
      perform bingo.fail('not_allowed', 'Revealing the boards is not available yet.');
    else
      perform bingo.fail('not_allowed', 'This step is not available yet.');
  end case;

  update bingo.games set phase = v_next where id = p_game_id;
  perform bingo.log_event(p_game_id, 'phase_changed',
    jsonb_build_object('from', v_game.phase, 'to', v_next, 'forced', p_force and v_pending > 0));
  return v_next;
end $$;

-- Function access: previous list plus the review functions.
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
    bingo.pick_friend_goal(uuid, uuid),
    bingo.flag_goal(uuid, text),
    bingo.unflag_goal(uuid),
    bingo.replace_goal(uuid, text, text),
    bingo.review_progress(uuid)
  to authenticated;

  grant execute on function bingo.preview_game(text) to anon, authenticated;
end $$;

select bingo.grant_api();
