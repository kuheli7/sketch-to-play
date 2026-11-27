# Critique 1 — 02:54 IST (28-11-2026)

- **Target tested:** Live Cloud Run deployment (`https://sketch-to-play-232627067329.asia-south1.run.app`, currently serving Round 2 `50b9e94`, cross-checked against `main` at `5bee717`)
- **Viewports tested:** Phone `390×844` (touch + mobile) and Desktop `1280×800`
- **Live Gemini builds run (4 / 4 max):**
  1. **Photo upload (`390×844`):** `samples/3-simple-box-sketch.png` → *Treasure Vault Maze* (`treasure`, `gemini-4-neon`, `16.3s` API / `18.1s` wall) + Coach custom adapt (`6.9s`)
  2. **Typed non-maze idea #1 (`390×844`):** `"lava floor obby parkour where I jump across moving clouds to rescue a puppy"` → *Lava Cloud Puppy Rescue* (`platformer`, `gemini-4-hydrogen`, `7.9s` API / `8.8s` wall)
  3. **Typed non-maze idea #2 (`1280×800`):** `"hungry frog catching falling boba pearls while dodging spicy chilies"` → *Hungry Frog Boba Catch* (`custom`, `gemini-4-hydrogen`, `10.6s` API / `11.9s` wall)
  4. **Typed non-maze idea #3 (`1280×800`):** `"pizza delivery scooter racing through busy city streets"` → *Pizza Scooter City Dash* (`racer`, `gemini-4-hydrogen`, `5.8s` API / `6.7s` wall)

---

## Scorecard (out of 10)

| Judging Dimension | Score | Verdict |
|---|---:|---|
| **First 30 seconds / wow** | **6.5 / 10** | Fast `2.4s` load, warm lavender polish, and cute mascot (`shots/01-home-phone.jpg`), but all 4 Home template thumbnails look like square-block mazes (even *Flappy Arcade*), Screen 2 hides **Play Game** below the fold on mobile, and a standard `P`/`F` photo sketch takes `18.1s` and turns your hero into the literal letter `P`. |
| **Works reliably** | **7.5 / 10** | Zero console errors and zero HTTP `>=400` responses across Home, SketchPad, samples, and all 4 live Gemini builds + 20s play runs. Held back by `#winSheet` blocking `Share`/`Edit`/`Restart` clicks after win/loss, `boardCard.requestFullscreen()` stranding Coach/HUD outside fullscreen, and immediate spawn-deaths (`deaths: 1` within `2s` idle) on live mazes. |
| **Use of Gemini 4** | **8.0 / 10** | Real calibrated routing (`gemini-decision-1` in `244–600 ms`), fast `gemini-4-hydrogen` custom 60fps game synthesis, stateful `previous_interaction_id` Coach, and 0-1 BFS repair. Hurt by false-positive Neon escalation on simple maze photos (`52%` split confidence → `16.3s`), `heroBox` boxing the letter `'P'`, a fake `"14-step path"` solver badge on Custom Arcade games, and Create's `"— or —"` layout hiding Sketch + Voice fusion. |
| **Design and polish** | **6.5 / 10** | Cohesive pastel visual language and great single-screen phone Play ergonomics (`canvas + toolbar + D-pad` fit inside `583 px` height), but live Cloud Run still lacks the 02:20 full-screen painted Stage/backdrops, Screen 2 overflows badly at `390 px`, and Custom Arcade still renders two maze grids on Screen 2. |
| **Fun** | **7.0 / 10** | *Pizza Scooter City Dash* (2-lap drift circuit with nitro pads, oil slicks, and `0:09.4` best-lap split) and *Hungry Frog Boba Catch* (particle pops, chili hazards, 60fps controls) are genuinely fun! Dragged down by `"lava floor obby"` having a 100% flat walkable brick floor with zero pit hazards, custom games ticking down (`0:45` → `0:42`) before first input, and same-row maze spawn-camping. |
| **Fit to the Gaming theme** | **8.5 / 10** | Kid doodle + spoken twist → instant multi-genre or bespoke 60fps game + AI Coach + QR friend-sharing nails creative kid gaming. Breaking the remaining maze-box visual habits will push this above `9.0`. |

---

## 3 Biggest Strengths

