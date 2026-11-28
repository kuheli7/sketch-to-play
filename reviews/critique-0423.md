# Critique 3 — 04:23 IST (28-11-2026)

- **Target tested:** Live Cloud Run deployment (`https://sketch-to-play-232627067329.asia-south1.run.app`, serving `sketch-to-play-00006-nph` / `good-0331` during live browser runs; **every root cause and line number below is verified against latest Round 4 `main` `d795bd6`** so already-merged fixes are never repeated and every ranked issue is genuinely still live on `main`!)
- **Viewports tested:** Phone `390×844` (mobile + real touch D-pad/Action taps) and Desktop `1280×800` (1 headless browser, strictly 1 page open at a time, closed in `finally` after every game)
- **Zero-build UI, Touch & Stage checks (`0` Gemini builds):** Home (`hero.mp4` / templates / mascot), Create, SketchPad stroke & tool check, `/print.html` printable worksheet ([c3-05-print-sheet-phone.jpg](shots/c3-05-print-sheet-phone.jpg)), *Sky Jumper* (`platformer` sample, 20s touch + keyboard Stage play, [c3-08-platformer-stage-play-phone.jpg](shots/c3-08-platformer-stage-play-phone.jpg)), *Flappy Candy Dragon* on-screen touch Action-button forwarding ([c3-09-flappy-touch-phone.jpg](shots/c3-09-flappy-touch-phone.jpg)), and *Turbo Paper Speedway* (`racer` sample, 20s desktop Stage play, [c3-11-racer-20s-desktop.jpg](shots/c3-11-racer-20s-desktop.jpg))
- **Live Gemini builds run (`4 / 4` max):**
  1. **Photo upload (`390×844`):** `samples/1-grid-maze.png` *(first live test of sample #1)* → *Lantern Maze Quest* (`quest`, `gemini-4-hydrogen`, `96%` Decision 1 confidence, `11.8s` API / `13.4s` wall) + Screen 2 Tap-to-Fix (`P`/`F` protection + coin stamp + instant `Drift Racer` remix via `POST /api/validate`) + 20s touch/keyboard play + Stage Coach `"turn the walls into crystal ice and add 3 extra coins"` (`7.4s` API) + Exit
  2. **Typed non-maze idea #1 (`390×844`):** `"street soccer penalty shootout against a diving robot goalie"` → *Street Soccer Robot Shootout* (`custom` *Penalty Shootout*, `gemini-4-hydrogen`, `100%` confidence in `277 ms`, `14.6s` API / `15.5s` wall, `2,572` chars JS) + 20s mobile touch/aim play (cleared in `7s`!) + Win-sheet Coach/Share/Exit test
  3. **Typed non-maze idea #2 (`1280×800`):** `"mini GTA city chase delivering hot pizzas while dodging traffic cones"` *(the exact `02:20` kid-safe famous-game prompt)* → *Pizza Scooter Dash* (`custom` *City Pizza Chase*, `gemini-4-hydrogen`, `99%` confidence in `526 ms`, `11.2s` API / `12.2s` wall, `4,064` chars JS) + live `🔊 Listen` TTS (`4.3s` `audio/wav`) + 20s play + Loss-sheet Coach/Exit test
  4. **Typed non-maze idea #3 (`1280×800`):** `"water balloon blaster defending a treehouse from cheeky robot squirrels"` → *Treehouse Splash Blaster* (`blaster`, `gemini-4-hydrogen` despite `59%` Decision 1 confidence, `8.8s` API / `10.0s` wall) + 20s play + Stage Coach `"give me rapid fire water balloons and extra splash shields"` (`6.6s` API) + Stage Share QR check

### Context: Round 4 (`d795bd6`) Progress on `main` vs Live Cloud Run
Between `04:30` and `04:50`, Round 4 merges on `main` (`d795bd6`) resolved several Critique 1/2 UI items (**awaiting Chat 8's Round 4 `gcloud run deploy`**, tracked in Issue #8): `<script src="/media.js">` + `<script src="/scene3d.js">`, direct `/media/hero.mp4` wiring, real gameplay sample screenshots (`public/img/sample-*.jpg`), multimodal Step 1 → Step 2 Create ordering, Custom Arcade Screen 2 `"Sandbox verified"` + `#remixChips`, fixed mobile `Play Game` footer, clickable `#heroCutoutBadge`, Daily Challenge, Sticker Album, and Parent Trust pill. **Every issue ranked #1–#7 below was observed live AND verified to STILL be broken in `main` (`d795bd6`).**

---

## Scorecard (out of 10)

| Judging Dimension | Score | Verdict |
|---|---:|---|
| **First 30 seconds / wow** | **7.5 / 10** | *(+0.5)* Instant Stage Start screens with creative twists + `4.3s` Gemini TTS narration ([c3-15-b4-blaster-desktop-stage-start.jpg](shots/c3-15-b4-blaster-desktop-stage-start.jpg)), crisp `/print.html` worksheet ([c3-05-print-sheet-phone.jpg](shots/c3-05-print-sheet-phone.jpg)), and instant `POST /api/validate` mode-remixing shine — **but** live Cloud Run still serves Round 3 (`hero.mp4` & real thumbnails pending Round 4 deploy), and all 3 sample sketches (`1-grid-maze.png` included) **still** crop the plain letter `P` as your hero sprite ([c3-12-b1-photo-phone-play-active.jpg](shots/c3-12-b1-photo-phone-play-active.jpg)). |
| **Works reliably** | **7.5 / 10** | *(0.0)* Zero console errors, zero page errors, and zero HTTP `>=400` across 53 screenshots, 4 live builds, touch D-pad forwarding ([c3-09-flappy-touch-phone.jpg](shots/c3-09-flappy-touch-phone.jpg)), and Screen 2 `P`/`F` protection. Held back by **3 live Stage blockers still unfixed on `main` `d795bd6`:** `s3.requestFullscreen()` hides `#qrModal` behind a ghost `"⏸ Paused"` pill ([c3-15-b4-blaster-desktop-share-qr.jpg](shots/c3-15-b4-blaster-desktop-share-qr.jpg)), Stage `#winSheet` (`z-index: 32`) blocks the `Coach` & `Share` buttons (`65s` timeout in Builds 2 & 3!) and stays stuck open after Stage Exit ([c3-13-b2-soccer-phone-after-exit.jpg](shots/c3-13-b2-soccer-phone-after-exit.jpg)), and `runAdapt()` silently drops `res.palette` & `res.sprites`. |
| **Use of Gemini 4** | **8.5 / 10** | *(0.0)* `gemini-decision-1` (`277–723 ms`), wholesome `"mini GTA"` → *Pizza Scooter Dash* synthesis, 4-frame VM custom pre-flight (`58cc6a4`), and Gemini TTS impress — **but** `canRunInParallel` (`lib/gemini.js:1359`) bypasses Neon escalation on text-only `auto` builds, printing **`🎯 Space Blaster · 59% confidence · ⚡ gemini-4-hydrogen`** right on Screen 2 ([c3-15-b4-blaster-desktop-review.jpg](shots/c3-15-b4-blaster-desktop-review.jpg)) in direct violation of the `< 0.75` Neon escalation rule! |
| **Design and polish** | **7.5 / 10** | *(0.0)* Mowed-grass Drift Racer ([c3-11-racer-20s-desktop.jpg](shots/c3-11-racer-20s-desktop.jpg)), sunlit Cloud Hop Platformer ([c3-08-platformer-stage-play-phone.jpg](shots/c3-08-platformer-stage-play-phone.jpg)), and *Street Soccer Robot Shootout* ([c3-13-b2-soccer-phone-play-active.jpg](shots/c3-13-b2-soccer-phone-play-active.jpg)) look cohesive and tactile. Hurt by *Pizza Scooter Dash* drawing **56 grey maze blocks** with no sketch uploaded ([c3-14-b3-pizza-desktop-play-active.jpg](shots/c3-14-b3-pizza-desktop-play-active.jpg)), *Treehouse Splash Blaster* rendering deep outer space + Saturn + moon craters for a backyard squirrel water fight ([c3-15-b4-blaster-desktop-play-active.jpg](shots/c3-15-b4-blaster-desktop-play-active.jpg)), and `.toast` covering `Play Game` on mobile Screen 2 ([c3-12-b1-photo-phone-review-racer-remix.jpg](shots/c3-12-b1-photo-phone-review-racer-remix.jpg)). |
| **Fun** | **7.5 / 10** | *(0.0)* *Street Soccer Robot Shootout* (aiming past a diving robot goalie to smash corner soda cans on mobile touch, [c3-13-b2-soccer-phone-play-active.jpg](shots/c3-13-b2-soccer-phone-play-active.jpg)), *Sky Jumper*, and *Turbo Paper Speedway* are genuinely fun! Dragged down by Blaster's tight `±16°` cardinal aim-assist leaving `5/6` squirrels unhit across 18s of keyboard fire, *Pizza Scooter Dash* ending in 15s inside cramped 1-tile grey walls, and the Loss card offering **`Make Harder`** after losing ([c3-14-b3-pizza-desktop-winsheet.jpg](shots/c3-14-b3-pizza-desktop-winsheet.jpg)). |
| **Fit to the Gaming theme** | **8.5 / 10** | Paper sketch or kid idea → verified multi-genre or bespoke 60fps game + mobile touch forwarding + AI Coach + QR sharing is a top-tier fit. Deploying Round 4 (`d795bd6`) and fixing the 7 remaining `main` bugs below puts a top-10 finish squarely within reach. |

---

## 3 Biggest Strengths

1. **Instant Mobile-Playable Custom Genres (Sports Shootout & Kid-Safe `"mini GTA"` Adaptation):** Typing `"street soccer penalty shootout against a diving robot goalie"` routed to `custom` (`100%` confidence in `277 ms`) and generated a clean, non-maze alley goal shootout with aim line, diving robot keeper, and corner soda-can targets in `14.6s` that cleared smoothly on `390×844` touch ([c3-13-b2-soccer-phone-play-active.jpg](shots/c3-13-b2-soccer-phone-play-active.jpg)), while on-screen touch Action taps also drove *Flappy Candy Dragon* (`0/8` → `2/8` gates, [c3-09-flappy-touch-phone.jpg](shots/c3-09-flappy-touch-phone.jpg)).
2. **Real Human-in-the-Loop Screen 2 Verification & Protection:** On `samples/1-grid-maze.png`, stamping `#` over `P` was blocked cleanly, stamping a coin worked immediately, and switching to `Drift Racer` ran `POST /api/validate` in `<350 ms`, opening 1 wall with a clear explanation (*"Widened finish line approach so your racer can cross cleanly"*, [c3-12-b1-photo-phone-review-racer-remix.jpg](shots/c3-12-b1-photo-phone-review-racer-remix.jpg)).
3. **Distinct 2.5D Built-In Engines on Both Phone and Projector:** *Cloud Hop Ledges* (`374×246` framed between top HUD pills and bottom touch D-pad/Jump on `390×844`, [c3-08-platformer-stage-play-phone.jpg](shots/c3-08-platformer-stage-play-phone.jpg)) and *Turbo Paper Speedway* (`1054×692` kerbed circuit with `CP` checkpoint ring, boost arrows, and drift dust on `1280×800`, [c3-11-racer-20s-desktop.jpg](shots/c3-11-racer-20s-desktop.jpg)) run at 60fps with zero console errors.

---

## Top 8 Issues Ranked by Impact on Winning

*(Checked against `SESSIONS.md` Requests, Critique log [empty], and Backlog [empty]; **every single issue below is verified against `main` `d795bd6`** with current line numbers.)*

### 1. Clicking `Share` (`#shareBtn`) — or the new `📤 Challenge a Friend` (`#winShareBtn`) — inside Full-Screen Stage is STILL 100% invisible on `main` (`s3.requestFullscreen()`) and leaves a ghost `"⏸ Paused"` pill on screen
- **What we saw:** In Build 4 (*Treehouse Splash Blaster*), clicking top-right `Share` inside the Full-Screen Stage (`fullscreenEl: "screen3"`, `qrInsideFullscreenEl: false`) populated `#qrModal` (`hasQrSvg: true`), **yet zero QR modal appeared on screen** — instead, the darkened canvas displayed a floating white **`⏸ Paused`** pill in the middle of the arena ([c3-15-b4-blaster-desktop-share-qr.jpg](shots/c3-15-b4-blaster-desktop-share-qr.jpg)), and `#qrModal` only became visible *after* exiting Stage!
- **Why it matters:** `DEMO.md` Beat 5 (`SESSIONS.md` line 201) concludes the live judge pitch with *"Click Share on the Play toolbar to open the QR Code modal"*. Even in Round 4 `main` (`d795bd6`), `enterGameStage()` (`public/app.js` line **2584**) STILL calls `s3.requestFullscreen()` on `<section id="screen3">` while `#qrModal` (`public/index.html` line **682**), `#trustModal` (line **695**), `#stickersModal` (line **713**), and `#toast` (line **729**) sit outside `#screen3` on `<body>` — meaning **both `#shareBtn` AND Chat 7's brand-new `#winShareBtn` (`"📤 Challenge a Friend"`, `app.js` line 2678) show nothing at all in fullscreen Stage!** Plus `app.js` line **3076** calls `game?.pause?.()` without `{ silent: true }`.
- **Concrete fix:**
  1. In `public/app.js` line **2584**, change `s3.requestFullscreen()` to `document.documentElement.requestFullscreen()` (and change `document.fullscreenElement === s3` on lines **2587** & **2627** to `Boolean(document.fullscreenElement)`). Because `body.is-stage-mode` already hides `.topbar` and `.bg-clouds` while `#screen3.stage-mode` is `position: fixed; inset: 0`, `#qrModal` (`z-index: 60`) and `#toast` (`z-index: 70`) will immediately render inside fullscreen!
  2. In `public/app.js` line **3076**, change `game?.pause?.()` to `game?.pause?.({ silent: true })` so opening Share never draws `"⏸ Paused"` behind `#qrModal`.
- **Owner chat:** Chat 7
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 2. `canRunInParallel` (`lib/gemini.js:1359`) starts `gemini-4-hydrogen` BEFORE `gemini-decision-1` returns on text-only `auto` builds, printing `59% confidence · gemini-4-hydrogen` on Screen 2 without escalating to `gemini-4-neon`
- **What we saw:** Typing `"water balloon blaster defending a treehouse from cheeky robot squirrels"` (`preferredMode: "auto"`) returned `decision: { bestEngine: "blaster", confidence: 0.59, escalated: false, modelUsed: "gemini-4-hydrogen" }` in `299 ms`. Screen 2 displayed **`🎯 Space Blaster · 59% confidence`** right alongside **`⚡ gemini-4-hydrogen · 8.8s`** with **no Neon escalation** ([c3-15-b4-blaster-desktop-review.jpg](shots/c3-15-b4-blaster-desktop-review.jpg)).
- **Why it matters:** `SESSIONS.md` Judging Rubric #2 (line 18) and Chat 6 Item 1 (line 286) explicitly require escalating to **`gemini-4-neon`** whenever `decision.confidence < 0.75`. In `lib/gemini.js` line **1359** (`const canRunInParallel = Boolean(explicitMode || (!imageBuffer && keywordMode));`), ~90% of typed `auto` prompts match `inferKeywordMode`, jump into the `canRunInParallel` branch (lines **1392–1450**), hard-code `CONFIG.PRIMARY_MODEL` (`gemini-4-hydrogen`), and **completely bypass lines 1485–1489 (`decision.confidence < 0.75` Neon escalation)** AND ignore `decision.bestEngine` if Decision 1 picked a different mode!
- **Concrete fix:**
  1. In `lib/gemini.js` line **1359**, change `canRunInParallel` to **`Boolean(explicitMode)`** (matching `SESSIONS.md` line 291: *"Skip that wait when a mode is chosen"*, and when `explicitMode` is set, report `bestEngine: explicitMode` so the Decision card never contradicts the mode).
  2. For `preferredMode === "auto"` (both photo and text), await `routeSketchWithDecision` (`~280–500 ms`!), then run the existing `escalateToNeon` check (`decision.complexityScore >= 1.5 || decision.confidence < 0.75`, lines **1485–1489**) so Screen 2 never shows `< 75%` confidence without `⚡ Escalated to Gemini 4 Neon`.
- **Owner chat:** Chat 6
- **Effort:** S
- **Build-time impact:** `+0.3s` on typed `auto` builds (`0 ms` on photos and explicit mode picks)
- **Suggestion:** **DO NOW**

---

### 3. `runAdapt()` (`public/app.js:2998–3040`) drops `res.palette` and `res.sprites` (and omits `theme`/`sprites` from the request), so Coach promises *"I turned the maze into crystal ice!"* while the game stays warm tan/gold
- **What we saw:** In Build 1 (*Lantern Maze Quest*), asking Coach `"turn the walls into crystal ice and add 3 extra coins"` returned `HTTP 200` from `/api/adapt` in `7.4s` with `theme: "ocean"`, `palette: { bg: "#E7F0F4", surface: "#D6E4EC", accent: "#4A90A4", ink: "#223948" }`, and `hint: "I turned the maze into crystal ice, added 3 extra coins..."` — **yet both the Stage backdrop AND all 48 maze blocks stayed warm tan/gold (`#C99840`)** ([c3-12-b1-photo-phone-after-coach.jpg](shots/c3-12-b1-photo-phone-after-coach.jpg))!
- **Why it matters:** `DEMO.md` Beat 4 (`SESSIONS.md` line 200) explicitly demos natural-language Coach world swaps (*"Switch to a lava world..."*), and Chat 6 added Coach `palette` + emoji `sprites` swapping in `server.js` lines **653–655**. In `public/app.js` lines **2998–3039**, `runAdapt()` never sends `theme` or `sprites` in `payload` and **never assigns `res.palette` or `res.sprites` onto `currentLevel`** — so `currentLevel.palette` retains the pre-Coach `#C99840` gold object, overriding `res.theme` in both `resolveStagePalette()` (`app.js:2268`) and `maze.js`/`blaster.js`!
- **Concrete fix:**
  1. In `public/app.js` lines **3006–3012**, add `theme: currentLevel.theme, sprites: currentLevel.sprites` to `payload`.
  2. In `public/app.js` lines **3020–3029**, add:
     ```js
     if (res.palette) currentLevel.palette = res.palette;
     else if (res.theme) delete currentLevel.palette;
     if (res.sprites) currentLevel.sprites = { ...currentLevel.sprites, ...res.sprites };
     ```
  3. While `runAdapt` is awaiting `/api/adapt`, set `$("winAdaptBtn").textContent = "⏳ Coach is adapting…"` (restoring `"✨ Coach: Adapt My Game"` in `finally`) so `#winAdaptBtn` gives instant visual feedback during the `7–13s` wait.
- **Owner chat:** Chat 7
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 4. Stage `#winSheet` (`z-index: 32`) STILL blocks `Coach` & `Share` (`z-index: 29`), offers `"Make Harder"` on a Defeat screen (`"Too many cone crashes!"`), and stays stuck open over Screen 3 after Stage Exit
- **What we saw:**
  1. In Build 3 (*Pizza Scooter Dash*), losing after 3 cone crashes displayed **`"Too many cone crashes!"`** with **`Make Harder`** right next to `Play Again` instead of `Make Easier` ([c3-14-b3-pizza-desktop-winsheet.jpg](shots/c3-14-b3-pizza-desktop-winsheet.jpg)).
  2. In Builds 2 & 3 ([c3-13-b2-soccer-phone-winsheet.jpg](shots/c3-13-b2-soccer-phone-winsheet.jpg)), `#winSheet` (`z-index: 32`) blocked `#stageCoachToggleBtn` (`z-index: 29`), causing free-text Coach attempts after Win/Loss to time out (`65.9s`, `0` `/api/adapt` calls).
  3. Clicking `#stageExitBtn` (`✕`) or pressing `Escape` exited Stage mode **while leaving `#winSheet` stuck open over normal Screen 3** ([c3-13-b2-soccer-phone-after-exit.jpg](shots/c3-13-b2-soccer-phone-after-exit.jpg), [c3-14-b3-pizza-desktop-after-exit.jpg](shots/c3-14-b3-pizza-desktop-after-exit.jpg)).
- **Why it matters:** On `main` (`d795bd6`), Chat 7 Run 7 fixed non-stage `.win-sheet` bottom inset and added `#winCloseBtn`, **but** `#screen3.stage-mode .play-toolbar` (`public/style.css` line **2888**) is still `z-index: 29` below `.win-sheet` (`z-index: 32`, line **3210**), `onLoss` (`public/app.js` lines **2015–2033, 2677**) still labels `#winHarderBtn` `"Make Harder"` and triggers `runAdapt("harder")`, and `exitGameStage()` (line **2611**) + Stage `Escape` (line **2890**) never close `#winSheet`!
- **Concrete fix:**
  1. In `public/app.js` (`onWin` line **1994**, `onLoss` line **2021**, `#winHarderBtn` line **2677**): set `$("winHarderBtn").textContent` to `"Make Harder"` on Win and **`"Make Easier"`** on Loss, calling `runAdapt(lastCompletedStats?.won === false ? "easier" : "harder")`.
  2. In `public/style.css` line **2888**, raise `#screen3.stage-mode .play-toolbar` to `z-index: 35` (above `.win-sheet` `z-index: 32`), and when `openCoachDrawer()` runs (line **2537**), dismiss `#winSheet` (`$("winSheet")?.classList.remove("show", "is-win")`) or add a `"💬 Ask Coach…"` button in `.win-actions`.
  3. In `public/app.js` line **2618** (`exitGameStage`) add `$("winSheet")?.classList.remove("show", "is-win");`, and on line **2890** remove `!inStageMode &&` so pressing `Escape` dismisses `#winSheet` before exiting Stage.
- **Owner chat:** Chat 7
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 5. `heroBox` in `lib/gemini.js` (`lines 371, 377, 1303–1304`) STILL tells Gemini to box `(or P)` / `(or a P marker)`, turning the player character into a cropped letter `"P"` across all 3 sample sketches
- **What we saw:** Uploading `samples/1-grid-maze.png` returned `heroBox: [250, 166, 320, 200]` around the green letter `P` ([c3-12-b1-photo-phone-review.jpg](shots/c3-12-b1-photo-phone-review.jpg)), turning the player sprite in Stage Play into a floating cropped letter **`P`** ([c3-12-b1-photo-phone-play-active.jpg](shots/c3-12-b1-photo-phone-play-active.jpg)). Every single file in `samples/` (`1-grid-maze.png`, `2-kid-rough-doodle.png`, `3-simple-box-sketch.png`) now produces a literal letter-`P` hero by default!
- **Why it matters:** While Chat 7 Run 7 added a manual `#heroCutoutBadge` On/Off toggle (`useCustomHeroCutout` defaults to `true`), `lib/gemini.js` lines **371, 377, 1303, and 1304** on `main` STILL instruct Gemini: *"around the player's drawn hero/character/car/ship (or P)"* and *"(or a P marker)"*. Both `/print.html` ([c3-05-print-sheet-phone.jpg](shots/c3-05-print-sheet-phone.jpg)) and SketchPad ([c3-04-sketchpad-phone.jpg](shots/c3-04-sketchpad-phone.jpg)) tell players to write `P` for Start — boxing plain `'P'` makes the default hero look broken on live camera uploads.
- **Concrete fix:**
  In `lib/gemini.js` lines **371, 377, 1303–1304**, remove `(or P)`, `(or F)`, `(or a P marker)`, and `(or an F marker)`, and state explicitly: *"Return `heroBox` ONLY when the player drew an actual character, creature, face, car, or spaceship doodle — NEVER box plain letters `'P'`/`'F'`, dots, `'X'` marks, or arrows; return `[]`."*
- **Owner chat:** Chat 6
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 6. No-sketch Custom Arcade games (*`"mini GTA city chase delivering hot pizzas..."`*) STILL render 56 grey maze blocks because `ARCADE_SDK_SPEC` advertises `sdk.sketchEntities().walls` unconditionally
- **What we saw:** Typing `"mini GTA city chase delivering hot pizzas while dodging traffic cones"` (`SESSIONS.md` line 532's exact example!) produced a wholesome *Pizza Scooter Dash* (`🛵`, `🍕`, `🚧`) — **but `customGame.code` opened with `const ent = sdk.sketchEntities(); ... walls: ent.walls`** and drew **56 giant rounded grey maze blocks** (38 border blocks + 18 interior blocks) across the city chase ([c3-14-b3-pizza-desktop-play-active.jpg](shots/c3-14-b3-pizza-desktop-play-active.jpg)), causing 3 tight-corridor cone crashes and Game Over in `15s`!
- **Why it matters:** Avoiding everything looking like a block maze is the user's #1 visual priority (`02:10` & `02:50`). Even on `main` (`d795bd6`), `lib/gemini.js` line **1294** appends `ARCADE_SDK_SPEC` (`lib/arcade-prompt.js` lines **8** & **41**), which promotes `sdk.sketchEntities()` (`walls:[{x,y,w,h}]`) + `sdk.drawBlock3D(...)` without telling Gemini to skip `sketchEntities().walls` when no sketch image was uploaded!
- **Concrete fix:**
  1. **Chat 5 (`lib/arcade-prompt.js` lines 8 & 41):** Update line 8 to say: `ONLY use sdk.sketchEntities().walls when a sketch photo was uploaded; when building from a text/voice idea alone, NEVER draw sdk.sketchEntities().walls or a perimeter block border — paint open roads, lanes, fields, or rooms directly!`
  2. **Chat 6 (`lib/gemini.js` line 1290):** Make the `!hasImage` instruction explicit: `"CRITICAL: No sketch image was uploaded — do NOT call sdk.sketchEntities() for walls or draw a tile-grid border box; give scooter/runner/chase games wide open lanes and at least 5 hit points or generous obstacle spacing!"`
- **Owner chat:** Chat 5 & Chat 6
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 7. Non-space `blaster` games (*Treehouse Splash Blaster*) still render deep-space Saturn + 96 stars + moon craters + `⚡` bolts, and narrow `±16°` keyboard aim-assist left `5/6` squirrels unhit for `18s`
- **What we saw:** For `"water balloon blaster defending a treehouse from cheeky robot squirrels"`, Gemini returned `theme: "moss"`, `sprites: { hero: "💦", coin: "🎈", foe: "🐿️", goal: "🏡" }` — yet `blaster.js` rendered **deep-night space, 96 twinkling stars, a ringed Saturn planet, cratered grey moon rocks, cyan sci-fi lasers, `⚡` lightning batteries (ignoring `🎈`), and a `"WARP GATE"` (ignoring `🏡`)** ([c3-15-b4-blaster-desktop-play-active.jpg](shots/c3-15-b4-blaster-desktop-play-active.jpg)). Worse, across 20s of moving and firing (`Space`), `foesRemaining` dropped from `6` to `5` at `t=4s` and **hit `0` squirrels for the remaining `18s`**!
- **Why it matters:** `SESSIONS.md` line 532 specifically highlights turning `"shooting"` into **water balloons** for kids! Having a backyard treehouse squirrel splash game take place in outer space around Saturn feels disconnected, and missing 83% of Spacebar shots makes keyboard/D-pad blaster play frustrating.
- **Concrete fix:**
  1. **Keyboard/D-pad aim-assist (`public/modes/blaster.js` line 420):** Widen `findAimAssistTarget` `diff` from `0.28` (`±16°`, where 8-way `45°` movement leaves `29°` dead zones!) to **`0.60` (`±34°`)** within `8.5` tiles when `hasClearLineOfSight` is true (pointer tap-to-aim is unaffected since line 694 passes `useAssist = false`).
  2. **Theme-aware non-space arenas (`public/modes/blaster.js` lines 153, 1084–1210, 1343, 1408):** When `levelTheme` is `moss`/`jungle`/`pastel`/`ocean`/`terracotta`/`candy` and title/story has no space keywords (`space|star|galaxy|alien|ufo|moon|nebula|asteroid`), use a softer muted garden/sky/arena gradient (`mixRgb` without forcing `deepNight`), skip the Saturn ring planet & shooting stars, draw `S.sprites.coin` (`🎈`) inside `o` pickups when provided, and draw `S.sprites.goal` (`🏡`) inside unlocked `F`.
- **Owner chat:** Chat 4
- **Effort:** M
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 8. Deploy Round 4 `main` (`d795bd6`) to Cloud Run, pass `sketchDataUrl` into `SketchMedia.backdrop()`, and lift `.toast` above the mobile fixed `Play Game` bar on Screen 2
- **What we saw & verified on `main` (`d795bd6`):**
  1. **Cloud Run lag:** Live Cloud Run (`sketch-to-play-00006-nph`) still served Round 3 during `04:23–04:50` (`hasSketchMedia: false`, `hasSketchScene3D: false`, [c3-01-home-phone.jpg](shots/c3-01-home-phone.jpg)), so Round 4's merged `<script src="/media.js">`, `/scene3d.js`, `hero.mp4`, real sample screenshots, multimodal Create order, and Screen 2 Remix chips need Chat 8's Round 4 deploy + live `/api/art` check to shine on the public URL.
  2. **Missing sketch style reference (`public/app.js` line 2400):** `loadStageBackdropAsync(level)` calls `window.SketchMedia.backdrop(level)` without `sketchDataUrl: uploadedDataUrl` (`currentLevel` does not store `sketchDataUrl`), so photo builds never pass the kid's drawing as a style reference to `/api/art` (`SESSIONS.md` line 385).
  3. **Mobile Screen 2 `.toast` covers `Play Game` (`public/style.css` lines 2422 & 2463):** On `390×844` phones, `.toast` (`position: fixed; bottom: 20px; z-index: 70;`) renders directly on top of the fixed `#screen2 .editor-footer` (`bottom: 10px; z-index: 30;`), covering `Reset Grid` and `Play Game` right after Remix/mode switches ([c3-12-b1-photo-phone-review-racer-remix.jpg](shots/c3-12-b1-photo-phone-review-racer-remix.jpg)).
- **Concrete fix:**
  1. **Chat 8:** Deploy `main` (`d795bd6`+) to Cloud Run and verify `/media/hero.mp4`, `/api/art`, and `SketchScene3D` live on `https://sketch-to-play-232627067329.asia-south1.run.app`.
  2. **Chat 7 (`public/app.js` line 2400 & `public/style.css` line 2422):** Pass `window.SketchMedia.backdrop(uploadedDataUrl ? { ...level, sketchDataUrl: uploadedDataUrl } : level)` in `loadStageBackdropAsync()`, and move `.toast` on `@media (max-width: 899px)` when `#screen2.active` is open to `bottom: 78px` so toasts float cleanly *above* the fixed `Play Game` bar instead of blocking it!
- **Owner chat:** Chat 8 & Chat 7
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**
