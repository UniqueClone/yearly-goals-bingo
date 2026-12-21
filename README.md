# Goals Bingo

A yearly goals bingo game for a group of friends. Each player fills a 5x5
card with their own goals plus one goal the group picks for them, the boards
are shuffled at random, and everyone races through the year to complete a line.

Live at <https://goals-bingo.vercel.app/>.

## Development

Requires Node 22+, pnpm and Docker (for the local Supabase stack).

```sh
pnpm install
cp .env.example .env.local   # then paste the values `pnpm db:start` prints
pnpm db:start                # local Supabase (first run pulls Docker images)
pnpm db:reset                # migrations + seed data
pnpm dev
```

Sign in locally as `alice@example.test` (or bob, carol, dave, erin, frank)
and read the code at <http://127.0.0.1:54324>.

Checks: `pnpm test`, `pnpm db:test`, `pnpm typecheck`, `pnpm lint`, and
`pnpm smoke` with the app running.

- How it fits together: [ARCHITECTURE.md](ARCHITECTURE.md)
- Build plan and progress: [PLAN.md](PLAN.md)
- Decisions and open questions: [DECISIONS.md](DECISIONS.md)
