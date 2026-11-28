# Critique 2 — 03:38 IST (28-11-2026)

- **Target tested:** Live Cloud Run deployment (`https://sketch-to-play-232627067329.asia-south1.run.app`, serving Round 3 `sketch-to-play-00006-nph` / tag `good-0331`; root causes verified against `main` `828a75f`)
- **Viewports tested:** Phone `390×844` (touch + mobile) and Desktop `1280×800` (1 headless browser, strictly 1 page open at a time, closed in `finally` after every game)
- **Zero-build UI & Stage checks:** Home (`hero.mp4` / mascot / template variety), Create, SketchPad, and Full-Screen Game Stage play + Coach drawer + Exit on *Drift Racer*, *Space Blaster*, and *Flappy Candy Dragon*
- **Live Gemini builds run (4 / 4 max):**
  1. **Photo upload (`390×844`):** `samples/2-kid-rough-doodle.png` → *Notebook Maze Quest* (`quest`, `gemini-4-hydrogen`, `97%` Decision 1 confidence, `7.5s` API / `9.2s` wall) + 20s play + Stage Coach custom adapt (`6.4s` API)
  2. **Typed non-maze idea #1 (`390×844`):** `"temple runner sprinting across crumbling jungle bridges and jumping over lava traps"` → *Jungle Bridge Dash* (`custom` *Jungle Runner*, `gemini-4-hydrogen`, `89%` confidence, `12.3s` API / `13.0s` wall, `3,022` chars JS) + 20s play
  3. **Typed non-maze idea #2 (`1280×800`):** `"space squid splashing neon paintballs at grumpy asteroid robots in zero gravity"` → *Space Squid Paintball Jump* (`platformer` despite Decision 1 `blaster` `75%`, `gemini-4-hydrogen`, `8.9s` API / `10.5s` wall) + live `🔊 Listen` TTS (`4.6s` `audio/wav`) + 20s play
  4. **Typed non-maze idea #3 (`1280×800`):** `"detective game where I sweep a flashlight in a cozy attic to find hidden clues before midnight"` → *Attic Clue Detective* (`custom` *Flashlight Detective*, `gemini-4-hydrogen`, `99%` confidence, `12.1s` API / `13.1s` wall, `3,936` chars JS) + 20s play + Stage Coach custom adapt (`12.2s` API, `4,370` chars JS) + Stage Share QR check

### What Improved Since Critique 1 (`02:54`)
- **Photo build time dropped by 58% (`18.1s` → `9.2s` wall / `7.5s` API):** `gemini-decision-1` routed `samples/2-kid-rough-doodle.png` to `quest` at `97%` confidence in `473 ms`, avoiding false `gemini-4-neon` escalation ([c2-21-b1-photo-phone-review.jpg](shots/c2-21-b1-photo-phone-review.jpg)).
- **Full-Screen Game Stage, non-maze visuals, custom start-freeze & `🔊 Listen` TTS are live:** Drift Racer now renders mowed grass + red-white kerbs + 3-2-1 rocket start ([c2-14-racer-stage-play-phone.jpg](shots/c2-14-racer-stage-play-phone.jpg)), Space Blaster renders a 2.5D asteroid starfield ([c2-18-blaster-stage-play-desktop.jpg](shots/c2-18-blaster-stage-play-desktop.jpg)), custom games stay frozen (`0:45` → `0:45`) on the Stage Start overlay ([c2-24-b4-detective-desktop-stage-start.jpg](shots/c2-24-b4-detective-desktop-stage-start.jpg)), SketchPad highlights the active Pen in deep purple ([c2-04-sketchpad-phone.jpg](shots/c2-04-sketchpad-phone.jpg)), and maze foes wait for the player's first move (`0` deaths in 20s).

---

## Scorecard (out of 10)

