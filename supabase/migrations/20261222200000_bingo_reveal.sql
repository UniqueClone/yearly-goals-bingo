-- Milestone 3, part 1: the reveal. Deals every player's goals onto their board
-- when the host leaves review.

-- Deals the boards for one game. Internal: called by advance_phase, which
-- checks the host and the review exit. Safe to call twice: once revealed, the
-- boards never change. Same algorithm as layoutCard() in lib/game/layout.ts:
-- pick the free cell, Fisher-Yates shuffle, fill the other cells in order.
create function bingo.reveal_boards(p_game_id uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_game bingo.games := bingo.load_game(p_game_id, true);
  v_size int := v_game.grid_size;
  v_cells int := v_size * v_size;
  v_expected int := bingo.own_goal_count(v_game) + v_game.friend_goal::int;
  v_player uuid;
  v_goals uuid[];
  v_swap uuid;
  v_free int;
  v_next int;
  j int;
begin
  if v_game.revealed_at is not null then
    return;
  end if;
  if v_game.phase <> 'review' then
    perform bingo.fail('wrong_phase', 'Boards are revealed at the end of review.');
  end if;

  for v_player in
    select user_id from bingo.game_players where game_id = p_game_id order by joined_at, user_id
  loop
    select coalesce(array_agg(id order by kind, position, id), '{}') into v_goals
    from bingo.goals
    where game_id = p_game_id and owner_id = v_player and status <> 'replaced';
    if cardinality(v_goals) <> v_expected then
      perform bingo.fail('not_allowed', format('%s has %s goals instead of %s, so the boards cannot be dealt.',
        (select display_name from bingo.profiles where id = v_player), cardinality(v_goals), v_expected));
    end if;

    v_free := case
      when not v_game.free_square then null
      when v_game.free_square_random then bingo.random_int(v_cells)
      else (v_size / 2) * v_size + v_size / 2 -- centre; lower-right of the middle four on 4x4
    end;

    for i in reverse v_expected..2 loop
      j := bingo.random_int(i) + 1;
      v_swap := v_goals[i];
      v_goals[i] := v_goals[j];
      v_goals[j] := v_swap;
    end loop;

    v_next := 1;
    for i in 0..v_cells - 1 loop
      if i is not distinct from v_free then
        insert into bingo.board_cells (game_id, player_id, "row", col, is_free)
        values (p_game_id, v_player, i / v_size, i % v_size, true);
      else
        insert into bingo.board_cells (game_id, player_id, "row", col, goal_id)
        values (p_game_id, v_player, i / v_size, i % v_size, v_goals[v_next]);
        v_next := v_next + 1;
      end if;
    end loop;
  end loop;

  -- Unsettled goals the host forced past are final too; is_placeholder still
  -- marks the ones nobody wrote.
  update bingo.goals set status = 'final' where game_id = p_game_id and status <> 'replaced';
  -- Also lets players read their own secret friend goal.
  update bingo.games set revealed_at = now() where id = p_game_id;
  perform bingo.log_event(p_game_id, 'board_revealed', '{}');
end $$;

-- Leaving review now reveals the boards.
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
      perform bingo.reveal_boards(p_game_id);
      v_next := 'active';
    else
      perform bingo.fail('not_allowed', 'This step is not available yet.');
  end case;

  update bingo.games set phase = v_next where id = p_game_id;
  perform bingo.log_event(p_game_id, 'phase_changed',
    jsonb_build_object('from', v_game.phase, 'to', v_next, 'forced', p_force and v_pending > 0));
  return v_next;
end $$;

-- Records that the caller has watched their reveal, so it plays once.
create function bingo.mark_reveal_seen(p_game_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := bingo.require_user();
  v_game bingo.games := bingo.load_game(p_game_id);
begin
  perform bingo.require_member(p_game_id, v_uid);
  if v_game.revealed_at is null then
    perform bingo.fail('wrong_phase', 'The boards have not been revealed yet.');
  end if;
  update bingo.game_players set reveal_seen_at = now()
  where game_id = p_game_id and user_id = v_uid and reveal_seen_at is null;
end $$;

-- Function access: previous list plus mark_reveal_seen.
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
    bingo.review_progress(uuid),
    bingo.mark_reveal_seen(uuid)
  to authenticated;

  grant execute on function bingo.preview_game(text) to anon, authenticated;
end $$;

select bingo.grant_api();
