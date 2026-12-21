-- Goals Bingo: schema, enums, tables, read rules (RLS) and grants.
-- Everything lives in schema `bingo` so the app can share a Supabase project.
-- Clients read through RLS; writes go through security definer RPCs
-- (later migrations), except reactions, comments and notification_prefs.

create schema if not exists bingo;

grant usage on schema bingo to anon, authenticated, service_role;

-- Supabase's project-wide default privileges grant EXECUTE on new functions
-- to anon and authenticated, and schema-level defaults cannot take that away.
-- So function access is reset explicitly by bingo.grant_api(), which every
-- migration that adds functions redefines and calls at the end.
alter default privileges in schema bingo revoke all on tables from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type bingo.game_phase as enum ('lobby', 'writing', 'friend_goals', 'review', 'active', 'finished');
create type bingo.goal_kind as enum ('own', 'friend');
-- `replaced` is an addition to the spec: the old row of a goal that was swapped
-- out after being flagged (see DECISIONS.md).
create type bingo.goal_status as enum ('draft', 'submitted', 'needs_replacement', 'replaced', 'final');
create type bingo.win_condition as enum ('line', 'any_n');
create type bingo.completion_status as enum ('pending', 'confirmed', 'rejected');
create type bingo.entitlement_plan as enum ('free', 'host_pass');
create type bingo.entitlement_source as enum ('grant', 'stripe');
create type bingo.player_role as enum ('host', 'player');
create type bingo.activity_type as enum (
  'player_joined', 'goals_submitted', 'phase_changed', 'goal_flagged', 'goal_replaced',
  'board_revealed', 'goal_completed', 'completion_confirmed', 'completion_rejected',
  'bingo', 'near_bingo', 'comment_added'
);

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

create function bingo.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table bingo.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 50),
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table bingo.plan_limits (
  plan bingo.entitlement_plan primary key,
  max_games_hosted_per_season int check (max_games_hosted_per_season > 0), -- null = unlimited
  max_players_per_game int check (max_players_per_game > 1),               -- null = unlimited
  social_features boolean not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table bingo.entitlements (
  user_id uuid not null references bingo.profiles (id) on delete cascade,
  season_year int not null,
  plan bingo.entitlement_plan not null,
  source bingo.entitlement_source not null,
  external_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, season_year)
);

create table bingo.games (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  season_year int not null check (season_year between 2026 and 2100),
  host_id uuid not null references bingo.profiles (id),
  phase bingo.game_phase not null default 'lobby',
  invite_code text not null unique check (invite_code ~ '^[A-Z0-9]{8}$'),
  -- Rules: locked once phase leaves `lobby` (trigger below).
  grid_size int not null default 5 check (grid_size between 3 and 5),
  free_square boolean not null default true,
  free_square_random boolean not null default false,
  friend_goal boolean not null default true,
  win_condition bingo.win_condition not null default 'line',
  win_target int not null default 5,
  require_confirmation boolean not null default false,
  challenge_threshold int check (challenge_threshold >= 1), -- null = majority of other players
  friend_goal_hidden boolean not null default true,
  -- Schedule
  writing_deadline timestamptz,
  review_deadline timestamptz,
  season_ends_at timestamptz not null,
  friend_voting_opened_at timestamptz,
  revealed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (win_target between 1 and grid_size * grid_size),
  -- Need at least one own goal per player.
  check (grid_size * grid_size - friend_goal::int - free_square::int >= 1)
);
create index games_host_season_idx on bingo.games (host_id, season_year);

create table bingo.game_players (
  game_id uuid not null references bingo.games (id) on delete cascade,
  user_id uuid not null references bingo.profiles (id) on delete cascade,
  role bingo.player_role not null default 'player',
  goals_submitted_at timestamptz,
  reveal_seen_at timestamptz,
  joined_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (game_id, user_id)
);
create index game_players_user_idx on bingo.game_players (user_id);