| Judging Dimension | Score | Verdict |
|---|---:|---|
| **First 30 seconds / wow** | **7.0 / 10** | *(+0.5)* Stage Start screens with creative twists + `🔊 Listen` TTS and `7.5s` notebook photo builds feel magical, **but** Home's pre-rendered `/media/hero.mp4` video is blank (`src: null`), Home still leads with *Sunny Maze*, `Play Game` on Screen 2 is `237–517 px` below the fold at `390 px`, and standard `P` sketches still turn your hero into the literal letter `P`. |
| **Works reliably** | **7.5 / 10** | *(0.0)* Zero console/page errors and zero HTTP `>=400` responses across 60+ views and 4 live builds, **but Round 3 introduced two severe Stage regressions:** clicking `Share` (`#shareBtn`) inside the Full-Screen Stage is **100% invisible** (`#qrModal` is trapped behind `s3.requestFullscreen()`), and `#winSheet` (`z-index: 32`) blocks the Stage `Coach` & `Share` buttons (`z-index: 29`). |
| **Use of Gemini 4** | **8.5 / 10** | *(+0.5)* Fast `gemini-decision-1` routing (`303–475 ms`), creative `twist` + `palette`, live Gemini TTS (`audio/wav`), and stateful Coach custom-code rewrites (`Attic Clue Detective` widened beam + added a friendly ghost in `12.2s`, [c2-24-b4-detective-desktop-after-coach.jpg](shots/c2-24-b4-detective-desktop-after-coach.jpg)). Hurt by `s9-media` (`/api/art` + Omni `hero.mp4` + trailer) being 0% wired in HTML/JS and `inferKeywordMode` overriding Decision 1 (`Decision: Space Blaster` → built `Platformer`). |
| **Design and polish** | **7.5 / 10** | *(+1.0)* Big visual jump on Stage Start, 2.5D Blaster/Racer/Platformer, and SketchPad. Held back because `SketchScene3D` diorama and `/api/art` painted backdrops never mount (`backdropImgSrc: null`, `scene3dChildren: 0`), and Custom Arcade on Screen 2 shows pink Flappy Dragon pipes under *Your Sketch* even for a spooky attic detective game ([c2-24-b4-detective-desktop-review.jpg](shots/c2-24-b4-detective-desktop-review.jpg)). |
| **Fun** | **7.5 / 10** | *(+0.5)* *Jungle Bridge Dash* ([c2-22-b2-runner-phone-play-active.jpg](shots/c2-22-b2-runner-phone-play-active.jpg)), *Nebula Laser Arena* ([c2-18-blaster-stage-play-desktop.jpg](shots/c2-18-blaster-stage-play-desktop.jpg)), and *Turbo Paper Speedway* ([c2-14-racer-stage-play-phone.jpg](shots/c2-14-racer-stage-play-phone.jpg)) feel crisp and rewarding. Dragged down by *Space Squid Paintball* losing its blasters & ending in `4s`, and *Attic Clue Detective* wrapping an attic mystery in 36 grey maze blocks with tiny clue hitboxes (`0/6` collected in 20s). |
| **Fit to the Gaming theme** | **8.5 / 10** | Paper sketch or kid prompt → multi-genre 2.5D game + AI twist + TTS narration + Coach + compressed QR sharing is a standout fit. Fixing fullscreen QR, lighting up `s9-media` + `scene3d.js`, and removing the last maze leaks on Custom Arcade will push this past `9.0`. |

---

## 3 Biggest Strengths

