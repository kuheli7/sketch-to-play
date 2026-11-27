# Chat 6 Report (`s6-gemini` — Gemini Backend, Solver & Server Contracts)

Last updated: Run 2 (2026-11-28 ~01:47 IST)

## Done

### Run 2 — Hardening, Edge-Case Fixes & Live Accuracy Verification

1. **Platformer Solver Adversarial Fixes (`lib/grid.js`)**
   - Fixed a stepping-stone repair stall bug in `repairPlatformerLevel` where a vertical wall between the farthest reachable tile and the newly placed stepping stone wasn't fully cleared (only `midX` was cleared), causing split-wall platformers to remain unreachable. Now clears the full jump arc (`best.y` → `arcPeakY` → `sx` → `standY`) and guards `P`'s supporting `#` tile during post-repair 4-way connectivity checks.
   - Generalized `P` grounding fallback to scan for any nearest standable cell when `rows - 2` is solid wall (e.g., 2-row thick floors).
   - Made `verification.solvable` for `platformer` enforce BOTH 4-way connectivity and `platformerInfo.reachedGoal`.
   - Made `adaptGridFallback` request-aware for `"remove all foes"` and `"add more coins"` requests when Gemini falls back locally.
   - **How to test:** `node lib/chat6-unit.test.js` (covers split vertical wall with low doorway, overhang ceiling above `P`, narrow 3-col chimney, floating `P` directly above `F` on a thick floor, and request-aware fallback).

2. **Live-Testing Requests (01:40) + Kid-Safety Gate, `/health` Route, Parallel Bad-Photo Short-Circuit & Custom Arcade Hardening (`lib/gemini.js`, `server.js`)**
   - **01:40 Request — Unsafe prompts message:** Added typed `KID_SAFETY_BLOCKED` error carrying `decision` (`kidSafe: false`) so `POST /api/level` returns a starter sample with `decision.kidSafe: false` and `"Let's keep it kid-friendly! Here's a fun game instead. Try a different idea."` instead of `"Gemini was busy..."`.
   - **01:40 Request — Cloud Run health route:** Added `GET /health` returning `200 ok` alongside `GET /healthz` (since Cloud Run reserves paths ending in `z`).
   - Added `unusablePhoto` short-circuit inside the parallel routing branch (`preferredMode !== "auto"`) so blank/dark/blurry photos return immediately (~0.6–0.9s) with `photoTip` even when a mode pill was selected.
   - Included `ARCADE_SDK_SPEC` in `adaptLevelWithCoach` whenever adapting `custom` mode (fixing Flappy Arcade / built-in sample adaptations where `previousInteractionId` is `null`), and allowed self-healing retries even when `interactionId` is absent.
   - Hardened `sanitizeAndValidateArcadeCode` to accept arrow/const `setup`/`tick` definitions and reject forbidden APIs (`eval`, `new Function`, `fetch`, `XMLHttpRequest`, `WebSocket`, `importScripts`, `document.cookie`, `window.parent`/`top`, `parent.postMessage`, `<script>`), automatically triggering self-healing retry on the server.
   - Added bounded in-memory LRU cache (24 entries) to `synthesizeSpeech` (`POST /api/tts`) so repeated `🔊 Listen` taps return in 0ms without re-calling Gemini TTS.
   - Hardened `GEMINI_API_KEY_BACKUP` failover: added `gemini-3.1-flash-lite` as a 3rd backup fallback model in `config.js`, handled missing/empty primary key when backup key is set, broadened `isKeyAuthError` (`API_KEY_SERVICE_BLOCKED`, `API_KEY_EXPIRED`), and tuned `DECISION_TIMEOUT_MS` to `9000` ms after observing a transient 6.5s Decision 1 spike during smoke testing.
   - Added clean `400` JSON error handler for malformed JSON bodies, string-grid `changed` detection in `POST /api/validate`, `fallbackGenre` support + structured `api_adapt` logging in `POST /api/adapt`, and sharper grid-counting / SketchPad fidelity guidance in `buildLevelPrompts`.
   - **How to test:** `node lib/chat6-unit.test.js`, `npm test`, and `npm run smoke -- --port 8086 --live`.

