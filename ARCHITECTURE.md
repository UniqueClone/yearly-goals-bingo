# Architecture

How Goals Bingo is put together: what runs where, how data and permissions
flow, and where to add things. Scope and rules come from the app spec; the
plan is in [PLAN.md](PLAN.md) and choices the spec left open are in
[DECISIONS.md](DECISIONS.md).

## The shape of it

Goals Bingo is a Next.js app on Vercel in front of a Supabase project. The
important idea: **the database is the game engine.** Every rule, phase
guard and random choice lives in Postgres functions. The Next.js app renders
screens and calls those functions; it never decides whether a move is
allowed.

```mermaid
flowchart LR
    subgraph Phone["Phone (installed PWA or browser)"]
        UI["React screens<br/>(client components)"]
        SW["sw.js<br/>offline shell"]
    end

    subgraph Vercel["Next.js on Vercel"]
        Proxy["proxy.ts<br/>refresh session cookie,<br/>redirect signed-out users"]
        RSC["Server Components<br/>(reads)"]
        Confirm["/auth/confirm<br/>email link"]
    end

    subgraph Supabase["Supabase project (shared)"]
        Auth["Auth<br/>email code / link"]
        API["Data API (PostgREST)"]
        subgraph PG["Postgres · schema bingo"]
            RLS["Tables + RLS<br/>(read rules)"]
            RPC["security definer RPCs<br/>(all writes, all rules)"]
        end
        RT["Realtime"]
    end

    UI -- "navigate" --> Proxy --> RSC
    RSC -- "select (as user)" --> API
    UI -- "rpc() writes" --> API
    API --> RLS
    API --> RPC
    RPC -- "activity_events insert" --> RT
    RT -- "postgres_changes" --> UI
    UI -- "sign in" --> Auth
    Confirm --> Auth
```

| Layer | What it does | Where |
| --- | --- | --- |
| Screens | Render, collect input, call RPCs | `app/`, `components/` |
| Session | Cookie-based Supabase session, refreshed on every request | `proxy.ts`, `lib/supabase/` |
| Reads | Server Components query tables as the signed-in user; RLS filters rows | `lib/data.ts` |
| Writes | Client components call RPCs with the browser client | `rpc("…")` in client components |
| Rules | Phase checks, limits, validation, randomness, events | `supabase/migrations/*.sql` |
| Pure logic | Layout, lines, distance to bingo, ranking (mirrored in SQL) | `lib/game/` |

## Repository layout

```
app/                        Next.js App Router
  (auth)/sign-in/           Email → 6-digit code sign-in
  (game)/g/[gameId]/        Game hub; goals/ = Write goals,
                            friends/ = suggest and vote, settings/ = host settings
  join/[code]/              Invite landing page (works signed out)
  new/                      Create game
  settings/                 Name, sign out
  auth/confirm/             Email-link landing (token_hash → session)
  auth/sign-out/            POST to sign out
  offline/                  Static page the service worker falls back to
  manifest.ts               Web app manifest
components/
  ui/                       Design-system components (only these build screens)
  game/                     Game-specific pieces (invite, advance, live refresh)
  bingo-card.tsx            The board: any grid size, ARIA grid, arrow keys
lib/
  game/                     Pure game logic + Vitest tests + shared fixtures
  supabase/                 server / client / proxy clients, generated types
  data.ts                   Server-side reads (requireProfile, myGames, getGame)
  errors.ts                 RPC error code → friendly message
supabase/
  migrations/               The schema and every RPC, in order
  tests/database/           pgTAP tests (read rules, phase guards)
  seed.sql                  Six players, one game per phase (local only)
  templates/                Sign-in email (code + link)
  config.jsonc              Local stack config (exposes schema `bingo`)
scripts/
  smoke.mjs                 End-to-end check through the real stack
  screens.mjs               Phone-width screenshots, light and dark
public/sw.js                Service worker (offline shell; push in Milestone 5)
proxy.ts                    Next.js 16 "proxy" (formerly middleware)
```

## Data model

All tables live in Postgres schema `bingo`, not `public`, so other apps can
share the Supabase project. `bingo.profiles` is keyed by `auth.users.id`.

```mermaid
erDiagram
    profiles ||--o{ game_players : "plays in"
    games ||--o{ game_players : has
    games ||--o{ goals : contains
    game_players ||--o{ goals : owns
    game_players ||--o{ friend_goal_proposals : "proposes / is target"
    friend_goal_proposals ||--o{ friend_goal_votes : receives
    goals ||--o{ goal_flags : "flagged as too easy"
    game_players ||--o{ board_cells : "card of"
    goals ||--o| board_cells : "placed on"
    goals ||--o{ completions : "marked done"
    completions ||--o{ reactions : ""
    completions ||--o{ comments : ""
    completions ||--o{ completion_confirmations : ""
    game_players ||--o| bingos : "first bingo"
    games ||--o{ activity_events : "feed, realtime, push"
    profiles ||--o{ entitlements : "Host Pass per season"
```