create table bingo.goals (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null,
  owner_id uuid not null,
  author_id uuid not null references bingo.profiles (id),
  kind bingo.goal_kind not null,
  title text not null check (char_length(title) <= 200),
  details text check (char_length(details) <= 1000),
  status bingo.goal_status not null default 'draft',
  position int not null default 0,
  replaced_goal_id uuid references bingo.goals (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (game_id, owner_id) references bingo.game_players (game_id, user_id) on delete cascade
);
create index goals_game_owner_idx on bingo.goals (game_id, owner_id, position);
create unique index goals_one_friend_goal_idx on bingo.goals (game_id, owner_id) where kind = 'friend';

create table bingo.friend_goal_proposals (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references bingo.games (id) on delete cascade,
  target_id uuid not null,
  proposer_id uuid not null,
  title text not null check (char_length(title) between 1 and 200),
  details text check (char_length(details) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (game_id, target_id, proposer_id),
  unique (id, game_id, target_id),
  check (target_id <> proposer_id),
  foreign key (game_id, target_id) references bingo.game_players (game_id, user_id) on delete cascade,
  foreign key (game_id, proposer_id) references bingo.game_players (game_id, user_id) on delete cascade
);

create table bingo.friend_goal_votes (
  game_id uuid not null,
  target_id uuid not null,
  voter_id uuid not null,
  proposal_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (game_id, target_id, voter_id),
  check (voter_id <> target_id),
  -- The proposal must be for the same game and target as the vote.
  foreign key (proposal_id, game_id, target_id)
    references bingo.friend_goal_proposals (id, game_id, target_id) on delete cascade,
  foreign key (game_id, voter_id) references bingo.game_players (game_id, user_id) on delete cascade
);

create table bingo.goal_flags (
  goal_id uuid not null references bingo.goals (id) on delete cascade,
  flagger_id uuid not null references bingo.profiles (id) on delete cascade,
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  primary key (goal_id, flagger_id)
);

create table bingo.board_cells (
  game_id uuid not null,
  player_id uuid not null,
  "row" int not null check ("row" >= 0),
  col int not null check (col >= 0),
  goal_id uuid unique references bingo.goals (id),
  is_free boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (game_id, player_id, "row", col),
  check (is_free = (goal_id is null)),
  foreign key (game_id, player_id) references bingo.game_players (game_id, user_id) on delete cascade
);

-- `game_id` is an addition to the spec so RLS and Realtime can filter by game.
create table bingo.completions (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references bingo.games (id) on delete cascade,
  goal_id uuid not null references bingo.goals (id) on delete cascade,
  player_id uuid not null references bingo.profiles (id) on delete cascade,
  note text check (char_length(note) <= 1000),
  photo_path text,
  status bingo.completion_status not null,
  completed_at timestamptz not null default now(),
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index completions_one_live_idx on bingo.completions (goal_id) where status <> 'rejected';
create index completions_game_idx on bingo.completions (game_id, player_id);

create table bingo.completion_confirmations (
  completion_id uuid not null references bingo.completions (id) on delete cascade,
  user_id uuid not null references bingo.profiles (id) on delete cascade,
  approve boolean not null,
  created_at timestamptz not null default now(),
  primary key (completion_id, user_id)
);

create table bingo.reactions (
  completion_id uuid not null references bingo.completions (id) on delete cascade,
  user_id uuid not null references bingo.profiles (id) on delete cascade,
  emoji text not null check (emoji in ('🎉', '🔥', '👏', '😂', '😮', '❤️')),
  created_at timestamptz not null default now(),
  primary key (completion_id, user_id, emoji)
);

create table bingo.comments (
  id uuid primary key default gen_random_uuid(),
  completion_id uuid not null references bingo.completions (id) on delete cascade,
  user_id uuid not null references bingo.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index comments_completion_idx on bingo.comments (completion_id, created_at);

create table bingo.bingos (
  game_id uuid not null,
  player_id uuid not null,
  achieved_at timestamptz not null,
  cells int[] not null,
  rank int not null,
  created_at timestamptz not null default now(),
  primary key (game_id, player_id),
  foreign key (game_id, player_id) references bingo.game_players (game_id, user_id) on delete cascade
);

create table bingo.activity_events (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references bingo.games (id) on delete cascade,
  actor_id uuid references bingo.profiles (id) on delete set null,
  type bingo.activity_type not null,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index activity_events_game_idx on bingo.activity_events (game_id, created_at desc);

create table bingo.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references bingo.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create table bingo.notification_prefs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references bingo.profiles (id) on delete cascade,
  game_id uuid references bingo.games (id) on delete cascade, -- null = all games
  phase_changed boolean not null default true,
  deadline_reminder boolean not null default true,
  goal_flagged boolean not null default true,
  friend_completed boolean not null default true,
  confirmation_needed boolean not null default true,
  near_bingo boolean not null default true,
  bingo boolean not null default true,
  comment_on_mine boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (user_id, game_id)
);

-- updated_at triggers
do $$
declare t text;
begin
  foreach t in array array['profiles', 'plan_limits', 'entitlements', 'games', 'goals',
    'friend_goal_proposals', 'friend_goal_votes', 'completions', 'notification_prefs']
  loop
    execute format('create trigger touch_updated_at before update on bingo.%I
      for each row execute function bingo.touch_updated_at()', t);
  end loop;
end $$;

-- Rules are locked once the game leaves the lobby.
create function bingo.lock_game_rules() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.phase <> 'lobby' and (
    new.grid_size, new.free_square, new.free_square_random, new.friend_goal, new.win_condition,
    new.win_target, new.require_confirmation, new.challenge_threshold, new.friend_goal_hidden,
    new.season_year
  ) is distinct from (
    old.grid_size, old.free_square, old.free_square_random, old.friend_goal, old.win_condition,
    old.win_target, old.require_confirmation, old.challenge_threshold, old.friend_goal_hidden,
    old.season_year
  ) then
    raise exception using errcode = 'P0001', message = 'wrong_phase',
      detail = 'Game rules are locked once goal writing starts.';
  end if;
  return new;
end $$;

create trigger lock_game_rules before update on bingo.games
  for each row execute function bingo.lock_game_rules();

-- ---------------------------------------------------------------------------
-- RLS helpers (security definer so policies don't recurse through RLS)
-- ---------------------------------------------------------------------------

create function bingo.is_member(p_game_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from bingo.game_players
    where game_id = p_game_id and user_id = (select auth.uid())
  )
$$;

create function bingo.game_phase(p_game_id uuid) returns bingo.game_phase
language sql stable security definer set search_path = '' as $$
  select phase from bingo.games where id = p_game_id
$$;

create function bingo.shares_game_with(p_user_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from bingo.game_players me
    join bingo.game_players other using (game_id)
    where me.user_id = (select auth.uid()) and other.user_id = p_user_id
  )
$$;

-- Whether a player may see their own friend goal yet.
create function bingo.friend_goal_visible_to_owner(p_game_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not friend_goal_hidden or revealed_at is not null
  from bingo.games where id = p_game_id
$$;

create function bingo.completion_game(p_completion_id uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select game_id from bingo.completions where id = p_completion_id
$$;

-- Member of the game and the game is in play (active or finished).
create function bingo.can_see_play(p_game_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select bingo.is_member(p_game_id) and bingo.game_phase(p_game_id) >= 'active'
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table bingo.profiles enable row level security;
alter table bingo.plan_limits enable row level security;
alter table bingo.entitlements enable row level security;
alter table bingo.games enable row level security;
alter table bingo.game_players enable row level security;
alter table bingo.goals enable row level security;
alter table bingo.friend_goal_proposals enable row level security;
alter table bingo.friend_goal_votes enable row level security;
alter table bingo.goal_flags enable row level security;
alter table bingo.board_cells enable row level security;
alter table bingo.completions enable row level security;
alter table bingo.completion_confirmations enable row level security;
alter table bingo.reactions enable row level security;
alter table bingo.comments enable row level security;
alter table bingo.bingos enable row level security;
alter table bingo.activity_events enable row level security;
alter table bingo.push_subscriptions enable row level security;
alter table bingo.notification_prefs enable row level security;

create policy profiles_read on bingo.profiles for select to authenticated
  using (id = (select auth.uid()) or bingo.shares_game_with(id));

create policy plan_limits_read on bingo.plan_limits for select to authenticated
  using (true);

create policy entitlements_read on bingo.entitlements for select to authenticated
  using (user_id = (select auth.uid()));

create policy games_read on bingo.games for select to authenticated
  using (bingo.is_member(id));

create policy game_players_read on bingo.game_players for select to authenticated
  using (bingo.is_member(game_id));

-- Own goals: owner only until review, then all members.
-- Friend goals: other members always; the owner only when visible to them.
create policy goals_read on bingo.goals for select to authenticated
  using (
    bingo.is_member(game_id) and (
      case
        when owner_id = (select auth.uid()) then
          kind = 'own' or bingo.friend_goal_visible_to_owner(game_id)
        else
          kind = 'friend' or bingo.game_phase(game_id) >= 'review'
      end
    )
  );

create policy proposals_read on bingo.friend_goal_proposals for select to authenticated
  using (bingo.is_member(game_id) and target_id <> (select auth.uid()));

create policy votes_read on bingo.friend_goal_votes for select to authenticated
  using (bingo.is_member(game_id) and target_id <> (select auth.uid()));

create policy goal_flags_read on bingo.goal_flags for select to authenticated
  using (exists (
    select 1 from bingo.goals g
    where g.id = goal_id and bingo.is_member(g.game_id) and bingo.game_phase(g.game_id) >= 'review'
  ));

create policy board_cells_read on bingo.board_cells for select to authenticated
  using (bingo.can_see_play(game_id));

create policy completions_read on bingo.completions for select to authenticated
  using (bingo.can_see_play(game_id));

create policy confirmations_read on bingo.completion_confirmations for select to authenticated
  using (bingo.can_see_play(bingo.completion_game(completion_id)));

create policy reactions_read on bingo.reactions for select to authenticated
  using (bingo.can_see_play(bingo.completion_game(completion_id)));

create policy reactions_insert on bingo.reactions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and bingo.game_phase(bingo.completion_game(completion_id)) = 'active'
    and bingo.is_member(bingo.completion_game(completion_id))
  );

create policy reactions_delete on bingo.reactions for delete to authenticated
  using (user_id = (select auth.uid()));

create policy comments_read on bingo.comments for select to authenticated
  using (bingo.can_see_play(bingo.completion_game(completion_id)));

create policy comments_insert on bingo.comments for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and bingo.game_phase(bingo.completion_game(completion_id)) = 'active'
    and bingo.is_member(bingo.completion_game(completion_id))
  );

create policy comments_delete on bingo.comments for delete to authenticated
  using (user_id = (select auth.uid()));

create policy bingos_read on bingo.bingos for select to authenticated
  using (bingo.can_see_play(game_id));

create policy activity_events_read on bingo.activity_events for select to authenticated
  using (bingo.is_member(game_id));

create policy push_subscriptions_read on bingo.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));

create policy notification_prefs_read on bingo.notification_prefs for select to authenticated
  using (user_id = (select auth.uid()));

create policy notification_prefs_insert on bingo.notification_prefs for insert to authenticated
  with check (user_id = (select auth.uid()) and (game_id is null or bingo.is_member(game_id)));

create policy notification_prefs_update on bingo.notification_prefs for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (game_id is null or bingo.is_member(game_id)));

create policy notification_prefs_delete on bingo.notification_prefs for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Grants: read everything through RLS; write only the three client tables.
-- ---------------------------------------------------------------------------

revoke all on all tables in schema bingo from anon, authenticated;
grant select on all tables in schema bingo to authenticated;
grant insert, delete on bingo.reactions, bingo.comments to authenticated;
grant insert, update, delete on bingo.notification_prefs to authenticated;
grant all on all tables in schema bingo to service_role;
