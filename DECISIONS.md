# Decisions

Choices made where the spec was ambiguous or silent, plus items still open.
Newest first within each section.

## Open (not yet decided)

- **Supabase project.** Which existing shared project hosts the `bingo` schema
  is undecided. Until then all development runs against the local Supabase
  stack (`supabase start`, Docker). Blocks the first deploy to friends, so it
  must be settled before goal writing opens (target 23 Dec 2026).
- **Google sign-in.** Not set up yet; magic link only for now. The auth code
  keeps a provider list so Google can be switched on without UI rework.

## Decided

| Date | Topic | Decision |
| --- | --- | --- |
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
| 2026-12-21 | Counted goals ("do X N times") | Out of scope for v1, as the spec says. A nullable `target_count` on `goals` can add it later. |