3. **Run 2 Live Accuracy & Smoke Verification**
   - `samples/1-grid-maze.png`: exact `7x12`, `3 coins`, `2 enemies`, `solvable: true`, `wallsOpened: 0`, `heroBox: [245,165,320,198]`, `goalBox: [245,804,320,835]`, `escalated: true` (`gemini-4-neon`, 15.1s).
   - `samples/3-simple-box-sketch.png` + platformer prompt: `solvable: true`, `wallsOpened: 0`, all 6 checks passed including grounded `P` and 3-up/4-across jump reachability (11.5s).
   - Synthetic blank-white PNG & pitch-dark PNG: live `gemini-decision-1` returned `unusablePhoto: true` + accurate `photoTip` in `927ms` and `616ms` respectively.
   - Live Coach `POST /api/adapt` on Flappy Arcade custom game (`"make the pipes wider and switch to a space theme"`): returned `theme: "space"`, `difficultyChange: "easier"`, and valid 2,869-char ArcadeSDK JS (`12.1s`).
   - `npm run smoke -- --port 8086 --live`: 0 console/page errors across desktop (`1280×800`), phone (`390×844`), all 8 samples, `print.html`, and live upload; inspected `desktop-live-screen2.png`, `desktop-live-play.png`, and `phone-landing.png`.

### Run 1 — Core Prompt Items 1–10 & Backup API Key Request

1. **High-Priority User Request — Backup API Key (`GEMINI_API_KEY_BACKUP`)**
   - Added optional `GEMINI_API_KEY_BACKUP` support in `lib/gemini.js`, `config.js` (`BACKUP_MODELS: ["gemini-3.8-flash", "gemini-3.5-flash-lite"]`), and `.env.example` (empty value).
   - When a Gemini call on `primary` fails with a key/auth error (`401`, `403`, `API_KEY_INVALID`, `PERMISSION_DENIED`, `UNAUTHENTICATED`, or invalid/disabled/expired key message), the server permanently switches `activeKeySlot` to `"backup"` for the rest of the process lifetime and retries the in-flight request immediately on the backup key.
   - On the backup key, only `CONFIG.BACKUP_MODELS` (`gemini-3.8-flash`, `gemini-3.5-flash-lite`) are called; Gemini 4 models, `gemini-decision-1`, and `gemini-3.5-transcribe` are skipped cleanly.
   - When `GEMINI_API_KEY_BACKUP` is not set, behavior is completely unchanged. Non-auth errors (`429`, `503`) do not trigger failover.
   - Response `decision` now includes `keySlot` (`"primary" | "backup"`), `model`, and `modelUsed` (the actual model that ran). Added `safeErrorMessage()` to redact any API key pattern before logging.
   - **How to test:** `node lib/chat6-unit.test.js` (uses a fake failing client to test 401/403 failover, backup model restriction, subsequent call stickiness, no-backup compatibility, and 503 non-switch).

2. **Escalate to Gemini 4 Neon When Unsure (Prompt Item 1)**
   - Updated `generateLevelFromSketch` in `lib/gemini.js` to escalate to `gemini-4-neon` whenever `decision.complexityScore >= 1.5` OR `(decision.source === "gemini-decision-1" && decision.confidence < 0.75)` (on primary key only).
   - Sets `decision.escalated` (`true` when `gemini-4-neon` actually ran via escalation, `false` otherwise).
   - **How to test:** `node lib/chat6-unit.test.js` and live upload of `samples/2-kid-rough-doodle.png` (`confidence ~0.51` → escalated to `gemini-4-neon` in ~15.2s, `decision.escalated: true`).

3. **Solver Verification Proof & `POST /api/validate` (Prompt Item 2)**
   - `validateGrid` in `lib/grid.js` now returns `verification: { solvable, pathLength, wallsOpened, checks: string[] }`, tracking exact wall openings across P→F breach, treasure coin reachability, racer corner widening, and platformer headroom/repairs.
   - Added `POST /api/validate` in `server.js` taking `{ grid, mode }` (also accepts `gameMode`/`fallbackGenre`) and returning `{ ok, grid, verification, changed, fixes, stats }`.
   - Included `verification` on `/api/level` (both Gemini and sample fallback) and `/api/adapt`.
   - **How to test:** `node lib/chat6-unit.test.js` and `POST /api/validate` with valid vs. walled-off grids.

4. **Speed — Parallelize Routing When Mode Is Chosen (Prompt Item 3)**
   - In `generateLevelFromSketch`, when `preferredMode !== "auto"` (or text-only prompt with keyword-matched mode), `routeSketchWithDecision` and level generation run in parallel via `Promise.all` instead of sequentially.
   - Kid-safety gate (`!decision.kidSafe`) is still strictly enforced before returning any generated level.
   - **How to test:** `node lib/chat6-unit.test.js` (verifies concurrent start & timing + kid-safety rejection in parallel mode) and `npm test` (custom Brick Breaker call hid 423ms decision latency completely in parallel).