1. **Atmospheric Full-Screen Game Stage + Non-Maze 2.5D Genre Engines:** Entering Play now launches a frameless, theme-tinted start screen with one-line story, Gemini's creative twist, and `🔊 Listen` TTS ([c2-17-blaster-stage-start-desktop.jpg](shots/c2-17-blaster-stage-start-desktop.jpg)), opening into distinct non-maze worlds — mowed grass + kerbed asphalt in Drift Racer ([c2-14-racer-stage-play-phone.jpg](shots/c2-14-racer-stage-play-phone.jpg)), 2.5D asteroid starfields in Space Blaster ([c2-18-blaster-stage-play-desktop.jpg](shots/c2-18-blaster-stage-play-desktop.jpg)), and single-screen mobile touch controls.
2. **Original Kid-Safe Genre Synthesis + Live Custom Code Coaching:** `"temple runner sprinting across crumbling jungle bridges..."` became an original side-scrolling auto-runner (*Jungle Bridge Dash*, [c2-22-b2-runner-phone-play-active.jpg](shots/c2-22-b2-runner-phone-play-active.jpg)) in `12.3s`, and `"detective game where I sweep a flashlight..."` became a real dark-room flashlight mystery (*Attic Clue Detective*, [c2-24-b4-detective-desktop-play-active.jpg](shots/c2-24-b4-detective-desktop-play-active.jpg)) that Coach live-rewrote (`3,936` → `4,370` chars) to widen the beam and add a friendly ghost ([c2-24-b4-detective-desktop-after-coach.jpg](shots/c2-24-b4-detective-desktop-after-coach.jpg)).
3. **Fast, Calibrated Notebook Sketch Routing (`7.5s` on `gemini-4-hydrogen`):** `samples/2-kid-rough-doodle.png` routed via `gemini-decision-1` (`97%` confidence in `473 ms`), generated a faithful 9×12 grid with `0 walls opened` in `7.5s`, and adapted to a lantern firefly theme in `6.4s` with zero console errors ([c2-21-b1-photo-phone-review.jpg](shots/c2-21-b1-photo-phone-review.jpg)).

---

## Top 8 Issues Ranked by Impact on Winning

*(Checked against `SESSIONS.md` Requests, Critique log, and Backlog; every root cause verified in `main`.)*

### 1. Clicking `Share` (`#shareBtn`) inside the Full-Screen Game Stage shows nothing on screen because `s3.requestFullscreen()` hides `#qrModal` and `#toast` outside `#screen3`
- **What we saw:** In Build 4 (*Attic Clue Detective*), clicking the top-right `Share` button inside the Full-Screen Game Stage (`fullscreenActive: true`) populated `#qrModal` in the DOM (`hasQrSvg: true`, `"✨ Compressed link · full game fits right inside the QR!"`), **yet nothing appeared on screen at all** ([c2-24-b4-detective-desktop-share-qr.jpg](shots/c2-24-b4-detective-desktop-share-qr.jpg)). In addition, `#winSheet` ([c2-22-b2-runner-phone-winsheet.jpg](shots/c2-22-b2-runner-phone-winsheet.jpg)) has no `Share` button.
- **Why it matters:** `DEMO.md` Step 5 (`SESSIONS.md` line 201) ends the live pitch with *"show the QR code for judges to scan"*. Because `enterGameStage()` (`public/app.js` line 1980) calls `s3.requestFullscreen()` on `<section id="screen3">` while `#qrModal` (`public/index.html` line 616) and `#toast` (line 629) are siblings outside `#screen3` on `<body>`, the browser's Fullscreen top-layer makes both `#qrModal` and every `#toast` **100% invisible**!
- **Concrete fix:**
  1. In `public/app.js` line 1980, change `s3.requestFullscreen()` to `document.documentElement.requestFullscreen()` (and update `document.fullscreenElement === s3` on lines 1983 & 2022 to `Boolean(document.fullscreenElement)`). Because `body.is-stage-mode` already hides `.topbar` and `.bg-clouds` while `#screen3.stage-mode` is `position: fixed; inset: 0`, `#qrModal` (`z-index: 60`) and `#toast` (`z-index: 70`) will immediately render cleanly on top of fullscreen Stage!
  2. In `public/index.html` line 552 (`#winSheet .win-actions`), add `<button class="ghost-btn" type="button" id="winShareBtn">🔗 Share QR</button>` wired in `public/app.js` to `$("shareBtn")?.click()`.
