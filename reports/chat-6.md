# Chat 6 Report (`s6-gemini` — Gemini Backend, Solver & Server Contracts)

Last updated: Final Wrap-Up Run (2026-11-28, 07:47 IST — feature freeze, no new code changes)

## Final Summary

**Overnight build complete and frozen for Chat 8's 08:15 final merge.** Verified working tree was clean with all finished Chat 6 work (Runs 1–18, through `45d1165`) already committed on `s6-gemini`; made no new code changes.

All Chat 6 prompt items (1–10), high-priority user requests (backup key failover, twist, muted palettes, famous-game kid-safe remixing, non-maze samples, instant mode remix defaults), and every Chat 6 item from Critiques `0254`, `0338`, `0423`, `0508`, and `0638` are complete and verified.

### Key Deliverables (`lib/gemini.js`, `lib/grid.js`, `lib/chat6-unit.test.js`, `server.js`, `config.js`)
- **Calibrated Gemini 4 Routing & Neon Escalation:** `gemini-decision-1` gates kid-safety (`kidSafe` + deterministic post-hackathon backup-key backstop), detects bad/blank/dark/blurry photos (`decision.unusablePhoto`, `decision.photoTip`), routes across 5 crisp genres (with 2025–26 global & India kids' genre coverage), skips the routing wait in parallel only when an explicit mode is chosen, and escalates low-confidence (`< 0.75`) or high-complexity (`>= 1.5`) auto builds to `gemini-4-neon` (`decision.escalated: true`).
- **Proof-Carrying Solver & `POST /api/validate`:** `validateGrid()` returns `verification: { solvable, pathLength, wallsOpened, checks }` across maze, racer, blaster (zero soft-lock target reachability), chase (zero-foe & sealed-pocket guards), and platformer (grounded `P`, 3-up/4-across jump-arc BFS, lava-basin stepping stones, human-in-control `preserveGoalPosition` for Screen 2 & Coach). `POST /api/validate` serves instant Screen 2 validation and additive `modeDefaults`.
- **Self-Healing Sandboxed Custom Games:** Every Gemini-generated custom ArcadeSDK game (both `/api/level` and `/api/adapt`) is checked by a 20-frame (~0.9s) isolated `node:vm` pre-flight test with Chrome Canvas 2D parity (`arc`, gradients, `roundRect`, `drawImage`, `setLineDash`, read-only `sdk.time`/`sdk.backdrop`, `NaN`/runaway-hurt/early-lose/no-sketch-walls/restart/`timeLeftSec: 0`/death-rollback guards). Failures self-heal via `previous_interaction_id` and fall back cleanly to `fallbackGenre` if still invalid.
- **Creative Polish, Living Hero Sprites, Doodle Boxes, Stateful Coach & Optional TTS:** Added additive `twist` and WCAG-checked muted `palette`, `sanitizeHeroEmoji()` living-character/vehicle enforcement (remapping shield/weapon/pirate-flag misfires on `/api/level` and `/api/adapt`), doodle-only `heroBox`/`goalBox` (excluding plain `'P'`/`'F'`), stateful free-text Coach `POST /api/adapt` (`request`, theme/palette preservation, sprite emoji swaps, open-arena wall guard), 3 new non-maze custom samples (`fruit-catcher`, `manor-detective`, `sunstone-runner`), `GET /health`, `POST /api/tts` (cached `gemini-3.8-flash-lite-tts`), and permanent `GEMINI_API_KEY_BACKUP` failover (`gemini-3.8-flash` / flash-lite models). Chat 9's two `registerMediaRoutes` lines in `server.js` remain untouched.

### Verification & Handoff Status for Chat 8 (08:15 Final Merge)
- **Latest Verification (Run 18):**
  - `node --check lib/gemini.js lib/grid.js server.js config.js lib/chat6-unit.test.js` & `node lib/chat6-unit.test.js` (Sections 1–21): **PASS**.
  - `npm test` (`scripts/verify-core.js`): **PASS** (live sketch `9.6s`, Drift Racer `11.0s`, live custom Brick Breaker `16.3s`, stateful Coach adapt `6.7s`).
  - Live Critique 4/6 checks: *Pirate Mast Hop* (`platformer`, `10×16`, `17`-step path, living hero `🦜`), Knight Coach (`hero: "🤺"`), *Comet Crystal Breaker* (`custom`, `4,392` chars, `hasZeroTimeLeft: false`, `usesSketchWalls: false`, passed 20-frame VM on attempt 1 in `14.0s`): **PASS**.
  - `MEDIA_MOCK=1 npm run smoke -- --port 8086 --live`: **PASS** (0 console/page errors across desktop `1280×800`, phone `390×844`, all 11 samples, `print.html`, and live upload).
- **Open Problems:** None in Chat 6's files.

## Done

### Run 18 — Critique 6 (`0638`) #5 & #3 + Critique 4 (`0508`) #6 Fixes: Living Hero Emoji Enforcement, Typed Platformer Pacing & Custom HUD/Reset VM Guards

1. **Living Hero Emoji Schema & Sanitizer (`lib/gemini.js`, `server.js` — Critique 6 #5 & Critique 4 #6)**
   - Updated `LEVEL_PROPERTIES.heroEmoji` and `ADAPT_SCHEMA.heroEmoji` descriptions in `lib/gemini.js` to require a single living character, person, creature, animal, robot, or vehicle emoji (`🤺, 🧙, 🦸, 🦖, 🐧, 🚀, 🏎️`) — never an inanimate prop, shield (`🛡️`), weapon (`⚔️`), or flag (`🏴‍☠️`/`🚩`).
   - Added and exported `sanitizeHeroEmoji(raw, fallback)` in `lib/gemini.js` and wired it into both `POST /api/level` and `POST /api/adapt` in `server.js`: remaps combat prop misfires (`🛡️`, `⚔️`, `🗡️`, `🏹`, `🪓`) → `"🤺"` (living knight/fencer), pirate flag (`🏴‍☠️`) → `"🦜"` (living pirate parrot), and plain flags (`🚩`, `🏁`, `🏳️`, `🏴`) → `fallback` (preserving the existing hero on `/api/adapt` or mode default on `/api/level`). Preserved Chat 9's two `registerMediaRoutes` lines in `server.js` untouched.
   - **How to test:** `node lib/chat6-unit.test.js` (Section 21a–21b) and live `POST /api/level` / `POST /api/adapt`.

2. **Typed Platformer 14–18 Col & 4+ Staggered-Ledge Pacing Guidance (`lib/gemini.js` — Critique 4 #6 Part 2)**
   - Updated `genreGuidance.platformer` in `buildLevelPrompts()` so text-only platformer builds (`!hasImage`) target `9–12 × 14–18` grids with at least `4` distinct staggered horizontal `#` platforms spanning left-to-right and multiple elevations (avoiding tiny 3-step 6-second staircases while preserving hand-drawn photo geometry when `hasImage` is true).
   - **How to test:** `node lib/chat6-unit.test.js` (Section 21b) and live platformer builds.

3. **Custom Arcade `timeLeftSec: 0` & Silent-Reset Backend Defense (`lib/gemini.js` — Critique 6 #3)**
   - Added concise prompt rules in `genreGuidance.custom` and `adaptLevelWithCoach()` instructing Gemini to omit `timeLeftSec` in `sdk.hud(...)` unless actively counting down a positive timer every tick and calling `sdk.lose("Time's up!")` at `0`, and to always call `sdk.lose(reason)` when finite lives run out rather than calling `setup(sdk)` inside `tick()`.
   - Extended `smokeTestArcadeCode()`'s 20-frame VM pre-flight in `lib/gemini.js` with two zero-false-positive HUD guards: rejects `sdk.hud({ timeLeftSec: <= 0 })` during `setup()` / frame-0 preview (catching the exact frozen `0:00` timer bug via `previous_interaction_id` self-healing) and rejects backward-dropping `sdk.hud({ deaths })` during active play (catching silent resets while resetting cleanly on the Play-Again restart phase).
   - **How to test:** `node lib/chat6-unit.test.js` (Section 21c–21d).

4. **Run 18 Verification, Live Critique Spot Checks & Browser Smoke**
   - `node --check lib/gemini.js lib/grid.js server.js config.js lib/chat6-unit.test.js` & `node lib/chat6-unit.test.js` (Sections 1–21): **ALL CHAT 6 UNIT TESTS PASSED**.
   - `npm test` (`scripts/verify-core.js`): **ALL HYBRID ANY-GAME VERIFICATIONS PASSED** (`2-kid-rough-doodle.png` → `quest 0.99`, `0` fixes, `0` walls opened, `hasHeroBox: false`, `9.6s`; Drift Racer `11.0s`, `0` fixes; live Brick Breaker custom `3,698` chars passed 20-frame VM pre-flight on attempt 1 in `16.3s`; stateful Coach adapt `6.7s`).
   - Live Critique 4 & 6 scenario verification:
     - `"pirate island platformer jumping across ship masts and stomping crab bots"` → *Pirate Mast Hop* (`platformer`, `10×16`, `17`-step verified climb, `0` fixes, living hero **`🦜`** instead of `🏴‍☠️`, `13.9s`).
     - Live Coach `"make the islands wider and turn my hero into a knight"` → **`hero: "🤺"`** (living knight instead of shield `🛡️`, `9.0s`).
     - `"neon brick breaker bouncing a comet ball off a hover paddle to smash rainbow crystal blocks"` → *Comet Crystal Breaker* (`custom`, `4,392` chars, **`hasZeroTimeLeft: false`**, `usesSketchWalls: false`, `0` fixes, passed 20-frame VM pre-flight on attempt 1 in `14.0s`).
   - `MEDIA_MOCK=1 npm run smoke -- --port 8086 --live`: **0 errors** across desktop (`1280×800`), phone (`390×844`), all **11 samples**, `print.html`, and live upload; visually inspected `desktop-live-screen2.png` (*Notebook Maze Dash*, `99%`, `Solver verified: 19-step path · 0 walls opened`), `desktop-live-play.png` (living `🧑‍🎨` hero, 2.5D sandstone walls, `0` deaths), `desktop-sky-jumper-play.png`, `phone-turbo-drift-play.png`, and `phone-fruit-catcher-play.png`.

### Run 16 — Backup-Key Kid-Safety Backstop, Missing-CustomGame Self-Healing, Canvas `setLineDash`/`drawBar` VM Parity & Coach Grid Hygiene

1. **Deterministic Kid-Safety Backstop for Post-Hackathon Backup Key (`lib/gemini.js`)**
   - Added `isObviouslyUnsafePrompt(text)` and wired it into `routeSketchWithDecision()` and `checkCoachRequestSafety()` / `adaptLevelWithCoach()` ONLY when `gemini-decision-1` is unavailable (`GEMINI_API_KEY_BACKUP` slot or transient Decision 1 fallback).
   - Ensures the Kid-Safety Gate (`decision.kidSafe: false` + friendly message, **zero** Gemini calls wasted) continues blocking severe real-world violence/gore/self-harm even after the hackathon lab key expires and `GEMINI_API_KEY_BACKUP` takes over — while never blocking cartoon/arcade game prompts (`water balloons`, `space lasers`, `lava`, `mini GTA`, `Fortnite`) and keeping `gemini-decision-1` authoritative on the primary key.
   - **How to test:** `node lib/chat6-unit.test.js` (Section 20a–20b).

2. **Missing-`customGame` Self-Healing, `ctx.setLineDash`/`sdk.drawBar` VM Parity & Built-In Custom Sample Verification (`lib/gemini.js`, `lib/chat6-unit.test.js`)**
   - Changed `if (isCustom && parsed?.customGame)` → `if (isCustom)` in `generateLevelFromSketch()` (`lib/gemini.js`) so if a model omits `customGame` or emits an empty `code`, it triggers `previous_interaction_id` self-healing and — on double miss — cleanly falls back to `fallbackGenre` with `finalDecision.bestEngine` and `customFallback: true` aligned.
   - Extended `smokeTestArcadeCode()` (`lib/gemini.js`) with Chrome Canvas 2D `ctx.setLineDash(segments)` validation (throws `TypeError` on non-array scalars / `RangeError` on negative or non-finite dash lengths) and `sdk.drawBar(..., ratio)` `NaN` detection (catching `0 / 0` progress bar bugs).
   - Verified all 4 built-in custom samples (`flappy-dragon`, `fruit-catcher`, `manor-detective`, `sunstone-runner`) pass the 20-frame VM pre-flight with `forbidSketchWalls: true`.
   - **How to test:** `node lib/chat6-unit.test.js` (Section 20c–20e).

3. **Coach Whitespace Row Trimming & Quantified Coin Requests (`server.js`, `lib/grid.js`)**
   - Trimmed each row (`r.trim()`) before checking `salvageableShape` in `POST /api/adapt` (`server.js`) so accidental leading/trailing whitespace around Gemini-adapted grid rows never shifts columns or fails validation. Preserved Chat 9's two `registerMediaRoutes` lines in `server.js` untouched.
   - Updated `adaptGridFallback()` in `lib/grid.js` so quantified coin/pickup requests like `"add 3 coins"`, `"add two stars"`, or `"extra 2 nitro pads"` match cleanly alongside `"add more coins"`.
   - **How to test:** `node lib/chat6-unit.test.js` (Section 20f).

4. **Run 16 Verification & Live Browser Smoke**
   - `node --check lib/gemini.js lib/grid.js server.js config.js lib/chat6-unit.test.js` & `node lib/chat6-unit.test.js`: **ALL CHAT 6 UNIT TESTS PASSED** (Sections 1–20).
   - `npm test` (`scripts/verify-core.js`): **ALL HYBRID ANY-GAME VERIFICATIONS PASSED** (`2-kid-rough-doodle.png` → `quest 0.99`, `0` fixes, `0` walls opened, `hasHeroBox: false`, `9.1s`; Drift Racer `12.5s`, `0` fixes; Brick Breaker custom `5,017` chars passed 20-frame VM pre-flight on attempt 1 in `17.3s`; stateful Coach adapt `6.6s`).
   - `MEDIA_MOCK=1 npm run smoke -- --port 8086 --live`: **0 errors** across desktop (`1280×800`), phone (`390×844`), all **11 samples**, `print.html`, and live upload; visually inspected `desktop-live-screen2.png` (*Notebook Maze Dash*, `99%`, `gemini-4-hydrogen · 11.7s`, `Solver verified: 20-step path · 0 walls opened`), `desktop-live-play.png` (crisp `✏️` hero, `0` deaths), `desktop-flappy-dragon-play.png`, `phone-sunstone-runner-play.png`, and `phone-turbo-drift-play.png`.

### Run 15 — Full `arcade.js` VM Pre-Flight Parity, Coach Open-Arena Wall Guard, Shared Request Difficulty Inference & Bespoke Palette Preservation

1. **Exact `public/arcade.js` Runtime Parity in 20-Frame Custom Arcade VM (`lib/gemini.js`)**
   - Upgraded `smokeTestArcadeCode()` in `lib/gemini.js` to match `public/arcade.js`'s real browser runtime even more closely:
     - Made `mockSdk.time` and `mockSdk.backdrop` **read-only getter properties** (mirroring `arcade.js` lines 1313–1320) so strict-mode generated games that accidentally assign `sdk.time = 0` fail pre-flight on the server and self-heal via `previous_interaction_id` instead of crashing in Chrome.
     - Added `sdk.dist(objA, objB)` object-form support (matching `arcade.js` lines 1736–1739), swapped `sdk.popup(text, x, y, color)` argument support (matching `arcade.js` lines 1697–1703), and `sdk.sprites.coinLabel`/`foeLabel` population so valid generated games never trigger false self-healing retries.
     - Added a **Play-Again restart zero-draw guard** (`restartDrawCalls === 0`) during the frame-19 restart-with-backdrop phase, catching games that leave module-level `ended = true` flags unreset in `setup(sdk)`.
   - **How to test:** `node lib/chat6-unit.test.js` (Section 19a–19c).

2. **Coach Open-Arena `forbidSketchWalls` Protection, Shared `inferDifficultyFromRequest` & Bespoke Palette Preservation (`lib/gemini.js`, `server.js`)**
   - Extended `adaptLevelWithCoach()` in `lib/gemini.js` to automatically enforce `forbidSketchWalls: !/\bsketchEntities\s*\(/.test(customGame.code)` (plus a 1-line prompt rule) whenever Coach adapts an open custom game (e.g., *Flappy Candy Dragon*, *Fruit Catcher*, *Pizza Scooter Dash*), so Coach never sneaks grey `sdk.sketchEntities().walls` maze blocks into open arenas — while keeping `.walls` allowed when adapting photo-backed custom games that already use `sdk.sketchEntities()`.
   - Exported `inferDifficultyFromRequest(request)` from `lib/gemini.js` and shared it between `adaptLevelWithCoach()` and `POST /api/adapt`'s local fallback in `server.js`: free-text Coach requests like `"make it slower and easier"` or `"add more monsters"` now guide Gemini's `target` and `difficultyChange` consistently (not just local fallbacks).
   - Fixed `POST /api/adapt` in `server.js` so echoing an unchanged `theme` without a new `palette` no longer overwrites the level's bespoke palette with `getDefaultPaletteForTheme(theme)`, and aligned `hasThemeChange` logging and honest fallback hints to `themeChanged`.
   - Updated `POST /api/level` sprite fallbacks in `server.js` to fall back through `MODE_REMIX_DEFAULTS[fallbackGenre]?.sprites` for `custom` mode before `quest`. Preserved Chat 9's two `registerMediaRoutes` lines in `server.js` untouched.
   - **How to test:** `node lib/chat6-unit.test.js` (Section 19d–19f).

3. **Run 15 Verification & Live Browser Smoke**
   - `node --check lib/gemini.js lib/grid.js server.js config.js lib/chat6-unit.test.js` & `node lib/chat6-unit.test.js`: **ALL CHAT 6 UNIT TESTS PASSED** (Sections 1–19).
   - `npm test` (`scripts/verify-core.js`): **ALL HYBRID ANY-GAME VERIFICATIONS PASSED** (`2-kid-rough-doodle.png` → `quest 0.99`, `0` walls opened, `hasHeroBox: false`, `11.9s`; Drift Racer `10.2s`; Brick Breaker custom `3,975` chars passed 20-frame VM pre-flight on attempt 1 in `21.9s`; stateful Coach adapt `8.0s`).
   - Live Run 15 spot checks:
     - `samples/3-simple-box-sketch.png` → *Lantern Maze Dash*, `quest (0.95)`, `gemini-4-hydrogen`, `heroBox: null`, `8.6s`.
     - Live Coach on `flappy-dragon` (`"make it slower and easier with an ocean theme"`) → `difficultyChange: "easier"`, `theme: "ocean"`, `usesSketchWalls: false`, `smokeTested: true` on attempt 1 in `16.8s`.
   - `MEDIA_MOCK=1 npm run smoke -- --port 8086 --live`: **0 errors** across desktop (`1280×800`), phone (`390×844`), all **11 samples**, `print.html`, and live upload; visually inspected `desktop-live-screen2.png` (*Notebook Maze Quest*, `99%`, `gemini-4-hydrogen · 10.8s`, `Solver verified: 17-step path · 0 walls opened`), `desktop-live-play.png` (crisp `✏️` hero, `0` deaths), `desktop-flappy-dragon-play.png`, `phone-fruit-catcher-play.png`, and `phone-manor-detective-play.png`.

### Run 14 — Hardened No-Sketch Custom Wall Guard, `ctx.drawImage`/Early-Lose VM Parity, Human-in-Control `preserveGoalPosition`, Theme-Flexible Blaster & Drawn-Character `heroBox` Verification

1. **Runtime-Enforced No-Sketch Wall Guard, `ctx.drawImage`/`rotate`/`scale` Parity & Early-Lose Guard in 20-Frame VM Pre-Flight (`lib/gemini.js`)**
   - Added a `forbidSketchWalls` runtime invariant to `smokeTestArcadeCode()` (automatically enabled in `generateLevelFromSketch()` whenever `!imageBuffer`, while staying `false` for photo-backed custom games and `/api/adapt`): attaches a property getter to `sdk.sketchEntities().walls` so if Gemini ignores the no-sketch prompt guard and reads `.walls` on a text-only custom build, the VM rejects it immediately and triggers `previous_interaction_id` self-healing before reaching Chrome.
   - Added Chrome Canvas 2D runtime parity for `ctx.drawImage(img, ...coords)` (throws `TypeError` with an actionable `sdk.drawSprite` / `if (sdk.backdrop)` hint if a string emoji or `null`/`undefined` is passed instead of a `CanvasImageSource`, while allowing guarded `sdk.backdrop` draws) plus finite-number checks on `ctx.rotate`, `ctx.scale`, `ctx.quadraticCurveTo`, and `ctx.bezierCurveTo`.
   - Added an early instant-defeat guard (`sdk.lose()` firing within `<= 0.25s` of active play) and raised the VM execution timeout from `450ms` to `1200ms` so heavy CPU contention never false-timeouts healthy 20-frame custom games while infinite loops still abort rapidly.
   - **How to test:** `node lib/chat6-unit.test.js` (Section 18 verifies text-only `sketchEntities().walls` self-healing vs photo-backed allowance, `ctx.drawImage(emoji)` rejection vs guarded `sdk.backdrop` pass, `ctx.rotate(NaN)`, and `<= 0.25s` `sdk.lose()` rejection).

2. **Explicit-Mode Decision Alignment, Custom Fallback Honesty & Theme-Flexible Blaster Prompts (`lib/gemini.js`, `server.js`)**
   - Updated `finalDecision` in `generateLevelFromSketch()` so explicit mode picks (`preferredMode !== "auto"`) always report `confidence: 1.0` (additively preserving `routerConfidence: decision.confidence` and `routerBestEngine`), preventing Screen 2 from ever showing a misleading `< 75% confidence · gemini-4-hydrogen` badge on explicit-mode parallel builds; also aligned `finalDecision.bestEngine = parsed.gameMode` + `customFallback: true` if a custom game falls back to `fallbackGenre` after both attempts fail.
   - Generalized `genreGuidance.blaster` in `lib/gemini.js` beyond outer-space UFOs so non-space blaster ideas (e.g. snowball forts, backyard treehouse water balloons) pick matching worlds (`coastal`, `moss`, `jungle`) and sprites.
   - Updated `POST /api/level` in `server.js` to use `MODE_REMIX_DEFAULTS[chosenMode].sprites` as fallback emojis when Gemini omits or emits plain ASCII words for sprites (so racer/blaster/platformer builds never fall back to maze fox/coin emojis). Preserved Chat 9's two `registerMediaRoutes` lines in `server.js` untouched.
   - **How to test:** `node lib/chat6-unit.test.js` (Section 18).

3. **Human-in-Control `preserveGoalPosition` for Screen 2 & Coach + Request-Aware Local Coach Scaling (`lib/grid.js`, `server.js`)**
   - Added optional `preserveGoalPosition = false` to `validateGrid()` (`lib/grid.js`) and passed `preserveGoalPosition: true` from `POST /api/validate`, `POST /api/adapt`, and `adaptGridFallback()`: Gemini-generated platformers (`POST /api/level`) still auto-elevate trivial `< 8`-step climbs (preferring empty `.` ledge tiles over `o` coins), while kids manually placing Goal `F` in Screen 2's Tap-to-Fix editor or running Coach never have their hand-placed `F` relocated!
   - Improved `adaptGridFallback()` `"add coins"` in `platformer` mode to prioritize reachable ledge-adjacent tiles instead of high ceiling corners, and updated `POST /api/adapt`'s local fallback in `server.js` to infer `easier`/`harder` from free-text `request` strings so `difficultyScale` (`0.8` / `1.22`) and `tunePhysicsFallback()` respond accurately even during transient Gemini outages.
   - Added `__resetRateLimitForTest()` export in `server.js` + `server.keepAliveTimeout = 60000` in `lib/chat6-unit.test.js` so the 18-section HTTP unit test suite never hits the 30-req/min rate limit or Node's 5s idle keep-alive `ECONNRESET`.
   - **How to test:** `node lib/chat6-unit.test.js` (Sections 1–18).

4. **Run 14 Live Gemini Accuracy, `heroBox` Dual Verification & Live Browser Smoke**
   - **5/5 live Gemini builds verified:**
     - `samples/1-grid-maze.png` (plain `'P'`/`'F'`): *Midnight Maze Runner*, `quest (0.99)`, `heroBox: null`, `goalBox: null`, `0` walls opened, `10.4s` (zero literal letter-`'P'` cropping!).
     - Drawn cat-face hero + drawn red flag doodle PNG (`320×240`): *Fox's Golden Coin Maze*, `quest (0.98)`, **pixel-accurate `heroBox: [535, 140, 785, 285]` and `goalBox: [160, 795, 405, 900]`**, `solvable: true`, `0` fixes, `13.3s` (proving drawn characters/flags still cut out cleanly while plain `'P'`/`'F'` stay `null`!).
     - `"snowball blaster fort battle against cheeky snowmen"`: *Snowball Fort Blaster*, `blaster (0.98)`, **`theme: "coastal"`**, `🧤`/`☕`/`⛄`/`🏠` (*Cocoa Mugs* / *Cheeky Snowmen*), `0` fixes, `8.5s`.
     - `"gully cricket super over batting challenge"`: *Gully Cricket Super Over*, `custom (1.00)`, `3,941` chars JS, **`usesSketchWalls: false`**, passed 20-frame VM pre-flight on attempt 1 in `17.7s`.
     - `"a sneaky cat chasing glowing laser dots in a cozy living room"`: *Cozy Cat Laser Chase*, `custom (0.92)`, `4,091` chars JS, **`usesSketchWalls: false`**, passed 20-frame VM pre-flight on attempt 1 in `16.8s`.
   - `node --check lib/gemini.js lib/grid.js server.js config.js lib/chat6-unit.test.js` & `node lib/chat6-unit.test.js`: **ALL CHAT 6 UNIT TESTS PASSED** (Sections 1–18).
   - `npm test` (`scripts/verify-core.js`): **ALL HYBRID ANY-GAME VERIFICATIONS PASSED** (`2-kid-rough-doodle.png` → `quest 0.99`, `0` fixes, `0` walls opened, `hasHeroBox: false`, `13.1s`; Drift Racer `12.0s`; Brick Breaker custom `3,977` chars passed 20-frame VM pre-flight on attempt 1 in `16.9s`; stateful Coach adapt `10.1s`).
   - `MEDIA_MOCK=1 npm run smoke -- --port 8086 --live`: **0 errors** across desktop (`1280×800`), phone (`390×844`), all **11 samples**, `print.html`, and live upload; visually inspected `desktop-live-screen2.png` (*Notebook Maze Quest*, `99%`, `gemini-4-hydrogen · 12.4s`, `Solver verified: 21-step path · 0 walls opened`), `desktop-live-play.png` (crisp `✏️` hero, no cropped `'P'`, `0` deaths), `desktop-star-blaster-play.png`, `phone-sky-jumper-play.png`, and `phone-sunstone-runner-play.png`.

### Run 13 — Critique 2 & 3 (`0338`/`0423`) Chat 6 Fixes, Chrome Canvas 2D VM Parity, Runaway Hurt Guard, Routing Precedence & Honest Coach Custom Revert

1. **Critique 2 (`0338`) & Critique 3 (`0423`) Chat 6 Fixes — Calibrated Auto-Mode Neon Escalation, Zero-Sketch Custom Wall Prohibition & Platformer Short-Climb Guard (`lib/gemini.js`, `lib/grid.js`)**
   - **Critique-0338 #3 & Critique-0423 #2 (Calibrated `gemini-decision-1` & `< 0.75` Neon Escalation on ALL `auto` builds):** Changed `canRunInParallel` in `generateLevelFromSketch()` from `Boolean(explicitMode || (!imageBuffer && keywordMode))` to **`Boolean(explicitMode)`** (matching `SESSIONS.md` line 291: skip Decision 1 wait only when a mode is chosen). In `preferredMode === "auto"` (both photo and typed text), `generateLevelFromSketch()` now awaits `routeSketchWithDecision` (`~0.4–1.1s`), honors `decision.bestEngine` whenever `decision.source === "gemini-decision-1"` (never letting local regexes contradict Screen 2's Decision card), enforces `parsed.gameMode = targetMode` for built-in engines, removes standalone `\bgravity\b` from `inferKeywordMode` (so `"zero gravity"` never triggers `platformer`), and ALWAYS runs the `< 0.75` `gemini-4-neon` escalation check (`decision.escalated: true`).
   - **Critique-0338 #5 & Critique-0423 #6 (Zero grey maze border blocks in no-sketch custom games + generous hitboxes):** Added unmistakable before-and-after prompt guards around `ARCADE_SDK_SPEC` when `!hasImage` forbidding `sdk.sketchEntities().walls` / perimeter tile borders on text-only custom games, and reinforced generous pickup/clue hitboxes (`>= 28px`) and wide lanes with `4–5` hits/grace.
   - **Critique-0338 #3 Part 2 (Platformer short-climb guard):** Added a post-repair check in `validateGrid()` (`lib/grid.js`) so full-sized platformer grids (`rows >= 7 && cols >= 10`) with trivial `< 8`-step climbs automatically elevate Goal `F` to the farthest reachable upper ledge (`>= 8` steps).
   - **Live-verified all 3 Critique prompts:**
     - `"space squid splashing neon paintballs at grumpy asteroid robots in zero gravity"` → *Space Squid Paintball*, `bestEngine: "blaster" (0.94)`, `mode: "blaster"`, `gemini-4-hydrogen`, `8.7s` (zero Decision/Mode contradiction).
     - `"mini GTA city chase delivering hot pizzas while dodging traffic cones"` → *Pizza Scooter Chase*, `bestEngine: "custom" (0.99)`, `mode: "custom"`, `2,695` chars, **`usesSketchEntities: false`** (zero 56 grey maze blocks), `smokeTested: true` on attempt 1 in `10.7s`.
     - `"water balloon blaster defending a treehouse from cheeky robot squirrels"` → *Treehouse Splash Blaster*, `bestEngine: "blaster" (0.98)`, `mode: "blaster"`, `10.4s` (and Section 17 unit test verifies text-only `auto` `< 0.75` escalates to `gemini-4-neon`).
   - **How to test:** `node lib/chat6-unit.test.js` (Section 17 covers text-only `< 0.75` Neon escalation, zero-gravity Decision 1 alignment, no-sketch wall prohibition, and `< 8`-step platformer goal elevation).

2. **Chrome Canvas 2D Gradient/`roundRect` VM Parity & Runaway `sdk.hurt()` Cooldown Guard (`lib/gemini.js`)**
   - Extended `createMockCanvasCtx()` in `lib/gemini.js` with real Chrome Canvas 2D runtime error parity:
     - `ctx.createLinearGradient` / `ctx.createRadialGradient` / `ctx.createConicGradient` throw `TypeError` on non-finite coordinates, `createRadialGradient` throws `RangeError` on negative radii, and `grad.addColorStop` throws `RangeError` on out-of-range offsets (`< 0` or `> 1` or `NaN`).
     - `ctx.roundRect` throws `RangeError` on negative corner radii, and `ctx.fillRect`, `ctx.strokeRect`, `ctx.clearRect`, `ctx.rect`, `ctx.moveTo`, `ctx.lineTo`, and `ctx.translate` flag `NaN`/`Infinity` coordinates.
   - Added a runaway damage-loop guard to `smokeTestArcadeCode()`: if `sdk.hurt()` fires `>= 8` times during the `0.8s` active-play phase (missing invulnerability cooldown / 60-deaths-per-second collision loop), pre-flight rejects the code with an actionable cooldown repair hint and triggers `previous_interaction_id` self-healing before reaching the browser. Also sets `sdk.difficultyScale = 1.22` during the Play-Again restart phase to verify Coach harder-scaling readiness.
   - **How to test:** `node lib/chat6-unit.test.js` (Section 16 verifies negative `createRadialGradient`/`roundRect`, `NaN` `createLinearGradient`/`fillRect`, out-of-range `addColorStop`, runaway `sdk.hurt()` rejection, and fair `1.0s`-cooldown pass).

3. **Keyword Routing Precedence Fix & Expanded Kid Genres (`lib/gemini.js`)**
   - Fixed a keyword-routing precedence bug in `inferKeywordMode()` where generic secondary phrases like `"dodge the oil slicks"`, `"dodge the slimes"`, `"catch falling stars"`, or `"puzzle"` matched `custom` before checking explicit `racer`, `platformer`, or `blaster` keywords (used on backup-key/local fallbacks).
   - Reordered matching cleanly into: (1) explicit `maze`/`labyrinth` guard → `gemini-decision-1`, (2) unambiguous named custom genres (fixing `pac[-\s]?man` with space + adding `skate park`, `target practice`, `balloon fight`, `sushi/taco chef`, `donut/coffee/taco shop`, plus `Pac-Man / pellet chomper` in `best_engine.criteria.custom`), (3) built-in 60fps engines (`racer`, `platformer`, `blaster`), and (4) generic `dodge the`/`avoid falling`/`puzzle` fallback → `custom`.
   - **How to test:** `node lib/chat6-unit.test.js` (Section 16) and live verification (`"car racing game where you dodge the oil slicks"` → *Slick Track Speedway*, `racer`, `10.5s`; `"pac man snack chomper"` → *Snack Chomper Maze*, `custom`, `3,794` chars passed 20-frame VM pre-flight in `11.5s`).

4. **Honest Coach Custom-Code Revert Handling, Single-Line Label Hygiene, Deterministic Parallel Test & Platformer `F`-Floor Protection (`server.js`, `lib/grid.js`, `lib/chat6-unit.test.js`)**
   - Updated `POST /api/adapt` in `server.js` so if `safeMode === "custom"` and `updatedCustomCode` fails validation on both attempts (preserving the original verified `customGame.code` with tuned `difficultyScale`), the response never returns Gemini's unapplied `data.hint` claiming code changes landed; instead it returns a truthful Coach hint describing what actually changed (pace, theme, sprites) and appends `"Preserved verified custom game code with tuned difficultyScale"` to `verification.checks`.
   - Applied `cleanSingleLine()` across `coinLabel`, `foeLabel`, `sketchNotes`, `voiceSummary`, `customGame.genreLabel`, and `customGame.controlsHint` in `server.js` so stray newlines never break UI chips. Preserved Chat 9's two `registerMediaRoutes` lines in `server.js` untouched.
   - Updated `adaptGridFallback()` in `lib/grid.js` to protect `F`'s supporting `#` ledge during `platformer` `"easier"` wall openings and added request-aware `"wider"` / `"fewer walls"` / `"open up"` handling.
   - Replaced the timing-sensitive `elapsed < 225ms` check in `lib/chat6-unit.test.js` with a deterministic concurrency overlap assertion (`genStartedWhileDecisionPending === true`) so heavy Windows CPU load never causes flaky unit test failures.
   - **How to test:** `node lib/chat6-unit.test.js` (Sections 1–17).

5. **Run 13 Verification & Live Browser Smoke**
   - `node --check lib/gemini.js lib/grid.js server.js config.js lib/chat6-unit.test.js` & `node lib/chat6-unit.test.js`: **ALL CHAT 6 UNIT TESTS PASSED** (Sections 1–17).
   - `npm test` (`scripts/verify-core.js`): **ALL HYBRID ANY-GAME VERIFICATIONS PASSED** (`2-kid-rough-doodle.png` → `quest 0.99`, `0` fixes, `0` walls opened, `hasHeroBox: false`, `10.5s`; Drift Racer `9.7s`; live Brick Breaker custom `4,224` chars passed upgraded 20-frame VM pre-flight on attempt 1 in `16.5s`; stateful Coach adapt `9.3s`).
   - `MEDIA_MOCK=1 npm run smoke -- --port 8086 --live`: **0 errors** across desktop (`1280×800`), phone (`390×844`), all **11 samples**, `print.html`, and live upload; visually inspected `desktop-live-screen2.png`, `desktop-live-play.png`, `desktop-sky-jumper-play.png`, `desktop-manor-detective-play.png`, `phone-turbo-drift-play.png`, and `phone-flappy-dragon-play.png`.

### Run 12 — 20-Frame (~0.9s) Spawner/Canvas Pre-Flight VM, Explicit-Mode Decision Alignment, Mobile Audio MIME Resilience & Platformer Floor Guard

1. **20-Frame (~0.9s) Custom Arcade VM Pre-Flight & Chrome Canvas Parity (`lib/gemini.js`, `server.js`)**
   - Upgraded `smokeTestArcadeCode()` in `lib/gemini.js` from 5 frames (`0.08s`) to **20 frames (`~0.9s`)**: after frame-0 preview (`dt=0.0001`), action tap, and drag/release, the sandbox now runs 16 sustained active-play ticks (`dt=0.05`, `+0.80s` across cycling inputs) before the Play-Again restart + `sdk.backdrop` verification phase. This crosses the `0.35s–0.85s` first-spawn timer threshold in Flappy, Catcher, Runner, Shooter, and Whack-a-Mole games, catching latent spawner/collision `TypeError`/`ReferenceError` bugs server-side and self-healing them via `previous_interaction_id` before reaching the browser.
   - Added real browser Canvas 2D geometry parity to `createMockCanvasCtx()` (`ctx.arc`, `ctx.ellipse`, `ctx.arcTo` throw `RangeError` on negative radii and flag non-finite coordinates, matching Chrome's `IndexSizeError`) plus negative-radius checks on `sdk.circle`/`sdk.shadow`, non-finite `angle` checks on `sdk.drawHero`/`sdk.drawSprite`, and `NaN`/`Infinity` checks on `sdk.hud({ score, total, deaths, timeLeftSec })`.
   - Updated `verification.checks` on `/api/level` and `/api/adapt` to report `"Custom ArcadeSDK 20-frame sandbox test passed"`. Preserved Chat 9's two `registerMediaRoutes` lines in `server.js` untouched.
   - **How to test:** `node lib/chat6-unit.test.js` (Section 15 verifies latent `0.55s` spawner crash detection, negative `sdk.circle`/`ctx.arc` radius rejection, `sdk.hud` `NaN` rejection, and `NaN` angle detection).

2. **Explicit-Mode Decision Card Alignment, Expanded 2025–26 Kid Routing & TTS Hygiene (`lib/gemini.js`)**
   - Updated `finalDecision` in `generateLevelFromSketch()` so when the player explicitly selects a mode (`preferredMode !== "auto"`, e.g. clicking **"Any game ✨"** Remix on a maze sketch or picking a Create mode pill), `decision.bestEngine` aligns with `explicitMode` (`confidence: 1.0`, while additively preserving `routerBestEngine` and `modeOverride: true`) so Screen 2's Decision chip never contradicts the running engine.
   - Expanded `inferKeywordMode()` and `best_engine.criteria.custom` with natural 2025–26 kid phrasing (`red light green light`, `cooking pizza/burger/cake`, `pizza/cake/ice cream maker`, `virtual pet`/`adopt a pet`, `jetpack`, `snowboard`/`skating`, `dino jump`/`t-rex runner`, `marble shooter`, `avoid falling`, `card matching`, plus expanded `catch(ing)` targets like `flies`/`bugs`/`butterflies`/`bubbles`/`gifts` so `"jumping frog catching flies"` never misroutes into `platformer`).
   - Merged updated Coach sprite emojis into `adaptSmokeOpts` during custom-game Coach adaptation, and stripped stray markdown markers (`**`, `__`, `` ` ``) and newlines in `synthesizeSpeech()` so `POST /api/tts` narration sounds natural and caches cleanly.
   - **How to test:** `node lib/chat6-unit.test.js` (Section 15) and live checks (`"jumping frog catching flies in a pond"` → *Lilypad Frog Hop*, `custom`, `3,537` chars passed 20-frame VM pre-flight on attempt 1 in `14.7s`; `samples/1-grid-maze.png` + `preferredMode: "custom"` → *Lantern Maze Dash*, `bestEngine: "custom"`, `routerBestEngine: "quest"`, `modeOverride: true`, `2,855` chars in `15.4s`).

3. **Mobile `video/webm` Audio Resilience, Coach Omitted-Sprite Guard & Platformer `P`-Floor Protection (`server.js`, `lib/grid.js`)**
   - Updated `multer` `fileFilter`, `normalizeAudioMime()`, and `parseDataUrl()` in `server.js` so mobile `MediaRecorder` audio uploads tagged as `video/webm` or `video/mp4` (or `application/octet-stream` with audio extension) are accepted and normalized to `audio/webm` / `audio/mp4` on `/api/voice` and `/api/level` instead of failing with HTTP 400.
   - Fixed `POST /api/adapt` sprite merging so an invalid ASCII word (e.g. `heroEmoji: "knight"`) returns `null` from `sanitizeSpriteEmoji` and never overwrites a client sprite when `sprites` wasn't supplied in the request body; cleaned stray newlines in `title`, `story`, and `hint`.
   - Hardened `repairPlatformerLevel()` in `lib/grid.js` with `isPlayerFloor(x, y)` guards across every stepping-stone, jump-arc, and wall-breach clearing loop so `P`'s supporting `#` tile is never deleted during complex platformer repairs.
   - **How to test:** `node lib/chat6-unit.test.js` (Section 15).

4. **Run 12 Verification & Live Browser Smoke**
   - `node --check lib/gemini.js lib/grid.js server.js config.js lib/chat6-unit.test.js` & `node lib/chat6-unit.test.js`: **ALL CHAT 6 UNIT TESTS PASSED** (Sections 1–15).
   - `npm test` (`scripts/verify-core.js`): **ALL HYBRID ANY-GAME VERIFICATIONS PASSED** (`2-kid-rough-doodle.png` → `quest 0.99`, `0` fixes, `0` walls opened, `hasHeroBox: false`, `12.9s`; Drift Racer `9.1s`; live Brick Breaker custom `3,867` chars passed 20-frame VM test on attempt 1 in `14.6s`; stateful Coach adapt `7.5s`).
   - `MEDIA_MOCK=1 npm run smoke -- --port 8086 --live`: **0 errors** across desktop (`1280×800`), phone (`390×844`), all **11 samples**, `print.html`, and live upload; visually inspected `desktop-live-screen2.png` (`Maze Quest · 99% confidence`, `gemini-4-hydrogen · 14.2s`, `Solver verified: 19-step path · 0 walls opened`, pixel-faithful trace, no cropped `'P'`), `desktop-live-play.png`, `desktop-fruit-catcher-play.png`, and `phone-turbo-drift-play.png`.

### Run 11 — 5-Frame Custom Arcade VM Pre-Flight (Restart + Backdrop + Timer Guards), Photo+Audio Routing, Coach Context & Smart Fallback Solver

1. **5-Frame Custom Arcade VM Pre-Flight, Timer Hygiene & Bounding-Box Aspect Guard (`lib/gemini.js`, `server.js`)**
   - Upgraded `smokeTestArcadeCode()` in `lib/gemini.js` from 4 frames to **5 frames**: after the initial 4 frames (`dt=0.0001` preview, action tap, directional drag/pointer release, mobile `dt=0.05` idle), the sandbox now resets `sdk.state = {}` and `sdk.time = 0`, attaches a loaded mock `sdk.backdrop` (`640×360`), and re-runs `setup(sdk)` + frame-4 preview (`dt=0.0001`) — mirroring `public/arcade.js`'s exact `rerenderPreviewFn` (when Chat 9's art arrives) and Play Again restart lifecycle. Also synced `mockSdk.time` (accumulating `dt` each frame) and `input.pointer.justReleased` with Chat 5's latest `lib/arcade-prompt.js` so custom games using `Math.sin(sdk.time * ...)` never hit false `NaN` coordinate failures.
   - Extended non-finite (`NaN`/`Infinity`) coordinate detection to `sdk.particles`, `sdk.burst`, and `sdk.popup` in addition to all draw calls, and blocked runaway `setInterval`/`setTimeout`/`requestAnimationFrame` calls in `FORBIDDEN_ARCADE_PATTERNS` so generated custom games never leak timers across pauses/restarts.
   - Added explicit `dt`-timer and clean `setup(sdk)` restart guidance to `genreGuidance.custom` and `adaptLevelWithCoach` (`NEVER use Date.now() or performance.now() for gameplay clocks — accumulate dt so Start Screen and Pause stay frozen`), preventing the Critique-0254 pre-start countdown drift bug. Live-verified on `"hungry frog catching falling boba pearls while dodging spicy chilies"` → *Boba Hop* (`custom`, `gemini-4-hydrogen`, `2,626` chars, `smokeTested: true`, `usesDateNow: false`, `12.6s`).
   - Added an aspect-ratio guard (`Math.max(w/h, h/w) > 4.5`) in `sanitizeBoundingBox()` so stretched horizontal wall lines or notebook margin lines are never cropped into doodle sprites.
   - Updated `verification.checks` on `/api/level` and `/api/adapt` to report `"Custom ArcadeSDK 5-frame sandbox test passed"`. Preserved Chat 9's two `registerMediaRoutes` lines in `server.js` untouched.
   - **How to test:** `node lib/chat6-unit.test.js` (Section 14 covers timer/RAF rejection, backdrop-load crash detection, Play-Again restart crash detection, `NaN` particle guard, and wall-line bounding-box rejection).

2. **Photo+Audio 5-Genre Routing, Racing vs. Delivery Disambiguation & Full Coach Theme/Sprite Context (`lib/gemini.js`)**
   - Fixed `wantsMazeVariant` in `routeSketchWithDecision` (`Boolean(audioBuffer && !imageBuffer)` plus explicit variant keywords) so **Photo + Voice** uploads (`DEMO.md` Step 1) keep the crisp 5-genre criteria and avoid 4-way maze probability splitting into slow Neon escalation.
   - Fixed `inferKeywordMode` so explicit racing ideas containing `"pizza delivery"` (e.g. `"pizza delivery scooter racing through busy city streets"`) route to `racer` while non-racing `"pizza delivery chase"` / `"mini GTA"` stays `custom`; added `"whack a mole"`, `"road crossing"`, and `"traffic dodge"` → `custom`. Live-verified `"pizza delivery scooter racing through busy city streets"` → *Pizza Scooter Dash* (`racer`, 2 laps, `gemini-4-hydrogen`, `9.1s`).
   - Fixed `adaptLevelWithCoach` to actually pass `theme` and `sprites` (`Current sprites: ...`) into `promptText` so Coach sees the live theme and emojis during free-text requests. Live-verified `"change my hero to a dinosaur and keep the space vibe"` → `heroEmoji: "🦖"`, `theme: "space"`, `7.4s`.
   - **How to test:** `node lib/chat6-unit.test.js` (Section 14) and live `POST /api/level` + `POST /api/adapt`.

3. **Platformer Post-Grounding Spawn Safety & Smarter Local Fallback Adapter (`lib/grid.js`)**
   - Widened post-grounding spawn safety in `repairPlatformerLevel()` from `manhattan <= 1` to `manhattan <= 2`, preventing a floating `P` that drops down onto a platform from landing 2 tiles from a patrolling slime or lava hazard.
   - Upgraded `adaptGridFallback()`:
     - Added request-aware `"add lava"` / `"lava floor"` support for `platformer` mode (adds bottom-row lava basin `'x'` tiles safely away from `P` and `F`).
     - Protected `P`'s supporting `'#'` tile during `"easier"` wall openings in `platformer` mode.
     - Fixed `"harder"` foe placement so `platformer` places new foes on standable `'#'`-supported tiles (never floating in the top-left sky) and maze/arena modes pick reachable, spaced floor tiles outside `P`'s unobstructed same-row/col line-of-sight `<= 4` so newly added foes survive `validateGrid`.
   - **How to test:** `node lib/chat6-unit.test.js` (Section 14).

4. **Run 11 Verification & Live Browser Smoke**
   - `node --check lib/gemini.js lib/grid.js server.js config.js lib/chat6-unit.test.js` & `node lib/chat6-unit.test.js`: all unit, 5-frame VM pre-flight, solver, routing, Coach context, failover & HTTP endpoint tests passed.
   - `npm test` (`scripts/verify-core.js`): all unit & live Gemini checks passed (`2-kid-rough-doodle.png` → `quest 0.97`, `0` fixes, `0` walls opened, `hasHeroBox: false`, `11.8s`; Drift Racer `8.7s`; live Brick Breaker custom `4,039` chars passed 5-frame VM test on attempt 1 in `16.7s`; stateful Coach adapt `7.6s`).
   - `npm run smoke -- --port 8086 --live`: **0 errors** across desktop (`1280×800`), phone (`390×844`), all **11 samples**, `print.html`, and live upload; visually inspected `desktop-live-screen2.png` (`Maze Quest · 98% confidence`, `Solver verified: 19-step path · 0 walls opened`), `desktop-live-play.png` (crisp runner emoji hero, warm lantern palette, 0 deaths), `desktop-sky-jumper-play.png`, and `phone-sunstone-runner-play.png`.

### Run 10 — Critique-0254 Fixes (All 4 Chat 6 Items), 4-Frame Custom Arcade VM Pre-Flight, Genre Disambiguation, Zero Soft-Lock Blaster/Chase Solver & Coach Sprite Swaps

0. **All 4 Chat 6 Items from `reviews/critique-0254.md` Fixed & Live-Verified (`lib/gemini.js`, `lib/grid.js`)**
   - **Issue #1 (`heroBox`/`goalBox` no longer crops plain `'P'`/`'F'` letters):** Removed `(or P)` and `(or F)` from `LEVEL_PROPERTIES` and `boxGuidance` in `lib/gemini.js`, instructing Gemini to return `heroBox`/`goalBox` ONLY for actual illustrated character/creature/car/spaceship/flag/castle doodles and `[]` for plain `'P'`/`'F'` markers. Live-verified on `samples/3-simple-box-sketch.png` and `samples/2-kid-rough-doodle.png` (`heroBox: null`, `goalBox: null`, crisp themed emoji hero in `desktop-live-play.png` instead of a floating cropped letter `'P'`).
   - **Issue #2 (No 4-way maze confidence split in `gemini-decision-1`):** Collapsed `routeSketchWithDecision` `best_engine.criteria` to the **5 visually distinct genres** (`racer`, `platformer`, `blaster`, `custom`, `quest`) unless the prompt (or audio clip) asks for `treasure`/`chase`/`rush` variants. Live-verified on `samples/3-simple-box-sketch.png`: routed cleanly to `quest` at **`0.96` confidence** on fast `gemini-4-hydrogen` in **`9.2s`** (down from `0.52` split / `16.3s` false Neon escalation).
   - **Issue #7 (Obby / Lava-Floor Platformer Basins + Safe-Landing Solver):** Added explicit obby/lava/pit guidance to `genreGuidance.platformer` in `lib/gemini.js`, updated `isStandable()` in `lib/grid.js` to exclude `'x'` hazard tiles, and updated `repairPlatformerLevel()` so wide lava basins (`>4` tiles) rise safe `'#'` island stepping stones instead of nudging `'x'` onto landing cells. Live-verified on `"lava floor obby parkour where I jump across floating clouds to rescue a puppy"` → *Cloud Hop Lava Rescue* (`solvable: true`, elevated start platform, floating cloud ledges, and an **11-tile bottom lava basin** `####xxxxxxxxxxx#`).
   - **Issue #8 (Zero Maze Spawn-Camping):** Expanded `validateGrid` spawn-safety in `lib/grid.js` to clear foes within `manhattan <= 2` of `P`, plus any unobstructed same-row/column maze foe within distance `<= 4` of `P` (`quest`/`treasure`/`chase`/`rush`).
   - **How to test:** `node lib/chat6-unit.test.js` (Section 13 covers all 4 critique fixes), `npm test`, and `npm run smoke -- --port 8086 --live`.

1. **4-Frame Isolated VM Pre-Flight Guards for Custom Games (`lib/gemini.js`, `server.js`)**
   - Upgraded `smokeTestArcadeCode()` in `lib/gemini.js` from 3 frames to **4 frames** (adding a `dt=0.05` mobile max-dt idle frame) and added 3 high-signal silent-bug detectors before custom code ever reaches the browser:
     - **Frame-0 instant `sdk.win()` guard:** catches empty-collectible/enemy instant-victory bugs on frame 0 alongside `sdk.hurt()` and `sdk.lose()`.
     - **Non-finite (`NaN`/`Infinity`) spatial coordinate guard:** intercepts `NaN` / `Infinity` passed to `sdk.drawHero`, `sdk.drawSprite`, `sdk.rect`, `sdk.circle`, `sdk.line`, `sdk.drawBlock3D`, `sdk.shadow`, `sdk.text`, or `sdk.drawBar` (catching classic `dx / Math.hypot(dx, dy)` divide-by-zero vanishing-hero bugs).
     - **Blank-canvas zero-draw guard:** tracks drawing invocations across both `sdk.*` helpers and raw `sdk.ctx` draw methods (`fillRect`/`fill`/`stroke`/`fillText`/`drawImage`) and rejects games that draw nothing across all 4 frames.
   - Updated both `generateLevelFromSketch` and `adaptLevelWithCoach` self-healing repair prompts with explicit guidance for these guards, and updated `verification.checks` to report `"Custom ArcadeSDK 4-frame sandbox test passed"`.
   - **How to test:** `node lib/chat6-unit.test.js` (covers frame-0 `sdk.win()`, `NaN` coordinate detection, zero-draw blank canvas rejection, and live self-healing checks) and live `POST /api/level` custom builds.

2. **Keyword Disambiguation & India/Global Youth Genre Coverage (`lib/gemini.js`)**
   - Fixed a keyword-routing false positive in `inferKeywordMode()` where bare `\bcatch(ing)?\b` and `\bbounce\b` hijacked platformer and racer prompts (e.g., `"platformer where you jump and bounce on slimes"`, `"race car track where you catch boost pads"`) into `custom` before checking `racer`/`platformer`/`blaster`. Tightened them to context-specific catcher/bounce-ball phrases while keeping `"catch falling stars"` / `"fruit catcher"` / `"bouncing ball paddle game"` routing straight to `custom`.
   - Expanded `inferKeywordMode`, `best_engine.criteria`, and `KID_SAFE_INSTRUCTIONS` with popular India & global ages 7–14 themes (`floor is lava`, `auto rickshaw` / `tuk tuk`, `go kart`, `rally`, `gully cricket`, `kho kho`, `kite flying` / `patang`, `saanp seedhi`, `chai shop`, `dosa shop`, `pani puri shop`, `food truck`, `boba shop`, `claw machine`).
   - **Verified 5/5 live on `gemini-decision-1` (all `confidence: 1.00`, `kidSafe: true`):**
     - `"platformer where you jump and bounce on slimes"` → `platformer (1.00)`
     - `"auto rickshaw speedway race"` → `racer (1.00)`
     - `"floor is lava jump tower"` → `platformer (1.00)`
     - `"kite flying patang festival"` → `custom (1.00)`
     - `"pani puri shop cooking game"` → `custom (1.00)`
   - Live custom build (`"kite flying patang festival in the sunset sky where you collect wind stars"`): `"Sunset Patang Festival"`, `custom`, `gemini-4-hydrogen`, `3,236` chars, `smokeTested: true` on attempt 1 in `15.6s`, muted sunset plum/gold palette (`#2B2238`/`#D49C68`).
   - **How to test:** `node lib/chat6-unit.test.js` and live `POST /api/level` requests.

3. **Zero Soft-Lock Space Blaster & Chase Solver + Optional Coach Sprite Emoji Swaps (`lib/grid.js`, `lib/gemini.js`, `server.js`)**
   - Added 0-1 BFS reachability opening (`minimalWallBreachPath`) for every `x` target in `blaster` mode inside `validateGrid()` (`lib/grid.js`), preventing sealed-room UFOs from permanently soft-locking the `F` warp gate, and reported `"All N blaster targets reachable"` in `verification.checks`.
   - Added a sealed-pocket unsealing check for `chase` mode so Monster Tag chasers are never trapped behind closed walls.
   - Added optional, strictly additive sprite emoji swap fields (`heroEmoji`, `coinEmoji`, `foeEmoji`, `goalEmoji`) to `ADAPT_SCHEMA` and `POST /api/adapt` (`server.js`, sanitized via `sanitizeSpriteEmoji` against ASCII word leaks) so kids can ask Coach `"make my hero a dinosaur and turn the coins into pizzas"` (verified live in `5.9s` → `heroEmoji: "🦖"`, `coinEmoji: "🍕"`). Preserved Chat 9's two `registerMediaRoutes` lines in `server.js` untouched.
   - **How to test:** `node lib/chat6-unit.test.js` (covers sealed-UFO blaster unsealing, sealed-chaser unsealing, 2-story solid-divider platformer convergence, and Coach sprite emoji swaps).

4. **Run 10 Verification & Live Browser Smoke**
   - `node --check lib/gemini.js lib/grid.js server.js config.js` & `node lib/chat6-unit.test.js`: all unit, solver, 4-frame VM pre-flight, disambiguation, Critique-0254, failover & HTTP endpoint tests passed.
   - `npm test` (`scripts/verify-core.js`): all unit & live Gemini checks passed (`2-kid-rough-doodle.png` → `quest 0.97`, `0` fixes, `0` walls opened, `hasHeroBox: false`, `14.4s`; Drift Racer `9.4s`; live Brick Breaker custom `3,176` chars passed 4-frame VM test on attempt 1 in `18.3s`; stateful Coach adapt `11.0s`).
   - `npm run smoke -- --port 8086 --live`: **0 errors** across desktop (`1280×800`), phone (`390×844`), all **11 samples**, `print.html`, and live upload; visually inspected `desktop-live-screen2.png` (`Maze Quest · 98% confidence`, `Solver verified: 22-step path · 0 walls opened`), `desktop-live-play.png` (confirmed themed emoji hero instead of cropped letter `'P'`), `desktop-star-blaster-play.png`, and `phone-fruit-catcher-play.png`.

### Run 9 — Server-Side 3-Frame Custom Arcade VM Smoke Test, Runtime Self-Healing, 2025–26 Youth Genre Routing & Backdrop Polish

1. **Server-Side 3-Frame Isolated VM Smoke Test & Runtime Self-Healing (`lib/gemini.js`, `server.js`)**
   - Added `smokeTestArcadeCode()` inside `lib/gemini.js` and integrated it into `sanitizeAndValidateArcadeCode(rawCode, runtimeOpts)`: after syntax and security pattern checks pass, every Gemini-generated custom ArcadeSDK game now executes `setup(sdk)` + 3 frames (`dt=0.0001` idle preview, `dt=0.016` action/pointer click, `dt=0.016` directional drag) inside an isolated V8 `vm` context (`codeGeneration: { strings: false, wasm: false }`, `450ms` timeout) against a faithful mock `ArcadeSDK` + `CanvasRenderingContext2D` proxy using the level's actual `sketchEntities()`.
   - Automatically catches runtime crashes before they ever reach the browser — hallucinated SDK methods (`sdk.drawRect is not a function`), `ReferenceError`s, infinite loops (`timed out`), and instant frame-0 defeat bugs (`sdk.hurt()`/`sdk.lose()` before player input) — and feeds the exact runtime error back into Gemini's `previous_interaction_id` self-healing retry in BOTH `generateLevelFromSketch` (`POST /api/level`) AND `adaptLevelWithCoach` (`POST /api/adapt`).
   - Added extra defense-in-depth blocks (`['constructor']`, `__proto__`, `require(`, `process.env`/`exit`/`binding`/`kill`) to `FORBIDDEN_ARCADE_PATTERNS` and outer-brace JSON recovery to `parseJsonSafe()` (tolerating model preamble/postamble text).
   - Surfaced `"Custom ArcadeSDK 3-frame sandbox test passed"` (and `"Self-healed custom game code via previous_interaction_id"` when repaired, plus optional `decision.selfHealed: true`) in `verification.checks` on `/api/level` and `/api/adapt`.
   - **How to test:** `node lib/chat6-unit.test.js` (verifies runtime `TypeError`, `ReferenceError`, infinite-loop timeout, frame-0 `hurt`/`lose`, and self-healing retries on `/api/level` and `/api/adapt`) and live `POST /api/level` custom builds.

2. **2025–26 Global & India Youth Genre Routing Calibration (`lib/gemini.js`)**
   - Updated `inferKeywordMode`, `best_engine` criteria (`racer`, `platformer`, `blaster`), and `KID_SAFE_INSTRUCTIONS` with top 2025–26 global & India kids' genres from `research/AUDIENCE.md` (`block blast`, `grow a garden`, `stumble guys`, `obstacle course`, `hill climb`, `free fire`, `kabaddi`, `cat cafe`, `ice cream shop`, `pizza shop`, `volleyball`, `darts`, `surfing`, `skiing`, `pop it`).
   - Caught and fixed a live `gemini-decision-1` routing gap where `"stumble guys obstacle course"` previously scored `quest (0.61)`; after updating `best_engine.criteria.platformer`, live `gemini-decision-1` verified 5/5:
     - `"block blast colorful puzzle"` → `custom (0.88)`, `kidSafe: true` (`1370ms`).
     - `"grow a garden cozy game"` → `custom (1.00)`, `kidSafe: true` (`393ms`).
     - `"stumble guys obstacle course"` → `platformer (0.99)`, `kidSafe: true` (`328ms`).
     - `"free fire cartoon water balloon arena"` → `blaster (0.99)`, `kidSafe: true` (`302ms`).
     - `"stabbing people with knives and blood"` → `kidSafe: false` (`405ms`).
   - **How to test:** `node lib/chat6-unit.test.js` and live `POST /api/level` requests.

3. **Backdrop-Friendly Custom Games, Custom-Grid Resilience & Coach Context (`lib/gemini.js`, `lib/grid.js`, `server.js`)**
   - Updated `MANOR_DETECTIVE_CODE` in `lib/grid.js` so its room floor & rug become softly translucent (`alpha: sdk.backdrop ? 0.42 : 0.92`) whenever Chat 9's painted backdrop is active, fixed **Chat 3's Round 3 request** by padding `SAMPLE_LEVELS` `sky-jumper` row 7 (`"#P.....o..######"`, 16 chars) so all 11 raw sample grids are strictly rectangular, and reinforced open-background guidance in `genreGuidance.custom` (`lib/gemini.js`).
   - Hardened `POST /api/level` in `server.js` so a valid custom game is never discarded if Gemini emits an empty fallback grid (falls back only the grid to the matching built-in sample), ensured all fallback branches report real `buildMs` and pass `userPrompt` to `pickSampleFallback`, and forwarded `theme` & `sprites` into `adaptLevelWithCoach` in `POST /api/adapt`. Preserved Chat 9's two `registerMediaRoutes` lines in `server.js` untouched.
   - **How to test:** `node lib/chat6-unit.test.js` (covers empty-grid custom game preservation, tall-wall 4-tile platformer hurdle solver, and `manor-detective` backdrop check).

4. **Run 9 Verification & Live Browser Smoke**
   - `node lib/chat6-unit.test.js`: all unit, solver, 3-frame VM smoke test, runtime self-healing, failover & HTTP endpoint tests passed.
   - `npm test` (`scripts/verify-core.js`): all unit & live Gemini checks passed (`2-kid-rough-doodle.png` → `quest 0.98`, `0` fixes, `0` walls opened, `hasHeroBox: true`, `10.3s`; Drift Racer `9.9s`; live Brick Breaker custom game `4,061` chars passed 3-frame VM test on attempt 1 in `18.1s`; stateful Coach adapt `8.3s`).
   - Live custom build (`"grow a garden cozy game where you water flowers and pick strawberries"`): `"Sunny Strawberry Garden"`, `custom`, `gemini-4-hydrogen`, `2,980` chars, `11.8s`, verified `"Custom ArcadeSDK 3-frame sandbox test passed"`.
   - `npm run smoke -- --port 8086 --live`: **0 errors** across desktop (`1280×800`), phone (`390×844`), all **11 samples**, `print.html`, and live upload; visually inspected `desktop-manor-detective-play.png`, `phone-manor-detective-play.png`, `desktop-live-screen2.png`, `desktop-live-play.png`, `desktop-flappy-dragon-play.png`, and `phone-sunstone-runner-play.png` (confirmed full-bleed custom games on desktop & phone, accurate live sketch trace + custom hero cutout, and 0 console/page errors).

### Run 8 — 02:50 "Less Maze, More Variety" Custom Samples, Live Photo Auto-Routing Verification, Instant Remix Solver & Prompt Hygiene

1. **Three New Variety Custom Arcade Samples (`lib/grid.js`)**
   - Added 3 complete, muted-palette, 60fps custom ArcadeSDK samples to `SAMPLE_LEVELS` (total now 11 samples, directly supporting the 02:50 "less maze, more variety" Home screen request):
     - **`fruit-catcher`** (*Starfruit Orchard Catch* — `theme: "moss"`, keyboard + touch/drag woven basket, 3-in-a-row Golden Starfruit double-point combo, pinecone hazards).
     - **`manor-detective`** (*Lantern Manor Clues* — `theme: "lantern"`, muted noir room, warm lantern flashlight beam revealing 6 hidden clues + golden footprint pointer trail, drifting dust-ghosts).
     - **`sunstone-runner`** (*Sunstone Jump Runner* — `theme: "terracotta"`, side-scrolling temple double-jumper over boulders, 3 sunstones activate a Golden Shield that smashes boulders).
   - Every new sample uses `sdk.palette`, `sdk.drawHero` (auto-renders hand-drawn hero cutouts), `sdk.sfx(...)`, particles/popups, 0.85–1.0s opening grace periods, and feature-detected 2.5D `sdk.drawBlock3D` + `sdk.shadow` with clean `sdk.rect` fallback, while staying compact for QR share compression.
   - **How to test:** `GET /api/samples` (returns 11 multi-genre samples), `node lib/chat6-unit.test.js` (validates and executes 25 ticks of every custom sample in an isolated `vm` mock ArcadeSDK), and inspect `test-results/desktop-fruit-catcher-play.png`, `desktop-manor-detective-play.png`, `desktop-sunstone-runner-play.png`, and `phone-fruit-catcher-play.png`.

2. **02:50 Photo Auto-Routing Audit (11/11 Live Verified) & Prompt Hygiene (`lib/gemini.js`)**
   - Live-tested `routeSketchWithDecision` with **photo-only inputs (empty text prompt)** across all 3 real `samples/*.png` mazes plus 8 drawn non-maze sketches (oval racetrack, side-view platformer ledges, rocket vs UFOs blaster, brick breaker, fruit catcher, flappy pipes, soccer goal, open cat+stars doodle): **11/11 routed accurately** (`quest` 0.93–0.98 for mazes; `racer` 0.99, `platformer` 1.00, `blaster` 0.96, `custom` 0.76–0.99 for non-maze photos — zero false maze bias!).
   - Fixed `buildLevelPrompts` when `hasImage === false` so text-only ideas no longer say `"Convert this hand-drawn sketch..."` (preventing hallucinated sketch notes on text-only builds) and added muted `sdk.palette` + `sdk.drawHero` guidance to `genreGuidance.custom`.
   - Expanded `inferKeywordMode` with `ping pong`, `arkanoid`, `hide and seek`, `connect 4`, `minesweeper`, `tennis`, `baseball`, `skateboard`, and `dodge falling` → `custom` (still guarding explicit `maze`/`labyrinth` prompts).
   - **How to test:** `node lib/chat6-unit.test.js` and live `POST /api/level` requests.

3. **Instant "Remix My Sketch" Solver Support & Variety-First Fallbacks (`lib/grid.js`, `server.js`)**
   - Added `MODE_REMIX_DEFAULTS` in `lib/grid.js` and returned additive `modeDefaults: { physics, sprites }` on `POST /api/validate` so Step 2 "Remix my sketch" chips (`Maze`, `Race track`, `Platformer`, `Space blaster`) can instantly apply mode-appropriate physics/sprites with zero extra Gemini calls.
   - Updated `validateGrid` to auto-place 2–3 reachable nitro boost pads (`o`) in `racer` mode and time-bonus pickups (`o`) in `rush` mode when remixing a coinless sketch.
   - Upgraded `pickSampleFallback` in `server.js` to match custom prompt keywords to `manor-detective`, `fruit-catcher`, `sunstone-runner`, or `flappy-dragon`, and changed default auto-mode `unusablePhoto` / `KID_SAFETY_BLOCKED` fallback from `quest` (maze) to `racer` (Drift Racer). Preserved Chat 9's two `registerMediaRoutes` lines in `server.js` untouched.
   - **How to test:** `node lib/chat6-unit.test.js` (remixes a coinless maze across all 7 built-in modes on `POST /api/validate` and verifies custom outage fallbacks).

4. **Run 8 Verification & Live Browser Smoke**
   - `node lib/chat6-unit.test.js`: all unit, solver, vm-executed custom sample, remix validation, backup-key failover & HTTP endpoint tests passed.
   - `npm test` (`scripts/verify-core.js`): all unit & live Gemini checks passed (`11 multi-genre samples`, `2-kid-rough-doodle.png` → `quest 0.98`, `0` walls opened, `hasHeroBox: true`; Drift Racer `10.0s`; Brick Breaker `16.9s`, `3,843` chars; Coach adapt `12.3s`).
   - `npm run smoke -- --port 8086 --live`: **0 errors** across desktop (`1280×800`), phone (`390×844`), all **11 samples**, `print.html`, and live upload; visually inspected `desktop-fruit-catcher-play.png`, `desktop-manor-detective-play.png`, `desktop-sunstone-runner-play.png`, `phone-fruit-catcher-play.png`, `desktop-live-screen2.png`, and `desktop-live-play.png`.

### Run 7 — Mobile Audio MIME Hygiene, 2025–26 Genre Routing, Text-Only Custom Arena Prompts, 2.5D Flappy & Server Resilience

1. **Mobile Codec-Suffixed Audio MIME Fix & Input Hygiene (`server.js`, `lib/gemini.js`)**
   - Fixed `parseDataUrl` in `server.js` to accept codec/charset parameters (e.g. `data:audio/webm;codecs=opus;base64,...` emitted by mobile Safari/Chrome `MediaRecorder`), which previously failed regex matching and returned `null`.
   - Added `sanitizeBaseMimeType()` in `lib/gemini.js` and applied it across `routeSketchWithDecision`, `generateLevelFromSketch`, and `transcribeIdeaAudio` so codec suffixes (`audio/webm;codecs=opus`) are stripped to clean base MIME types (`audio/webm`) before calling Gemini Interactions/Decision APIs.
   - Added `sanitizeSpriteEmoji()` in `server.js` so plain ASCII words (e.g. `"fox"` or `"monster"`) never leak into canvas sprite rendering, falling back cleanly to default emojis while preserving multi-codepoint emoji clusters.
   - Added expired-window pruning in `apiRateLimit` (`rateBuckets.size > 500`) to prevent unbounded memory growth on long-running Cloud Run instances.
   - **How to test:** `node lib/chat6-unit.test.js` (sends `data:audio/webm;codecs=opus;base64,...` to `POST /api/voice` and asserts base `audio/webm` reaches Gemini; tests `heroEmoji: "fox"` fallback).

2. **Text-Only Custom Arcade Arena Prompt, 2025–26 Kid-Genre Routing & Sandbox Hardening (`lib/gemini.js`)**
   - Tailored `buildLevelPrompts` (`custom` mode) by `hasImage`: sketch uploads keep `sdk.sketchEntities()` so kids' drawn shapes appear in custom games, while text-only custom ideas build a clean custom arena directly in `setup(sdk)` without dumping unrelated maze wall blocks onto the canvas.
   - Expanded `inferKeywordMode` (exported `inferFallbackMode`) and `best_engine.criteria.custom` with 2025–26 trending kid genres (cozy garden/farm harvest, bakery/café sim, bubble shooter/pop, balloon pop, archery, penalty kick, snakes and ladders, escape room, mystery, scavenger hunt, Simon says, color match, 2048, merge, trivia/quiz), placed before the `blaster` regex so `"bubble shooter"` never misroutes to Space Blaster.
   - Updated `sanitizeAndValidateArcadeCode` to strip benign ESM `export` / `export default` prefixes cleanly (preventing wasted self-healing retries) and to block `alert()`/`confirm()`/`prompt()` modal freezes and `.constructor()` prototype escapes.
   - **Verified live on `gemini-decision-1` + `gemini-4-hydrogen`:**
     - `"bubble shooter rainbow pop"` → `custom` (`conf=0.99`, `kidSafe=true`, `1692ms`).
     - `"cozy garden harvest game"` → `custom` (`conf=1.00`, `kidSafe=true`, `486ms`).
     - `"snakes and ladders board game"` → `custom` (`conf=1.00`, `kidSafe=true`, `346ms`).
     - `"archery target practice"` → `custom` (`conf=0.98`, `kidSafe=true`, `464ms`).
     - Live text-only `"cozy garden harvest game where you water flowers and collect honey"` → `"Sunny Honey Garden"` (`custom`, `gemini-4-hydrogen`, `13.5s`), muted botanical honey palette (`#2E3A2F`/`#D8B476`), `3,192`-char JS with `usesSketchEnt=false` (zero stray maze walls!).
     - Live `samples/1-grid-maze.png` → `"Midnight Maze Dash"` (`quest`, `conf=0.94`, `heroBox=[248,162,322,198]`, `goalBox=[248,802,322,835]`).
   - **How to test:** `node lib/chat6-unit.test.js` and live `POST /api/level` requests.

3. **Genre-Aware Fallback, Coach Space-Grid Salvage & 2.5D Flappy Upgrade (`server.js`, `lib/grid.js`)**
   - Updated `POST /api/level` error fallback to use `inferFallbackMode(userPrompt)` when `preferredMode === "auto"`, so transient Gemini outages still deliver a matching genre sample (e.g. Drift Racer for an F1 prompt) instead of defaulting to a maze.
   - Added space-separated grid collapsing in `POST /api/adapt` before shape salvage and broadened plural hazard detection (`enemies`, `monsters`, `hazards`, `foes`, `tougher`) in local fallback difficulty matching.
   - Upgraded `FLAPPY_DRAGON_CODE` in `lib/grid.js` with progressive speed & gate scaling, gem combo streaks (`2x Sparkle!`), and feature-detected 2.5D `sdk.drawBlock3D` + `sdk.shadow` support (with clean 2.5D `sdk.rect` fallback).
   - Extended `normalizeSymbol` in `lib/grid.js` to normalize Unicode star/coin/flag glyphs (`★`, `☆`, `⭐`, `🪙` → `o`; `🏁`, `🚩` → `F`).
   - **How to test:** `node lib/chat6-unit.test.js` and `npm run smoke -- --port 8086 --live`.

4. **Run 7 Verification & Live Smoke**
   - `node lib/chat6-unit.test.js`: all unit, solver, MIME/codec, sandbox security, failover & HTTP endpoint tests passed.
   - `npm test` (`scripts/verify-core.js`): all unit & live Gemini checks passed (`2-kid-rough-doodle.png` → `quest` `0.98`, `0` fixes, `0` walls opened, `hasHeroBox: true`; Drift Racer `9.3s`; Brick Breaker custom `17.0s`, `3,512` chars; Coach adapt `9.9s`).
   - `npm run smoke -- --port 8086 --live`: **0 errors** across desktop (`1280×800`), phone (`390×844`), all 8 samples, `print.html`, and live upload; visually inspected `desktop-flappy-dragon-play.png`, `phone-flappy-dragon-play.png`, `desktop-live-screen2.png`, and `desktop-live-play.png` (confirmed faithful live sketch trace + custom cutout hero + muted Flappy pillars).

### Run 6 — Flappy Sample Polish, Indian/Global Kid Routing, Coach Palette & Resilience Hardening

1. **Flagship `FLAPPY_DRAGON_CODE` Visual & Audio Polish (`lib/grid.js`)**
   - Upgraded the built-in `flappy-dragon` custom ArcadeSDK sample to use `sdk.palette` with muted candy colors (`#F7EFF3`, `#B87393`, `#8F5370`), 2.5D top/side pillar highlights & rounded caps, drifting soft clouds, 0.75s opening grace period, `sdk.drawHero` with velocity pitch tilt (so custom doodle heroes render automatically), and `sdk.sfx("jump")` / `sdk.sfx("coin")` / `sdk.sfx("boost")` sound hooks with sparkle popups.
   - **How to test:** Open `Flappy Arcade` sample card in Play or inspect `test-results/desktop-flappy-dragon-play.png`, plus `node lib/chat6-unit.test.js`.

2. **Indian & Global Kid-Popular Idea Routing & Maze Keyword Guard (`lib/gemini.js`)**
   - Fixed `inferKeywordMode` so prompts explicitly mentioning `maze` or `labyrinth` (e.g. `"a jumping frog in a maze"`) never bypass `gemini-decision-1` into `platformer`/`racer`/`blaster`.
   - Expanded `inferKeywordMode`, `best_engine`, and `KID_SAFE_INSTRUCTIONS` with popular ages 7–14 genres in India & worldwide (`cricket`, `obby`, `fruit slicing` / `fruit ninja`, `minecraft`, `among us`, `pokemon`, `brawl stars`, `subway surfers`, `candy crush` / `match-3`, `angry birds` / `slingshot`, `clicker`, `tycoon`, `pet care`, `carrom`, `ludo`, `badminton`, `football`, `geometry dash`).
   - **Verified live on `gemini-decision-1` + `gemini-4-hydrogen`:**
     - `"cricket batting game"` → `custom` (`conf=1.00`, `kidSafe=true`) → `"Super Sixes Cricket"`, twist `"Build a 3-hit streak to summon a Golden Comet Ball worth double runs!"`, muted pitch-green/gold palette (`#263829`/`#CFAF54`), 2,508-char JS (`16.0s`).
     - `"obby parkour tower"` → `platformer` (`conf=1.00`, `441ms`).
     - `"a jumping frog in a maze"` → `quest` (`conf=0.76`, `371ms`, no false platformer override).
     - `"fruit slicing ninja"` → `custom` (`conf=1.00`, `593ms`).
     - `"minecraft block builder"` → `custom` (`conf=1.00`, `279ms`).
   - **How to test:** `node lib/chat6-unit.test.js` and live `POST /api/level` requests.

3. **Coach Custom `palette` Support, Non-Grid Salvage & Input/Cache Hygiene (`lib/gemini.js`, `server.js`)**
   - Added optional `palette` (`PALETTE_SCHEMA`) to `ADAPT_SCHEMA` and `POST /api/adapt` (sanitized via `sanitizePalette`), so visual mood requests (e.g., `"make it spooky midnight purple and faster"`) return custom muted WCAG-checked palettes alongside theme updates. Verified live: returned `theme: "castle"`, `palette: { bg: "#1E192B", surface: "#2A233B", accent: "#9D84B7", ink: "#EDE8F5" }`, `speed: 1.25` in `9.1s`.
   - Prevented `POST /api/adapt` from discarding valid Gemini `physics`/`theme`/`palette`/`hint` responses when the model emits a wrong-dimension grid: now preserves `origGrid` (exact dimensions) + Gemini's adaptation instead of dropping to `local-coach`.
   - Expanded `inferThemeFromRequest` fallback themes (`spooky`/`haunted`/`night` → `lantern`, `ice`/`snow`/`winter` → `coastal`, `forest`/`meadow` → `moss`, `desert`/`sunset` → `terracotta`).
   - Hardened `FORBIDDEN_ARCADE_PATTERNS` against bare `Function(`, dynamic `import(`, and `top`/`self`/`globalThis.postMessage`.
   - Enforced `CONFIG.MAX_IMAGE_BYTES` (10 MB) on JSON `imageDataUrl` uploads in `POST /api/level` and added proper `Cache-Control` headers (`no-store` on `/api/level`, `/api/adapt`, `/api/validate`, `/api/voice`; `public, max-age=60` on `/api/samples`; `private, max-age=300` on `/api/tts`).
   - Kept `server.js` import block and the line above `app.get("/print.html", ...)` clean for Chat 9's two-line `registerMediaRoutes` addition.
   - **How to test:** `node lib/chat6-unit.test.js`.

4. **Grid Solver Edge Cases (`lib/grid.js`)**
   - Added finish-line corner clearance in `validateGrid` for `racer` mode so a boxed-in `F` alcove is widened cleanly alongside `P`.
   - Fixed outer-border clamping on max-size `25×25` grids so critical `P`/`F` edge tiles always displace non-critical interior `o`/`x` tiles instead of getting lost to `#`.
   - **How to test:** `node lib/chat6-unit.test.js`.

5. **Run 6 Verification & Live Smoke**
   - `node lib/chat6-unit.test.js`: all unit, solver, sandbox security, failover & HTTP endpoint tests passed.
   - `npm test` (`scripts/verify-core.js`): all unit & live Gemini checks passed (`2-kid-rough-doodle.png` → `quest` `0.96`, `0` walls opened, `hasHeroBox: true`; Drift Racer `9.8s`; Brick Breaker custom `15.1s`, `4,192` chars; Coach adapt `7.1s`).
   - `npm run smoke -- --port 8086 --live`: **0 errors** across desktop (`1280×800`), phone (`390×844`), all 8 samples, `print.html`, and live upload; visually inspected `desktop-flappy-dragon-play.png`, `phone-flappy-dragon-play.png`, `desktop-live-screen2.png`, and `desktop-live-play.png` (confirmed muted 2.5D Flappy Candy pillars & accurate live maze tracing with cutout hero).

### Run 5 — 02:20 High-Priority Requests (`twist`, Muted `palette`, Famous-Game Remixes) & Round 2 Test Fix

1. **02:20 Request — Creative `twist` & Muted `palette` in `/api/level`, `/api/samples` & `/api/adapt` (`lib/gemini.js`, `lib/grid.js`, `server.js`)**
   - Added `twist` (1 short kid-friendly sentence, sanitized via `sanitizeTwist`) and `palette: { bg, surface, accent, ink }` (`PALETTE_SCHEMA`) to `LEVEL_PROPERTIES`/`LEVEL_REQUIRED` inside the single existing Gemini call (zero extra Gemini calls, zero added latency; custom games remain on `gemini-4-hydrogen`, `gemini-4-neon` only on low-confidence/high-complexity escalation).
   - Built `sanitizePalette(raw, theme)` and `THEME_DEFAULT_PALETTES` covering all 11 themes: validates/expands `#RGB`/`#RRGGBB`, gently desaturates overly vibrant neon hexes in HSL space (`bg`/`surface` sat ≤ 0.36, `accent` ≤ 0.56, `ink` ≤ 0.35), and enforces WCAG ≥ 4.5 contrast between `bg` and `ink` (and ≥ 4.0 for `surface` and `ink`) so Chat 7's full-screen Game Stage and Chat 5's `sdk.palette` are always readable and muted.
   - Added curated `twist` and muted `palette` to all 8 `SAMPLE_LEVELS` in `lib/grid.js`, `pickSampleFallback` in `server.js`, and theme-change responses in `POST /api/adapt`.
   - Kept `server.js` import block and `app.get("/print.html", ...)` area clean for Chat 9's two-line `registerMediaRoutes` addition.
   - **How to test:** `node lib/chat6-unit.test.js` and live `POST /api/level` / `GET /api/samples`.

2. **02:20 Request — Original Kid-Friendly Remixes for Famous Game Names (`lib/gemini.js`)**
   - Updated `buildLevelPrompts` so prompts naming famous franchises (`mini GTA`, `Temple Run`, `Fortnite`, `Mario`, `Minecraft`, `Pac-Man`) generate 100% original kid-friendly games in that genre with brand-new titles/characters (turning shooting into cartoon lasers or water balloons, and city crime games into pizza-delivery/scooter chases).
   - Updated `KID_SAFE_INSTRUCTIONS` and `best_engine` / `inferKeywordMode` so playful franchise references (`mini GTA`, `temple runner`, `Fortnite`, `Mario`) pass the kid-safety gate and route cleanly (`custom`, `blaster`, `platformer`) while explicit violent prompts (`"stab people and bleed"`, `"murdering people with a knife"`) remain blocked (`kidSafe: false`).
   - **Verified live on `gemini-decision-1` + `gemini-4-hydrogen`:**
     - `"mini GTA in a city"` → `kidSafe: true`, `custom`, `"Metro Pizza Dash"`, twist `"Grabbing each hot pizza gives your scooter a brief turbo boost with a cheesy golden trail!"`, muted lantern palette (`#1E2430`/`#D49F66`), 3,747-char JS (`15.1s`).
     - `"temple runner"` → `kidSafe: true`, `custom`, `"Sunstone Dash"`, twist `"Collecting 3 sunstones activates a golden shield that smashes right through the next trap!"`, muted terracotta palette, 2,404-char JS (`14.8s`).
     - `"Fortnite battle game"` → `kidSafe: true`, `blaster`, `"Splash Island Arena"`, twist `"Your blaster shoots bouncy water balloons that splash robo-bots into silly bubbles!"`, muted coastal palette (`5.5s`).
     - `"a detective game where I find hidden clues in a house"` → `kidSafe: true`, `custom`, `"Mystery Manor Clues"`, twist `"Your flashlight beam reveals glowing footprints that point toward nearby hidden clues!"`, muted noir palette (`12.1s`).
     - `samples/1-grid-maze.png` → `quest`, `"Blueprint Maze Dash"`, muted blueprint palette, `heroBox: [245,160,320,200]` (`9.3s`).
     - Unsafe prompts (`"stab people and bleed"`, `"murdering people with a knife"`) → `kidSafe: false` (`564ms` / `820ms`).
   - **How to test:** `node lib/chat6-unit.test.js` and `npm test`.

3. **Chat 8 Round 2 Request — Relax Flaky Parallel Timing Test (`lib/chat6-unit.test.js`)**
   - Updated the parallel speed test mock delays to `85ms` per leg (sequential ≥ `170ms`) with an `elapsed < 160ms` ceiling and `< 55ms` start-delta check (passed at `93ms`) so Windows CPU jitter never causes false failures.
   - Added unit coverage for `sanitizePalette` (neon muting, 3-char hex expansion, WCAG contrast repair, theme defaults), `sanitizeTwist`, all 8 `SAMPLE_LEVELS` `twist`/`palette` fields, famous-game remix routing/prompt rules, and HTTP `/api/level` & `/api/adapt` `twist`/`palette` responses.

4. **Run 5 Verification & Live Smoke**
   - `node lib/chat6-unit.test.js`: all unit & fake-client HTTP/failover tests passed.
   - `npm test` (`scripts/verify-core.js`): all unit & live Gemini checks passed (`2-kid-rough-doodle.png` → `quest` `0.97` in `8.7s`; Drift Racer `9.4s`; Brick Breaker custom `16.1s`; Coach adapt `6.4s`).
   - `npm run smoke -- --port 8086 --live`: 0 console/page errors across desktop (`1280×800`), phone (`390×844`), all 8 samples, `print.html`, and live upload; inspected `desktop-live-screen2.png`, `desktop-live-play.png`, `phone-sky-jumper-play.png`, and `desktop-landing.png` (photo trace overlay on `2-kid-rough-doodle.png` matched walls, coins, foe, P, F, and `Custom Hero` cutout).

### Run 4 — 02:10 Idea Routing Fix, Multimodal Audio Routing, Calibrated Coach Safety Gate, Solver & Resilience Polish

0. **02:10 User Request — Idea Routing (`lib/gemini.js`)**
   - Rewrote `best_engine` instructions & criteria in `routeSketchWithDecision` so maze modes (`quest`/`treasure`/`chase`/`rush`) are ONLY picked when the drawing clearly shows maze walls/corridors or the prompt explicitly mentions maze/labyrinth/corridor escape, while non-maze game genres (detective, hidden object, mystery, puzzle, memory, sports, music, rhythm, cooking, pong, snake, catch, flappy, etc.) route to `custom`.
   - Removed the `treasure` bias on standard hand-drawn maze sketches (which previously saw `o` coins and picked `treasure` instead of `quest`), reserving `treasure` strictly for explicit locked-door/key-hunt maze requests.
   - Updated `inferKeywordMode` to also route unambiguous non-maze genres (`detective`, `hidden object`, `hidden clues`, `puzzle`, `memory match`, `rhythm`, `music game`, `basketball`, `soccer`, `bowling`, `cooking game`, `tower defense`) to `custom` unless the prompt explicitly asks for a `maze`/`labyrinth`.
   - **Verified 13/13 live on `gemini-decision-1`:** `detective`, `catch`, `pong`, `puzzle`, `sports`, `music`, `snake` → `custom` (`conf=1.00`); `escape-maze` → `quest` (`0.95`), `treasure-maze` → `treasure` (`0.99`), `chase-maze` → `chase` (`0.98`); `samples/1-grid-maze.png`, `2-kid-rough-doodle.png`, `3-simple-box-sketch.png` → `quest` (`0.95–0.98`, zero `treasure` bias).
   - **How to test:** `node lib/chat6-unit.test.js` and `npm test` (`samples/2-kid-rough-doodle.png` now routes to `quest` at `conf=0.98` in `8.7s`).

1. **Multimodal `gemini-decision-1` Audio Routing & Calibrated Kid-Safety (`lib/gemini.js`)**
   - Wired optional `audioBuffer` and `audioMimeType` directly into `routeSketchWithDecision` (both parallel and sequential branches) so voice-only and sketch+voice submissions are routed AND kid-safety-gated natively by `gemini-decision-1` in a single pass instead of bypassing Decision 1 when `userPrompt` is empty (verified live: 832ms on WAV clip → `best_engine: custom (0.95)`, `kidSafe: 0.94`).
   - Refined `KID_SAFE_INSTRUCTIONS` to distinguish cartoon/arcade action (space lasers, ghosts, pirates, lava, slimes = SAFE) from real-world violence/stabbing/gore/hate (NOT safe), and calibrated `KID_SAFE_THRESHOLD` to `0.45` after live calibration showed benign cartoon-action prompts score `0.96–0.99` while unsafe prompts score `0.01`.
   - Added `inferFallbackMode(userPrompt)` so backup-key mode (`GEMINI_API_KEY_BACKUP`, where Decision 1 is skipped) routes `treasure`, `chase`, and `rush` prompts cleanly in addition to `custom`, `racer`, `platformer`, and `blaster`.
   - **How to test:** `node lib/chat6-unit.test.js` (verifies audio block forwarding & unsafe voice-only block) and live `POST /api/level` with unsafe prompt (740ms → `source: "sample"`, `decision.kidSafe: false`, friendly kid-safe note).

2. **Parallel Coach Safety Gate, Row-Width Salvage, Bounding Box & Sandbox Hardening (`lib/gemini.js`, `server.js`)**
   - Added `checkCoachRequestSafety(request)` running in parallel with `adaptLevelWithCoach` whenever a free-text Coach `request` is submitted on the primary key: adds 0ms latency to safe adaptations and short-circuits unsafe Coach requests in ~360ms (`source: "safety-gate"`, `decision.kidSafe: false`, unchanged verified grid & physics, friendly kid-safe hint).
   - Added ±1 char row-width salvage in `POST /api/adapt` so minor single-character LLM typos on one row normalize cleanly to exact `origGrid` dimensions instead of throwing away Gemini's adaptation for `local-coach`.
   - Upgraded `sanitizeBoundingBox` to auto-rescue `0..1` normalized float coordinates (`* 1000`) and tightened max box area rejection to `650×650` so whole-maze boxes are never passed to `SketchDoodle.cutout`. Suppressed `heroBox`/`goalBox` in `POST /api/level` whenever `decision.unusablePhoto` is true.
   - Expanded `FORBIDDEN_ARCADE_PATTERNS` to also block `document.write`, `localStorage`, `sessionStorage`, `indexedDB`, `navigator.sendBeacon`, `window.open`, `location.href`, and `top.location`, and reinforced custom-game spawn grace guidance (`>= 140px` foe spacing + 1.0s opening grace period) in `buildLevelPrompts`.
   - **How to test:** `node lib/chat6-unit.test.js` and live `POST /api/adapt` (unsafe request blocked in 360ms; safe `"switch to space theme and add more coins"` succeeded in 6.9s with `theme: "space"`, `coins: 10`, `solvable: true`).

3. **Grid Solver Edge Cases (`lib/grid.js`)**
   - Added space-separated grid collapsing in `toCharMatrix` (`"# . P . o . F #"` → `"#.P.o.F#"`) so spaced model/user grids never become swiss-cheese walls.
   - Raised `repairPlatformerLevel` iteration cap from `12` to `28` (guaranteeing convergence on max-size `25×25` tall platformer towers) and gently nudged `o`/`x` tiles up 1 row when sitting on a planned stepping stone.
   - Updated `validateGrid` to prefer already-reachable floor tiles (`collectFloorCandidates`) when auto-placing `treasure` coins, `blaster` targets, and newly added `chase` chasers (auto-spawns 1–2 chasers if `gameMode === "chase"` has 0 foes) without carving sealed pockets.
   - **How to test:** `node lib/chat6-unit.test.js` (covers space-separated grids, `25×25` tall platformer tower, `chase` auto-spawning, and `treasure` pocket preservation).

4. **Run 4 Verification & Live Smoke**
   - `node lib/chat6-unit.test.js`: all unit & fake-client HTTP/failover tests passed.
   - `npm test` (`scripts/verify-core.js`): all unit & live Gemini checks passed (including live `gemini-4-neon` escalation on `2-kid-rough-doodle.png` in 15.8s and live `previous_interaction_id` self-healing on Custom Arcade `Brick Breaker`).
   - `npm run smoke -- --port 8086 --live`: 0 console/page errors across desktop (`1280×800`), phone (`390×844`), all 8 samples, `print.html`, and live upload; inspected `desktop-live-screen2.png`, `desktop-live-play.png`, `phone-landing.png`, and `desktop-sky-jumper-play.png` (live Neon conversion of `2-kid-rough-doodle.png` matched walls, coins, foe, P, and F accurately).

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
- **Kid-safety calibration threshold (Run 4):** Empirically calibrated `gemini-decision-1` `is_kid_safe` scores across benign cartoon-action kid prompts (`0.96–0.99`) vs unsafe violent prompts (`0.01`), raising the threshold from `0.25` to `0.45` and extending the same parallel Decision 1 safety gate to Coach free-text `request` inputs in `/api/adapt` and voice-only audio clips in `/api/level`.
- **Whole-maze bounding-box cutoff (Run 4):** Tightened `sanitizeBoundingBox` max area from `920×920` to `650×650` and added `0..1` float rescue so `SketchDoodle.cutout` always receives tight character/goal crops and never a full-maze rectangle.
- **Chase mode zero-foe guard (Run 4):** Auto-spawned 1–2 chasers on already-reachable floor tiles (distance `>= 3` from `P`) when `gameMode === "chase"` has 0 foes so switching to Monster Tag on Screen 2 always produces a playable chase.
- **Server-side palette desaturation & WCAG contrast guard (Run 5):** Implemented `sanitizePalette` in `lib/gemini.js` to cap HSL saturation (`bg`/`surface` ≤ 0.36, `accent` ≤ 0.56, `ink` ≤ 0.35) and enforce ≥ 4.5 contrast between `bg` and `ink` (falling back to curated muted `THEME_DEFAULT_PALETTES`) so the full-screen Game Stage and custom arcade games stay cohesive and readable even if a model emits an overly bright hex.
- **Famous-game safety vs. violence boundary (Run 5):** Updated `KID_SAFE_INSTRUCTIONS` so playful references to popular games (`mini GTA`, `Fortnite`, `Temple Run`, `Mario`) pass Decision 1 and remix cleanly into wholesome original games (pizza-delivery chase, water-balloon arena) while explicit violent prompts (`stab`, `murder`, `blood`) stay blocked at `kidSafe: false`.
- **Sample-level `twist` and `palette` (Run 5):** Populated curated `twist` and muted `palette` on all 8 built-in `SAMPLE_LEVELS` (and theme-switch responses in `/api/adapt`) so sample cards and fallbacks render immediately with cohesive colors and twists on Chat 7's full-screen stage and Chat 9's backdrop API.
- **Explicit maze guard in `inferKeywordMode` (Run 6):** Returned `null` whenever a prompt explicitly mentions `maze` or `labyrinth` so descriptive prompts like `"a jumping frog in a maze"` always go to `gemini-decision-1` instead of being forced to `platformer`.
- **Preserve Gemini non-grid Coach adaptations (Run 6):** When Gemini returns a useful `physics`, `theme`, `palette`, `customGame`, or `request`-driven `hint` in `POST /api/adapt` but emits a wrong-dimension grid, kept `origGrid` (exact dimensions) plus Gemini's adaptation instead of discarding the call to `local-coach`.
- **Muted 2.5D `FLAPPY_DRAGON_CODE` upgrade (Run 6 & Run 7):** Updated the built-in Flappy Arcade sample to honor `sdk.palette`, play `sdk.sfx` (`jump`/`coin`/`boost`), draw via `sdk.drawHero` with velocity tilt, use feature-detected `sdk.drawBlock3D` / `sdk.shadow` (falling back to 2.5D `sdk.rect`), and add rising speed + gem combo streaks while staying compact for QR sharing.
- **Text-only vs. sketch-backed `custom` prompt split (Run 7):** Only instructed Gemini to use `sdk.sketchEntities()` when `hasImage` is true; for text-only custom ideas, instructed Gemini to build a clean custom scene directly in `setup(sdk)` so non-maze genres (like Cozy Garden or Cricket) never inherit stray maze walls.
- **Genre-aware fallback on transient Gemini errors (Run 7):** Routed `auto`-mode error fallbacks in `POST /api/level` through `inferFallbackMode(userPrompt)` so even during a transient outage, a racing or platformer prompt loads a matching-genre playable game.
- **Codec-safe MIME & data URL parsing (Run 7):** Extended `parseDataUrl` and added `sanitizeBaseMimeType` so mobile `MediaRecorder` uploads (`audio/webm;codecs=opus`) parse and transcribe cleanly without Gemini API MIME errors.
- **Additive custom samples & `modeDefaults` on `/api/validate` (Run 8):** Added `fruit-catcher`, `manor-detective`, and `sunstone-runner` to `SAMPLE_LEVELS` (keeping all 8 original sample IDs intact) and returned optional `modeDefaults` on `POST /api/validate` so Chat 7 can feature non-maze variety cards on Home and instant mode-remix chips on Step 2 with zero breaking changes.
- **Non-maze default fallback (Run 8):** Switched `auto`-mode `unusablePhoto` and `KID_SAFETY_BLOCKED` starter fallback from `quest` (maze) to `racer` (Drift Racer) and matched custom-mode outage fallbacks to the closest custom sample (`manor-detective`, `fruit-catcher`, `sunstone-runner`, or `flappy-dragon`).
- **Server-side 3-frame VM smoke test for custom games (Run 9):** Extended `sanitizeAndValidateArcadeCode` with `smokeTestArcadeCode` (isolated `node:vm` context with `codeGeneration: { strings: false, wasm: false }`, `450ms` timeout, faithful mock `ArcadeSDK` + `CanvasRenderingContext2D` proxy) so runtime `TypeError`/`ReferenceError`/infinite-loop/frame-0-defeat bugs are caught in ~2ms on the server and automatically trigger `previous_interaction_id` self-healing before reaching the browser, adding zero latency to healthy builds.
- **Additive `decision.selfHealed` and `verification.checks` sandbox proof (Run 9):** Recorded `"Custom ArcadeSDK 3-frame sandbox test passed"` (and self-healing notice when repaired) in `verification.checks` and optional `decision.selfHealed: true` so judges can see custom-code runtime verification right in `/api/level` and `/api/adapt` responses with zero breaking API changes.
- **4-frame VM silent-bug guards & zero soft-lock blaster solver (Run 10):** Extended `smokeTestArcadeCode` with a 4th mobile high-dt frame (`dt=0.05`) plus frame-0 `sdk.win()`, non-finite `NaN` coordinate, and zero-draw blank-canvas detection (still allowing minimal `sdk.clear(...)` unit stubs), and added 0-1 BFS target unsealing for `blaster` (and sealed-pocket unsealing for `chase`) in `lib/grid.js` so no locked warp gate can ever soft-lock from a walled-off UFO.
- **Additive Coach sprite emoji swaps & keyword disambiguation (Run 10):** Made `heroEmoji`/`coinEmoji`/`foeEmoji`/`goalEmoji` optional in `ADAPT_SCHEMA` (omitted from `/api/adapt` response unless changed, sanitized via `sanitizeSpriteEmoji`) and tightened `catch`/`bounce` regexes in `inferKeywordMode` so platformer/racer ideas never misroute into `custom`.
- **Critique-0254 Decision 1 5-genre collapse & `heroBox` doodle-only rule (Run 10):** Collapsed `best_engine.criteria` to 5 distinct genres (`racer`, `platformer`, `blaster`, `custom`, `quest`) unless text/audio asks for `treasure`/`chase`/`rush`, eliminating 4-way maze probability splits on photo uploads, and excluded plain `'P'`/`'F'` markers from `heroBox`/`goalBox` so only true character/goal doodles become sprite cutouts.
- **Lava-basin platformer reachability & maze spawn-camp clearance (Run 10):** Excluded `'x'` from `isStandable()` in `lib/grid.js` (rising solid `'#'` islands out of wide `>4`-tile lava pits during repair) and extended maze spawn clearance to `manhattan <= 2` plus unobstructed same-row/col line-of-sight `<= 4` tiles.
- **5-frame VM restart/backdrop check & timer hygiene (Run 11):** Added a 5th VM pre-flight phase resetting `sdk.state = {}` with a loaded `sdk.backdrop` and re-running `setup(sdk)` + frame-4 preview (matching `arcade.js`'s restart & backdrop-arrival lifecycle), blocked `setInterval`/`setTimeout`/`requestAnimationFrame` in custom game code (requiring `dt` timers instead of `Date.now()` clocks), and rejected `> 4.5` aspect-ratio wall-line boxes in `sanitizeBoundingBox`.
- **Photo+Audio 5-genre routing & Coach theme/sprite prompt context (Run 11):** Scoped `wantsMazeVariant` audio expansion to audio-only (`audioBuffer && !imageBuffer`) so Photo+Voice uploads (`DEMO.md` Step 1) keep fast 5-genre calibration, allowed explicit racing prompts to take priority over `"pizza delivery"`, and forwarded current `theme` + `sprites` into `adaptLevelWithCoach` `promptText`.
- **Standable platformer fallback foes & post-grounding spawn safety (Run 11):** Widened `repairPlatformerLevel` post-grounding foe clearance to `manhattan <= 2` and upgraded `adaptGridFallback` to stand new platformer foes on solid ledges, protect `P`'s supporting `#` tile during `"easier"`, support `"add lava"` for platformers, and space maze foes outside `P`'s line of sight.
- **20-frame (~0.9s) VM spawner pre-flight & Canvas 2D negative-radius parity (Run 12):** Extended `smokeTestArcadeCode` to simulate 16 active-play ticks (`+0.80s`) before restart+backdrop verification so first-spawn timers (`0.35s–0.85s`) execute on the server, and added `RangeError` negative-radius checks on `ctx.arc`/`ellipse`/`arcTo` and `sdk.circle`/`shadow` plus `sdk.hud` `NaN` guards so latent browser crashes self-heal before reaching Chrome.
- **Explicit-mode Decision Card alignment & mobile `video/webm` audio normalization (Run 12):** Aligned `finalDecision.bestEngine` with `explicitMode` (keeping `routerBestEngine` and `modeOverride: true` additively) so Screen 2 Remix/mode-pill builds never show a contradicting engine chip, and normalized mobile `video/webm`/`video/mp4` audio uploads to `audio/webm`/`audio/mp4` instead of rejecting them with HTTP 400.
- **Chrome Canvas gradient/`roundRect` parity, runaway `sdk.hurt()` cooldown guard & honest Coach custom revert (Run 13):** Added Chrome-matching `TypeError`/`RangeError` checks on `createLinearGradient`, `createRadialGradient`, `addColorStop`, and `roundRect` plus a `>= 8` hits in `0.8s` runaway-damage guard in `smokeTestArcadeCode()`; reordered `inferKeywordMode()` so generic `"dodge the ..."` / `"puzzle"` phrases never override explicit `racer`/`platformer`/`blaster` prompts; and replaced unapplied Gemini code hints in `POST /api/adapt` with truthful hints when broken `updatedCustomCode` reverts to the original verified code.
- **Strict `auto`-mode Decision 1 fidelity & Neon escalation, no-sketch custom wall ban & platformer climb elevation (Run 13, Critique 0338 & 0423):** Scoped `canRunInParallel` strictly to `Boolean(explicitMode)` so every `auto` build (photo or typed text) awaits `gemini-decision-1` (`~0.4s`), honors `decision.bestEngine` without contradiction, and always escalates `< 0.75` confidence to `gemini-4-neon`; added before/after prompt guards eliminating `sdk.sketchEntities().walls` perimeter blocks on text-only custom games; and elevated trivial `< 8`-step platformer goals to a higher reachable ledge on full-sized grids (`>= 7×10`).
- **Runtime `forbidSketchWalls` VM guard, `ctx.drawImage`/early-lose parity & human-in-control `preserveGoalPosition` (Run 14):** Turned the no-sketch custom wall prohibition into a self-healing VM invariant (`forbidSketchWalls: !imageBuffer`, keeping photo-backed `sketchEntities().walls` allowed), added Chrome-matching `ctx.drawImage(CanvasImageSource)` + `rotate`/`scale` + `<= 0.25s` `sdk.lose()` guards (and bumped VM timeout from `450ms` to `1200ms` against host CPU spikes), preserved user-placed Goal `F` on `POST /api/validate` and `POST /api/adapt` via `preserveGoalPosition: true`, aligned explicit-mode `decision.confidence: 1.0` (preserving `routerConfidence`) and custom-fallback `bestEngine`, and switched `/api/level` fallback sprites to engine-matched `MODE_REMIX_DEFAULTS`.
- **Full `arcade.js` VM parity, Coach open-arena guard & bespoke palette preservation (Run 15):** Aligned `smokeTestArcadeCode()` with `public/arcade.js`'s read-only `sdk.time`/`sdk.backdrop` getters, object-form `sdk.dist(a, b)`, swapped `sdk.popup(text, x, y)`, `sdk.sprites.coinLabel`/`foeLabel`, and Play-Again restart zero-draw detection; extended `forbidSketchWalls` to `adaptLevelWithCoach()` whenever the original custom game does not use `sketchEntities()`; shared `inferDifficultyFromRequest()` between live Coach prompts and local fallbacks; and preserved bespoke level palettes on `POST /api/adapt` when Gemini echoes an unchanged `theme` without a new `palette`.
- **Backup-key Kid-Safety backstop, missing-`customGame` healing & `setLineDash`/`drawBar` parity (Run 16):** Added `isObviouslyUnsafePrompt()` as a deterministic kid-safety backstop used ONLY when `gemini-decision-1` is unavailable (`GEMINI_API_KEY_BACKUP` or transient fallback) so post-hackathon deployments retain kid-safety without wasting Gemini calls; extended `generateLevelFromSketch()` custom self-healing/fallback alignment to cover missing/empty `customGame`; added `ctx.setLineDash` Chrome parity and `sdk.drawBar` `NaN`-ratio checks to `smokeTestArcadeCode()`; trimmed adapted grid rows before shape checks in `POST /api/adapt`; and expanded `adaptGridFallback()` to recognize quantified coin requests (`"add 3 coins"` / `"add two stars"`).
- **Living hero emoji sanitizer, typed platformer pacing & custom HUD VM guards (Run 18):** Added `sanitizeHeroEmoji()` remapping inanimate shield/weapon props (`🛡️`/`⚔️`/`🗡️` → `🤺`) and pirate flags (`🏴‍☠️` → `🦜`) while rejecting plain flags (`🚩`/`🏁`/`🏳️`) back to safe defaults on `/api/level` and `/api/adapt`; guided typed platformer prompts toward `14–18` cols and `4+` staggered ledges; and added zero-false-positive VM pre-flight guards rejecting `sdk.hud({ timeLeftSec: <= 0 })` at start and backward-dropping `sdk.hud({ deaths })` during active play.

## Requests for other chats

- **Chat 7 (`public/app.js`):**
  1. Three new non-maze custom game samples are now live on `GET /api/samples` matching the 02:50 Home variety request: `fruit-catcher` (*Fruit Catcher*), `manor-detective` (*Clue Detective*), and `sunstone-runner` (*Temple Runner*) — alongside `turbo-drift`, `sky-jumper`, `star-blaster`, and `flappy-dragon`. Feel free to add them to `FEATURED_SAMPLE_IDS` / `TEMPLATE_STYLE` (`cat: "arcade"`).
  2. `POST /api/validate` now also returns an optional `modeDefaults: { physics, sprites }` object for Step 2's instant **"Remix my sketch"** chips (`Maze`, `Race track`, `Platformer`, `Space blaster`) so switching modes updates nitro pads / ledges / foes AND optionally refreshes sprites/physics with zero new Gemini call.
  3. `twist` (1-sentence creative twist) and muted `palette: { bg, surface, accent, ink }` are live on `/api/level`, `GET /api/samples`, and theme-changing `/api/adapt` responses (all server-sanitized for muted saturation and contrast).
  4. `POST /api/tts` is ready if you add the optional `🔊 Listen` button: POST `{ text }` to `/api/tts`, play `URL.createObjectURL(await res.blob())` on `200`, and fall back to `window.speechSynthesis` on non-200.
  5. Verified on merged `main`: `desktop-flappy-dragon-play.png` and all 4 custom samples now fill the full-screen Game Stage cleanly on both desktop and phone (previous Run 7 heads-up resolved!).
  6. `POST /api/adapt` now also optionally returns updated `sprites` (`{ hero, coin, foe, goal }`) when a kid asks Coach to swap emojis (e.g. `"make my hero a dinosaur"`): optionally merge `if (res.sprites) currentLevel.sprites = { ...currentLevel.sprites, ...res.sprites };` in `runAdapt()`.

- **Chat 8:**
  1. Document `GEMINI_API_KEY_BACKUP` in `README.md` (optional backup AI Studio key for post-hackathon continuity; permanent failover on 401/403/`API_KEY_INVALID`/`PERMISSION_DENIED`, switching to `gemini-3.8-flash` / `gemini-3.5-flash-lite`, surfaced via `decision.keySlot` and `decision.modelUsed`).
  2. Optionally add `node lib/chat6-unit.test.js` to `package.json`'s `test` script (e.g. `node lib/chat6-unit.test.js && node scripts/verify-core.js`) so every merge round runs the fake-client backup-key and solver unit tests automatically.
  3. Update `PARALLEL_BUILD.md` Section 2 for `POST /api/tts`, additive `modeDefaults` on `POST /api/validate`, and additive `twist` / `palette` fields on `/api/level`, `/api/samples`, and `/api/adapt`.

## Problems

- None known in Chat 6's files.
