# Critique 4 — 05:08 IST (28-11-2026)

- **Target tested:** Live Cloud Run deployment (`https://sketch-to-play-232627067329.asia-south1.run.app`, now serving **Round 4 `good-0511` / `main` `ba23664`**; every root cause and line number verified directly against `main` `ba23664`)
- **Viewports tested:** Phone `390×844` (`isMobile: true, hasTouch: true`) and Desktop `1280×800` (single headless Chrome closed in `finally`, strictly 1 page open at a time closed in `finally` after every game, 0 local servers)
- **Zero-build Round 4 UI, Media & 3D Stage checks (`0` Gemini `/api/level` builds):**
  - **Phone `390×844`:** Home with live looping `/media/hero.mp4` (`640×360`) + mascot badge ([c4-01-home-phone.jpg](shots/c4-01-home-phone.jpg)), Sticker Album modal ([c4-02-stickers-modal-phone.jpg](shots/c4-02-stickers-modal-phone.jpg)), Parent & Teacher Trust modal ([c4-03-trust-modal-phone.jpg](shots/c4-03-trust-modal-phone.jpg)), `View All →` all 11 templates ([c4-04-templates-all11-phone.jpg](shots/c4-04-templates-all11-phone.jpg)), Daily Sketch Challenge → SketchPad `Guide: Ledges` tracing stencil ([c4-05-daily-sketchpad-stencil-phone.jpg](shots/c4-05-daily-sketchpad-stencil-phone.jpg)), Multimodal Step 1→2 Create screen ([c4-06-create-multimodal-phone.jpg](shots/c4-06-create-multimodal-phone.jpg)), and 20s Stage play of new sample *Starfruit Orchard Catch* (`fruit-catcher`, `2.7s` live `/api/art` + `SketchScene3D`, `8/14` caught on touch, [c4-09-fruit-stage-play-phone.jpg](shots/c4-09-fruit-stage-play-phone.jpg))
  - **Desktop `1280×800`:** Home (`hero.mp4` + 4 real non-maze gameplay cards, [c4-10-home-desktop.jpg](shots/c4-10-home-desktop.jpg)), `View All` 11-card grid ([c4-11-templates-all11-desktop.jpg](shots/c4-11-templates-all11-desktop.jpg)), and 20s Stage play of new sample *Lantern Manor Clues* (`manor-detective`, `2.3s` live `/api/art` + Three.js 3D diorama, [c4-13-manor-stage-start-3d-desktop.jpg](shots/c4-13-manor-stage-start-3d-desktop.jpg), [c4-14-manor-stage-play-desktop.jpg](shots/c4-14-manor-stage-play-desktop.jpg))
- **Live Gemini builds run (`4 / 4` max):**
  1. **Photo upload (`390×844`):** `samples/3-simple-box-sketch.png` → *Lantern Maze Dash* (`quest`, `gemini-4-hydrogen`, `93%` Decision 1 confidence in `312 ms`, `7.7s` API / `9.2s` wall) + `🎨 Custom Hero: On/Off` toggle ([c4-15-b1-photo-phone-hero-off.jpg](shots/c4-15-b1-photo-phone-hero-off.jpg)) + instant `🍄 Platformer` & `🏎️ Race track` Remix chips (`POST /api/validate`, [c4-15-b1-photo-phone-remix-racer.jpg](shots/c4-15-b1-photo-phone-remix-racer.jpg)) + 20s remixed Racer play (`2.3s` `/api/art`, [c4-15-b1-photo-phone-play-active.jpg](shots/c4-15-b1-photo-phone-play-active.jpg)) + Stage Coach `"switch to a volcanic lava theme and make my hero a dragon"` (`7.5s` API) + Exit
  2. **Typed non-maze idea #1 (`390×844`):** `"gully cricket super sixes batting against tricky spin bowlers"` → *Gully Cricket Super Sixes* (`custom` *Gully Cricket*, `gemini-4-hydrogen`, `100%` confidence in `405 ms`, `18.5s` API, `2,404` chars JS, 4-frame VM passed) + `2.6s` `/api/art` painted Indian gully backdrop + 20s touch play ([c4-16-b2-cricket-phone-play-active.jpg](shots/c4-16-b2-cricket-phone-play-active.jpg)) + Stage Coach night-stadium adapt (`11.3s` API, `2,545` chars JS) + Stage Share QR + Exit ([c4-16-b2-cricket-phone-after-exit.jpg](shots/c4-16-b2-cricket-phone-after-exit.jpg))
  3. **Typed non-maze idea #2 (`1280×800`):** `"pirate island platformer jumping across ship masts and stomping crab bots"` → *Pirate Mast Hop* (`platformer`, `gemini-4-hydrogen`, `100%` confidence in `708 ms`, `5.9s` API / `6.9s` wall) + live `🔊 Listen` TTS (`4.2s` `audio/wav`) + `2.5s` `/api/art` + 20s play (cleared in `6s`, unlocking 3 local stickers + `🎬 Make a trailer`, [c4-17-b3-pirate-desktop-winsheet.jpg](shots/c4-17-b3-pirate-desktop-winsheet.jpg)) + Stage Coach `"turn the world into icy snow and make my hero a penguin"` (`13.9s` API) + Exit
  4. **Typed non-maze idea #3 (`1280×800`):** `"auto rickshaw night drift race through bazaar turns with turbo boost pads"` *(first live typed `racer` build)* → *Tuk-Tuk Night Drift* (`racer`, `gemini-4-hydrogen`, `100%` confidence in `278 ms`, `9.7s` API / `11.6s` wall) + `2.4s` `/api/art` + 20s play ([c4-18-b4-racer-desktop-play-active.jpg](shots/c4-18-b4-racer-desktop-play-active.jpg), [c4-18-b4-racer-desktop-play-after20s.jpg](shots/c4-18-b4-racer-desktop-play-after20s.jpg)) + Stage Coach (`7.4s` API) + Stage Share QR check ([c4-18-b4-racer-desktop-share-qr.jpg](shots/c4-18-b4-racer-desktop-share-qr.jpg))

