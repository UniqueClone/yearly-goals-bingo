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
| February | Milestone 6: check-ins | Playing, with regular check-ins |

Hosted Supabase, Resend (auth email) and Vercel env vars are in place as of
21 Dec 2026, and friend goals is built and its migrations are live. Review is built
and its migration is live too, so the critical path is now reveal and board by 31 Dec. If dates slip, the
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
- [x] Friend goals migrations pushed to the hosted project (22 Dec)
- [x] Review screen and hub controls
- [x] Players can replace their own placeholder goals during review (marked by `goals.is_placeholder`); friends write a missing friend goal
- [x] Review: `flag_goal`, `unflag_goal`, `replace_goal`, threshold (majority or fixed)
- [x] `advance_phase` checks that nothing needs replacing before leaving review; the host can force past it
- [x] pgTAP for each read rule and phase guard, written alongside each RPC
- [x] Review migration pushed to the hosted project (22 Dec)

## Milestone 3 — Reveal and board (31 Dec)

- [x] Finish review → active: `advance_phase` runs the exit check, then calls `reveal_boards()`; the hub's Reveal button works, with forcing
- [x] `reveal_boards()`: shuffle with `gen_random_bytes`, free square per settings, idempotent
- [x] Autosave fix and reveal migrations pushed to the hosted project (22 Dec)
- [x] Reveal animation (plays once per player, with a replay), my board, others' boards
- [x] Layout and line tests for 3x3, 4x4 and 5x5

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

## Milestone 6 — Check-ins (February)

Regular prompts that keep the group posting between completed goals. Each
round, everyone is asked to upload a photo or video, with an optional note.
Games can turn check-ins off.
Not in the original spec. Builds on the photo upload and feed (Milestone 4)
and push and `pg_cron` (Milestone 5). Timing, frequency
and the penalty for missing one are settled in `DECISIONS.md`.

- [ ] Host setting: off, weekly, fortnightly (default) or monthly. When off: no new rounds, emails, penalty or 20% rule, and no check-in prompts. Must be changeable during play, because the 2027 game will have left the lobby (where rules lock) before this ships
- [ ] Switching off and on: keep all rounds, entries, media and missed counts, and restore penalties and the 20% rule when back on; rounds skipped while off never count. pgTAP for off → on giving the same standings
- [ ] Feed post whenever the host changes the check-in setting (new activity event type), saying who changed it and from what to what
- [ ] Tables for check-in rounds and each player's entry (photo or video, required; optional note and linked goals), with RLS and pgTAP
- [ ] Add a time zone to `games` (there isn't one yet); `pg_cron` opens each round at a fixed day and time and closes it 48 hours later, stopping at season end
- [ ] Check-in screen: upload a photo or video (the phone's own picker offers camera or library), preview, replace, optional note, "which goals did you work on?"
- [ ] Video: length and file size caps, upload progress and retry, playback in the feed; check the caps against the hosted Supabase plan's storage and upload limits
- [ ] Private bucket for check-in media with signed URLs, reusing the proof photo resize for photos
- [ ] Email everyone when a round opens, with a link to the check-in screen: Edge Function calling Resend (so far only used for auth email), sent once per player per round
- [ ] Push reminder before a round closes, only to players who haven't checked in; notification preferences to mute the email and the push
- [ ] Leaderboard: take 0.5 off the goals-completed score per missed round once it closes, in `leaderboard()` and `lib/game/ranking.ts`, with tests; show the missed count so the score makes sense
- [ ] Winning: players who miss 20% or more of the season's rounds rank below everyone eligible, in `leaderboard()` and `lib/game/ranking.ts`, with tests (including exactly 20%, and a frequency change mid-season)
- [ ] Show each player how many more check-ins they can miss, and mark who can no longer win on the leaderboard
- [ ] Update the rules text on the hub (`lib/game/summary.ts` says the first to bingo wins) and treat the first bingo as a provisional win until season end, since later misses can still rule that player out
- [ ] Check-ins in the feed with reactions and comments; who has and hasn't checked in on the hub
- [ ] Test photo and video uploads on real phones, including the installed iOS app
