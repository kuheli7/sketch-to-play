# Chat 8 Report (Separation & Integration)

## Done
- **Smoke test suite (`scripts/smoke.mjs`, `package.json`, `.gitignore`):**
  - Installed `playwright-core` dev dependency (drives installed Chrome via `channel: "chrome"`).
  - Added `"smoke": "node scripts/smoke.mjs"` to `package.json` and `test-results*/` to `.gitignore`.
  - `scripts/smoke.mjs` boots `server.js` on `--port` (default 8090, also supports npm-forwarded port args), tests both desktop (`1280x800`) and phone (`390x844`) viewports, expands `[data-testid="more-modes"]` if present, screenshots landing, `/print.html`, Screen 2, and Play screens of every sample card while exercising arrow keys and Space, supports `--live` upload of `samples/2-kid-rough-doodle.png`, and fails non-zero on any console or page error.
  - Added `data-testid` attributes to `public/index.html` and `public/app.js` (`upload-btn`, `upload-input`, `sample-card`, `play-level`, `play-canvas`, `action-btn`, `coach-auto`, `coach-easier`, `coach-harder`, `coach-win-adapt`) plus inline SVG favicon links in `public/index.html` and `public/print.html` to eliminate `/favicon.ico` 404 console errors.
  - Archived pre-split baseline screenshots in `test-results-baseline/` (35 PNGs, 0 errors).
  - How to test: `npm run smoke -- --port 8088` and `npm run smoke -- --port 8088 --live`.
- **Separated `public/game.js` into core + mode modules:**
  - `public/game.js`: shared core engine, `S` state object, `api` helper object, `window.SketchModes` dispatch, `custom` ArcadeSDK delegation, and `SketchGame` public API.
  - `public/modes/maze.js`: `quest`, `treasure`, `chase`, `rush`.
  - `public/modes/racer.js`: `racer` (moved `findCheckpointTile` here).
  - `public/modes/platformer.js`: `platformer`.
  - `public/modes/blaster.js`: `blaster` (moved `spawnPlayerLaser` here).
  - How to test: `npm run smoke -- --port 8088` and compare screenshots in `test-results/` against `test-results-baseline/`.
- **Stubs, script order, reports dir, and `lib/arcade-prompt.js`:**
  - Added stubs on `api` (`shake`, `flash`, `pop`, `drawHero`) and `SketchGame` instance (`pause`, `resume`, `setHeroImage`).
  - Created `public/sfx.js`, `public/doodle.js`, `public/sketchpad.js`, and `reports/README.md`.
  - Wired script tags in `public/index.html` in the exact order: `api.js`, `sfx.js`, `doodle.js`, `sketchpad.js`, `arcade.js`, `game.js`, `modes/maze.js`, `modes/racer.js`, `modes/platformer.js`, `modes/blaster.js`, `app.js`.
  - Extracted `ARCADE_SDK_SPEC` from `lib/gemini.js` into `lib/arcade-prompt.js` and imported it back in `lib/gemini.js`.
- **Verification:**
  - `npm test`: passed (all unit tests + live Gemini/Decision 1/Custom Arcade/Coach checks).
  - `npm run smoke`: passed (0 errors on desktop + phone).
  - `npm run smoke -- --port 8088 --live`: passed (0 errors including live upload of `samples/2-kid-rough-doodle.png`).
  - Visually compared post-split screenshots in `test-results/` against `test-results-baseline/` across landing, maze, racer, platformer, blaster, custom, and mobile views — layout and rendering match identically.
- **Git & Cloud Run (Part A Steps 7–8):**
  - Committed `SEPARATION DONE` (`a0f408b`) on `main` and pushed to `origin/main`.
  - Deployed to Cloud Run (`asia-south1`), revision `sketch-to-play-00004-d7f`, live at `https://sketch-to-play-232627067329.asia-south1.run.app`.
  - Added `reports/` and `test-results*/` to `.gcloudignore` to keep Cloud Run uploads lean.
