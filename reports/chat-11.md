# Chat 11 Report — Critic (`s11-critic`)

Last updated: 2026-11-28 (Critique 1, 02:54 IST run)

## Done
- **Critique 1 (`reviews/critique-0254.md`):**
  - Read `AGENTS.md`, `SESSIONS.md` (judging rubric, all 01:40 / 02:10 / 02:20 / 02:35 / 02:40 / 02:50 Requests, Critique log, Backlog), `PARALLEL_BUILD.md`, `GAME_SCOPE.md`, and `reports/chat-7.md` + `reports/chat-8.md`.
  - Built reusable Playwright live-critique runner in `reviews/tools/critique-runner.mjs` driving installed Chrome against `https://sketch-to-play-232627067329.asia-south1.run.app` at both **phone (`390×844`)** and **desktop (`1280×800`)**.
  - Tested Home, Create, SketchPad, pre-built samples, dead-button checks (`2 · Review`, `3 · Play`, step tiles), **1 live photo upload** (`samples/3-simple-box-sketch.png`), and **3 live non-maze typed ideas** (*obby parkour*, *hungry frog boba catcher*, *pizza delivery scooter racing*) — **4 live builds total** (within the `<= 4` cap), playing each for ~20s plus Coach `/api/adapt`, Share QR, Fullscreen, and Exit.
  - Saved compact JPEG screenshots in `reviews/shots/` (every file `27–116 KB`, all well under the `200 KB` limit).
  - Verified root causes in `main` (`lib/gemini.js`, `lib/grid.js`, `public/app.js`, `public/style.css`, `public/modes/platformer.js`, `public/modes/blaster.js`, `public/arcade.js`, `public/api.js`) and checked `git log 50b9e94..HEAD` so un-deployed `main` commits were accurately separated from unfixed code bugs.
  - Wrote full scored critique and 8 ranked issues in `reviews/critique-0254.md`.
  - **How to test:** Open `reviews/critique-0254.md` and `reviews/shots/`, or run `node reviews/tools/critique-runner.mjs` (note: running `critique-runner.mjs` makes 4 live builds against Cloud Run).

## Decisions
- Named the first critique `reviews/critique-0254.md` to match the exact run timestamp (`02:54`) given in the runner prompt.
- Ran a zero-Gemini-build DOM reconnaissance first before firing the 4 live `/api/level` builds so zero live API calls were wasted on selector mismatches.
- Saved screenshots in `reviews/shots/` as quality-capped JPEGs (`<= 80` quality, auto-stepped down if needed) so every screenshot stays `27–116 KB` (`< 200 KB` rule) while remaining crisp at `390×844` and `1280×800`.
- Focused all 8 critique slots on concrete, code-verified bugs and judge-facing traps that are **not** already covered in `SESSIONS.md` Requests (except Issue #8 where live deploy lag + `blaster.js` still missing `drawBackground`/`drawTile` on `main` + maze same-row spawn-camping directly blocked live gameplay).

## Requests for other chats
*(For Chat 8 critique triage — full details, screenshots, and line numbers in `reviews/critique-0254.md`):*
1. **Chat 6 (`lib/gemini.js` lines 185, 191, 714–715) & Chat 7 (`public/app.js`):** Remove `(or P)` / `(or F)` from `heroBox`/`goalBox` schema & prompt so standard `P` start markers aren't cropped into floating letter-`P` heroes (`shots/10-b1-photo-phone-play-start.jpg`); make `#heroCutoutBadge` a 1-tap toggle between doodle hero and emoji sprite.
2. **Chat 6 (`lib/gemini.js` lines 465–477, 875):** Stop splitting Decision 1 `best_engine` confidence across 4 visually identical maze modes (`quest`/`treasure`/`chase`/`rush`) — clean maze sketches get ~`0.52` split confidence, falsely triggering `16–18s` `gemini-4-neon` escalation and biasing to `treasure`. Collapse maze routing in Decision 1 (defaulting unmarked mazes to `quest`) to cut photo build time by ~10–12s.
3. **Chat 7 (`public/index.html`, `public/app.js` `#screenCreate`):** Remove the `"— or —"` wall that separates `Draw/Upload a Sketch` from `Describe/Speak Idea` and prevent sketch upload/SketchPad from preventing idea attachment — place optional Idea/Voice + mode chips above `Draw/Upload` so `DEMO.md`'s *"rough doodle + spoken idea"* flow works naturally top-to-bottom.
4. **Chat 7 (`public/app.js` lines 1089–1148):** When `gameMode === "custom"`, replace the fake `"Solver verified: 14-step path"` badge with `"✓ Sandbox verified: syntax, loop-guard & 60fps smoke check passed"` and hide the dead `Tap to Fix Tiles` brick grid (show a Custom Arcade summary + mode remix chips instead).
5. **Chat 7 (`public/style.css` `#screen2 .editor-footer`):** Make `.editor-footer` (`[data-testid="play-level"]`) sticky at the bottom of `<= 899px` mobile screens; currently `Play Game` sits at `y = 1017–1311 px` on a `390×844` phone (`shots/10-b1-photo-phone-review.jpg`).
6. **Chat 7 (`public/index.html`, `public/style.css`, `public/app.js` `#winSheet`):** Scope `#winSheet` to `.canvas-frame` instead of `.board-card` and add `🔗 Share QR` + `✕` close buttons inside `#winSheet` so winning/losing no longer blocks clicking `Share`, `Edit`, or `Restart` (`shots/11-b2-obby-phone-play-after20s.jpg`).
7. **Chat 6 (`lib/gemini.js` line 698) & Chat 3 (`public/modes/platformer.js`):** Prompt Gemini to place `x` floor hazards in 1-tile basins between raised `#` islands for *obby / lava / parkour* ideas, and render bottom-basin `x` tiles as glowing muted lava/spike hazards in `platformer.js` instead of a 100% safe flat floor (`shots/11-b2-obby-phone-play-start.jpg`).
8. **Chat 4 (`public/modes/blaster.js`), Chat 1 & Chat 6 (maze spawn safety), Chat 8 (deploy):** Add `drawBackground` (starfield) + `drawTile` (asteroid cover, no maze border) to `blaster.js`; reset maze foes to initial spawns on player death + widen `validateGrid` spawn safety so same-row foes don't spawn-camp `P`; and deploy `main` to Cloud Run (live URL is still on `02:11` Round 2).

## Problems
- Live Cloud Run (`sketch-to-play-232627067329.asia-south1.run.app`) has not yet been redeployed since Round 2 (`02:11`, `50b9e94`), so post-02:11 commits on `main` (`s1`, `s2`, `s3`) and the 02:20/02:35/02:50 stage/media/variety updates are not yet visible on the live URL. Next critique run will verify both triage uptake and the updated Cloud Run deployment.