- **Owner chat:** Chat 7
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 2. Entire `s9-media` visual pipeline (Home `hero.mp4` Omni video, `/api/art` painted worlds, Three.js `SketchScene3D` diorama, and `🎬 Make a trailer`) is deployed on Cloud Run but 0% active due to missing `<script>` tags AND an `app.js` ↔ `media.js` property mismatch
- **What we saw:** Even though `/api/media/status` and `/media/hero.mp4` are live on Cloud Run, `window.SketchMedia` and `window.SketchScene3D` are `false` on the live site, `#heroVideo` on Home has `src: null` (`0×0`, [c2-01-home-phone.jpg](shots/c2-01-home-phone.jpg)), zero `/api/art` calls fired across 7 Stage sessions (`backdropImgSrc: null`, `scene3dChildren: 0`), and every game stage shows flat CSS circles instead of painted worlds + 3D dioramas ([c2-14-racer-stage-play-phone.jpg](shots/c2-14-racer-stage-play-phone.jpg), [c2-21-b1-photo-phone-play-active.jpg](shots/c2-21-b1-photo-phone-play-active.jpg)).
- **Why it matters:** The user's `02:20` and `02:35` high-priority requests center on painted worlds, the 3D diorama, and the Home Omni clip. Worse, **simply adding `<script>` tags won't make `hero.mp4` play** because of a contract mismatch between `app.js` and `media.js`:
  - `initHomeHeroVideo()` (`public/app.js` lines 2523–2526) runs synchronously on load and checks `window.SketchMedia?.heroVideoUrl || (window.SketchMedia?.available?.heroVideo ? "/media/hero.mp4" : null)`, **but `public/media.js` lines 10–36 only defines `available = { art, trailer }` and never sets `heroVideo` or `heroVideoUrl` (nor `scene3d` / `scene3dUrl`)!**
- **Concrete fix:**
  1. **Chat 7 (`public/index.html` line 632):** Add `<script src="/media.js"></script>` and `<script src="/scene3d.js"></script>` right after `<script src="/api.js"></script>`.
  2. **Chat 7 (`public/app.js` lines 2519–2541 & 1825):** In `initHomeHeroVideo()`, remove the `SketchMedia.heroVideoUrl` gate and set `vid.poster = "/media/hero.jpg"; vid.src = "/media/hero.mp4"; vid.load();` directly (the `error` listener on line 2532 already hides `#heroVideoWrap` cleanly if the file is missing!). In `loadStageBackdropAsync()` (line 1825), pass `window.SketchMedia.backdrop({ ...level, sketchDataUrl: uploadedDataUrl })` so photo builds use the kid's sketch as style reference.
  3. **Chat 9 (`public/media.js` lines 10–33, 234–238):** Also include `heroVideo: true, scene3d: true` in `available` (synced with `data.heroVideo` from `/api/media/status`) plus `heroVideoUrl: "/media/hero.mp4", heroPosterUrl: "/media/hero.jpg", scene3dUrl: "/scene3d.js"`.
- **Owner chat:** Chat 7 & Chat 9
- **Effort:** S
- **Build-time impact:** None (`0 ms` — `hero.mp4` is pre-rendered; `/api/art` & `scene3d` load after Play starts)
- **Suggestion:** **DO NOW**

---

### 3. `inferKeywordMode` overrides `gemini-decision-1` in parallel mode, causing Screen 2 to show `🎯 Space Blaster · 75% confidence` while actually generating a shooting-free `Platformer` that ends in `4 seconds`
- **What we saw:** Typing `"space squid splashing neon paintballs at grumpy asteroid robots in zero gravity"` displayed **`🎯 Space Blaster · 75% confidence`** in Gemini's Decision card, yet the mode dropdown right beside it was **`Platformer`** ([c2-23-b3-blaster-desktop-review.jpg](shots/c2-23-b3-blaster-desktop-review.jpg)), the game had **zero paintball shooting** ([c2-23-b3-blaster-desktop-play-active.jpg](shots/c2-23-b3-blaster-desktop-play-active.jpg)), and jumping right cleared the entire level in **`4s`** ([c2-23-b3-blaster-desktop-winsheet.jpg](shots/c2-23-b3-blaster-desktop-winsheet.jpg)).
- **Why it matters:** Judges explicitly score **calibrated routing with `gemini-decision-1`**. In `lib/gemini.js` line 602, `inferKeywordMode` matched `\bgravity\b` inside `"zero gravity"` **before** line 605 (`shoot|blast|laser`), forcing `targetMode = "platformer"` in `canRunInParallel` (line 1003) while `routeSketchWithDecision` ran concurrently and picked `bestEngine: "blaster"` (`75%`). Having the Decision card say `Space Blaster` while launching a 4-second `Platformer` makes the routing look faked.
- **Concrete fix:**
  1. In `lib/gemini.js` (`inferKeywordMode` lines 587–609 & `generateLevelFromSketch` lines 1001–1040): when `preferredMode === "auto"`, do **not** let single words like `gravity` or `jump` bypass `gemini-decision-1` (`routeSketchWithDecision` takes only `~300 ms`!). Only run in parallel when `explicitMode` is chosen by the player (and set `decision.bestEngine = explicitMode` when `explicitMode` overrides), otherwise await `routeSketchWithDecision` and set `targetMode = decision.bestEngine`; also enforce `if (!isCustom) parsed.gameMode = targetMode;`.
  2. In `lib/grid.js` (platformer validator): if `mode === "platformer"` and `shortestPathLen < 8`, move `F` to the farthest reachable upper ledge from `P` so platformer levels don't end in 4 seconds.