5. **Self-Healing Custom Games (Prompt Item 4)**
   - In `generateLevelFromSketch` (and `adaptLevelWithCoach` for custom mode), if `sanitizeAndValidateArcadeCode` fails, the backend retries ONCE passing `previous_interaction_id` and the exact validation error back to Gemini to repair `customGame.code`.
   - If the retry still fails, falls back cleanly to `fallbackGenre` with `customGame: null`.
   - **How to test:** `node lib/chat6-unit.test.js` (simulates syntax error on attempt 1, asserts retry receives `previous_interaction_id` and error reason, and verifies repaired custom code passes).

6. **Bad Photo Detection (Prompt Item 5)**
   - Added `photo_quality` (`choice`: `usable | blank | blurry | dark`) to `gemini-decision-1` when an image is uploaded.
   - Sets `decision.unusablePhoto = true` and a kid-friendly `decision.photoTip` when `choice !== "usable"` with `confidence >= 0.72`.
   - When `unusablePhoto` is true and no text/audio prompt was provided, returns a fast playable starter fallback with `decision.unusablePhoto: true` and `decision.photoTip` without wasting a vision call.
   - Verified zero false positives on all three sample sketches (`samples/1-grid-maze.png`, `2-kid-rough-doodle.png`, `3-simple-box-sketch.png`).
   - **How to test:** `node lib/chat6-unit.test.js` and live upload of `samples/*.png`.

7. **Doodle Bounding Boxes (`heroBox`, `goalBox`) (Prompt Item 6)**
   - Added `heroBox` and `goalBox` (`[ymin, xmin, ymax, xmax]` normalized to `0-1000`, per `gemini-api-dev` Image Understanding spec) to `LEVEL_PROPERTIES` and prompt instructions.
   - Added `sanitizeBoundingBox()` in `lib/gemini.js` to validate/clamp boxes and reject degenerate or whole-page boxes. Returned on `/api/level`.
   - Live check verified tight boxes returned on all 3 sample sketches (e.g. `1-grid-maze.png`: `heroBox: [248, 165, 320, 198]`, `goalBox: [248, 803, 320, 835]`).
   - **How to test:** `node lib/chat6-unit.test.js` and live `/api/level` upload with `samples/*.png`.

8. **Platformer Reachability Solver (Prompt Item 7)**
   - Implemented `checkPlatformerReachability()` and `repairPlatformerLevel()` in `lib/grid.js` against the shared contract (3 tiles up, 4 tiles across).
   - Guarantees `P` stands directly on a `#` wall tile (grounding floating `P` onto the nearest floor or placing support), ensures jump headroom above `P`, and runs standable-tile jump-arc BFS to verify `F` is reachable; if not, inserts stepping-stone ledges until reachable.
   - **How to test:** `node lib/chat6-unit.test.js` (floating `P`, 7-tile-high unreachable `F`, and all `SAMPLE_LEVELS`).

9. **`/api/adapt` Free-Text `request` Support (Prompt Item 8)**
   - `POST /api/adapt` and `adaptLevelWithCoach` now accept optional `request` (e.g., `"add lava and make me faster"`), applied using the stored `previousInteractionId`.
   - Added optional `theme` output to `ADAPT_SCHEMA` (and local fallback theme/physics inference) so world-change requests update both visuals and gameplay.
   - Live test with `"add lava and make me faster"` returned `theme: "lava"`, `speed: 1.35`, and a tailored Coach hint in 7.3s.
   - **How to test:** `node lib/chat6-unit.test.js` and live `POST /api/adapt` call.

10. **Optional Item 10 — `POST /api/tts` Narration Endpoint**
    - Added `synthesizeSpeech()` in `lib/gemini.js` and `POST /api/tts` in `server.js` using `gemini-3.8-flash-lite-tts` (fallback `gemini-3.8-flash-tts`) with `speech_metadata` styling and `Kore` voice per the `gemini-api-dev` Speech Generation docs.
    - Returns binary `audio/wav` by default (with `X-TTS-Model` and `X-Key-Slot` headers), or JSON `{ audioBase64, mimeType, model, keySlot, source }` when `format: "json"`. Supports `GEMINI_API_KEY_BACKUP` failover.
    - Verified live: `200 audio/wav`, `model=gemini-3.8-flash-lite-tts`, 282 KB valid RIFF/WAV audio in 3.6s.
    - **How to test:** `node lib/chat6-unit.test.js` and `POST /api/tts` with `{ "text": "Hello adventure!" }`.