- **Many games per person.** Nothing assumes one game or group per user;
  membership is `game_players (game_id, user_id)`. A pgTAP test covers one
  user in two games.
- **Rules are data.** Grid size, free square, friend goal, win condition and
  thresholds are columns on `games`, chosen at creation and locked by a
  trigger once the game leaves the lobby.
- **Own-goal count is derived:** grid² − friend goal − free square (23 by
  default), in `bingo.own_goal_count()` and `ownGoalCount()`.
- **Activity is append-only.** Every meaningful action inserts one
  `activity_events` row. That row drives the live feed, live screen
  refreshes and (Milestone 5) push notifications.

### Game phases

`advance_phase()` is the only thing that changes `games.phase`, and only the
host can call it. It checks the exit criteria for the current phase, or with
`force` fills in what's missing (placeholder goals).

```mermaid
stateDiagram-v2
    [*] --> lobby
    lobby --> writing: host, ≥ 2 players
    writing --> friend_goals: everyone submitted (or forced)
    writing --> review: friend goal off
    friend_goals --> review: votes resolved
    review --> active: no goals need replacing → reveal_boards()
    active --> finished: season_ends_at
    finished --> [*]
```

Built so far: everything up to active. `friend_goals` has up
to three steps: suggesting, voting (`games.friend_voting_opened_at`) and, if
there are ties, picking (`games.friend_voting_closed_at`). Leaving review
checks that no goal needs replacing, then `reveal_boards()` deals every board
(the same algorithm as `layoutCard()`), marks the goals `final` and sets
`games.revealed_at`, all in one transaction. active → finished comes with
Milestone 5.

In review, `flag_goal()` counts flags against `flags_to_replace()` and moves the
goal between `submitted` and `needs_replacement`. `replace_goal()` keeps a flagged
goal as `replaced` and inserts its successor; placeholders (`is_placeholder`) are
filled in place.

## Security model

Three layers, all in the database:

1. **Function access: `bingo.grant_api()`.** Supabase grants EXECUTE on
   every new function to `anon` and `authenticated`. `grant_api()` revokes
   everything in `bingo` and grants back only the client API (plus the
   helpers RLS needs). It is the single list of what clients may call;
   **any migration that adds an RPC must redefine it and call
   `select bingo.grant_api();` at the end.**
2. **Reads: RLS.** Clients can `select` from tables, filtered by policies:
   members see their games; own goals are private until review; the target
   never sees friend-goal proposals for themselves; board and play data
   appear from `active`. Policies use small `security definer` helpers
   (`is_member`, `game_phase`, ...) to avoid recursive RLS.
3. **Writes: RPCs.** Direct `insert`/`update`/`delete` are revoked on every
   table except `reactions`, `comments` and `notification_prefs`, which RLS
   limits to the caller's own rows. Every other write is a
   `security definer` function that checks the caller (`require_user`),
   membership, host role and phase, then acts.

RPC errors use SQLSTATE `P0001` with a code as the message (`wrong_phase`,
`not_member`, `not_host`, `limit_reached`, `not_allowed`, `not_found`,
`invalid_input`, `not_signed_in`) and friendly text in `detail`.
`friendlyError()` in `lib/errors.ts` turns that into UI copy.

**Limits and the Host Pass.** `bingo.host_limits(user_id, season_year)` is
the only place plan limits are resolved, from `plan_limits` plus the host's
`entitlements` row. `create_game`, `join_game` and `validate_rules` call it.
In v1 both plans are unlimited and everyone is granted a 2027 Host Pass, so
charging later means adding checkout and changing `plan_limits` rows.

## Auth flow

Sign-in is passwordless. The user enters their email and gets a message with
a **6-digit code** and a **link**:

- **Code (main path):** typed into the app, `verifyOtp({ email, token })`
  in the browser. It stays in the same browser, which matters for the
  installed iOS app (links open in Safari instead).
- **Link (fallback):** `/auth/confirm?next=…&token_hash=…` verifies on the
  server. It uses the token hash, not PKCE, so it works in any browser.

`proxy.ts` refreshes the session cookie on every request and sends
signed-out users to `/sign-in?next=<path>`. Public paths: `/sign-in`,
`/auth/*`, `/join/*`, `/offline`. After sign-in, `bingo.me()` creates the
profile if missing (users who signed up through another app in the shared
project never fired our auth trigger).

Invite flow: `/join/CODE` → "Sign in to join" → sign-in with
`next=/join/CODE?auto=1` → the join page auto-joins → game hub.

## Randomness and the TypeScript mirror

All randomness that matters (board layout, friend-goal ties the host forces past, invite
codes) runs in Postgres with `gen_random_bytes` via `bingo.random_int()`,
which uses rejection sampling, so there is no modulo bias. `lib/game/`
holds the same algorithms in TypeScript for previews and tests:

- `layoutCard`: free square (centre, or random), then a Fisher–Yates shuffle
- `winningLines`, `squaresToBingo`, `bingoCells`, `nearestLine`
- `rankPlayers`: earliest bingo, then fewest squares away, then most completed

