-- Milestone 1 RPCs: games, invites, joining, writing goals, early phase changes.

-- Own goals per player: grid² − friend goal − free square.
create function bingo.own_goal_count(p_game bingo.games) returns int
language sql immutable set search_path = '' as $$
  select p_game.grid_size * p_game.grid_size - p_game.friend_goal::int - p_game.free_square::int
$$;

create function bingo.load_game(p_game_id uuid, p_lock boolean default false) returns bingo.games
language plpgsql set search_path = '' as $$
declare v_game bingo.games;
begin
  if p_lock then
    select * into v_game from bingo.games where id = p_game_id for update;
  else
    select * into v_game from bingo.games where id = p_game_id;
  end if;
  if not found then
    perform bingo.fail('not_found', 'Game not found.');
  end if;
  return v_game;
end $$;

create function bingo.require_member(p_game_id uuid, p_user_id uuid) returns void
language plpgsql stable set search_path = '' as $$
begin
  if not exists (select 1 from bingo.game_players where game_id = p_game_id and user_id = p_user_id) then
    perform bingo.fail('not_member', 'You are not in this game.');
  end if;
end $$;

create function bingo.require_host(p_game bingo.games, p_user_id uuid) returns void
language plpgsql stable set search_path = '' as $$
begin
  if p_game.host_id <> p_user_id then
    perform bingo.fail('not_host', 'Only the host can do that.');
  end if;
end $$;

create function bingo.new_invite_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  -- No 0/O, 1/I/L, to survive being read aloud or retyped.
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_code text;
begin
  loop
    v_code := '';
    for i in 1..8 loop
      v_code := v_code || substr(v_alphabet, bingo.random_int(char_length(v_alphabet)) + 1, 1);
    end loop;
    exit when not exists (select 1 from bingo.games where invite_code = v_code);
  end loop;
  return v_code;
end $$;

-- Validates rule settings shared by create_game and update_game.
create function bingo.validate_rules(p_game bingo.games) returns void
language plpgsql stable set search_path = '' as $$
declare v_limits record;
begin
  if p_game.grid_size <> 5 then
    perform bingo.fail('invalid_input', 'Only 5x5 cards are supported for now.');
  end if;
  if p_game.win_target not between 1 and p_game.grid_size * p_game.grid_size then
    perform bingo.fail('invalid_input', 'Win target must fit on the card.');
  end if;
  if p_game.challenge_threshold is not null and p_game.challenge_threshold < 1 then
    perform bingo.fail('invalid_input', 'Too-easy threshold must be at least 1.');
  end if;
  if p_game.free_square_random and not p_game.free_square then
    perform bingo.fail('invalid_input', 'Random free square needs the free square on.');
  end if;
  select * into v_limits from bingo.host_limits(p_game.host_id, p_game.season_year);
  if not v_limits.social_features and (p_game.friend_goal or p_game.require_confirmation) then
    perform bingo.fail('limit_reached', 'Friend goals and confirmations need a Host Pass.');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Games
-- ---------------------------------------------------------------------------

