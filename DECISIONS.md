# Decisions

Choices made where the spec was ambiguous or silent, plus items still open.
Newest first within each section.

## Open (not yet decided)

- **Launch domain.** The hosted auth config uses `goalsbingo.fun`; the "App name
  and domain" decision below still says goals-bingo.vercel.app. Confirm which.
- **Google sign-in.** Not set up yet; magic link only for now. The auth code
  keeps a provider list so Google can be switched on without UI rework.

## Decided

| Date | Topic | Decision |
| --- | --- | --- |
| 2026-12-21 | What counts as a check-in | An uploaded photo or video, taken now or picked from the phone's library. A note is optional and doesn't count on its own. |
| 2026-12-22 | Turning check-ins off | The host can turn them off for a game and back on later. While off there are no new rounds or emails, and the 0.5 penalty and 20% rule are paused. Nothing is deleted: past check-ins stay in the feed, and penalties apply again when check-ins are turned back on. Rounds skipped while off, and any round still open when they're turned off, don't count as missed or towards the season total. Every change to the setting is posted in the feed. |
| 2026-12-21 | Check-ins needed to win | A player who misses 20% or more of the season's check-in rounds can't win. Counted against all rounds scheduled for the season, not just those so far, so one early miss doesn't rule anyone out. They keep playing and can still get bingo, but rank below every eligible player. The win is provisional until season end, because later misses can still rule out whoever got bingo first. If nobody is eligible, there is no winner. |
| 2026-12-21 | Check-in timing | Each round opens at a fixed day and time and stays open for 48 hours. Everyone in the game gets an email when it opens, sent through Resend. |
| 2026-12-21 | Check-in frequency | One setting per game, chosen by the host, defaulting to fortnightly. |
| 2026-12-21 | Missed check-ins | Each missed round takes 0.5 off the player's goals-completed score on the leaderboard (`completed - 0.5 * missed`, which can go below zero). Bingo time and squares to bingo still rank first, so the penalty only separates players level on both; the 20% rule above is what stops someone winning without checking in. |
| 2026-12-22 | Watching the reveal | Each player turns over their own squares, one at a time or all at once, with the friends' goal last. It counts as seen (`game_players.reveal_seen_at`) once every square is up, so leaving halfway plays it again. |
| 2026-12-22 | Goal status at the reveal | Every goal on a board becomes `final`, including flagged ones and placeholders the host forced past. `is_placeholder` still marks goals nobody wrote. |
| 2026-12-22 | Flagging friend goals | Not allowed: the group already chose them, and the owner may not be able to see them. |
| 2026-12-22 | Missing friend goals | Anyone except the player it's for can write one during review; the first one written is used. The activity event has no actor, so the author isn't given away. |
| 2026-12-22 | Placeholders | Marked by `goals.is_placeholder`, because real goals from players who never submitted are also `draft`. They count as needing replacement and can't be flagged. |
| 2026-12-22 | Flag threshold | A majority of the other players (3 of 5), or the fixed number capped at the number of other players so it can always be reached. |
| 2026-12-22 | Taking back a flag | Allowed. If the count drops below the threshold before the goal is replaced, the goal stays. |
| 2026-12-22 | Who flagged a goal | Shown to everyone on the review screen, with any note. |
| 2026-12-22 | Forcing past review | Flagged goals and placeholders stay on the card as they are. |
| 2026-12-22 | Friend goal ties | The player the goal is for picks between the tied suggestions, before review opens (`games.friend_voting_closed_at`). It's the one time they see suggestions for themselves, even with secret friend goals. If the host forces past it, the tie is settled at random. Replaces the random tie-break. |
| 2026-12-22 | Vote counts | Shown live on the voting screen, except votes about yourself. |
| 2026-12-21 | Voting for your own suggestion | Allowed; with two or three players a vote would often be impossible otherwise. The voting screen doesn't say who suggested what. |
| 2026-12-21 | When a vote is needed | Only for friends with two or more suggestions; a lone suggestion wins outright. |
| 2026-12-21 | Moving on from friend goals | Opening voting needs a suggestion for everyone; review needs every vote in. The host can force both. Players with no suggestion get "Friend goal (placeholder)". |
| 2026-12-21 | Friend goal progress | `friend_goal_progress()` returns counts per player, because the host can't read suggestions about themselves. |
| 2026-12-21 | Hosted setup | Hosted Supabase project set up, Resend linked to it as auth SMTP, Vercel env vars set. Resend isn't used by the app itself yet. |
| 2026-12-21 | Reveal date | Boards reveal on 1 Jan 2027. Schedule in `PLAN.md` works back from this. |
| 2026-12-21 | Branch | Old PDF site is retired; work happens directly on `main`. |
| 2026-12-21 | App name and domain | "Goals Bingo" at goals-bingo.vercel.app for v1. |
| 2026-12-21 | Package manager | pnpm. `pnpm-lock.yaml` is committed: it stores integrity hashes only, no registry URLs, so installs through the local Aikido proxy produce a lockfile that works on Vercel. |
| 2026-12-21 | Friend goal voting | One `friend_goals` phase with two steps. `games.friend_voting_opened_at` (host sets it) switches from proposing to voting. |
| 2026-12-21 | Undo after bingo | `undo_completion` re-runs `check_bingo`; if the bingo no longer holds the `bingos` row is removed and remaining ranks are recomputed. |
| 2026-12-21 | Near-bingo push | New activity event type `near_bingo`, emitted by `check_bingo` the first time a player is one square away. |
| 2026-12-21 | Distance in any-N mode | Squares to bingo = `win_target` − completed squares (free square included). |
| 2026-12-21 | Locking rules | Rule columns on `games` are guarded by a trigger once `phase <> 'lobby'`, not only inside RPCs. |
| 2026-12-21 | Timed jobs | `pg_cron` runs deadline reminders and the move to `finished` at `season_ends_at`. |
| 2026-12-21 | Push batching | A `push_log` table records the last "friend completed" push per game and user, to enforce one per 2 hours. |
| 2026-12-21 | Replaced goals | Added `replaced` to `goal_status`. `replace_goal` inserts a new row pointing at the old one via `replaced_goal_id`; the old row becomes `replaced` and keeps its history. |
| 2026-12-21 | `completions.game_id` | Added (not in spec) so RLS and Realtime can filter completions by game. |
| 2026-12-21 | Function grants | Supabase grants EXECUTE on new functions to `anon`/`authenticated` project-wide. `bingo.grant_api()` revokes everything in `bingo` and grants only the listed client API; each migration that adds RPCs redefines and calls it. |
| 2026-12-21 | Existing users in the shared project | The `auth.users` trigger only fires for new sign-ups, so RPCs also call `bingo.ensure_profile()`, and the client calls `bingo.me()` after sign-in. |
| 2026-12-21 | 2027 Host Pass grant | `ensure_profile` grants `host_pass` for 2027 (`external_ref = 'launch-2027'`). Remove before 2028 sales. |
| 2026-12-21 | Free square on even grids | 4x4 has no centre; "centre" means the lower-right of the middle four (row 2, col 2). |
| 2026-12-21 | Force-advance | The host can force-advance at any time, not only past a deadline; unfinished players get placeholder goals titled "Goal N (placeholder)". |
| 2026-12-21 | Minimum players | Leaving the lobby needs at least 2 players. |
| 2026-12-21 | Leaving a game | Only in `lobby` or `writing`, and never the host. |
| 2026-12-21 | Errors | RPCs raise SQLSTATE `P0001` with the error code as the message and friendly text in `detail`. Added codes: `not_found`, `invalid_input`, `not_signed_in`. |
| 2026-12-21 | Cache Components | Turned off. Almost every screen is per-user, and with Cache Components each cookie read needs its own `<Suspense>` boundary. |
| 2026-12-21 | Local Supabase stack | Standard stack, not the CLI's experimental one; revisit after launch. |
| 2026-12-21 | Sign-in | Email code first, link second. Links open in Safari on iOS, not in the installed app or the chat's in-app browser, so the 6-digit code keeps sign-in in the browser that asked. Links use `token_hash`, not PKCE, so they work across browsers. |
| 2026-12-21 | Service worker | Hand-written `public/sw.js` (offline page + cached static assets) instead of Serwist: the spec only asks for an offline shell, it avoids a build plugin, and push handlers go in the same file in Milestone 5. |
| 2026-12-21 | Reordering goals | Up/down buttons rather than drag and drop: accessible, and reliable on phones. |
| 2026-12-21 | Writes from the client | Interactive screens call RPCs directly with the browser client (RLS and RPC checks still apply); no server actions so far. |
| 2026-12-21 | Auth email | Resend as custom SMTP for the hosted project (Supabase's built-in sender allows about 2 emails an hour). Needs a domain verified in Resend; `vercel.app` addresses can't be verified. Local development keeps using Mailpit. |
| 2026-12-21 | Counted goals ("do X N times") | Out of scope for v1, as the spec says. A nullable `target_count` on `goals` can add it later. |
