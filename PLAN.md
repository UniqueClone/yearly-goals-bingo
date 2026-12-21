# Build plan

Source of truth for scope: the Goals Bingo app spec (20 Dec 2026).
Ambiguities and open items: `DECISIONS.md`.

## Schedule to a 1 January reveal

Phases are sequential and advanced by the host, so each one only has to ship
before the group enters it. The group plays the setup phases while later
phases are still being built.

| Ship by | What ships | Group is doing |
| --- | --- | --- |
| 23 Dec | Milestone 1 + Write goals screen, deployed with a real Supabase project | Joining via invite link |
| 24 Dec | (writing phase opens) | Writing 23 goals, 24–27 Dec |
| 27 Dec | Friend goals: propose and vote | Friend goals, 27–29 Dec |
| 29 Dec | Review: flag and replace | Review, 29–31 Dec |
| 31 Dec | Reveal, board, mark done, leaderboard | Reveal on 1 Jan |
| January | Rest of Milestone 4, then Milestone 5 | Playing |

Critical path: choosing the Supabase project by 23 Dec. If dates slip, the
host can force-advance, and each setup phase can shrink to one or two days.

Cut first if short on time: polish on the reveal animation, the confirmation
flow (off by default anyway), Playwright, and the iOS install guide.

## Step 0 — Clean start ✅

- [x] Retire the Vite/PDF app; work on `main`
- [x] Next.js 16 (App Router, TypeScript strict, Tailwind 4) scaffold
- [x] pnpm with a committed lockfile (see `DECISIONS.md`)
- [x] `DECISIONS.md`, `PLAN.md`

## Milestone 1 — Foundation (by 23 Dec)

- [ ] Supabase CLI as a dev dependency; `supabase init`; local stack running
- [ ] Migrations: `bingo` schema, enums, all tables, RLS on, direct writes revoked
- [ ] `profiles` trigger on `auth.users`; `plan_limits`, `host_limits()`, 2027 `host_pass` grants
- [ ] `lib/game/` pure logic + Vitest: goal count, layout, lines, distance, ranking
- [ ] Design tokens (light/dark) and `components/ui` set, `BingoCard`
- [ ] Magic-link auth via `@supabase/ssr`, `?next=` return to `/join/[code]`
- [ ] `create_game`, `join_game`, `leave_game`, `preview_game`; Home, Create, Join, Lobby hub
- [ ] PWA manifest + Serwist service worker (check Turbopack support first)
- [ ] pgTAP harness; test: one user in two games
- [ ] Seed script: six players, one game per phase
- [ ] Generated types committed (`supabase gen types --schema bingo`)
- [ ] Write goals: `save_goals`, `submit_goals`, autosave, reorder, counter, submitted count on hub
- [ ] `advance_phase` (lobby → writing → friend_goals at minimum)

## Milestone 2 — Setup phases (27 and 29 Dec)

- [ ] Friend goals: propose, open voting, vote, `resolve_friend_goals` with random tie-break
- [ ] RLS: target never sees proposals for themselves
- [ ] Review: `flag_goal`, `unflag_goal`, `replace_goal`, threshold (majority or fixed)
- [ ] Remaining `advance_phase` exit criteria and force-advance with placeholder goals
- [ ] pgTAP for each read rule and phase guard, written alongside each RPC

## Milestone 3 — Reveal and board (31 Dec)

- [ ] `reveal_boards()`: shuffle with `gen_random_bytes`, free square per settings, idempotent
- [ ] Reveal animation (plays once per player), my board, others' boards
- [ ] Layout and line tests for 3x3, 4x4 and 5x5

## Milestone 4 — Play (minimum by 31 Dec, rest in January)

- [ ] By 31 Dec: `complete_goal`, `undo_completion`, `check_bingo`, `leaderboard()`, Leaderboard screen
- [ ] Proof photos: private `bingo-proofs` bucket, client resize, signed URLs
- [ ] Shared fixtures run by both Vitest and pgTAP
- [ ] Confirmation flow
- [ ] Feed with reactions and comments, live via Realtime

## Milestone 5 — Notifications and polish (January)

- [ ] VAPID keys, subscription UI, `send-push` Edge Function, `push_log` batching
- [ ] `pg_cron`: 24-hour deadline reminders, auto-finish at season end
- [ ] Notification preferences per game and globally
- [ ] iOS install guide, empty states, friendly errors for every RPC error code
- [ ] Google sign-in
- [ ] Playwright run through a full game (admin-generated magic links)
