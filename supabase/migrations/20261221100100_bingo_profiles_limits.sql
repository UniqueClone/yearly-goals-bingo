-- Profiles, entitlements, plan limits and shared RPC helpers.

-- ---------------------------------------------------------------------------
-- Errors: every RPC raises one of these codes as the message, with a
-- human-readable detail. The UI maps codes to friendly copy.
--   wrong_phase, not_member, not_host, limit_reached, not_allowed,
--   not_found, invalid_input, not_signed_in
-- ---------------------------------------------------------------------------

create function bingo.fail(p_code text, p_detail text default null) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'P0001', message = p_code, detail = coalesce(p_detail, p_code);
end $$;

create function bingo.require_user() returns uuid
language plpgsql stable set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then
    perform bingo.fail('not_signed_in', 'Sign in to continue.');
  end if;
  return v_uid;
end $$;

-- Uniform random integer in [0, n) from gen_random_bytes (rejection sampling).
create function bingo.random_int(p_n int) returns int
language plpgsql volatile set search_path = '' as $$
declare
  v_limit bigint;
  v_x bigint;
begin
  if p_n < 1 then
    raise exception 'random_int: n must be >= 1';
  end if;
  v_limit := (4294967296 / p_n) * p_n; -- largest multiple of n below 2^32
  loop
    v_x := ('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint;
    if v_x < v_limit then
      return (v_x % p_n)::int;
    end if;
  end loop;
end $$;

create function bingo.log_event(
  p_game_id uuid, p_type bingo.activity_type, p_payload jsonb default '{}', p_actor_id uuid default auth.uid()
) returns void
language sql set search_path = '' as $$
  insert into bingo.activity_events (game_id, actor_id, type, payload)
  values (p_game_id, p_actor_id, p_type, coalesce(p_payload, '{}'));
$$;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------

-- Free Host Pass for the 2027 season (v1 promo; remove before 2028 sales).
create function bingo.grant_launch_pass(p_user_id uuid) returns void
language sql set search_path = '' as $$
  insert into bingo.entitlements (user_id, season_year, plan, source, external_ref)
  values (p_user_id, 2027, 'host_pass', 'grant', 'launch-2027')
  on conflict do nothing;
$$;

-- Create the bingo profile for an auth user. Used by the auth trigger for new
-- sign-ups, and by RPCs for users who already existed in the shared project.
create function bingo.ensure_profile(p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
begin
  if exists (select 1 from bingo.profiles where id = p_user_id) then
    return;
  end if;
  select left(coalesce(
           nullif(trim(raw_user_meta_data ->> 'display_name'), ''),
           nullif(trim(raw_user_meta_data ->> 'full_name'), ''),
           nullif(trim(raw_user_meta_data ->> 'name'), ''),
           nullif(split_part(email, '@', 1), ''),
           'Player'), 50)
    into v_name
    from auth.users where id = p_user_id;
  if not found then
    perform bingo.fail('not_found', 'User not found.');
  end if;
  insert into bingo.profiles (id, display_name) values (p_user_id, v_name)
  on conflict (id) do nothing;
  perform bingo.grant_launch_pass(p_user_id);
end $$;

create function bingo.on_auth_user_created() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform bingo.ensure_profile(new.id);
  return new;
end $$;

create trigger bingo_on_auth_user_created
  after insert on auth.users
  for each row execute function bingo.on_auth_user_created();

-- Client entry point: make sure the caller has a profile, return it.
create function bingo.me() returns bingo.profiles
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := bingo.require_user();
  v_profile bingo.profiles;
begin
  perform bingo.ensure_profile(v_uid);
  select * into v_profile from bingo.profiles where id = v_uid;
  return v_profile;
end $$;

create function bingo.update_profile(p_display_name text) returns bingo.profiles
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := bingo.require_user();
  v_name text := trim(p_display_name);
  v_profile bingo.profiles;
begin
  if v_name is null or char_length(v_name) not between 1 and 50 then
    perform bingo.fail('invalid_input', 'Name must be 1 to 50 characters.');
  end if;
  perform bingo.ensure_profile(v_uid);
  update bingo.profiles set display_name = v_name where id = v_uid returning * into v_profile;
  return v_profile;
end $$;

-- ---------------------------------------------------------------------------
-- Limits: the only place plan limits are resolved.
-- ---------------------------------------------------------------------------

-- v1: both plans unlimited with social features on. Proposed 2028 free tier:
-- 1 hosted game, 4 players, social features off.
insert into bingo.plan_limits (plan, max_games_hosted_per_season, max_players_per_game, social_features)
values ('free', null, null, true), ('host_pass', null, null, true);

create function bingo.host_limits(p_user_id uuid, p_season_year int)
returns table (
  plan bingo.entitlement_plan,
  max_games_hosted_per_season int,
  max_players_per_game int,
  social_features boolean
)
language sql stable security definer set search_path = '' as $$
  select l.plan, l.max_games_hosted_per_season, l.max_players_per_game, l.social_features
  from bingo.plan_limits l
  where l.plan = coalesce(
    (select e.plan from bingo.entitlements e where e.user_id = p_user_id and e.season_year = p_season_year),
    'free'
  )
$$;

-- Client-facing: the caller's own limits (for display only).
create function bingo.my_limits(p_season_year int)
returns table (
  plan bingo.entitlement_plan,
  max_games_hosted_per_season int,
  max_players_per_game int,
  social_features boolean
)
language sql stable security definer set search_path = '' as $$
  select * from bingo.host_limits(auth.uid(), p_season_year)
$$;