### What Improved Live Since Critique 3 (`04:23` → Round 4 `good-0511`)
- **Round 4 media & 3D storybook pipeline is LIVE and fast:** Home autoplays `hero.mp4` (`640×360`) with the cat-fairy presenter badge ([c4-10-home-desktop.jpg](shots/c4-10-home-desktop.jpg)); every Stage session lazily mounts Three.js `SketchScene3D` and receives a custom `gemini-3.1-flash-lite-image` backdrop in **`2.18–2.93s`** (`0 ms` added to `/api/level`!).
- **Accepted `0254` UI items (#3, #4, #5-phone, badge toggle) verified live:** Multimodal Step 1→2 Create screen ([c4-06-create-multimodal-phone.jpg](shots/c4-06-create-multimodal-phone.jpg)), honest Custom Arcade `"Sandbox verified"` + `#customModeBanner` ([c4-12-manor-screen2-desktop.jpg](shots/c4-12-manor-screen2-desktop.jpg)), `🎨 Custom Hero: On/Off` toggle, SketchPad `Guide: Ledges` tracing stencils ([c4-05-daily-sketchpad-stencil-phone.jpg](shots/c4-05-daily-sketchpad-stencil-phone.jpg)), and local Sticker Album (`3/5` unlocked live in Build 3!) all work with **0 console/page errors**. *(Note: `0254` Critique log items #1, #2, #7, #8 are already `ACCEPT` in `SESSIONS.md` and are NOT repeated below.)*

---

## Scorecard (out of 10)

| Judging Dimension | Score | Verdict |
|---|---:|---|
| **First 30 seconds / wow** | **8.5 / 10** | *(+1.0)* Huge leap on live Cloud Run: looping Omni `hero.mp4` + mascot presenter badge ([c4-10-home-desktop.jpg](shots/c4-10-home-desktop.jpg)), 4 real non-maze gameplay screenshots upfront, 1-tap Daily Challenge → SketchPad tracing guide ([c4-05-daily-sketchpad-stencil-phone.jpg](shots/c4-05-daily-sketchpad-stencil-phone.jpg)), and `2.3s` painted backdrops behind *Lantern Manor Clues* ([c4-14-manor-stage-play-desktop.jpg](shots/c4-14-manor-stage-play-desktop.jpg)) deliver real immediate magic. Held back by `Play Game` dropping off-screen below `800px` on `1280×800` desktop Screen 2 ([c4-17-b3-pirate-desktop-review.jpg](shots/c4-17-b3-pirate-desktop-review.jpg)). |
| **Works reliably** | **8.0 / 10** | *(+0.5)* Zero console errors, zero page errors, and zero HTTP `>=400` responses across 57 screenshots, 6 full Stage sessions, 4 live builds, 4 Coach adaptations, and 7 live `/api/art` calls. Held back by Stage `Share` (`#shareBtn` & `#winShareBtn`) still rendering **100% invisible** inside `s3.requestFullscreen()` ([c4-18-b4-racer-desktop-share-qr.jpg](shots/c4-18-b4-racer-desktop-share-qr.jpg)) and Coach/Remix silently dropping `palette`, `sprites`, and `modeDefaults`. |
| **Use of Gemini 4** | **8.5 / 10** | *(0.0)* Seven real Gemini capabilities now run cohesively on live Cloud Run (`gemini-decision-1` in `278–708 ms`, `gemini-4-hydrogen` `5.9–18.5s`, 4-frame VM custom pre-flight, stateful Coach, `gemini-3.8-flash-lite-tts` `4.2s`, `gemini-3.1-flash-lite-image` `2.3s` backdrops, and Omni `hero.mp4` + trailer). Hurt because `canRunInParallel` (`lib/gemini.js:1359`) still bypasses `< 0.75` `gemini-4-neon` escalation on typed `auto` prompts, and `app.js` discards Coach's returned `palette`/`sprites` and omits `sketchDataUrl` from `/api/art`. |
| **Design and polish** | **8.0 / 10** | *(+0.5)* *Lantern Manor Clues* ([c4-14-manor-stage-play-desktop.jpg](shots/c4-14-manor-stage-play-desktop.jpg)) and *Gully Cricket* ([c4-16-b2-cricket-phone-play-active.jpg](shots/c4-16-b2-cricket-phone-play-active.jpg)) blend painted Gemini worlds + Three.js 3D dioramas beautifully — **but** a 1-line `!externalBackdrop` bug in `public/game.js:1458` keeps `#playCanvas` 100% opaque over 85% of the painted 3D stage in `Platformer`, `Drift Racer`, and `Space Blaster` ([c4-17-b3-pirate-desktop-play-active.jpg](shots/c4-17-b3-pirate-desktop-play-active.jpg)), while `View All` shows 3 identical pink Flappy-pipe cards + a blank white `Time Dash` card ([c4-04-templates-all11-phone.jpg](shots/c4-04-templates-all11-phone.jpg)). |
| **Fun** | **8.0 / 10** | *(+0.5)* *Starfruit Orchard Catch*, *Lantern Manor Clues*, and *Gully Cricket* (with Golden Spin Ball double runs) are genuinely fun to play. Dragged down by live-generated *Tuk-Tuk Night Drift* placing head-on opposing boost pads (`>>>` vs `<<<`) and crab-walking a sideways `🛺` ([c4-18-b4-racer-desktop-play-after20s.jpg](shots/c4-18-b4-racer-desktop-play-after20s.jpg)), *Pirate Mast Hop* ending in `6s` as a black flag `🏴‍☠️`, and Remixed Racer driving a compass `🧭` for `1` lap. |
| **Fit to the Gaming theme** | **9.0 / 10** | *(+0.5)* Notebook sketch or spoken/typed idea → verified multi-genre or custom 60fps game inside an async AI-painted 3D world with 0-latency engine remixing, local sticker album, and natural-language Coach is a top-tier hackathon showcase. Fixing the 8 surgical bugs below will make the live demo airtight. |

---

## 3 Biggest Strengths

1. **Zero-Latency Async Painted Worlds (`2.3s`) + Three.js 3D Diorama + Looping Omni Home Video:** Round 4 (`good-0511`) lights up the entire visual pipeline without adding `1 ms` to `/api/level` — `hero.mp4` loops smoothly on Home ([c4-10-home-desktop.jpg](shots/c4-10-home-desktop.jpg)), and `gemini-3.1-flash-lite-image` painted bespoke worlds in `2.2–2.9s` that shone right behind *Lantern Manor Clues* ([c4-14-manor-stage-play-desktop.jpg](shots/c4-14-manor-stage-play-desktop.jpg)) and *Gully Cricket Super Sixes* ([c4-16-b2-cricket-phone-play-active.jpg](shots/c4-16-b2-cricket-phone-play-active.jpg)).
2. **Authentic Cultural & Genre Breadth in `ArcadeSDK` (`Gully Cricket`, `Starfruit Catch`, `Manor Detective`):** `"gully cricket super sixes batting against tricky spin bowlers"` routed to `custom` at `100%` confidence in `405 ms`, passed the 4-frame server `node:vm` pre-flight on attempt 1, and delivered a pitch-and-wickets batting game with a Golden Spin Ball 3rd-delivery twist and zero stray maze walls ([c4-16-b2-cricket-phone-play-active.jpg](shots/c4-16-b2-cricket-phone-play-active.jpg)).
3. **End-to-End Kid Control (Multimodal Create, Tracing Stencils, Instant Remix Chips & Sticker Progression):** Kids can tap Today's Sketch Challenge into SketchPad's non-exported `Guide: Ledges` stencil ([c4-05-daily-sketchpad-stencil-phone.jpg](shots/c4-05-daily-sketchpad-stencil-phone.jpg)), toggle `🎨 Custom Hero: On/Off` on Screen 2, remix any grid across engines in `<350 ms` via `POST /api/validate`, and earn local achievement stickers on the celebration overlay ([c4-17-b3-pirate-desktop-winsheet.jpg](shots/c4-17-b3-pirate-desktop-winsheet.jpg)).

---

## Top 8 Issues Ranked by Impact on Winning

*(Checked against `SESSIONS.md` Requests, Critique log [`0254 #1–#8` all `ACCEPT` — none repeated unless regressed], and Backlog [empty]; every root cause verified on `main` `ba23664`.)*

### 1. `public/game.js:1458` (`if (!externalBackdrop && ...)`) freezes `S.backdropAlpha` at `0` in Full-Screen Stage Mode — covering 85% of Chat 9's painted `/api/art` world & 3D diorama with an opaque sky/grass rectangle in `Platformer`, `Drift Racer`, and `Space Blaster`
- **What we saw:** While `custom` games (*Lantern Manor Clues* [c4-14-manor-stage-play-desktop.jpg](shots/c4-14-manor-stage-play-desktop.jpg), *Gully Cricket* [c4-16-b2-cricket-phone-play-active.jpg](shots/c4-16-b2-cricket-phone-play-active.jpg)) let the painted `/api/art` world shine through, **every built-in 60fps mode in Stage** — *Pirate Mast Hop* (`platformer`, [c4-17-b3-pirate-desktop-play-active.jpg](shots/c4-17-b3-pirate-desktop-play-active.jpg)), *Tuk-Tuk Night Drift* (`racer`, [c4-18-b4-racer-desktop-play-active.jpg](shots/c4-18-b4-racer-desktop-play-active.jpg)), and remixed *Lantern Maze Dash* ([c4-15-b1-photo-phone-play-active.jpg](shots/c4-15-b1-photo-phone-play-active.jpg)) — covered the `1054×692` canvas with a **100% opaque slate sky / mowed grass slab**, leaving only a thin outer strip of the painted pirate island / night bazaar visible! Also, Build 1's `/api/art` request had `hasSketchDataUrl: false`.
- **Why it matters:** `SESSIONS.md` line 540 explicitly requires `racer`, `platformer`, and `blaster` to leave their background clear when a backdrop is set so the painted world shows behind the track, ledges, or starfield. All three modes fade their sky/grass by `1 - S.backdropAlpha` (`racer.js:1621–1627`, `platformer.js`, `blaster.js:1030`), **but `public/game.js` line 1458** writes `if (!externalBackdrop && hasDrawableBackdrop && S.backdropAlpha < 1)` — because `externalBackdrop` is `true` whenever `#stageBackdrop.has-3d` is mounted (`game.js:242`), **`S.backdropAlpha` stays stuck at `0` forever in Stage Mode!**
- **Concrete fix:**
  1. **Chat 1 (`public/game.js` line 1458):** Change `if (!externalBackdrop && hasDrawableBackdrop && S.backdropAlpha < 1)` to **`if ((hasDrawableBackdrop || S.backdropExternal) && S.backdropAlpha < 1)`** (keep `drawBackdropImage()` skipped when `externalBackdrop` is true on line 1466 so the 2D image is never double-drawn, while `S.backdropAlpha` smoothly ramps `0 → 1` as soon as `game.setBackdrop(img)` arrives!).
  2. **Chat 7 (`public/app.js` line 2400):** Pass `window.SketchMedia.backdrop(uploadedDataUrl ? { ...level, sketchDataUrl: uploadedDataUrl } : level)` so photo builds style-reference the kid's sketch (`SESSIONS.md` line 385), and in `runAdapt()` (`line 3039`) preserve or await the new backdrop before clearing `#stageBackdropImg` so Coach never leaves the stage backdrop blank (`opacity: 0`).
- **Owner chat:** Chat 1 & Chat 7
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 2. Coach (`runAdapt`, `public/app.js:2998–3040`) drops `res.palette` & `res.sprites`, and `Remix my sketch` (`validateEditorGrid`, `public/app.js:970–992`) drops `data.modeDefaults` — breaking Coach hero/world swaps and leaving remixed races driving a compass `🧭` for 1 lap
- **What we saw:**
  1. **Coach drops `palette` & `sprites` across all builds:** Asking Coach `"turn the world into icy snow and make my hero a penguin"` in Build 3 returned `palette: { bg: "#1B2B38", accent: "#88C0D0" }` and **`sprites: { hero: "🐧" }`** with `hint: "Brrr! Your penguin is ready to hop across the snowy masts..."`, **yet the hero stayed a pirate flag `🏴‍☠️` on warm sandy ledges** ([c4-17-b3-pirate-desktop-after-coach.jpg](shots/c4-17-b3-pirate-desktop-after-coach.jpg))! Likewise, Build 1 (`"volcanic lava... dragon"` → returned `sprites: { hero: "🐉" }, palette: { bg: "#241715", accent: "#CD704F" }`) stayed `#1E222D` gold with a compass `🧭` ([c4-15-b1-photo-phone-after-coach.jpg](shots/c4-15-b1-photo-phone-after-coach.jpg)), and Build 2 (`"night stadium"` → `palette: { bg: "#1A2238" }`) stayed `.stage-light` cream `#EFE7DC` ([c4-16-b2-cricket-phone-after-coach.jpg](shots/c4-16-b2-cricket-phone-after-coach.jpg))!
  2. **Remix chips drop `modeDefaults`:** Remixing Build 1's maze photo into `🏎️ Race track` received `modeDefaults: { physics: { speed: 1.12, drift: 0.92, laps: 2 }, sprites: { hero: "🏎️", coin: "⚡", foe: "🛢️", goal: "🏁" } }` from `POST /api/validate`, yet `app.js` ignored it — so the player raced **`Lap 1/1` driving a compass `🧭`** ([c4-15-b1-photo-phone-play-active.jpg](shots/c4-15-b1-photo-phone-play-active.jpg))!
- **Why it matters:** `DEMO.md` Beat 4 demos natural-language Coach world swaps live, and `02:50` highlights `"Remix my sketch"`. Having Coach announce *"Your penguin / dragon / night stadium is ready!"* with zero visual change breaks judge trust on the spot.
- **Concrete fix:**
  1. In `public/app.js` lines **3006–3029** (`runAdapt`): send `theme: currentLevel.theme, sprites: currentLevel.sprites` in `payload`; apply `if (res.palette) currentLevel.palette = res.palette; else if (res.theme) delete currentLevel.palette;` and `if (res.sprites) currentLevel.sprites = { ...currentLevel.sprites, ...res.sprites };`; and set `$("winAdaptBtn").textContent = "⏳ Coach is adapting…"` while awaiting `/api/adapt`.
  2. In `public/app.js` lines **970–980** (`validateEditorGrid`): when `modeChanged && data.modeDefaults`, merge `currentLevel.physics = { ...currentLevel.physics, ...data.modeDefaults.physics }` and `currentLevel.sprites = { ...currentLevel.sprites, ...data.modeDefaults.sprites }`.
- **Owner chat:** Chat 7
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 3. Stage `Share` (`#shareBtn` & `#winShareBtn`) is STILL 100% invisible on live Cloud Run (`s3.requestFullscreen()`), draws a ghost `"⏸ Paused"` pill (`c4-18`), and pops `#qrModal` open *after* Stage Exit (`c4-16`) — while Stage `#winSheet` (`z-index: 32`) blocks `.play-toolbar` (`29`) and offers `"Make Harder"` on Loss
- **What we saw:**
  1. Clicking `Share` inside Stage on Phone Build 2 ([c4-16-b2-cricket-phone-share-qr.jpg](shots/c4-16-b2-cricket-phone-share-qr.jpg)) and Desktop Build 4 ([c4-18-b4-racer-desktop-share-qr.jpg](shots/c4-18-b4-racer-desktop-share-qr.jpg)) showed **zero QR modal** (`fullscreenEl: "screen3", qrInsideFullscreenEl: false`), drew a white **`⏸ Paused`** pill over the race track ([c4-18-b4-racer-desktop-share-qr.jpg](shots/c4-18-b4-racer-desktop-share-qr.jpg)), left `window.location.hash === ""`, and then **popped `#qrModal` up over Screen 3 only AFTER exiting Stage** ([c4-16-b2-cricket-phone-after-exit.jpg](shots/c4-16-b2-cricket-phone-after-exit.jpg))! `#winShareBtn` (`"📤 Challenge a Friend"`, [c4-17-b3-pirate-desktop-winsheet.jpg](shots/c4-17-b3-pirate-desktop-winsheet.jpg)) delegates to `$("shareBtn").click()`, so it also fails in fullscreen Stage.
  2. In Stage mode, `#screen3.stage-mode .play-toolbar` (`public/style.css:2888`, `z-index: 29`) still sits behind `.win-sheet` (`style.css:3210`, `z-index: 32`), `onLoss` (`public/app.js:2021, 2677`) still labels `#winHarderBtn` `"Make Harder"`, and `exitGameStage()` (`app.js:2618`) + Stage `Escape` (`app.js:2890`) still leave `#winSheet` open on exit.
- **Why it matters:** `DEMO.md` Beat 5 finishes the 2.5-minute pitch by clicking `Share` to display the QR code for judges to scan.
- **Concrete fix:**
  1. In `public/app.js` line **2584**, change `s3.requestFullscreen()` to **`document.documentElement.requestFullscreen()`** (and lines **2587, 2627** `document.fullscreenElement === s3` → `Boolean(document.fullscreenElement)`), and on line **3076** call `game?.pause?.({ silent: true })`.
  2. In `public/style.css` line **2888**, raise `#screen3.stage-mode .play-toolbar` to `z-index: 35`; in `public/app.js` (`lines 1994, 2021, 2677`) set `#winHarderBtn` to `"Make Easier"` (`runAdapt("easier")`) on Loss vs `"Make Harder"` on Win; and close `#winSheet` inside `openCoachDrawer()` (`2537`), `exitGameStage()` (`2618`), and Stage `Escape` (`2890`).
- **Owner chat:** Chat 7
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 4. Screen 2 (`Gemini's View`) now pushes `▶ Play Game` off-screen below `800px` on `1280×800` Desktop (`bottom: 855–886px`), while on `390×844` Phone `.toast` covers `Play Game` and `.editor-footer` clips `#customModeBanner`
- **What we saw:**
  1. **New `1280×800` Desktop regression:** Adding `#remixChips` pushed `#playNowBtn` (`[data-testid="play-level"]`) **completely below the `800px` fold** on both desktop grid builds — `y: 837..886px` on Build 3 ([c4-17-b3-pirate-desktop-review.jpg](shots/c4-17-b3-pirate-desktop-review.jpg)) and `y: 806..855px` on Build 4 ([c4-18-b4-racer-desktop-review.jpg](shots/c4-18-b4-racer-desktop-review.jpg))! Neither desktop review screen shows a `Play Game` button without scrolling.
  2. **`390×844` Phone collisions:** Tapping any Remix chip or `Custom Hero: Off` pops `.toast` (`bottom: 20px, z-index: 70`) **directly over the fixed `Reset Grid` + `▶ Play Game` bar** ([c4-15-b1-photo-phone-hero-off.jpg](shots/c4-15-b1-photo-phone-hero-off.jpg), [c4-15-b1-photo-phone-remix-racer.jpg](shots/c4-15-b1-photo-phone-remix-racer.jpg)), and on Custom games ([c4-07-fruit-screen2-phone.jpg](shots/c4-07-fruit-screen2-phone.jpg), [c4-16-b2-cricket-phone-review.jpg](shots/c4-16-b2-cricket-phone-review.jpg)) `.editor-footer` slices right across `#customModeBanner`'s bottom text.
- **Why it matters:** `1280×800` is the exact laptop/projector viewport in `DEMO.md` and `smoke.mjs`, and `390×844` is the judge phone viewport. `Play Game` must be visible and unobstructed immediately on Screen 2.
- **Concrete fix:**
  1. **Desktop (`>= 900px`, `public/style.css`):** Make `#screen2 .editor-footer` `position: sticky; bottom: 12px; z-index: 20;` (with frosted pill backing) and cap `#screen2 #stampBoard` width/cell height slightly so the entire grid + `Play Game` fit cleanly inside `1280×800` with zero scroll.
  2. **Phone (`<= 899px`, `public/style.css` lines 2422 & 2458):** Add `#screen2.active ~ #toast, body:has(#screen2.active) .toast { bottom: 78px; }` so toasts float *above* `.editor-footer`, and add `padding-bottom: 76px;` to `#screen2 .editor-card` so `#customModeBanner` never clips behind `.editor-footer`.
- **Owner chat:** Chat 7
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 5. Home `View All` renders 3 identical pink Flappy-pipe cards for `Fruit Catcher`, `Clue Detective` & `Temple Runner` (grouped under `Maze`!), leaves `Time Dash` blank white on phones (`c4-04`), and ignores Chat 9's 5 deployed mascot pose PNGs
- **What we saw:**
  1. Expanding `View All →` ([c4-11-templates-all11-desktop.jpg](shots/c4-11-templates-all11-desktop.jpg), [c4-04-templates-all11-phone.jpg](shots/c4-04-templates-all11-phone.jpg)) displays **`Fruit Catcher`**, **`Clue Detective`**, and **`Temple Runner`** with **three identical pink-and-orange Flappy pipes SVGs** (`hasImg: false`), generic `"Custom Arcade"` subtitles, and `data-category="maze"` (`public/app.js:1415` fallback `{ cat: "maze" }` — so clicking the `Maze` filter lists them as Mazes!).
  2. On Phone `View All` ([c4-04-templates-all11-phone.jpg](shots/c4-04-templates-all11-phone.jpg)), **`Time Dash`** (`sample-dino-dash.jpg`) renders as a **blank white box** because `loading="lazy"` (`app.js:1428`) delays decoding on hidden `.sample-extra` cards.
  3. Every mascot badge on Home, Create, Stage Start ([c4-13-manor-stage-start-3d-desktop.jpg](shots/c4-13-manor-stage-start-3d-desktop.jpg)), Coach, and Win/Lose ([c4-17-b3-pirate-desktop-winsheet.jpg](shots/c4-17-b3-pirate-desktop-winsheet.jpg)) still renders `/img/mascot-laptop.png` because `media.js` exposes `SketchMedia.mascots` while `app.js` checks `SketchMedia.mascotPoses` (`null`), even though all 5 `/img/mascot-{waving,pencil,thinking,cheering,sad}.png` files are live on Cloud Run!
- **Why it matters:** Directly undercuts the user's `02:50` variety & mascot-poses request despite Chat 6 and Chat 9 having already shipped the backend samples and PNG assets on `main`.
- **Concrete fix:**
  1. **Chat 7 (`public/app.js` lines 79–88, 1204–1235, 1415, 1428):** Add `fruit-catcher`, `manor-detective`, and `sunstone-runner` to `TEMPLATE_STYLE` with `cat: "arcade"`, distinct subtitles, and real gameplay thumbnails (or genre-specific SVG art in `buildSampleMiniSvg` keyed by `theme`/`sprites` instead of pink Flappy pipes), and use `loading="eager"` on `.sample-thumb img` (all JPGs are small `17–77 KB`) so `Time Dash` never appears blank white.
  2. **Chat 7 (`public/app.js` `resolveMascotPoseUrl`) & Chat 9 (`public/media.js`):** Read `window.SketchMedia?.mascots?.[pose] || window.SketchMedia?.mascotPoses?.[pose] || "/img/mascot-" + pose + ".png"` for `{ waving, pencil, thinking, cheering, sad }`, and alias `mascotPoses: mascots` in `public/media.js`.
- **Owner chat:** Chat 7 & Chat 9
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 6. `canRunInParallel` (`lib/gemini.js:1359`) still bypasses `< 0.75` `gemini-4-neon` escalation on typed `auto` prompts, and `sprites.hero` allows static flag emojis (`"🏴‍☠️"`) + 6-second platformer grids
- **What we saw:**
  1. In `lib/gemini.js` line **1359**, `const canRunInParallel = Boolean(explicitMode || (!imageBuffer && keywordMode));` still launches `gemini-4-hydrogen` *before* `gemini-decision-1` returns on ~90% of typed `auto` prompts, bypassing lines **1485–1489** (`decision.confidence < 0.75` Neon escalation) whenever Decision 1 reports `< 75%` confidence.
  2. In Build 3 (*Pirate Mast Hop*), Gemini set **`sprites.hero: "🏴‍☠️"`** — turning Captain Pip into a **hopping black flag banner** ([c4-17-b3-pirate-desktop-play-active.jpg](shots/c4-17-b3-pirate-desktop-play-active.jpg)) — and its 3 wide staircase ledges cleared from `P` to `F` in just **`6 seconds`** ([c4-17-b3-pirate-desktop-winsheet.jpg](shots/c4-17-b3-pirate-desktop-winsheet.jpg)).
- **Why it matters:** `SESSIONS.md` Judging Rubric #2 (`line 18`) and Chat 6 Item 1 (`line 286`) require low-confidence cases (`< 0.75`) to escalate to `gemini-4-neon`, and kids expect their hero to be a character/creature/vehicle rather than a flag.
- **Concrete fix:**
  1. In `lib/gemini.js` line **1359**, change `canRunInParallel` to **`Boolean(explicitMode)`** so all `preferredMode === "auto"` builds await `routeSketchWithDecision` (`~280–700 ms`) and honor `< 0.75` `gemini-4-neon` escalation + `decision.bestEngine`.
  2. In `lib/gemini.js` (`SPRITES_SCHEMA.hero` & `genreGuidance.platformer` line **1281**) and `server.js` (`sanitizeSpriteEmoji`): require `sprites.hero` to be a character, creature, or vehicle (remap flag glyphs `🏴‍☠️|🚩|🏁|🏳️` on `hero` to `"🦜"` / default hero), and guide platformer builds toward `14–18` cols with `4+` distinct platform hops so runs last `15–25s`.
- **Owner chat:** Chat 6
- **Effort:** S
- **Build-time impact:** `+0.3s` on typed `auto` builds (`0 ms` on photos & explicit mode picks)
- **Suggestion:** **DO NOW**

---

### 7. Custom Arcade `sdk.hud({ timeLeftSec })` (`public/arcade.js:1623`) freezes `#hudTime` at `"1:00"` for the entire match when `setup()` sets `timeLeftSec` once, and `ARCADE_SDK_SPEC` still lacks a no-sketch `sketchEntities().walls` guard
- **What we saw:**
  1. In Build 2 (*Gully Cricket Super Sixes*), Gemini followed `lib/arcade-prompt.js` (`sdk.hud({ score: 0, total: 30, deaths: 0, timeLeftSec: 60 })` in `setup(sdk)`), then called `sdk.hud({ score, total, deaths })` on runs/wickets without `timeLeftSec`. Because `public/arcade.js` line **1623** stores `lastHudTimeLeft = 60` during `setup()` and **never clears or ticks it down**, `#hudTime` stayed frozen at **`1:00`** across all 20 seconds of active play ([c4-16-b2-cricket-phone-play-active.jpg](shots/c4-16-b2-cricket-phone-play-active.jpg))!
  2. `lib/arcade-prompt.js` line **8** still promotes `sdk.sketchEntities()` (`walls:[{x,y,w,h}]`) without warning Gemini never to draw `sketchEntities().walls` when no sketch image was uploaded.
- **Why it matters:** A top-left `⏱️ 1:00` HUD pill that never moves during gameplay looks like a frozen timer to judges, especially now that `lib/arcade-prompt.js` explicitly instructs Gemini to call `sdk.hud(...)` inside `setup(sdk)`.
- **Concrete fix:**
  1. In `public/arcade.js` lines **1620–1636** (`sdk.hud`) and `loop`'s 1s HUD sync: distinguish `timeLeftSec` set during `setup`/`inSmokeTest` (`initialTimeLeftSec`) from live `tick` updates — if `tick` never passes `h.timeLeftSec`, compute `Math.max(0, initialTimeLeftSec - elapsed)` each second (or reset `lastHudTimeLeft = null` when a non-smoke `sdk.hud(h)` call omits `timeLeftSec` so elapsed `0:01, 0:02…` ticks cleanly!).
  2. In `lib/arcade-prompt.js` line **8**, add: `ONLY use sdk.sketchEntities().walls when a sketch photo was uploaded; for text/voice ideas alone, NEVER draw sketchEntities().walls or a tile border box.`
- **Owner chat:** Chat 5
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 8. Live Gemini-generated `Drift Racer` circuits (*Tuk-Tuk Night Drift*, `c4-18`) aim boost pads head-on against each other (`>>>` vs `<<<`) on the same straightaway and crab-walk left-facing vehicle emojis (`🛺`, `🏎️`) sideways
- **What we saw:** On our live typed `racer` build (`"auto rickshaw night drift race through bazaar turns with turbo boost pads"`, [c4-18-b4-racer-desktop-play-active.jpg](shots/c4-18-b4-racer-desktop-play-active.jpg), [c4-18-b4-racer-desktop-play-after20s.jpg](shots/c4-18-b4-racer-desktop-play-after20s.jpg)):
  1. Both the top straightaway (`rows 1–2`) and bottom straightaway (`row 8`) rendered **left boost pads pointing RIGHT (`>>>`) and right boost pads pointing LEFT (`<<<`) directly at each other!** Because `public/modes/racer.js` lines **848–865** orient `padDirs` toward decreasing `flowDist` (`distCp` to bottom-center `CP`), both sides of a symmetrical loop point inward toward `CP` instead of following one continuous clockwise/counter-clockwise racing direction — blasting clockwise racers **backwards** on the right half (`0/6` pads collected, `2` crashes in 20s)!
  2. At `(1, 4)` ([c4-18-b4-racer-desktop-play-active.jpg](shots/c4-18-b4-racer-desktop-play-active.jpg)), the headlights beam points **DOWN** (`+90°`), while the left-facing Unicode rickshaw `🛺` is rotated `+90°` so its wheels/roof point **sideways**, crab-walking down the road!
- **Why it matters:** Drift Racer is the #1 featured game on Home and a natural Indian/global racing showcase (`auto rickshaw`, `F1`, `go-kart`). Consistent loop boost flow and forward-facing vehicle sprites make generated circuits immediately intuitive.
- **Concrete fix:**
  1. **Consistent circuit tangent for `padDirs` (`public/modes/racer.js` lines 843–866):** On `lapsTotal >= 2` loops, compute the launch tangent's clockwise/counter-clockwise sign around the track center `((startX - cx) * Math.sin(initAngle) - (startY - cy) * Math.cos(initAngle))` and add `+16` score to the `CARDINAL_DIRS` step matching that tangent around `(cx, cy)`, so every boost pad around the loop flows in one continuous racing direction!
  2. **Vehicle emoji nose alignment (`public/modes/racer.js` car `drawHero` call):** Standard side-profile vehicle emojis (`🏎️`, `🚗`, `🚙`, `🚕`, `🛺`, `🛵`, `🚌`, `🚓`) natively face **LEFT (`π` rad)**, whereas `angle = 0` in `racer.js` is **RIGHT (`0` rad)**; when `!S.heroImage` and `S.sprites.hero` matches a side-profile vehicle emoji, rotate by `car.angle + Math.PI` (flipping `ctx.scale(1, -1)` when `Math.cos(car.angle) > 0` so the roof stays upright!) so the vehicle nose aligns with the headlights!
- **Owner chat:** Chat 2
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**