1. **Genuine Multi-Genre & Sandboxed Custom Game Generation That Works Live:** Typing *"hungry frog catching falling boba pearls while dodging spicy chilies"* routed via `gemini-decision-1` (`99%` confidence in `244 ms`) and generated `2,192` chars of working 60fps `ArcadeSDK` JS in `10.6s` (`shots/12-b3-catcher-desktop-play-after20s.jpg`), while *"pizza delivery scooter racing through busy city streets"* built a 2-lap circuit in `5.8s` (`shots/13-b4-scooter-desktop-play-after20s.jpg`) with zero errors.
2. **Phone Play Viewport Ergonomics (`390×844`):** On the Play screen at `390 px`, the header collapses cleanly and HUD chips + canvas + 4-button toolbar + touch D-pad/Action all sit above `y = 583 px` with zero scrolling (`shots/06-sample-racer-play-phone.jpg`).
3. **Visible AI Trust & Stateful Coach Loop:** The Decision card (kid-safe gate, engine confidence, model + latency) and natural-language Coach (`"make me faster and add more coins"` → expanded *Treasure Vault Maze* from 2 to 5 reachable coins with a speed boost in `6.9s`, `shots/10-b1-photo-phone-after-coach.jpg`) make Gemini 4's reasoning tangible to judges.

---

## Top 8 Issues Ranked by Impact on Winning

*(Checked against `SESSIONS.md` Requests, Critique log, and Backlog; verified against `main` source.)*

