# Pathways: full project context

This file is the memory of the project, so work can continue on a fresh
machine or in a new Claude session without losing anything. It was written on
2026-11-19, right after commit `4d107ca` ("Change log, data-integrity pass, and
Reports"), before a Windows reinstall. `HANDOFF.md` is the original brief, and
`CLAUDE.md` is the short version that Claude Code loads automatically.

---

## 1. What Pathways is

A personal health tracker for someone with a chronic illness. It runs **one
experiment at a time**: start or stop one supplement, medication, treatment,
activity, food, or drink, then see honestly whether energy, inflammation,
mental clarity, stress, or flares changed. The owner built it for themself
first. Other people may use it later as a paid product (99¢/person was
discussed), first as a web app, then possibly as an app-store app.

- Live: https://www.trackpathways.app (the bare domain redirects to www).
  `pathways.vercel.app` is someone else's site, not this app.
- Repo: https://github.com/Clearveil/Pathways (private). It auto-deploys to
  Vercel on every push to `main`.
- The original single-file artifact is kept in `health-tracker.jsx` for reference.

## 2. Rules that never bend

1. **One open test window at a time**, across interventions and foods. The UI
   enforces it, and so does the database (trigger plus partial unique
   indexes). If a feature conflicts with this rule, the feature is wrong.
2. ~~No sleep tracking.~~ Lifted by the owner on Dec 20 2026: they won't use
   it themselves, but other people might, so it's allowed as an option.
3. **Skipping is a valid answer, not a failure.** No red X's, no streaks.
   Skipped shows grey. Blank days are left out of insights. They don't count
   as misses.
4. **Insights stay honest.** Say "not enough data" or "no clear difference".
   Never inflate a weak signal.
5. **No notifications or reminders without asking first.**
6. **Export always works.** It's a JSON of everything (including the change
   log and reports) and must stay reachable from the main screen.
7. **Every query filters by user_id**, and row-level security (RLS) is the
   safety net.
8. **Working style:** the owner is a novice with limited energy. Explain what
   and why in plain words, take small verifiable steps, verify in the browser
   before saying something is done, and ask before anything big or irreversible.
9. **Design:** mostly monochrome with a soft glow. Keep the meaning colours:
   testing = yellow, tolerated = green, not tolerated = red. The logo is the
   hand silhouette (`public/logo.png`, inverted in dark mode).

## 3. Tech stack and layout

- Vite 6, React 18, recharts 2, papaparse. vite-plugin-pwa makes it
  installable to a home screen (Workbox service worker, autoUpdate).
  `scripts/make-icons.mjs` (pngjs) builds the icons in `public/`.
- Supabase handles auth (email and password) and the Postgres database.
- Storage boundary: everything goes through `src/lib/store.js` (Supabase).
  `src/lib/store.local.js` is a browser-only twin used by `npm run dev:local`,
  so the app can be previewed without an account. The app works with one data
  object, `{entries, foods, interventions, meals, workouts, measures, changes}`. The
  store compares each row's fingerprint and only saves rows that changed.
  `migrate()` in `utils.js` upgrades old data shapes forward.

