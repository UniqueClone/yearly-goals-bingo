-- Saving and submitting goals now lock the game, like every other player write.
-- Without the lock, an autosave landing while the host closed the writing phase
-- could still go through afterwards, deleting placeholders and leaving that
-- player short of goals. The functions are otherwise unchanged.

create or replace function bingo.save_goals(p_game_id uuid, p_goals jsonb) returns setof bingo.goals
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := bingo.require_user();
  v_game bingo.games := bingo.load_game(p_game_id, true);
  v_max int := bingo.own_goal_count(v_game);
  v_item jsonb;
  v_pos int := 0;
  v_id uuid;
  v_title text;
  v_details text;
  v_ids uuid[] := '{}';
  v_valid boolean;
begin
  perform bingo.require_member(p_game_id, v_uid);
  if v_game.phase <> 'writing' then
    perform bingo.fail('wrong_phase', 'Goal writing is closed.');
  end if;
  if jsonb_typeof(p_goals) <> 'array' then
    perform bingo.fail('invalid_input', 'Goals must be a list.');
  end if;
  if jsonb_array_length(p_goals) > v_max then
    perform bingo.fail('limit_reached', format('You can write at most %s goals.', v_max));
  end if;

  for v_item in select value from jsonb_array_elements(p_goals) loop
    v_id := coalesce(nullif(v_item ->> 'id', '')::uuid, gen_random_uuid());
    v_title := trim(coalesce(v_item ->> 'title', ''));
    v_details := nullif(trim(coalesce(v_item ->> 'details', '')), '');
    if v_id = any (v_ids) then
      perform bingo.fail('invalid_input', 'Duplicate goal id.');
    end if;
    if char_length(v_title) > 200 or char_length(v_details) > 1000 then
      perform bingo.fail('invalid_input', 'Goal is too long.');
    end if;
    v_ids := v_ids || v_id;

    update bingo.goals set title = v_title, details = v_details, position = v_pos
    where id = v_id and game_id = p_game_id and owner_id = v_uid and kind = 'own';
    if not found then
      if exists (select 1 from bingo.goals where id = v_id) then
        perform bingo.fail('invalid_input', 'Goal id belongs to another goal.');
      end if;
      insert into bingo.goals (id, game_id, owner_id, author_id, kind, title, details, status, position)
      values (v_id, p_game_id, v_uid, v_uid, 'own', v_title, v_details, 'draft', v_pos);
    end if;
    v_pos := v_pos + 1;
  end loop;

  delete from bingo.goals
  where game_id = p_game_id and owner_id = v_uid and kind = 'own' and not (id = any (v_ids));

  -- A submitted list that is no longer complete goes back to draft.
  v_valid := v_pos = v_max and not exists (
    select 1 from bingo.goals
    where game_id = p_game_id and owner_id = v_uid and kind = 'own' and title = ''
  );
  if v_valid and exists (
    select 1 from bingo.game_players
    where game_id = p_game_id and user_id = v_uid and goals_submitted_at is not null
  ) then
    update bingo.goals set status = 'submitted'
    where game_id = p_game_id and owner_id = v_uid and kind = 'own';
  else
    update bingo.goals set status = 'draft'
    where game_id = p_game_id and owner_id = v_uid and kind = 'own';
    update bingo.game_players set goals_submitted_at = null
    where game_id = p_game_id and user_id = v_uid;
  end if;

  return query
    select * from bingo.goals
    where game_id = p_game_id and owner_id = v_uid and kind = 'own'
    order by position;
end $$;

create or replace function bingo.submit_goals(p_game_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := bingo.require_user();
  v_game bingo.games := bingo.load_game(p_game_id, true);
  v_max int := bingo.own_goal_count(v_game);
  v_count int;
  v_blank int;
  v_first boolean;
begin
  perform bingo.require_member(p_game_id, v_uid);
  if v_game.phase <> 'writing' then
    perform bingo.fail('wrong_phase', 'Goal writing is closed.');
  end if;
  select count(*), count(*) filter (where title = '') into v_count, v_blank
  from bingo.goals where game_id = p_game_id and owner_id = v_uid and kind = 'own';
  if v_count <> v_max or v_blank > 0 then
    perform bingo.fail('invalid_input', format('Fill in all %s goals before submitting.', v_max));
  end if;

  update bingo.goals set status = 'submitted'
  where game_id = p_game_id and owner_id = v_uid and kind = 'own';
  update bingo.game_players set goals_submitted_at = coalesce(goals_submitted_at, now())
  where game_id = p_game_id and user_id = v_uid and goals_submitted_at is null;
  v_first := found;
  if v_first then
    perform bingo.log_event(p_game_id, 'goals_submitted', '{}');
  end if;
end $$;