### 1. `heroBox` explicitly tells Gemini to box `(or P)`, turning the player sprite into a floating cropped letter `"P"` on standard sketches
- **What we saw:** Uploading `samples/3-simple-box-sketch.png` (which uses `P` for Start and `F` for Goal, matching SketchPad's own top legend in `shots/03-sketchpad-phone.jpg`) returned `"heroBox": [255, 200, 338, 238]` around the blue letter `P`. Screen 2 showed `🎨 Custom Hero` (`shots/10-b1-photo-phone-review.jpg`), and in Play the hero was a cropped blue letter **`P`** sliding around the dungeon (`shots/10-b1-photo-phone-play-start.jpg`).
  - Screenshots: [10-b1-photo-phone-review.jpg](shots/10-b1-photo-phone-review.jpg), [10-b1-photo-phone-play-start.jpg](shots/10-b1-photo-phone-play-start.jpg)
- **Why it matters:** Both `print.html` and SketchPad instruct players to write `P` for Start. Turning the literal symbol `P` into the "doodle hero" breaks the flagship *"your hand-drawn character comes alive"* feature during live judging.
- **Concrete fix:**
  1. **Chat 6 (`lib/gemini.js` lines 185, 191, 714–715):** Delete `(or P)` and `(or F)` from `LEVEL_PROPERTIES.heroBox`, `goalBox`, and `boxGuidance`. Instruct Gemini: *"Return `heroBox` ONLY when the player drew an actual character, creature, face, car, or spaceship doodle. If the start marker is just the letter 'P', a dot, or an arrow, return `[]`."* (Same for `goalBox` vs `'F'`).
  2. **Chat 7 (`public/app.js` `#heroCutoutBadge`):** Make the `🎨 Custom Hero` pill clickable so tapping it toggles between the doodle cutout (`game.setHeroImage(currentHeroCanvas)`) and the clean emoji sprite (`game.setHeroImage(null)`).
- **Owner chat:** Chat 6 (schema/prompt) & Chat 7 (badge toggle)
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 2. Clean maze sketches falsely trigger `gemini-4-neon` escalation (`18.1s` build!) and bias to `Treasure Lock` because `gemini-decision-1` splits probability across 4 overlapping maze modes
- **What we saw:** Uploading `samples/3-simple-box-sketch.png` — a clean, high-contrast 2-wall box sketch (`complexityScore: 0.88`, well below `1.5`) — got `bestEngine: "treasure", confidence: 0.52` from `gemini-decision-1`, triggering `confidence < 0.75` escalation to `gemini-4-neon` and taking **`16.3s` server / `18.1s` wall-clock** (`shots/10-b1-photo-phone-review.jpg`).
  - Screenshot: [10-b1-photo-phone-review.jpg](shots/10-b1-photo-phone-review.jpg)
- **Why it matters:** In `lib/gemini.js` lines 465–477, `best_engine` asks `gemini-decision-1` to pick 1 of **8** engines where **4** (`quest`, `treasure`, `chase`, `rush`) are visually indistinguishable top-down mazes (any sketch with walls + `o` + `x` fits all 4). Calibrated probability splits across those 4 (~0.52 `treasure` + ~0.35 `quest` + ~0.13 `chase`), so **almost every clean maze photo has `< 0.75` single-mode confidence**, tripling live demo build time from ~6s to ~18s and defaulting to locked-exit `treasure`.
- **Concrete fix:**
  In `lib/gemini.js` (`routeSketchWithDecision` & `generateLevelFromSketch`):
  1. Collapse Decision 1's `best_engine` choices to the **5 visually distinct genres** (`racer`, `platformer`, `blaster`, `custom`, `maze`), OR treat maze-family confidence together when checking `< 0.75` so clean sketches (`complexityScore < 1.35`) stay on fast `gemini-4-hydrogen`.
  2. When a photo routes to generic `maze` with no text prompt asking for locked keys/tag/timer, default to `quest` (`Maze Quest`) instead of `treasure`.
- **Owner chat:** Chat 6
- **Effort:** S
- **Build-time impact:** **Cuts photo build time by ~10–12s** (`18s` → `~6s`)
- **Suggestion:** **DO NOW**

---

### 3. Create screen (`#screenCreate`) splits Sketch and Idea/Voice across `"— or —"` and auto-submits sketches immediately, blocking the `"Sketch + Spoken Idea"` multimodal demo flow
- **What we saw:** On `Create a Game` (`shots/02-create-phone.jpg`), `Draw a Sketch` and `Upload a Sketch` sit at the top above an **`— or —`** divider, with `Describe your idea`, `Speak Idea`, and mode pills underneath. In `public/app.js` lines 290 and 788, finishing SketchPad or picking a photo immediately calls `runSketchBuild(blob)` — a player who draws or snaps a sketch first can **never** speak/type an idea or choose a mode!
  - Screenshot: [02-create-phone.jpg](shots/02-create-phone.jpg)
- **Why it matters:** `DEMO.md` Step 1 (`SESSIONS.md` line 197) is *"draw or snap a rough doodle **and** speak an idea"*. Right now `"— or —"` tells judges you cannot combine them, and top-to-bottom UI order makes combining them impossible unless you secretly fill the bottom section before clicking the top card.
- **Concrete fix:**
  In `public/index.html` and `public/app.js` (`#screenCreate`):
  - Move the compact **Idea + `🎤 Speak Idea` input + mode chips** **above** the `Draw a Sketch` / `Upload a Sketch` cards (labeled *"1. Optional: describe or speak your game idea"*), replace `"or"` with *"2. Draw or snap a sketch — or build from your idea alone"*, and keep `Generate from Idea →` right alongside/below so top-to-bottom flow naturally supports **Idea + Sketch**, **Sketch only**, or **Idea only** with zero extra clicks.
- **Owner chat:** Chat 7
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 4. Custom Arcade (`mode === "custom"`) shows a fake `"Solver verified: 14-step path"` badge and a giant dead maze tile editor on Screen 2
- **What we saw:** For *Hungry Frog Boba Catch* (`gameMode: "custom"`, `shots/12-b3-catcher-desktop-review.jpg`), Screen 2 displayed **`✓ Solver verified: 14-step path · 0 walls opened`** plus TWO brick maze grids (`Your Sketch` purple walls on the left + a `624×419 px` green brick `Tap to Fix Tiles` grid on the right) even though the actual game (`shots/12-b3-catcher-desktop-play-start.jpg`) is a falling-boba catcher with no walls, no path, and no connection to tile edits!
  - Screenshots: [12-b3-catcher-desktop-review.jpg](shots/12-b3-catcher-desktop-review.jpg), [12-b3-catcher-desktop-play-start.jpg](shots/12-b3-catcher-desktop-play-start.jpg)
- **Why it matters:** Judges explicitly score the solver proof and the Screen 2 editor. Claiming `"14-step path"` on a falling-pearl catcher undermines technical credibility, painting tiles that do nothing feels broken, and showing two brick grids makes even custom arcade games look like mazes.
- **Concrete fix:**
  In `public/app.js` (`renderDecisionCard` lines 1089–1106 & `renderStampView` lines 1109–1148):
  1. When `currentLevel.gameMode === "custom"`, set `#solverBadgeText` to the real custom checks: `"✓ Sandbox verified: syntax, 50k-loop guard & 60fps smoke check passed"`.
  2. When `currentLevel.gameMode === "custom"`, hide `#stampBoard` / `#stampDock` (and `#sketchPreviewCard` when there is no uploaded photo) and show a clean **Custom Arcade Ready** card with `story`, `controlsHint`, `twist`, and the **"Remix my sketch"** mode chips (if the user switches mode to `racer`/`platformer`/`blaster`/`quest`, reveal `#stampBoard` then).
- **Owner chat:** Chat 7
- **Effort:** S–M
- **Build-time impact:** Saves 1 `POST /api/validate` call when launching unedited `custom` games
- **Suggestion:** **DO NOW**

---

### 5. On `390×844` phone, `Play Game` (`[data-testid="play-level"]`) on Screen 2 is `173–467 px` below the fold, leaving zero visible CTA after generation finishes
- **What we saw:** At `390×844`, after waiting `18.1s` for Build 1 (`shots/10-b1-photo-phone-review.jpg`), `Play Game` rendered at **`y = 1311..1360 px`** (`467 px` below the bottom of the screen), and even `Tap to Fix Tiles` started at `y = 1076 px`. On text-only Build 2 (`shots/11-b2-obby-phone-review.jpg`), `Play Game` still landed off-screen at **`y = 1017..1066 px`**.
  - Screenshots: [10-b1-photo-phone-review.jpg](shots/10-b1-photo-phone-review.jpg), [11-b2-obby-phone-review.jpg](shots/11-b2-obby-phone-review.jpg)
- **Why it matters:** Mobile users and judges scanning a QR link land on Screen 2 with no visible action button above `844 px` (`SESSIONS.md` line 464 explicitly flags *"the Play button is below the fold at 390 px"*).
- **Concrete fix:**
  In `public/style.css` (`<= 899px`): make `#screen2 .editor-footer` `position: sticky; bottom: 10px; z-index: 20;` styled as a compact frosted floating bar (`background: rgba(255,255,255,0.92); backdrop-filter: blur(10px); padding: 8px 12px; border-radius: 999px;`) keeping the single `#playNowBtn` (`data-testid="play-level"`) always visible at the bottom of the phone screen without duplicating any DOM IDs.
- **Owner chat:** Chat 7
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 6. `#winSheet` traps the player after Win/Loss — covering `Share` (QR), `Edit`, and `Restart` with no close or Share button, and desktop `Full` hides Coach & HUD
- **What we saw:**
  1. When Build 2 was cleared at `0:13` (`shots/11-b2-obby-phone-play-after20s.jpg`) and when Build 3's 45s round ended, `.win-sheet { position: absolute; inset: 16px; }` (`public/style.css` line 1508) overlaid the entire `.board-card` **including `.play-toolbar`**, intercepting pointer events on `#shareBtn`, `#editTilesBtn`, and `#restartBtn` while offering only `Coach: Adapt My Game` and `Play Again`!
  2. Clicking `#fullscreenBtn` on desktop (`shots/12-b3-catcher-desktop-fullscreen.jpg`, `shots/13-b4-scooter-desktop-fullscreen.jpg`) calls `boardCard.requestFullscreen()` (`public/app.js` line 1327), stranding HUD chips and Coach outside fullscreen.
  - Screenshots: [11-b2-obby-phone-play-after20s.jpg](shots/11-b2-obby-phone-play-after20s.jpg), [12-b3-catcher-desktop-fullscreen.jpg](shots/12-b3-catcher-desktop-fullscreen.jpg)
- **Why it matters:** `DEMO.md` ends with *Play → Coach Adapt → Share QR code for judges*. If the player wins or the round timer ends, **they cannot click Share QR or type a custom Coach prompt** without wiping their run via `Play Again`.
- **Concrete fix:**
  In `public/index.html`, `public/style.css`, and `public/app.js` (and inside the 02:20 full-screen Game Stage win/lose card):
  1. Move `#winSheet` inside `.canvas-frame` (`position: relative`) so `.play-toolbar` stays clickable underneath, AND add **`🔗 Share QR`** and a **`✕` close/dismiss** button right inside `#winSheet` `.win-actions`.
  2. Replace `boardCard.requestFullscreen()` with the 02:20 full-screen Game Stage container (which keeps HUD, Coach drawer, Share, and `✕` / `Escape` exit inside the stage).
- **Owner chat:** Chat 7
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 7. `"lava floor obby parkour"` builds a 100% solid safe floor with zero pits/hazards (`13s`, 0 deaths) because `lib/grid.js` forces `#` across the entire bottom row
- **What we saw:** Typing *"lava floor obby parkour where I jump across moving clouds to rescue a puppy"* generated *Lava Cloud Puppy Rescue* (`shots/11-b2-obby-phone-play-start.jpg`), whose story read *"The floor is bubbling hot lava, so leap across the floating clouds!"* — yet the entire bottom row was solid safe bricks with zero gaps and 1 fire foe, trivially walked/jumped in `13s` with `0` deaths.
  - Screenshot: [11-b2-obby-phone-play-start.jpg](shots/11-b2-obby-phone-play-start.jpg)
- **Why it matters:** Obby/parkour is the #1 kid genre for ages 7–14. Because `lib/grid.js` line 590 seals the entire bottom border with `#` and `lib/gemini.js` line 698 asks for a solid `#` bottom floor, platformers never have floor hazards/pits, making "lava floor" prompts feel generic and unchallenging.
- **Concrete fix:**
  1. **Chat 6 (`lib/gemini.js` line 698–699):** In `genreGuidance.platformer`, instruct Gemini that when the idea mentions *obby, lava, gap, pit, water, or parkour*, it should build raised `#` island ledges and place `x` hazard tiles in the 1-tile basins along `rows - 2` between islands so touching the basin floor kills the player and forces cloud-to-cloud jumping.
  2. **Chat 3 (`public/modes/platformer.js`):** Render `x` tiles that sit directly on the bottom ground (`y === rows - 2`) between higher ledges (or when `theme === "lava"`) as glowing muted lava/spike hazard tiles rather than patrolling slimes.
- **Owner chat:** Chat 6 & Chat 3
- **Effort:** S–M
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 8. Live Cloud Run is still on Round 2 (`02:11`), causing instant 2-second maze spawn-deaths (`14` deaths in `20s`), and `blaster.js` still lacks non-maze visuals even on `main`
- **What we saw:**
  1. In Build 1 (*Treasure Vault Maze*, `shots/10-b1-photo-phone-play-start.jpg`), an `x` foe spawned 5 tiles away on the **same unobstructed row** as `P`. With no start pause live yet, `hudDeaths` hit `1` after `2.2s` of zero input and `14` deaths in `20s` as the foe spawn-camped `P` (`shots/10-b1-photo-phone-play-after20s.jpg`).
  2. Checking `main` (`5bee717`): Chat 1's `mazeWaitForFirstMove` (`05b8672`), Chat 2's grass/kerb Racer (`6a1f534`), and Chat 3's open-sky Platformer (`32a52d5`) are merged on `main` **but not yet deployed to Cloud Run**; meanwhile **`public/modes/blaster.js` still has no `drawBackground`/`drawTile` on `main`**, so Space Blaster still looks like a purple-block checkerboard maze (`shots/07-sample-blaster-desktop.jpg`), and `lib/grid.js` line 679 only clears foes at `manhattan <= 1`, still allowing same-row spawn-camping after the first step!
  - Screenshots: [10-b1-photo-phone-play-after20s.jpg](shots/10-b1-photo-phone-play-after20s.jpg), [07-sample-blaster-desktop.jpg](shots/07-sample-blaster-desktop.jpg)
- **Concrete fix:**
  1. **Chat 1 (`public/modes/maze.js` / `public/game.js`) & Chat 6 (`lib/grid.js` line 679):** Clear/shift foes within `manhattan <= 2` or unobstructed line-of-sight `<= 3` tiles of `P` in `validateGrid`, and reset maze foes to their initial spawn coordinates on player death/respawn so foes never camp `P`.
  2. **Chat 4 (`public/modes/blaster.js`):** Add `drawBackground` (muted deep-space starfield, clear when `S.backdropImage` is set) and `drawTile` (asteroid rocks instead of square wall blocks, no checkerboard maze border, per 02:10 request).
  3. **Chat 8 (`main`):** Run Round 3 merge + smoke + `gcloud run deploy` so `main`'s engine/mode fixes go live on Cloud Run.
- **Owner chat:** Chat 4 (`blaster.js`), Chat 1 & Chat 6 (spawn-camp fix), Chat 8 (deploy)
- **Effort:** M
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**