`lib/game/fixtures/bingo-cases.json` is shared: Vitest runs it now, and the
SQL `check_bingo` will be tested against the same cases in Milestone 4.

## Front end

- **Next.js 16 App Router**, TypeScript strict, Cache Components **off**
  (almost every screen is per-user). Middleware is called `proxy.ts` in this
  version. Route types come from `next typegen` (run by `pnpm typecheck`).
- **Reads** happen in Server Components through `lib/data.ts`, wrapped in
  React `cache()` so a page and its metadata share one query.
- **Writes** happen in client components through the browser Supabase
  client. Autosave on Write goals debounces 700 ms, saves the whole list in
  one RPC, keeps client-generated UUIDs stable, and queues edits made
  during a save.
- **Live updates:** `LiveRefresh` subscribes to `activity_events` for the
  game through Realtime (after `setAuth()`, or RLS treats it as signed out) and calls `router.refresh()`; it also refreshes when
  the app comes back to the foreground.
- **Design system:** tokens are CSS variables in `app/globals.css` (colour,
  type scale, radii, motion; light and dark, plus a `data-theme` override),
  mapped into Tailwind 4 with `@theme inline`. Screens use only the
  components in `components/ui` and classes like `bg-surface`,
  `text-ink-muted` or `rounded-lg`, never raw colours. Tap targets are at
  least 44 px; motion respects `prefers-reduced-motion`.
- **Boards:** `/g/[id]/board` shows the reveal until `reveal_seen_at` is set, then
  everyone's boards in a scroll-snap carousel. `buildBoard()` in `lib/game`
  works out square states on the server. Animations are CSS (plus a canvas for
  confetti), with no animation library.
- **PWA:** `app/manifest.ts`, PNG icons in `public/icons/`, and
  `public/sw.js`: network-first pages with an `/offline` fallback, and
  cache-first for hashed `/_next/static` assets. No offline writes.

## Testing

| What | Command | Covers |
| --- | --- | --- |
| Unit | `pnpm test` | `lib/game` logic (3x3, 4x4, 5x5, shuffle uniformity, ranking), error mapping |
| Database | `pnpm db:test` | pgTAP: read rules, phase guards, grants, two games per user |
| End to end | `pnpm smoke` | Real email-code and link sign-in via Mailpit, RPCs over HTTP, rendered pages with a session cookie |
| Visual | `node scripts/screens.mjs [dir]` | 375 px screenshots of main screens, light and dark; warns on horizontal overflow |
| Static | `pnpm typecheck`, `pnpm lint` | Route types + TypeScript strict; ESLint with React Compiler rules |

`pnpm smoke` and `screens.mjs` need the seeded local stack (`pnpm db:reset`)
and the app running on port 3000. A full Playwright game run is planned for
Milestone 5.

## Environments

| | Local | Production |
| --- | --- | --- |
| App | `pnpm dev` / `pnpm build && pnpm start` on :3000 | Vercel (goals-bingo.vercel.app) |
| Supabase | `pnpm db:start` (Docker), Studio :54323, Mailpit :54324 | Shared hosted project, schema `bingo` |
| Env vars | `.env.local` (see `.env.example`) | Vercel project settings |
| Schema changes | `supabase migration new`, `pnpm db:reset` | `pnpm exec supabase db push --remote` (without `--remote` it only targets the local stack); push migrations before deploying code that needs them |
| Email sending | Mailpit (catches everything, :54324) | Resend via custom SMTP in Supabase Auth |
| Email templates | `supabase/templates/` via `config.jsonc` | Paste into the dashboard (Auth → Emails) |

Only two env vars reach the app: `NEXT_PUBLIC_SUPABASE_URL` and
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. No secret key is used by the app;
the service-role key will only live in the Edge Function for push
(Milestone 5).

## Adding things

**A new RPC**

1. `pnpm exec supabase migration new <name>`; write the function in schema
   `bingo` as `security definer set search_path = ''`, fully qualified.
2. Start with `bingo.require_user()`, load the game with
   `bingo.load_game(id, lock)`, then check `require_member`/`require_host`
   and the phase. Fail with `bingo.fail('<code>', '<friendly text>')`.
3. Insert an `activity_events` row with `bingo.log_event()` if players
   should see it in the feed.
4. Redefine `bingo.grant_api()` with the new function added, and end the
   migration with `select bingo.grant_api();`.
5. Add pgTAP tests for the phase guard and permissions, then run
   `pnpm db:reset && pnpm db:test && pnpm db:types`.

**A new screen:** a Server Component page under `app/` that calls
`requireProfile()` and `lib/data.ts`, with client components for
interaction; build it only from `components/ui`.

## Not built yet

Completions, confirmations, leaderboard and feed
(Milestone 4), and push notifications, the iOS install guide, Google sign-in
and the Playwright game run (Milestone 5). The tables for all of these
already exist.
