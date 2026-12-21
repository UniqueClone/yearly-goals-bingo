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

Hosted Supabase, Resend (auth email) and Vercel env vars are in place as of
21 Dec 2026, so the critical path is now deploying friend goals by 27 Dec, then review by 29 Dec. If dates slip, the
host can force-advance, and each setup phase can shrink to one or two days.

Cut first if short on time: polish on the reveal animation, the confirmation
flow (off by default anyway), Playwright, and the iOS install guide.

## Step 0 — Clean start ✅

- [x] Retire the Vite/PDF app; work on `main`
- [x] Next.js 16 (App Router, TypeScript strict, Tailwind 4) scaffold
- [x] pnpm with a committed lockfile (see `DECISIONS.md`)
- [x] `DECISIONS.md`, `PLAN.md`

## Milestone 1 — Foundation (by 23 Dec)

- [x] Supabase CLI as a dev dependency; `supabase init`; local stack running
- [x] Migrations: `bingo` schema, enums, all tables, RLS on, direct writes revoked
- [x] `profiles` trigger on `auth.users`; `plan_limits`, `host_limits()`, 2027 `host_pass` grants
- [x] `lib/game/` pure logic + Vitest: goal count, layout, lines, distance, ranking
- [x] Design tokens (light/dark) and `components/ui` set, `BingoCard`
- [x] Sign-in by emailed code or link via `@supabase/ssr`, `?next=` return to `/join/[code]`
- [x] `create_game`, `update_game`, `join_game`, `leave_game`, `preview_game`; Home, Create, Join, hub
- [x] PWA manifest, icons, offline-shell service worker (hand-written, see DECISIONS.md)
- [x] pgTAP harness; test: one user in two games
- [x] Seed: six players, one game per phase built so far
- [x] Generated types committed (`pnpm db:types`)
- [x] Write goals: `save_goals`, `submit_goals`, autosave, reorder, counter, submitted count on hub
- [x] `advance_phase` (lobby → writing → friend_goals/review), force with placeholders
- [x] End-to-end smoke test (`pnpm smoke`) and phone screenshots (`node scripts/screens.mjs`)
- [x] Name prompt for new users after sign-up (`/welcome`)
- [x] Hosted Supabase project set up
- [x] Resend linked to Supabase as custom SMTP for auth email (not used anywhere else yet)
- [x] Vercel env vars set
- [ ] First production deploy checked end to end (sign up, join, write goals)
- [x] Host can edit rules in the lobby, and the name and deadlines until play starts
- [x] Goal details field in the Write goals screen

## Milestone 2 — Setup phases (27 and 29 Dec)

- [x] Friend goals: propose, open voting, vote, live vote counts, and the player picks if there's a tie
- [x] RLS: target never sees proposals for themselves
- [ ] Friend goals migrations (both) pushed to the hosted project (before the app is deployed)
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