- **Owner chat:** Chat 6
- **Effort:** S
- **Build-time impact:** `+0.3s` on text-only `auto` builds (`0 ms` on photos and explicit mode picks)
- **Suggestion:** **DO NOW**

---

### 4. `heroBox` STILL tells Gemini to box `(or P)` / `(or a P marker)`, turning the player character into a floating cropped letter `"P"` on standard sketches
- **What we saw:** Uploading `samples/2-kid-rough-doodle.png` (which uses `P` for Start and `F` for Goal, matching SketchPad's own legend in [c2-04-sketchpad-phone.jpg](shots/c2-04-sketchpad-phone.jpg)) returned `heroBox: [245, 215, 330, 250]` around the blue letter `P`. Screen 2 displayed `🎨 Custom Hero` ([c2-21-b1-photo-phone-review.jpg](shots/c2-21-b1-photo-phone-review.jpg)), and in Play the hero was a floating cropped letter **`P`** ([c2-21-b1-photo-phone-play-active.jpg](shots/c2-21-b1-photo-phone-play-active.jpg)).
- **Why it matters:** Both `print.html` and SketchPad instruct kids to mark Start with `P`. Turning the literal letter `P` into the hero sprite undermines the *"your hand-drawn character comes alive"* wow moment, and `#heroCutoutBadge` offers no way to switch back to the emoji hero.
- **Concrete fix:**
  1. **Chat 6 (`lib/gemini.js` lines 371, 377, 953–954):** Delete `(or P)`, `(or F)`, `(or a P marker)`, and `(or an F marker)` from `LEVEL_PROPERTIES.heroBox`, `goalBox`, and `boxGuidance`. Instruct Gemini: *"Return `heroBox` ONLY when the player drew an actual character, creature, face, car, or spaceship doodle — NEVER box plain letters `'P'`/`'F'`, dots, X's, or arrows; return `[]`."*
  2. **Chat 7 (`public/app.js` lines 735–753):** Make `#heroCutoutBadge` a clickable `<button>` toggling between `game.setHeroImage(currentHeroCanvas)` (`🎨 Custom Hero ✓`) and `game.setHeroImage(null)` (`🙂 Emoji Hero`).
- **Owner chat:** Chat 6 & Chat 7
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 5. Custom Arcade games show pink Flappy Candy pipes + a fake `"Solver verified: 14-step path"` + a dead maze editor on Screen 2, and draw 36 grey maze border blocks inside no-sketch custom games (*Attic Clue Detective*)
- **What we saw:**
  1. On Screen 2 for *Attic Clue Detective* ([c2-24-b4-detective-desktop-review.jpg](shots/c2-24-b4-detective-desktop-review.jpg)) and *Jungle Bridge Dash* ([c2-22-b2-runner-phone-review.jpg](shots/c2-22-b2-runner-phone-review.jpg)), `Your Sketch` rendered **pink candy Flappy Dragon pipes**, `Gemini's Decision` claimed **`✓ Solver verified: 14-step path · 0 walls opened`** (plus `✓ Grounded Start (P) onto the nearest solid platform` on *Jungle Runner*!), `Tap to Fix Tiles` showed a 96-tile brick maze whose edits do nothing in custom mode, and the `02:50` **"Remix my sketch"** chips were missing.
  2. Inside *Attic Clue Detective* ([c2-24-b4-detective-desktop-play-active.jpg](shots/c2-24-b4-detective-desktop-play-active.jpg)), Gemini drew a **36-block grey rounded-square maze border** around the attic (`sdk.sketchEntities().walls`) even though no sketch was uploaded, and clue pickup radius was so tight that `0 / 6` clues were collected in 20s of sweeping the flashlight.
- **Why it matters:** The user's `02:10` and `02:50` directives specifically warn that games must not look like mazes and ask for Screen 2 `"Remix my sketch"` chips, while judges score the honesty of the verification badge and editor.
- **Concrete fix:**
  1. **Chat 7 (`public/app.js` lines 885–913, 1263–1346):** When `gm === "custom"`, set `#solverBadgeText` to `"✓ Sandbox verified: syntax, 50k-loop guard & 60fps check passed"` (hiding grid `fixes`), replace `buildSampleMiniSvg`'s hard-coded pink Flappy pipes with a clean theme-tinted badge using `currentLevel.sprites` (`hero`, `coin`, `foe`), hide `#stampDock`/`#stampBoardWrap` when `gm === "custom"` (showing a Custom Arcade controls/twist card instead), and add the **02:50 `"Remix my sketch"` row** (`Maze`, `Race track`, `Platformer`, `Space blaster`, `Any game ✨`).
  2. **Chat 5 (`lib/arcade-prompt.js` lines 8, 41) & Chat 6 (`lib/gemini.js` line 942):** Tell Gemini to render `sdk.sketchEntities().walls` **only when a sketch image was provided (`hasImage === true`)** — never wrap no-sketch custom games in a perimeter tile-wall box — and keep pickup/clue hitboxes generous (`>= 28px`, auto-collecting revealed clues inside a flashlight/magnet cone).
- **Owner chat:** Chat 7, Chat 5 & Chat 6
- **Effort:** M
- **Build-time impact:** None (`0 ms`; saves 1 `/api/validate` call on unedited custom games)
- **Suggestion:** **DO NOW**

---

### 6. In Stage mode, `#winSheet` (`z-index: 32`) covers the top-right `Coach` and `Share` buttons (`z-index: 29`), blocks free-text Coach requests after Win/Loss, and leaves `#winAdaptBtn` visibly unresponsive for `7–13s`
- **What we saw:** After clearing Build 2 ([c2-22-b2-runner-phone-winsheet.jpg](shots/c2-22-b2-runner-phone-winsheet.jpg)) and Build 3 ([c2-23-b3-blaster-desktop-winsheet.jpg](shots/c2-23-b3-blaster-desktop-winsheet.jpg)), `#screen3.stage-mode .win-sheet` (`position: fixed; inset: 0; z-index: 32;`, `public/style.css` line 2538) covered `.play-toolbar` (`z-index: 29`, line 2245). Players could not open the Coach drawer to type a custom request (`DEMO.md` Step 4), could not click `Share`, and clicking `✨ Coach: Adapt My Game` (`#winAdaptBtn`, `public/app.js` line 2407) updated `#coachNote` inside the hidden drawer while `#winAdaptBtn` showed no loading text for `7–13s`.
- **Why it matters:** In a live 2.5-minute demo, clearing a level naturally leads into *"Tell Coach what to change"* and *"Share QR"*. Blocking the Coach drawer and showing zero loading feedback on `#winAdaptBtn` makes the stage feel stuck right after winning.
- **Concrete fix:**
  1. In `public/style.css` line 2245, raise `#screen3.stage-mode .play-toolbar` to `z-index: 35` so `Coach`, `Share`, `Mute`, and `Exit` always work above `#winSheet`.
  2. In `public/app.js` (`runAdapt` lines 2343–2403 & `#winSheet`), update `#winAdaptBtn.textContent = "⏳ Coach is adapting…"` (restoring `"✨ Coach: Adapt My Game"` in `finally`), and add a `"💬 Ask Coach…"` button in `#winSheet` that calls `openCoachDrawer()` (`z-index: 36`).
- **Owner chat:** Chat 7
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 7. On `390×844` phones, `Play Game` on Screen 2 is `237–517 px` below the fold (`y = 1081–1361 px`), and Home still leads with `Sunny Maze` + a pink-block `Drift Racer` thumbnail
- **What we saw:**
  1. At `390×844`, `#playNowBtn` (`[data-testid="play-level"]`) landed off-screen at **`y = 1361..1410 px`** on photo Build 1 ([c2-21-b1-photo-phone-review.jpg](shots/c2-21-b1-photo-phone-review.jpg)) and **`y = 1081..1130 px`** on text Build 2 ([c2-22-b2-runner-phone-review.jpg](shots/c2-22-b2-runner-phone-review.jpg)).
  2. On Home ([c2-01-home-phone.jpg](shots/c2-01-home-phone.jpg)), `FEATURED_SAMPLE_IDS` (`public/app.js` lines 72–77) still leads with `"sunlit-courtyard"` (*Sunny Maze*) and hides `"star-blaster"` (*Space Blaster*) behind *View All*, while `buildSampleMiniSvg` for `"racer"` (lines 954–981) still draws pink wall squares on `#FFF1F7` instead of green grass + dark asphalt + kerbs like actual Drift Racer ([c2-14-racer-stage-play-phone.jpg](shots/c2-14-racer-stage-play-phone.jpg)).
- **Why it matters:** `SESSIONS.md` line 464 explicitly flags *"the Play button is below the fold at 390 px"*, and the `02:50` user request (`SESSIONS.md` line 571) asks Home to lead with non-maze variety. *(Note: keep `.sample-card` opening Screen 2 unless `scripts/smoke.mjs` lines 139–149 are updated in lockstep, since `smoke.mjs` awaits `[data-testid="play-level"]` after clicking `.sample-card`.)*
- **Concrete fix:**
  1. In `public/style.css` (`@media (max-width: 899px)`), make `#screen2 .editor-footer` `position: sticky; bottom: 10px; z-index: 20;` as a frosted pill bar so `#playNowBtn` (`data-testid="play-level"`) is always visible above `844 px` without duplicating IDs.
  2. In `public/app.js` lines 72–77, set `FEATURED_SAMPLE_IDS = ["turbo-drift", "sky-jumper", "star-blaster", "flappy-dragon"]` (4 non-maze genres upfront, mazes in *View All*), and update `buildSampleMiniSvg` for `"racer"` (lines 958–970) to use `#7FA67A` grass background + `#3E4352` continuous road + red/white kerb accents.
- **Owner chat:** Chat 7
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 8. Create screen (`#screenCreate`) still separates Sketch and Speak/Describe Idea across `"— or —"` with maze-first placeholder text and immediate sketch auto-submit, blocking `DEMO.md` Step 1
- **What we saw:** On `Create a Game` ([c2-03-create-phone.jpg](shots/c2-03-create-phone.jpg)), `Draw a Sketch` and `Upload a Sketch` sit above `<div class="or-divider"><span>or</span></div>` (`public/index.html` line 239), immediately firing `runSketchBuild(blob)` (`public/app.js` lines 323 & 831) before the player can reach `Speak Idea` or mode pills below, and `#ideaInput`'s placeholder (line 265) still starts with `'e.g. "A maze with coins and a goal"'`.
- **Why it matters:** `DEMO.md` Step 1 (`SESSIONS.md` line 197) is *"draw or snap a rough doodle **and** speak an idea"*, and `SESSIONS.md` line 572 asks for mixed non-maze example ideas. Top-to-bottom UI order currently makes Sketch + Voice impossible unless you fill the bottom card first.
- **Concrete fix:**
  In `public/index.html` (lines 202–289) and `public/app.js`: move the **Describe / `🎤 Speak Idea` + mode pills** card **above** `Draw a Sketch` / `Upload a Sketch` (headed *"1. Speak or type an idea (optional — combine with a sketch!)"* and non-maze placeholder `'e.g. "Hoverboard lava runner" or "Flashlight attic detective"'`), replace `"or"` with *"2. Draw or snap your sketch — or generate from your idea alone"*, and keep `Continue →` (`#ideaOnlyBtn`) right below.
- **Owner chat:** Chat 7
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**