| File | What it does |
|---|---|
| `src/App.jsx` | Sign-in gate, tabs (Day / Week / Month / Index / Trends), Reports view, share and Account menus, sync on open and on tap, offline save recovery, export and import |
| `src/components/Day.jsx` | Daily log: scales, flare, Food, Drinks, Activity, and Today's routine. Saves as you go |
| `src/components/Library.jsx` | "Index" tab: Supplements, Medications, Treatments, Activities, Foods, Drinks. Remove archives an item and never deletes it |
| `src/components/Week.jsx`, `Month.jsx` | Overviews; meal and workout plan import and remove (removing keeps past days) |
| `src/components/Trends.jsx` | Measure bar (All + each measure, no scrollbar, edge chevrons), one-measure chart with 5-day average and daily dots, All-lines chart with toggles, small-charts layout, range dropdown, test bands and change marks, "What changed in this range", grouped insights. Design canvas: https://claude.ai/artifact/SbngYNawkmksaZ1k7eZtBt |
| `src/components/Reports.jsx` + `src/lib/report.js` | Doctor report: build, save (immutable), print or PDF, CSV |
| `src/lib/pdf.js` | Report PDF made on the device (iPhone home-screen apps can't print); phones get the share sheet. jsPDF and html2canvas load only when used |
| `src/lib/insights.js` | Honest insight engine. Groups: Macro, Micro, No clear difference, Still collecting, Notes |
| `src/lib/utils.js` | Dates, `migrate`, schedules, `testWindows`, `testStart`, `changesOf` |
| `src/lib/dose.js` | Dose parsing, units, splitting into portions |
| `src/components/Symptoms.jsx`, `Bowel.jsx` + `src/lib/symptoms.js` | Symptom list (Index), Day checklist with "did anything set it off?" links (that day and the day before, kept as the person's guesses), bowel movements on the Bristol chart |
| `src/lib/offline.js` | Offline: a copy of the log, profile and saved reports per account in localStorage, refreshed after every sync, removed on sign-out. If Supabase can't refresh an expired sign-in for lack of signal, the saved sign-in says whose copy to show. Until the database answers in a session, saves stay on the phone (unsynced.js) and merge in, newest change winning; removing a day and creating a report wait for a connection |
| `src/lib/shuffle.js` | The test every strict insight has to beat (rewritten Dec 21 2026). Shuffles stretches of ratings against the same food and routine 1,200 times; a pattern counts only if it beats the most striking thing luck produced. Slow drifts are taken out first. The formula it replaced made false claims for 22-25% of simulated people with long flares (39% in a harder run); this one stayed at 0.5-5% in every case tried, including foods eaten in phases, and finds more real effects |
| `src/lib/delayed.js` | Foods and drinks the same day and the next day, everything 2-7 days later, what comes before symptoms, and whether a weekday differs from the rest of the week. The 5% false-alarm chance is split in advance: routine 2%, foods and drinks 1.5%, symptoms 1%, days of the week 0.5%. Foods and drinks have no cards of their own any more, only a card for a real pattern and one summary note. Days with nothing logged don't count as days without a food |
| `src/lib/nutrients.js` | Nutrition in Insights: a person's own higher and lower days for each nutrient against ratings and symptoms, the same day and the next. Shares the food 1.5% |
| `src/components/Diagnoses.jsx` | Optional diagnoses on the profile; each report asks whether to include them |
| `src/components/Measures.jsx` + `src/lib/measures.js` | "Things you track": up to 10 ratings of a person's own, with names, direction, limits and line styles |
| `src/lib/merge.js` | Newest-wins merge for backups and recovered saves |
| `src/lib/phone.js` | Phone normalising and the marketing-consent text |
| `src/styles.js` | All CSS, including dark theme and print |
| `supabase-schema.sql` | Reference copy of the full schema and all migrations |

## 4. Accounts, keys, deploy

- **Supabase** project ref `zuivkqjyierbcaqhmuhd`, URL
  `https://zuivkqjyierbcaqhmuhd.supabase.co`. The publishable key is public by
  design and is already in `.env.production`.
- **Migrations applied, in order:**
  1. pathways_initial_schema
  2. lock_down_handle_new_user
  3. structured_doses
  4. mental_clarity
  5. routine_drinks_stress
  6. drinks_index_and_routine_extras
  7. activity_intensity
  8. profile_phone_and_consent
  9. change_log_archive_reports
  10. dose_changes_with_reasons
  11. delete_my_account
  12. phone_in_one_place
  13. own_measures
  14. symptoms_bowel_diagnoses
  15. delete_unused_symptoms
  16. and 17. the food products and calorie setting (see `supabase-schema.sql`)
  18. supplement_products (written and tested Dec 23 2026; **check it has been
      applied before putting the scanning update live**)
- **Insights timing:** starts, stops and dose changes are judged on weeks 2-3
  after vs the two weeks before; the first week is shown as settling. Report
  findings use the report's dates plus a two-week lead-in, read as of its end
  date, with a short all-time summary at the end.
- **Symptoms and bowel:** the list lives in `symptoms` (archive only, 40 max).
  Each day keeps its own copy in `entries.symptoms` (name, list id or null
  for a one-off, links), plus `entries.bowel` and `entries.bowel_none`. An
  unticked symptom on a rated day counts as not had. No automatic times:
  the owner pointed out food logged at night would get a wrong time; only
  bowel movements have a time, prefilled when logging today, editable.
- **Tables:** profiles, entries, foods, interventions, meal_plan, workout_plan,
  change_log (written by triggers, read-only to the browser), and reports
  (read and insert only).
  - Primary keys are `(user_id, id)`.
  - Of the profiles columns, the browser can only update phone and consent.
    `plan` is locked so it can't be changed from the browser.
- **Vercel** project `prj_UW9UxFStYPUgSZd2tIUjGi4QFzTA`, team
  `team_XKUvN7HruPL15HEopqdRYYvf` (slug `clear-veil-marketing-inc`).
  `.env.production` is committed on purpose, because empty "Secret" dashboard
  variables once overrode it and blanked the site.
  - Check a deploy: fetch the live page, find `/assets/index-*.js`, and grep
    it for a string from the change.
  - The Vercel connector's token couldn't see the team scope (403), so
    deployments were checked by fetching the site instead.
- **Still to do by the owner:** turn on Supabase leaked password protection
  (Authentication → Sign In / Providers → Email). Supabase Auth Site URL is
  set to https://www.trackpathways.app.

### Safe point: `before-food-database` (2026-12-21)

A git tag on the last version before the food and supplement database. The
app was live and working, with migrations 1 to 15 applied.

To go back:

1. **Live site first:** in Vercel, Deployments, find the one for commit
   `ecaa6b5` (same app as the tag) and choose Instant Rollback. After a
   rollback Vercel stops putting new pushes live by itself, so finish
   step 2, then promote the new deployment.
2. **Code:** `git revert --no-edit before-food-database..main`, build, push.
   This undoes the work with new commits, so the attempt is still there to
   learn from. Don't reset or force-push `main`.
3. **Database:** a code rollback doesn't touch it. Leave new tables and
   columns where they are; the old app ignores them.

Rules for the food work, so that stays true:

- Build on the `food-database` branch. `main` stays as it is until the
  owner says to go live.
- Database changes only add things. Never rename, drop or repurpose
  anything the tagged version reads or writes.
- Before the first live database change, the owner exports a backup (the
  free Supabase plan makes none).

## 5. Setting up a fresh machine

1. Install **Git** and **Node.js LTS** (the regular installer is fine now).
   Earlier, Node was a portable zip in `C:\Users\<you>\AppData\Local\Programs\nodejs`.
2. Clone:
   ```bash
   git clone https://github.com/Clearveil/Pathways.git
   ```
3. Create `.env.local` (it's not in git) by copying `.env.production`. Same two
   values: `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
4. Install packages, then build:
   ```bash
   npm install
   ```
   ```bash
   npm run build
   ```
5. `.claude/launch.json` has a hard-coded Node path
   (`C:/Users/zazch/AppData/Local/Programs/nodejs/node.exe`). If Node is
   installed somewhere else, or the Windows username changes, update that
   path. Keep forward slashes, because backslashes get eaten by the preview
   launcher. With a normal Node install, `"runtimeExecutable": "npm"` and
   `"runtimeArgs": ["run", "dev"]` works too.
   - `pathways-dev` (port 5173) runs against real Supabase.
   - `pathways-local` (port 5174) runs browser-only with a fake account, which
     is used to screenshot and test the UI.
6. Reconnect the Claude connectors: GitHub, Supabase (MCP), and Vercel.
7. Claude's old memory notes for this project are folded into this file, so
   nothing else needs restoring.

**After the compromise, rotate:**
- GitHub password, personal access tokens, and SSH keys. Also check the repo's
  deploy keys and collaborators.
- Supabase account password, access tokens, and the database password.
- Vercel password and tokens.
- Domain registrar login.
- Re-authorise the Claude connectors.

The publishable Supabase key doesn't need rotating, because it's public by
design and protected by RLS.

## 6. Data model rules worth remembering

- **Entries** (one per day, upsert on `user_id,date`):
  - Scales 1–10: energy, inflammation, clarity, stress.
  - Flare and severity; activity level plus `activity_auto`.
  - `taken[]` with `doses{}` (split-dose portions); `activity_status{}`
    (done / skipped / blank, used for treatments and activities).
  - `custom` = their own ratings, `{measure id: 1..10}`. A blank is left out, never 0.
  - Extras (food with qty), drinks, `extra_workouts`, `routine_extras`
    ("just today" items), notes.
- **Interventions** have `type` supplement | medication | treatment | activity.
  - Status unknown / testing / established / discontinued.
  - Start and end; dose_amount, dose_unit, dose_note; doses_per_day.
  - `days` (null = daily); `times`; `intensity` (activities);
    `recommended_by`; `archived_at`.
- **Foods** have `kind` food | drink, `size`, and status unknown / testing /
  tolerated / not tolerated, plus `archived_at`.
- **Measures** (a person's own ratings): name, `higher_better`, `archived_at`.
  - At most 10 in use; the database enforces it. Remove archives, never deletes.
  - Insights compare a rating only if it was filled in on at least 5 days and
    half the days on each side. Their own ratings also have to beat chance
    (`beyondChance`), with a bar that rises with how many they track, because
    with 14 ratings the biggest gap is often luck. Don't loosen this.
- **Activity level for the day:** the hardest activity marked done sets it.
  The auto level follows activities, and a manual choice can only be raised,
  never lowered.
- **The change log is the history.** Starts, stops, dose changes, and
  status, schedule, or archive changes come from `change_log`. A food or
  drink test window runs from its switch to testing until its next status
  change. An Index item's test starts on its latest switch to testing.
- **Saving:**
  - A save that fails is kept in localStorage under that person's account id
    (`health-tracker-v1:unsynced:<user id>`, see `src/lib/unsynced.js`) and
    merged back in when they next open the app. The newest change wins;
    nothing is deleted.
  - Every save names the account it belongs to, and is refused if a
    different account has signed in since.
  - Notes save after typing pauses for 0.8 seconds, and also when the app is
    hidden.

## 7. Conversation history (condensed)

1. **Port and setup (2026-09-03):**
   - Read HANDOFF.md and set up .gitignore and .env.example.
   - Step 1: Vite scaffold.
   - Step 2: Supabase schema and RLS; `store.js` rewritten against Supabase.
   - Step 3: email and password auth with the hand logo; monochrome glow
     design that keeps the meaning colours.
   - Step 4: mobile layout.
   - Step 5: PWA (installable on phone and desktop instead of a downloadable
     .exe; Tauri later if ever).
   - GitHub pushed; Vercel deployed. The site was blank until env vars were
     fixed via `.env.production`. Domain trackpathways.app connected.
2. **UI revisions:**
   - Share icon that groups import and export; Account menu (sign out, view
     plan).
   - CSV import guide with an example picture.
   - Library renamed "Index" with compact expandable rows and editing.
   - Remove-a-day option; Month toolbar fixes.
3. **Money and app stores (discussion only):**
   - Stripe Checkout, webhook, and customer portal; 99¢ is feasible but fees
     eat a lot of it.
   - App stores take a cut on in-app purchases.
   - Desktop path: PWA, then Tauri. Phone path: Capacitor.
4. **Nutrition:**
   - The owner wants micro and macro nutrients, plus database, barcode, and
     label-photo entry in small pop-ups.
   - Step 1 (structured doses with a ± dose stepper) is done.
   - Steps 2–4 are **on hold**.
5. **Mental clarity, then stress:** both added as scales and fed into Trends
   and insights.
6. **Routine rework:**
   - Index sections with schedules (weekdays, times) and split doses.
   - Drinks section in the Index; Day view can add items from the Index or
     "something new".
   - Repeat chips specific to each section.
   - Activities live in the Activity card. Treatments and activities are done
     → skipped → blank ("modified" was removed).
   - Activity intensity in the Index sets the day's level automatically.
   - iOS input auto-zoom ("screen jumps") fixed.
7. **Sign-up and Trends (2026-11-09):**
   - Optional phone and marketing-texts consent at sign-up and in Account.
   - Trends: the owner preferred **one combined chart with toggles** over
     stacked charts, so combined is the default and "Separate" is optional.
   - Measure pills sit under the chart: small, an even grid, ✓ when on.
   - 6M range added. Insights grouped Macro, Micro, and so on.
   - Every start, stop, and dose change is compared and marked on the chart.
8. **Change log, data-integrity pass, Reports (2026-11-09, commit `4d107ca`):**
   - Change log written by triggers; archive instead of delete; plans keep
     their past; autosave; offline recovery; merging between two devices;
     food and drink test analysis.
   - Reports page, opened from the Account menu, the share menu on phones,
     and the desktop link:
     - Range chips 1M–All plus Custom, and an optional title.
     - Sections: summary, measure tiles, chart, what changed, tests, findings,
       routine with how often it was followed, foods and drinks, flare days,
       daily log.
     - Print or Save as PDF, plus CSV.
     - "Your reports" keeps every report exactly as it was made.
9. **2026-11-19:** the computer was compromised, and this file was written
   before the Windows reinstall.

## 8. Ideas not started (each needs the owner's go-ahead)

- **Revisions list (Dec 20 2026), agreed order:**
  1. Quick fixes: smaller "no open test" banner, Repeat remembers all-time
     (most recent first, with search), last dose change shown on Index
     items, automatic sync retry, PDF that works on iPhone.
  2. Logging: a **Symptoms** section of its own on the Day view, checked off
     like supplements (yes/no, no severity), symptoms defined in the Index
     plus one-offs, then a "did anything trigger this?" picker of that day's
     items (kept as the person's suspicion, separate from the statistics).
     Bowel movements (Bristol 1-7). Automatic logged-at times. Named
     one-off workouts compared in insights. Optional diagnoses on the
     profile (for the person's own record and reports only).
  3. Insights: multi-day windows. Effects can take about a week to show and
     to wear off (the owner's example: over-methylation from too much
     methylfolate takes about a week to balance out). Dose change
     before/after. Report findings split into "this period" and "overall",
     limited to the report's dates.
  4. Offline mode (also helps App Store review).
  5. Then: food and supplement database with scanner, graph redesign,
     "liquid glass" buttons (same shapes and fonts), then the intro/setup
     walkthrough with fresh screenshots.
  - Optional sleep quality rating is allowed now; tracker rings need the
    native app (Apple Health has no web access).
- **Decided against:** comparing diagnoses across people (privacy and legal
  weight), and a files/test-results upload section.

- **Push reminders for routine times.** Needs VAPID keys, a
  `push_subscriptions` table, pg_cron plus an Edge Function, and per-item
  opt-in. iPhones need iOS 16.4+ and the app added to the home screen.
- **Nutrition steps 2–4.**
  - Product library with Open Food Facts, NIH DSLD, and USDA lookups.
  - Barcode scan, and a label photo read by Claude (needs the owner's
    Anthropic API key in an Edge Function).
  - Servings logging, and nutrient totals against reference intakes, worded
    honestly as "below reference", never "deficient".
- **Stripe payments**, then free **access codes** (a codes table only the
  server can write; plan = 'comp' set on the server).
- **Public forum.** Reddit-like and indexed by search engines. Needs
  server-rendered pages, moderation, and pseudonymous accounts kept separate
  from health data. Idea only.