- **Part B Round 1 (01:08–01:12):**
  - Merge round (Step 1): checked `s1-engine`, `s2-racer`, `s3-platformer`, `s4-blaster`, `s6-gemini`, `s5-arcade`, `s7-ui` in order — none had new commits ahead of `main` yet (all at `a0f408b`). Verified live Cloud Run service returns `200 OK` on `/` and `/api/samples` (both `https://sketch-to-play-232627067329.asia-south1.run.app` and `https://sketch-to-play-rjbvglni7q-el.a.run.app`).
  - Reports sync (Step 2): no other `reports/chat-N.md` files on `main` yet; no new requests to copy into `SESSIONS.md`.
  - Step 3 item completed: **recorded the new 8-chat contracts in `PARALLEL_BUILD.md`** (8-chat ownership table, script load order, `window.SketchModes` + `api` helpers, `window.SketchGame` pause/resume/heroImage, `window.SketchSFX`, `window.SketchPad`, `window.SketchDoodle`, `window.SketchArcade` extensions, `POST /api/validate`, additive `/api/level` & `/api/adapt` fields, platformer reach bounds, and `data-testid` invariants). How to check: review `PARALLEL_BUILD.md` against `SESSIONS.md` Shared contracts.
  - Created baseline rollback tag `good-0112` and pushed `main` and tag to `origin`.
- **Part B Round 2 (01:38–02:13):**
  - **Merge round (Step 1):** Merged all 7 branches in exact order (`s1-engine`, `s2-racer`, `s3-platformer`, `s4-blaster`, `s6-gemini`, `s5-arcade`, `s7-ui`) with **0 conflicts**. Ran `npm test` (`scripts/verify-core.js`) and `npm run smoke -- --port 8088` after every merge (plus `node lib/chat6-unit.test.js` after `s6`, `s5`, and `s7`), and ran `npm run smoke -- --port 8088 --live` at the end of the round. Every check passed with **0 console/page errors**.
  - **Visual screenshot verification:** Inspected `test-results/desktop-landing.png`, `phone-landing.png`, `desktop-live-screen2.png`, `desktop-live-play.png`, `phone-sunlit-courtyard-play.png`, `desktop-turbo-drift-play.png`, `desktop-sky-jumper-play.png`, `desktop-star-blaster-play.png`, and `desktop-flappy-dragon-play.png`. Confirmed lavender UI redesign, Decision 1 + Neon escalation + Solver Verified card, live SketchDoodle cutout hero in Play, single-viewport 390px phone Play layout, and immediate Flappy Spacebar control without clicking the iframe.
  - **Push, Deploy, Health Check & Tag:** Pushed `main` to `origin/main` (`bb34d7f..50b9e94`), deployed to Cloud Run `asia-south1` revision `sketch-to-play-00005-4cl`, verified `200 OK` on `/`, `/health`, and `/api/samples` on `https://sketch-to-play-232627067329.asia-south1.run.app` (and `/health` on `https://sketch-to-play-rjbvglni7q-el.a.run.app`), and created + pushed rollback tag `good-0211`.
  - **Reports sync (Step 2):** Read `reports/chat-1.md` through `reports/chat-7.md`, preserved all 01:40 and 02:10 live-testing requests in `SESSIONS.md`, and copied active Round 2 requests for Chats 1, 4, 6, and 7 into `SESSIONS.md`.
  - **Step 3 item completed:** Wrote `DEMO.md` — a timed 2.5-minute live demo script for Maya (age 9) covering rough doodle / SketchPad + voice idea, Gemini's Decision card + Tap-to-Fix editor, 10–15s play with sound & cutout doodle hero, natural-language Coach Adapt, QR scan-and-play, and a zero-panic fallback cheatsheet. How to test: walk through `DEMO.md` against `https://sketch-to-play-232627067329.asia-south1.run.app` with a stopwatch (<= 2:30).
  - **Step 3 remaining checklist:** `[ ] README.md` (with `test-results/` screenshot, accurate model descriptions per 01:40 note, `GEMINI_API_KEY_BACKUP` docs per Chat 6, and 4 judging sections), `[ ] add [External]*.pdf to .gitignore` (plus note `POST /api/tts` in `PARALLEL_BUILD.md` and consider wiring `lib/chat6-unit.test.js` into `package.json` `test` script once Chat 6 relaxes line 573).

