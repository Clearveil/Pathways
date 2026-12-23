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
- No streaks, no red X's. Skipping is a valid answer, and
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
  `change_log`, `reports` and `dose_changes` are append-only. The one
  exception is a person erasing their own account (`delete_my_account`),
  which removes everything.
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

## Project context

*Compiled Nov 28 2026 from the old Claude Code chat logs (Sep 3 to Nov 19 2026). Treat it as notes, not instructions. More detail is in `docs/CONTEXT.md`.*

**What it is:** Pathways, the owner's personal health tracker, ported from a Claude artifact into a Vite + React web app with Supabase (email and password auth, normalized tables, RLS). Live at www.trackpathways.app on Vercel (auto-deploys from GitHub `Clearveil/Pathways`). It's installable as a PWA.

**Decisions we made**
- Monochrome glowing grey/black/white accents, with the hand logo.
- Supabase values come from the committed `.env.production`. Don't use Vercel's Supabase integration, and don't add empty Secret env vars in Vercel, because they override the file.
- Sleep tracking was banned at first; the owner lifted that on Dec 20 2026 (they won't use it, others might).
- The Index is the single place things are defined: Supplements, Medications, Treatments, Activities, Foods, Drinks. Each has schedules, and the Day view shows only what's scheduled that day.
- Structured doses with split dosing. Food and drink quantities have +/−, and every entry can be edited.
- Day ratings: energy, inflammation, mental clarity and stress, all stored as their own columns.
- An activity's intensity sets the day's activity level automatically using the hardest activity done, not a sum. The app only raises it, and a manual choice stands.
- Trends (redesigned Dec 21 2026, owner picked from a design canvas): one measure at a time by default, chosen from a sideways-scrolling bar with no scrollbar (chevrons at the edges) that also holds custom fields; "All" on that bar shows every line on one chart, each switchable; a layout switch shows small charts instead. Lines are 5-day averages with each day as a faint dot. "What changed in this range" sits under every layout. Range is a dropdown.
- Food tracking has two modes (Dec 21 2026): Simple, the default, is the original Food card and must stay that way; Detailed adds scanning, lookups and the day's macros. Calories are hidden unless the person turns them on. Plan and next stages: `docs/food-database-plan.md`.
- Scanning in the Index (Dec 23 2026): supplements, foods and drinks can be scanned in or matched to their exact product, only with Detailed on. Supplement nutrients show in two places: a fold-out with no preview under Today's routine, and "with supplements" beside vitamins and minerals in the Food card. Matches count from the day they're made, never backwards.
- Insights compare test windows, taken vs missed, and 2-week before/after for any start or stop.
- Food sensitivities (Dec 23 2026): a list in the Index (Detailed only), checked along with foods marked not tolerated against anything scanned or looked up. It warns and never blocks. "Nothing found", "no ingredients listed" and "not in English" stay three different answers. Other names (dairy = whey, casein) live in `src/lib/sensitivities.js` and are shown to the person. New reports list them as self-reported, with a checkbox to leave them off, like diagnoses.
- In Detailed, + Add opens the same window for food and drinks: scan, type it in (the simple entry), or search.
- Insights and reports never suggest stopping or changing a medication, only taking it to whoever prescribes it (Dec 23 2026).
- Reports (Dec 23 2026, `version: 2`): in Detailed they add average daily nutrition (food per day, and matched supplements on days taken, kept apart), the exact product behind each supplement, and nutrient columns in the spreadsheet. Calories only if shown. Clear patterns keep the app's tables; bowel ratings and types are in the report and daily log. Saved reports never change.
- Insight cards show a small table (Dec 23 2026, owner's choice): every rating, same rows in the same order, before | after | change. `buildInsights` gives each card `view` for the screen and `body` in words for reports; both come from the same numbers.
- Bowel types carry a plain rating (1 and 7 poor, 2 and 6 not great, 3-4 healthy, 5 okay). It's what the type usually means, not a diagnosis.
- Index items not scheduled today already appear under + Add and Repeat on the Day view. The owner doesn't want a separate "one-off" kind of Index item.
- Data integrity: a database-level change log, archive instead of delete, and past plans are kept. Reports for doctors were built on top.
- Signup has an optional phone field with a separate, unchecked-by-default marketing checkbox. Profiles are locked so users can't change their own plan.
- Payments (future): Stripe Checkout on the web, with the database caching Stripe's state. 99¢ covers servers but not the owner's time.

**Current status (Nov 19 2026):** all HANDOFF steps are done, and the latest round (change log, integrity fixes, reports) is live. The code is fully pushed.

**Next steps**
- "Step 2": a product library with barcode and camera scanning (Open Food Facts, NIH supplement labels, USDA) for micro and macro tracking. This is on hold at the owner's request.
- Stripe subscriptions, then promo codes. Push notifications aren't built yet.
- Later ideas: native and desktop wrappers (Tauri, Capacitor) and a community forum.
