# Pathways

A personal chronic-illness health tracker that runs one experiment at a time.
It's a Vite + React web app (installable to a home screen), with Supabase for
sign-in and the database. It's live at https://www.trackpathways.app and
deploys to Vercel automatically on every push to `main`.

**Read `docs/CONTEXT.md` first.** It holds the full history, the
architecture, the account IDs, the setup steps for a new machine, and the
ideas not yet started. `HANDOFF.md` is the original brief.

## Rules that never bend

- One open test window at a time, across interventions and foods. Both the UI
  and the database enforce it.
- No sleep tracking. No streaks, no red X's. Skipping is a valid answer, and
  blank days are left out of insights.
- Insights stay honest: say "not enough data" or "no clear difference", and
  never inflate a weak signal.
- No notifications or reminders without asking the owner first.
- Export of everything (JSON) must keep working and stay reachable from the
  main screen.
- Every query filters by user_id, with row-level security (RLS) as the safety
  net. All storage goes through `src/lib/store.js`, mirrored by
  `store.local.js` for browser-only mode.
- Never delete history. Removing an Index item archives it, and
  `change_log` and `reports` are append-only.
- Monochrome design with a glow. Keep the meaning colours: testing is yellow,
  tolerated is green, not tolerated is red.

## Working with the owner

They're a novice developer with limited energy. Explain what and why in plain
words, take small verifiable steps, check changes in the browser preview
(`pathways-local` on port 5174 needs no account) before calling them done,
and confirm before anything irreversible.

## Commands

- `npm run dev` runs against real Supabase.
- `npm run dev:local` runs browser-only with a fake account.
- `npm run build` must pass before you commit.