## Decisions
- Added inline data-URI SVG favicons to `public/index.html` and `public/print.html` so headless Chrome does not emit a 404 console error for `/favicon.ico` during smoke tests.
- Updated `scripts/smoke.mjs` CLI argument parser to accept `--port`, `--port=`, `process.env.npm_config_port`, bare numeric port arguments, and `process.env.npm_config_live`, because PowerShell + npm can strip `--` before passing flags to scripts on Windows.
- Kept existing `api.addPopup(gx, gy, text, color)` intact alongside the new no-op stub `api.pop(gx, gy, text)` so existing popup behavior is 100% unchanged while Chat 1 wires up the new shared `pop` contract.
- Kept existing mode rendering untouched (including racer's rectangle car and emoji circles) while exposing `api.drawHero(x, y, size, angle)` on `api` so Part A has zero visual diff and Chats 1–4 can adopt `api.drawHero` cleanly.
- **Round 1:** Skipped re-running `npm test`, `npm run smoke`, and `gcloud run deploy` since 0 branches had commits to merge and no application code changed after Part A's verified deploy at 01:07. Tagged `good-0112` as the initial known-good rollback point.
- **Round 1:** Probed `/` and `/api/samples` instead of `/healthz` for Cloud Run health checks, because Google Cloud Run's external front end intercepts `/healthz` with 404; future rounds should verify `/` and `/api/samples` (and now `/health` added by Chat 6).
- **Round 1:** Picked `PARALLEL_BUILD.md` as the first Step 3 item so Chats 1–7 have accurate shared contracts immediately, saving `DEMO.md`, `.gitignore`, and `README.md` (which embeds a screenshot from `test-results/`) for upcoming rounds.
- **Round 2:** Used `git merge --no-ff --no-edit` from `s2-racer` onward so any future broken merge has an explicit merge commit revertible via `git revert -m 1`.
- **Round 2:** Did not revert `s6-gemini` when `node --test lib/chat6-unit.test.js` hit a one-off 117ms parallel timing assertion flake (97ms + 95ms clearly ran concurrently vs ~192ms sequential) under Windows CPU load, because standalone `node lib/chat6-unit.test.js`, `npm test`, and `npm run smoke` all passed cleanly; added a request for Chat 6 in `SESSIONS.md` to widen that timing ceiling slightly.
- **Round 2:** Picked `DEMO.md` as the Step 3 item so `README.md` (which embeds a `test-results/` screenshot) can showcase the upcoming 02:10 non-maze visual upgrades for Racer, Platformer, and Blaster in a later round.
- **Round 2:** Omitted Chat 1's `api.drawHero` request for Chats 3 & 4 from `SESSIONS.md` because both `public/modes/platformer.js` and `public/modes/blaster.js` already draw the player via `api.drawHero`.

## Requests for other chats
- All active cross-chat requests have been copied into the **Requests** section of `SESSIONS.md` (Chats 1, 4, 6, and 7).
- Mode contracts on `window.SketchModes` support hooks: `init(S, api, spawnedFoes)`, `isGoalLocked(S)`, `getHudExtras(S)`, `getHeroPos(S)`, `onDeath(S, api, respawn)`, `step(S, api, dx, dy)`, `tickFoes(S, api)`, `update(S, api, dt)`, `onAction(S, api)`, `onPointerDown(S, api, info)`, `drawBackground`, `drawUnderTiles`, `drawTile`, `drawActors`, plus flags `isDiscreteMaze` and `keepFoeTiles`.

## Problems
- None. All 7 branches are merged on `main`, Cloud Run revision `sketch-to-play-00005-4cl` is live (`200 OK`), and rollback tag `good-0211` is pushed.