11. **Verification & Smoke Tests (Prompt Item 9)**
    - `node lib/chat6-unit.test.js`: all unit tests passed.
    - `npm test` (`scripts/verify-core.js`): all unit & live Gemini checks passed.
    - Live accuracy tested across all 3 `samples/*.png` sketches (100% `solvable: true`, `wallsOpened: 0`, `hasHeroBox: true`, `unusablePhoto: false`).
    - `npm run smoke -- --port 8086 --live`: 0 console/page errors across desktop (1280×800), phone (390×844), all 8 samples, `print.html`, and live upload; inspected screenshots in `test-results/` (`desktop-live-screen2.png` matched `2-kid-rough-doodle.png` accurately with `gemini-4-neon`).

## Decisions

- **Neon thinking level & timeout tuning:** Initial live testing showed `gemini-4-neon` with `thinking_level: "medium"` timed out at 22s on `2-kid-rough-doodle.png` and fell back to Hydrogen. Tuned escalated Neon calls to `thinking_level: "low"` (switching to `"medium"` only when `complexityScore >= 1.7`) with a 25s timeout (`CUSTOM_GAME_TIMEOUT_MS`); live Neon calls now succeed reliably in ~15–17s with pixel-faithful grids and tight bounding boxes.
- **No rate-limiting on `POST /api/validate`:** Since `/api/validate` runs pure local CPU validation with zero Gemini API quota usage, omitted `apiRateLimit` so kids tapping tiles and switching modes in the Screen 2 editor never hit HTTP 429.
- **Additive `decision.model` + `decision.modelUsed`:** Set both `decision.model` and `decision.modelUsed` to the actual model that ran so callers following either `SESSIONS.md` or `PARALLEL_BUILD.md` work seamlessly.
- **Unit test file placement:** Placed Chat 6's unit test suite (including the fake failing client test for `GEMINI_API_KEY_BACKUP`) in `lib/chat6-unit.test.js` (inside `lib/`, owned by Chat 6) instead of modifying Chat 8's `scripts/verify-core.js`, keeping merges conflict-free.
- **Bad photo confidence threshold:** Required `photo_quality.confidence >= 0.72` (and explicit prompt guidance that rough/faint/tilted kid doodles are usable) so real kid sketches are never falsely flagged as unusable.
- **Backup models list:** Configured `BACKUP_MODELS: ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]` in `config.js` so backup failover tries `gemini-3.8-flash` first and seamlessly falls back through flash-lite models.
- **Decision 1 timeout tuning (Run 2):** Raised `DECISION_TIMEOUT_MS` from `6500` to `9000` ms after observing a single transient 6.5s timeout during live smoke testing (normal latency is 400–1,650ms).
- **Kid-safety fallback payload (Run 2):** On kid-safety rejection, `/api/level` returns `200` with a kid-friendly starter sample, `decision.kidSafe: false`, and an explicit kid-safe message so the UI never crashes and judges see the safety gate clearly on Screen 2.
- **TTS LRU cache (Run 2):** Added a 24-entry in-memory LRU cache to `synthesizeSpeech` so repeated narrations of sample/level stories are instant and preserve quota.

## Requests for other chats

- **Chat 8:**
  1. Document `GEMINI_API_KEY_BACKUP` in `README.md` (optional backup AI Studio key for post-hackathon continuity; permanent failover on 401/403/`API_KEY_INVALID`/`PERMISSION_DENIED`, switching to `gemini-3.8-flash` / `gemini-3.5-flash-lite`, surfaced via `decision.keySlot` and `decision.modelUsed`).
  2. Optionally add `node lib/chat6-unit.test.js` to `package.json`'s `test` script (e.g. `node lib/chat6-unit.test.js && node scripts/verify-core.js`) so every merge round runs the fake-client backup-key and solver unit tests automatically.
  3. Update `PARALLEL_BUILD.md` Section 2 for `POST /api/tts`: accepts `{ text, style?, voice?, format? }`; returns binary `audio/wav` (with `X-TTS-Model`, `X-Key-Slot` headers) by default or `{ audioBase64, mimeType, model, keySlot, source }` when `format === "json"`, and `503` on failure.
- **Chat 7:**
  1. `POST /api/tts` is ready if you add the optional `🔊 Listen` button: POST `{ text }` to `/api/tts`, play `URL.createObjectURL(await res.blob())` on `200`, and fall back to `window.speechSynthesis` on non-200.

## Problems

- None known in Chat 6's files.
- (Observation from phone smoke screenshot `phone-sky-jumper-play.png`, outside Chat 6's ownership: the top navbar overlaps the top of the Play card on 390px phone viewport — Chat 7 is already restyling `public/style.css` / `public/index.html`.)
