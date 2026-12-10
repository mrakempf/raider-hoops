# Raider Hoops — basketball coach's app

A coach's command center for Decatur Raiders basketball: practice planning, playbook, scouting, live stat keeping, film study and season analytics. Built 2026-12-07/08. The feature plan is in `PLAN.md`.

## Running
- `npm run dev` → http://localhost:5180 (Vite, React 18, TypeScript). `npm run build` type-checks and builds to `dist/`.
- No server or account. All data lives in the browser's localStorage (`raider-hoops:v1`). Film video files and rule-book PDFs go in IndexedDB (`raider-hoops-film`, store `videos`), keyed by `FilmSession.videoKey` / `RuleDoc.key`; each PDF's extracted page text is cached at `<key>:text`.
- Hosted at https://mrakempf.github.io/raider-hoops/ from the public repo mrakempf/raider-hoops. Every push to `main` builds and deploys via `.github/workflows/deploy.yml`. Vite `base: './'`, so reference public files as `import.meta.env.BASE_URL + 'file'`, never `/file`.
- **Cloud mode (Supabase project `naxrqsejswdttrwbsplb`).** `.env.production` holds the public URL and anon key; without them (e.g. `npm run dev`) the app runs in local mode with full access. `src/cloud.ts` does sign-in, loads every row of `items` into the store, sends local edits (diffed per record, queued in localStorage while offline) and applies realtime changes from others. Device-only data (`docs`, rule-book PDFs, film videos) never syncs.
- Database: `supabase/migrations/*.sql` (tables `profiles`, `items`; RLS: admin/coach write, players read all, parents read only games/players/settings). Apply with `npx supabase db query --remote=naxrqsejswdttrwbsplb --yes -f <file>`. User admin is the edge function `supabase/functions/manage-users` (deploy: `npx supabase functions deploy manage-users --project-ref naxrqsejswdttrwbsplb --use-api --no-verify-jwt --yes`). Logins are usernames mapped to `<username>@users.raider-hoops.app`; sign-out uses scope "local" so shared logins (parents) stay signed in elsewhere.
- Varsity and JV: players, games, practices, plays, scouts and films carry `team: 'jv'` for JV (missing = varsity); only drills and the rule book are shared. `useData()` returns a view holding only the selected team's records (`useTeam`/`setTeam` in store.ts; the `TeamBar` switch in App.tsx shows on every page except Drills and Rule Book, Varsity first). `update()` recipes get the full data, so new records must spread `stampTeam()`; use `getData()` when you need both teams (backups). Call-ups: `Game.callUps` lists other-team players dressing for that game (picked on the pregame screen); `useGameRoster(g)` = team roster + call-ups, `useStatPlayers()` = team roster + anyone called up for its games, so a JV player's varsity minutes count only in varsity stats.
- Roles: admin, coach (full access, manage users), player (sees everything, view only), parent (Locker Room, Schedule, live read-only Game Day via `pages/GameWatch.tsx`). Buttons that change data get class `edit-only`; `.ro` on `.app` hides them. Never put passwords in the repo (it is public).
- Settings → Download backup / Restore moves data between devices (video files and rule-book PDFs are not in the backup; re-add them on the new device).

## Brand
- Black and Vegas gold (`--gold: #c5b358`), same as the user's classroom dashboard (`~/decatur-raiders-dashboard`). Don't bring in other colors.
- Logo: `public/raider-logo.png` is the recolored gold-and-black Decatur pirate, taken from the dashboard. CSS `.logo` adds a thin gold outline so the black hat reads on dark backgrounds.
- Fonts: Anton (display, uppercase) and Inter Variable, bundled via @fontsource so the app works offline.
- The user asked for it to be "visually STUNNING". Keep the polish level: gold gradient numerals, dark hardwood courts with gold lines, staggered card entrances, count-up numbers.

## Structure
- `src/types.ts` data model. `src/store.ts` global store (`useData`, `update(recipe)` mutates a structuredClone, saves debounced). Only use `useData(sel)` with selectors that return stable references.
- `src/stats.ts` derives everything from game events: `summarize(game)` gives box score, +/-, minutes (from sub events and the game clock), score timeline, team fouls; `season()` aggregates finals.
- `src/seed.ts` demo season (deterministic simulator) plus starter drills and plays. `resetToEmpty()` keeps drills and plays.
- Hash router in `src/ui.tsx` (`go('game/<id>')`). Full-screen layers (modals, practice run mode, play Present mode) render through `<Portal>`, because `.main` is its own stacking context and the sidebar would cover them otherwise.
- `src/insights.ts` turns stats into coaching notes: `teamInsights` (our strengths and needs vs rough Michigan varsity norms, quarter margins, close games, last-3 trends), `playerInsights`, and `opponentAnalysis` (their strengths/weaknesses from `Scout.stats` plus "Exploit" and "Watch out" by crossing their numbers with ours). Each insight names drills by library name; `components/Insights.tsx` renders them and can add drills to the next practice or build a practice. Benchmarks are deliberately round numbers; tune them in `teamMetrics`.
- Court coordinates are in feet: half court x 0–50, y 0–47 from the baseline, rim at (25, 5.25), NFHS 19'9" three-point arc. Full court y 0–94.

## Pages
- Locker Room (home), Schedule, Game Day (`GameLive`: pregame starters → live tracker), Box score (`GameReport`), Roster + player page, Practice planner + Run mode (horn via WebAudio), Drill library, Playbook + editor (multi-frame, animated; "Next frame" moves players to the ends of their lines), Scouting reports, Film Room (tags, playlists, telestrator), Season Analytics (with "Scouting ourselves" insights), Rule Book, Settings.
- Rule Book (`pages/Rulebook.tsx`): the coach adds their own PDF (the NFHS book is copyrighted, so none is bundled). pdf.js is lazy-loaded. Contents come from the PDF outline, else from RULE/SECTION headings in the text. Search runs over cached page text and highlights matches on the rendered page. Keys: / search, Enter next hit, arrows turn pages. The "Quick reference" tab is our own plain-English summary: only add rules you have verified for the current season.
- Import from photo (`components/RosterImport.tsx`, `src/rosterOcr.ts`): Roster and scouting Personnel read a roster-card photo on the device with tesseract.js (lazy-loaded; worker, core and English data come from its CDN the first time), parse one player per line (number, name, position, grade, height; "Last, First" ok) and show an editable review table. Rows whose number is already listed start unticked.
- Game Day keys: Space = clock, Ctrl+Z = undo. Film keys: Space, J/L, `,`/`.`, T tag, 1–9 quick tag, G/B rating, D draw. Playbook keys: tool letters, Space animate, arrows step frames.
- Game rules default to NFHS high school (4×8 min quarters, 4-min OT, bonus on the 5th team foul each quarter, 5 fouls out, 5 timeouts); all are in Settings.

## Gotchas
- `beforeunload` writes state back to localStorage, so clearing localStorage then reloading restores the old data. Use Settings → Load demo season to reset.
- A large file dropped into `public/` while the dev server runs can crash Vite's watcher (EBUSY). Don't stage test videos there.
- Michigan (MHSAA) plays NFHS rules with no shot clock; keep `shotClock: 0` as the default.
- To test the Rule Book, print an HTML file to PDF with headless Edge (`msedge --headless=new --print-to-pdf=... --generate-pdf-document-outline`); without the outline flag you get a PDF that exercises the heading fallback.