create function bingo.create_game(
  p_name text,
  p_season_year int,
  p_season_ends_at timestamptz default null,
  p_writing_deadline timestamptz default null,
  p_review_deadline timestamptz default null,
  p_free_square boolean default true,
  p_free_square_random boolean default false,
  p_friend_goal boolean default true,
  p_win_condition bingo.win_condition default 'line',
  p_win_target int default 5,
  p_require_confirmation boolean default false,
  p_challenge_threshold int default null,
  p_friend_goal_hidden boolean default true
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := bingo.require_user();
  v_game bingo.games;
  v_limits record;
  v_hosted int;
begin
  perform bingo.ensure_profile(v_uid);

  if p_name is null or char_length(trim(p_name)) not between 1 and 80 then
    perform bingo.fail('invalid_input', 'Name must be 1 to 80 characters.');
  end if;
  if p_season_year is null or p_season_year not between 2026 and 2100 then
    perform bingo.fail('invalid_input', 'Pick a valid season year.');
  end if;

  select * into v_limits from bingo.host_limits(v_uid, p_season_year);
  select count(*) into v_hosted from bingo.games where host_id = v_uid and season_year = p_season_year;
  if v_limits.max_games_hosted_per_season is not null and v_hosted >= v_limits.max_games_hosted_per_season then
    perform bingo.fail('limit_reached', 'You have reached the number of games you can host this season.');
  end if;

  -- Invalid rules raise inside validate_rules, which rolls back this insert.
  insert into bingo.games (
    name, season_year, host_id, invite_code, grid_size, free_square, free_square_random,
    friend_goal, win_condition, win_target, require_confirmation, challenge_threshold,
    friend_goal_hidden, writing_deadline, review_deadline, season_ends_at
  ) values (
    trim(p_name), p_season_year, v_uid, bingo.new_invite_code(), 5,
    coalesce(p_free_square, true), coalesce(p_free_square_random, false),
    coalesce(p_friend_goal, true), coalesce(p_win_condition, 'line'), coalesce(p_win_target, 5),
    coalesce(p_require_confirmation, false), p_challenge_threshold, coalesce(p_friend_goal_hidden, true),
    p_writing_deadline, p_review_deadline,
    coalesce(p_season_ends_at, make_timestamptz(p_season_year, 12, 31, 23, 59, 59, 'UTC'))
  ) returning * into v_game;

  perform bingo.validate_rules(v_game);

  insert into bingo.game_players (game_id, user_id, role) values (v_game.id, v_uid, 'host');
  perform bingo.log_event(v_game.id, 'player_joined', jsonb_build_object('role', 'host'));
  return v_game.id;
end $$;

-- Host edits. Rules only in the lobby; name and deadlines until play starts.
-- p_patch keys: name, writing_deadline, review_deadline, season_ends_at, and the
-- rule columns (free_square, free_square_random, friend_goal, win_condition,
-- win_target, require_confirmation, challenge_threshold, friend_goal_hidden).
create function bingo.update_game(p_game_id uuid, p_patch jsonb) returns bingo.games
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := bingo.require_user();
  v_game bingo.games := bingo.load_game(p_game_id, true);
  v_new bingo.games;
  v_key text;
  v_rule_keys constant text[] := array['free_square', 'free_square_random', 'friend_goal', 'win_condition',
    'win_target', 'require_confirmation', 'challenge_threshold', 'friend_goal_hidden'];
  v_other_keys constant text[] := array['name', 'writing_deadline', 'review_deadline', 'season_ends_at'];
begin
  perform bingo.require_host(v_game, v_uid);
  if v_game.phase >= 'active' then
    perform bingo.fail('wrong_phase', 'The game has already started.');
  end if;
  for v_key in select jsonb_object_keys(p_patch) loop
    if not (v_key = any (v_rule_keys) or v_key = any (v_other_keys)) then
      perform bingo.fail('invalid_input', format('Unknown setting: %s', v_key));
    end if;
    if v_key = any (v_rule_keys) and v_game.phase <> 'lobby' then
      perform bingo.fail('wrong_phase', 'Game rules are locked once goal writing starts.');
    end if;
  end loop;

  v_new := jsonb_populate_record(v_game, p_patch);
  if v_new.name is null or char_length(trim(v_new.name)) not between 1 and 80 then
    perform bingo.fail('invalid_input', 'Name must be 1 to 80 characters.');
  end if;
  if v_new.season_ends_at is null then
    perform bingo.fail('invalid_input', 'The season needs an end date.');
  end if;
  perform bingo.validate_rules(v_new);

  update bingo.games set
    name = trim(v_new.name),
    writing_deadline = v_new.writing_deadline,
    review_deadline = v_new.review_deadline,
    season_ends_at = v_new.season_ends_at,
    free_square = v_new.free_square,
    free_square_random = v_new.free_square_random,
    friend_goal = v_new.friend_goal,
    win_condition = v_new.win_condition,
    win_target = v_new.win_target,
    require_confirmation = v_new.require_confirmation,
    challenge_threshold = v_new.challenge_threshold,
    friend_goal_hidden = v_new.friend_goal_hidden
  where id = p_game_id
  returning * into v_new;
  return v_new;
end $$;

create function bingo.regenerate_invite_code(p_game_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := bingo.require_user();
  v_game bingo.games := bingo.load_game(p_game_id, true);
  v_code text := bingo.new_invite_code();
begin
  perform bingo.require_host(v_game, v_uid);
  update bingo.games set invite_code = v_code where id = p_game_id;
  return v_code;
end $$;

-- Public invite preview: works signed out.
create function bingo.preview_game(p_code text)
returns table (
  game_id uuid,
  name text,
  season_year int,
  phase bingo.game_phase,
  host_name text,
  player_count int,
  players jsonb,
  joinable boolean,
  is_member boolean
)
language sql stable security definer set search_path = '' as $$
  select
    g.id, g.name, g.season_year, g.phase,
    h.display_name,
    (select count(*)::int from bingo.game_players gp where gp.game_id = g.id),
    coalesce((
      select jsonb_agg(jsonb_build_object('display_name', p.display_name, 'avatar_path', p.avatar_path)
                       order by gp.joined_at)
      from bingo.game_players gp join bingo.profiles p on p.id = gp.user_id
      where gp.game_id = g.id
    ), '[]'),
    g.phase in ('lobby', 'writing'),
    exists (select 1 from bingo.game_players gp where gp.game_id = g.id and gp.user_id = auth.uid())
  from bingo.games g
  join bingo.profiles h on h.id = g.host_id
  where g.invite_code = upper(trim(p_code))
$$;

create function bingo.join_game(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := bingo.require_user();
  v_game bingo.games;
  v_limits record;
  v_count int;
begin
  perform bingo.ensure_profile(v_uid);
  select * into v_game from bingo.games where invite_code = upper(trim(p_code)) for update;
  if not found then
    perform bingo.fail('not_found', 'That invite link is not valid. Ask the host for a new one.');
  end if;
  if exists (select 1 from bingo.game_players where game_id = v_game.id and user_id = v_uid) then
    return v_game.id;
  end if;
  if v_game.phase not in ('lobby', 'writing') then
    perform bingo.fail('wrong_phase', 'This game has started.');
  end if;
  select * into v_limits from bingo.host_limits(v_game.host_id, v_game.season_year);
  select count(*) into v_count from bingo.game_players where game_id = v_game.id;
  if v_limits.max_players_per_game is not null and v_count >= v_limits.max_players_per_game then
    perform bingo.fail('limit_reached', 'This game is full.');
  end if;
  insert into bingo.game_players (game_id, user_id, role) values (v_game.id, v_uid, 'player');
  perform bingo.log_event(v_game.id, 'player_joined', '{}');
  return v_game.id;
end $$;

create function bingo.leave_game(p_game_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := bingo.require_user();
  v_game bingo.games := bingo.load_game(p_game_id, true);
begin
  perform bingo.require_member(p_game_id, v_uid);
  if v_game.host_id = v_uid then
    perform bingo.fail('not_allowed', 'The host cannot leave their own game.');
  end if;
  if v_game.phase not in ('lobby', 'writing') then
    perform bingo.fail('wrong_phase', 'You can only leave before friend goals start.');
  end if;
  delete from bingo.game_players where game_id = p_game_id and user_id = v_uid;
end $$;

-- ---------------------------------------------------------------------------
-- Writing goals
-- ---------------------------------------------------------------------------

-- Replaces the caller's own goals with p_goals, in order.
-- p_goals: [{ "id": uuid?, "title": text, "details": text? }, ...]
-- Ids are client-generated so autosave keeps stable keys.
create function bingo.save_goals(p_game_id uuid, p_goals jsonb) returns setof bingo.goals
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := bingo.require_user();
  v_game bingo.games := bingo.load_game(p_game_id);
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

create function bingo.submit_goals(p_game_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := bingo.require_user();
  v_game bingo.games := bingo.load_game(p_game_id);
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

-- ---------------------------------------------------------------------------
-- Phases (later phases are added in later migrations)
-- ---------------------------------------------------------------------------

-- Pads each unfinished player's own goals with placeholders.
create function bingo.fill_placeholder_goals(p_game bingo.games) returns void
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
      set title = format('Goal %s (placeholder)', position + 1)
    where game_id = p_game.id and owner_id = v_player.user_id and kind = 'own' and title = '';
    select count(*) into v_have
    from bingo.goals where game_id = p_game.id and owner_id = v_player.user_id and kind = 'own';
    insert into bingo.goals (game_id, owner_id, author_id, kind, title, status, position)
    select p_game.id, v_player.user_id, v_player.user_id, 'own',
           format('Goal %s (placeholder)', n + 1), 'draft', n
    from generate_series(v_have, v_max - 1) as n;
  end loop;
end $$;

create function bingo.advance_phase(p_game_id uuid, p_force boolean default false)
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
    else
      perform bingo.fail('not_allowed', 'This step is not available yet.');
  end case;

  update bingo.games set phase = v_next where id = p_game_id;
  perform bingo.log_event(p_game_id, 'phase_changed',
    jsonb_build_object('from', v_game.phase, 'to', v_next, 'forced', p_force and v_pending > 0));
  return v_next;
end $$;

-- ---------------------------------------------------------------------------
-- Function access: the single list of what clients may call.
-- Redefine this in any migration that adds client-callable functions.
-- ---------------------------------------------------------------------------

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
    bingo.advance_phase(uuid, boolean)
  to authenticated;

  grant execute on function bingo.preview_game(text) to anon, authenticated;
end $$;

select bingo.grant_api();
