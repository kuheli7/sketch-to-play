# Critique 6 — 06:38 IST (28-11-2026)

- **Target tested:** Live Cloud Run deployment (`https://sketch-to-play-232627067329.asia-south1.run.app`, serving Round 4 `good-0511` during `06:53–07:01 IST` while Round 5 `main` `966671e` finished merging; **every root cause and line number in Issues #2–#8 below is verified directly against latest Round 5 `main` `966671e`** so already-merged fixes are never misreported as open code bugs)
- **Viewports tested:** Phone `390×844` (`isMobile: true, hasTouch: true`) and Desktop `1280×800` (single headless Chrome closed in `finally`, strictly 1 page open at a time closed in `finally` after every game, 0 local servers)
- **Zero-build UI, Filter, SketchPad & Stage checks (`0` Gemini `/api/level` builds):**
  - **Phone `390×844`:** Home (`hero.mp4` looping + mascot badge, [c6-01-home-phone.jpg](shots/c6-01-home-phone.jpg)), `View All →` 11-card template gallery ([c6-02-templates-all11-phone.jpg](shots/c6-02-templates-all11-phone.jpg)) + category filter pill audit (`Arcade` vs `Maze`, [c6-03-templates-maze-filter-phone.jpg](shots/c6-03-templates-maze-filter-phone.jpg)), Create layout ([c6-04-create-phone.jpg](shots/c6-04-create-phone.jpg)), SketchPad live drawing + `Guide: Track` stencil ([c6-05-sketchpad-phone.jpg](shots/c6-05-sketchpad-phone.jpg)), and 20s touch Stage play of *Sunstone Jump Runner* (`sunstone-runner`, cleared `12/12` in `19s` unlocking 3 local stickers + `🎬 Make a trailer`, [c6-08-sunstone-play-phone.jpg](shots/c6-08-sunstone-play-phone.jpg)) + Stage Exit to Standard Screen 3 ([c6-09-sunstone-nonstage-phone.jpg](shots/c6-09-sunstone-nonstage-phone.jpg))
  - **Desktop `1280×800`:** Home ([c6-10-home-desktop.jpg](shots/c6-10-home-desktop.jpg)), `View All` 11-card desktop gallery ([c6-11-templates-all11-desktop.jpg](shots/c6-11-templates-all11-desktop.jpg)), and 20s Stage play of *Cloud Hop Ledges* (`sky-jumper`, `0` deaths, `6/6` coins with stomp bonus coins + mid-level checkpoint, [c6-14-skyjumper-play-desktop.jpg](shots/c6-14-skyjumper-play-desktop.jpg)) + `R`-key instant retry (`0/4`, `0:00`) + `Escape` Stage Exit ([c6-15-skyjumper-nonstage-desktop.jpg](shots/c6-15-skyjumper-nonstage-desktop.jpg))
- **Live Gemini builds run (`4 / 4` max — covering all 4 non-maze engines across Desktop & Phone):**
  1. **Photo + Idea multimodal build (`1280×800` Desktop — `DEMO.md` Beats 1–5 rehearsal):** `samples/2-kid-rough-doodle.png` + `"space asteroid blaster defending cosmic crystals from alien ufos"` → *Cosmic Crystal Blaster* (`blaster`, `72%` Decision 1 confidence in `448 ms` → **auto-escalated to `gemini-4-neon`**, `19.2s` API, `0 walls opened`, [c6-16-b1-photoblaster-desktop-review.jpg](shots/c6-16-b1-photoblaster-desktop-review.jpg)) + Photo trace overlay slider (`65%`) & coin Tap-to-Fix ([c6-16-b1-photoblaster-desktop-underlay-tapfix.jpg](shots/c6-16-b1-photoblaster-desktop-underlay-tapfix.jpg)) + live `🔊 Listen` TTS (`audio/wav`) + `2.8s` `/api/art` + 20s play ([c6-16-b1-photoblaster-desktop-play-active.jpg](shots/c6-16-b1-photoblaster-desktop-play-active.jpg)) + Stage Coach icy-comet/rapid-fire adapt (`8.2s` API) + Share QR ([c6-16-b1-photoblaster-desktop-share-qr.jpg](shots/c6-16-b1-photoblaster-desktop-share-qr.jpg), [c6-16-b1-photoblaster-desktop-nonstage-share-qr.jpg](shots/c6-16-b1-photoblaster-desktop-nonstage-share-qr.jpg)) + Exit
  2. **Typed non-maze idea #1 (`390×844` Phone):** `"neon brick breaker bouncing a comet ball off a hover paddle to smash rainbow crystal blocks"` → *Comet Crystal Breaker* (`custom` *Brick Breaker*, `gemini-4-hydrogen`, `100%` confidence in `401 ms`, `12.3s` API, `3,705` chars JS, zero maze walls, [c6-25-b2-brickbreaker-phone-play-active.jpg](shots/c6-25-b2-brickbreaker-phone-play-active.jpg)) + `2.9s` `/api/art` + 20s touch play ([c6-25-b2-brickbreaker-phone-play-after20s.jpg](shots/c6-25-b2-brickbreaker-phone-play-after20s.jpg)) + Stage Coach wider-paddle/slow-mo star rewrite (`14.1s` API, `4,053` chars JS, [c6-25-b2-brickbreaker-phone-after-coach.jpg](shots/c6-25-b2-brickbreaker-phone-after-coach.jpg)) + Share QR + Exit
  3. **Typed non-maze idea #2 (`390×844` Phone):** `"volcano floor is lava obby parkour jumping across floating stone islands to rescue a baby dragon"` → *Lava Island Dragon Rescue* (`platformer`, `gemini-4-hydrogen`, `100%` confidence in `367 ms`, `9.7s` API) + `3.0s` `/api/art` + 20s simultaneous mobile D-pad Hold + Jump play (`4/6` crystals collected, `0` deaths, [c6-34-b3-lavaobby-phone-play-active.jpg](shots/c6-34-b3-lavaobby-phone-play-active.jpg)) + Stage Coach `"make the islands wider and turn my hero into a knight"` (`7.3s` API, [c6-34-b3-lavaobby-phone-after-coach.jpg](shots/c6-34-b3-lavaobby-phone-after-coach.jpg)) + Exit
  4. **Typed non-maze idea #3 (`1280×800` Desktop):** `"go-kart candy island drift race with turbo boost pads and sticky caramel puddles"` → *Candy Island Drift* (`racer`, `gemini-4-hydrogen`, `100%` confidence in `449 ms`, `8.0s` API, 2 laps) + `2.9s` `/api/art` + 20s play ([c6-42-b4-gokart-desktop-play-active.jpg](shots/c6-42-b4-gokart-desktop-play-active.jpg), [c6-42-b4-gokart-desktop-play-after20s.jpg](shots/c6-42-b4-gokart-desktop-play-after20s.jpg)) + Stage Coach icy-snow/snowmobile adapt (`6.5s` API, [c6-42-b4-gokart-desktop-after-coach.jpg](shots/c6-42-b4-gokart-desktop-after-coach.jpg)) + Share QR + Exit

### Round 5 (`main` `966671e`) Progress Verified in Code (Pending Cloud Run Deploy in Issue #1)
Between `05:15` and `06:50 IST`, Chats 1–7 & 9 merged major Round 5 fixes onto `main` (`966671e`): `document.documentElement.requestFullscreen()` + silent Share pause (`app.js:2700, 3273`), Stage `#winSheet` `z-index: 35` toolbar + Defeat `"Make Easier"` + `"💬 Ask Coach…"` + clean Exit dismissal (`app.js:2089–2120, 2734, 2797–2809`), Coach `res.palette` + `res.sprites` application (`app.js:3192–3198`), all 11 real gameplay thumbnails + `cat: "arcade"` + 6 transparent mascot poses (`app.js:79–91, 185–201`), portrait-aware 3D cycloramas + 7 instant showcase backdrops (`scene3d.js`, `media.js`), 20-frame Chrome-parity custom VM pre-flight + text-only `auto` Neon escalation + no-letter-`P` `heroBox` + obby lava basins (`lib/gemini.js`, `lib/grid.js`), and frame-1 3D Stage transparency in `racer.js` & `platformer.js`. **None of the accepted `0254` Critique log items are repeated below; Issues #2–#8 are strictly bugs that STILL exist on `main` (`966671e`) right now.**

---

## Scorecard (out of 10)

| Judging Dimension | Score | Verdict |
|---|---:|---|
| **First 30 seconds / wow** | **8.5 / 10** | Looping Omni `hero.mp4` + mascot presenter ([c6-10-home-desktop.jpg](shots/c6-10-home-desktop.jpg)), instant 1-tap *Sunstone Jump Runner* clearing with 3 unlocked stickers ([c6-08-sunstone-play-phone.jpg](shots/c6-08-sunstone-play-phone.jpg)), and Build 1's multimodal sketch + Space Blaster fusion with `< 0.75` `gemini-4-neon` escalation ([c6-16-b1-photoblaster-desktop-review.jpg](shots/c6-16-b1-photoblaster-desktop-review.jpg)) are awesome. Held back because live Cloud Run still awaits Round 5 (`966671e`) deploy and `1280×800` desktop Screen 2 still pushes `▶ Play Game` off-screen (`bottom: 817–903px`, [c6-42-b4-gokart-desktop-review.jpg](shots/c6-42-b4-gokart-desktop-review.jpg)). |
| **Works reliably** | **8.5 / 10** | *(+0.5)* **Zero console errors, zero page errors, and zero HTTP `>=400` responses** across 58 screenshots, 6 full 20s Stage sessions, 4 live Gemini builds (`8.0–19.2s`), 5 `/api/adapt` Coach calls (`6.5–14.1s`), 6 live `/api/art` paintings (`2.56–3.04s`), and 1 live `/api/tts` narration. Held back on live Cloud Run until `966671e` deploys (Stage fullscreen QR Share), plus `arcade.js:1760` freezing `#hudTime` at `0:00` across all 20s of *Comet Crystal Breaker* ([c6-25-b2-brickbreaker-phone-play-after20s.jpg](shots/c6-25-b2-brickbreaker-phone-play-after20s.jpg)). |
| **Use of Gemini 4** | **9.0 / 10** | *(+0.5)* Build 1 proved genuine multimodal calibration live: `samples/2-kid-rough-doodle.png` + Space Blaster idea scored `0.72` on `gemini-decision-1` (`448 ms`), **automatically escalated to `gemini-4-neon`**, mapped the hand-drawn barriers into a 20-step verified asteroid arena, narrated the story via `/api/tts`, painted a custom nebula in `2.8s`, and adapted via `previousInteractionId` in `8.2s`! Small remaining gap: `heroEmoji` still emits inanimate props (`"🛡️"` shield for `"knight"` in Build 3). |
| **Design and polish** | **8.0 / 10** | *Comet Crystal Breaker*'s pastel 2.5D rainbow bricks floating over a painted twilight village + 3D moon/clouds diorama ([c6-25-b2-brickbreaker-phone-play-active.jpg](shots/c6-25-b2-brickbreaker-phone-play-active.jpg)) and Screen 2's translucent photo-trace overlay ([c6-16-b1-photoblaster-desktop-underlay-tapfix.jpg](shots/c6-16-b1-photoblaster-desktop-underlay-tapfix.jpg)) look like a real indie studio product. Deploying `966671e` + fixing desktop Screen 2 `Play Game` fold, phone `#customModeBanner` overlap ([c6-25-b2-brickbreaker-phone-review.jpg](shots/c6-25-b2-brickbreaker-phone-review.jpg)), and Coach backdrop wipe ([c6-42-b4-gokart-desktop-after-coach.jpg](shots/c6-42-b4-gokart-desktop-after-coach.jpg)) will push this to `9+`. |
| **Fun** | **8.0 / 10** | *Sunstone Jump Runner* (double-jumping boulders on touch to clear `12/12` in `19s`), *Cloud Hop Ledges* (super-stomping slimes + `R`-key instant retry), and *Comet Crystal Breaker* are genuinely fun. Held back by Space Blaster's tight `±16°` keyboard/D-pad aim-assist leaving `5` UFOs alive after `22s` ([c6-16-b1-photoblaster-desktop-play-after20s.jpg](shots/c6-16-b1-photoblaster-desktop-play-after20s.jpg)) and *Comet Crystal Breaker* silently resetting `5/32 → 0/32` on 3rd ball loss without `sdk.lose()`. |
| **Fit to the Gaming theme** | **9.0 / 10** | Paper sketch + kid idea → calibrated `gemini-decision-1` → Neon escalation → solver-verified 2.5D or sandboxed custom 60fps game inside an async painted 3D world with natural-language Coach and compressed `#lvlz=` QR sharing ([c6-16-b1-photoblaster-desktop-nonstage-share-qr.jpg](shots/c6-16-b1-photoblaster-desktop-nonstage-share-qr.jpg)) hits every hackathon rubric point head-on. |

---

## 3 Biggest Strengths

1. **Real Calibrated `gemini-decision-1` → `gemini-4-neon` Multimodal Escalation + Photo Trace Control:** Combining `samples/2-kid-rough-doodle.png` with `"space asteroid blaster defending cosmic crystals from alien ufos"` scored `72%` confidence in `448 ms`, legitimately triggered `< 0.75` escalation to `gemini-4-neon`, preserved the exact two vertical barriers (`9×14`, `0 walls opened`), and let the player slide the Photo Trace Overlay (`65%`) to inspect and edit tiles right over the notebook drawing ([c6-16-b1-photoblaster-desktop-underlay-tapfix.jpg](shots/c6-16-b1-photoblaster-desktop-underlay-tapfix.jpg)).
2. **Zero-Maze Custom `ArcadeSDK` Craftsmanship Over Painted 3D Worlds (`12.3s` build + `2.9s` async art):** `"neon brick breaker bouncing a comet ball off a hover paddle..."` generated `3,705` chars of clean 2.5D pastel-brick paddle gameplay (`customUsesSketchEnt: false` — zero stray maze walls!) that blended seamlessly over a `2.9s` `gemini-3.1-flash-lite-image` starry village backdrop on `390×844` phone ([c6-25-b2-brickbreaker-phone-play-active.jpg](shots/c6-25-b2-brickbreaker-phone-play-active.jpg)), then live-adapted via Coach (`4,053` chars) to widen the paddle ([c6-25-b2-brickbreaker-phone-after-coach.jpg](shots/c6-25-b2-brickbreaker-phone-after-coach.jpg)).
3. **Snappy Mobile Touch Progression & Instant Desktop `R`-Retry:** *Sunstone Jump Runner* played smoothly on `390×844` touch to a `19s` victory unlocking 3 local stickers (`🌟 First Clear`, `🪙 All Coins`, `⚡ Speed Runner`, [c6-08-sunstone-play-phone.jpg](shots/c6-08-sunstone-play-phone.jpg)), while pressing `R` on desktop *Cloud Hop Ledges* reset coins and timer in `0 ms` with zero errors.

---

## Top 8 Issues Ranked by Impact on Winning

*(Checked against `SESSIONS.md` Requests, Critique log [`0254 #1–#8` all `ACCEPT` — zero repeats], and Backlog; Issues #2–#8 verified directly against latest Round 5 `main` `966671e`.)*

### 1. Deploy Round 5 `main` (`966671e`) to Cloud Run — the public judge URL still serves `good-0511`, where Stage `Share` QR is invisible (`c6-16`), `View All` has 3 Flappy-pipe duplicates + 4 blank phone cards (`c6-02`), and 3D backdrops are covered by opaque canvases (`c6-14`, `c6-42`)
- **What we saw live on Cloud Run (`06:53–07:01 IST`):**
  1. Clicking Stage `Share` (`#shareBtn`) on Builds 1, 2, and 4 ([c6-16-b1-photoblaster-desktop-share-qr.jpg](shots/c6-16-b1-photoblaster-desktop-share-qr.jpg), [c6-25-b2-brickbreaker-phone-share-qr.jpg](shots/c6-25-b2-brickbreaker-phone-share-qr.jpg), [c6-42-b4-gokart-desktop-share-qr.jpg](shots/c6-42-b4-gokart-desktop-share-qr.jpg)) still renders `#qrModal` **100% invisible** outside `s3.requestFullscreen()` with a white `"⏸ Paused"` pill over the game (`DEMO.md` Beat 5 blocker!).
  2. Home `View All →` ([c6-02-templates-all11-phone.jpg](shots/c6-02-templates-all11-phone.jpg), [c6-03-templates-maze-filter-phone.jpg](shots/c6-03-templates-maze-filter-phone.jpg), [c6-11-templates-all11-desktop.jpg](shots/c6-11-templates-all11-desktop.jpg)) still classifies `Fruit Catcher`, `Clue Detective`, and `Temple Runner` under `Maze` with pink Flappy-pipe SVGs, leaves 4 maze cards blank white on phone (`loading="lazy"`), and shows `mascot-laptop.png` everywhere.
  3. Built-in 60fps canvases ([c6-14-skyjumper-play-desktop.jpg](shots/c6-14-skyjumper-play-desktop.jpg), [c6-42-b4-gokart-desktop-play-active.jpg](shots/c6-42-b4-gokart-desktop-play-active.jpg)) still cover 85% of the painted 3D world (`canvasTopPixel.a === 255`), and Coach sprite/palette swaps (`"🛷"` snowmobile in `c6-42-b4-gokart-desktop-after-coach.jpg`) don't apply yet on the live URL.
- **Why it matters:** Every single item above is **already fixed and merged on `main` (`966671e`)**, and feature freeze hits at `07:30–07:45 IST`. Judges only test the public Cloud Run URL.
- **Concrete fix:** **Chat 8:** Run `npm test` + `npm run smoke -- --port 8088 --live` + live `/api/art` check on `966671e`+, push `main`, deploy to `asia-south1` Cloud Run, tag `good-HHMM`, and confirm `/media.js` (`mascotPoses`, `STATIC_WORLDS_BY_SIG`) and fullscreen Stage `Share` QR work live on `https://sketch-to-play-232627067329.asia-south1.run.app`.
- **Owner chat:** Chat 8
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 2. Screen 2 (`Gemini's View`) STILL pushes `▶ Play Game` (`#playNowBtn`) off-screen below `800px` on `1280×800` Desktop (`bottom: 817–903px` on `main` `966671e`), while on `390×844` Phone the fixed `Play Game` bar covers 96% of `#customModeBanner` (`c6-25`)
- **What we saw (and verified STILL unfixed in `public/style.css` on `main` `966671e`):**
  1. **Desktop `1280×800` (`>= 900px`):** On **all three** desktop Screen 2 reviews — *Cloud Hop Ledges* (`playBtnRect.bottom: 817`, [c6-12-skyjumper-screen2-desktop.jpg](shots/c6-12-skyjumper-screen2-desktop.jpg)), Build 1 *Cosmic Crystal Blaster* ([c6-16-b1-photoblaster-desktop-review.jpg](shots/c6-16-b1-photoblaster-desktop-review.jpg)), and Build 4 *Candy Island Drift* (`playBtnRect: { y: 854, bottom: 903 }`, [c6-42-b4-gokart-desktop-review.jpg](shots/c6-42-b4-gokart-desktop-review.jpg)) — **`▶ Play Game` (`[data-testid="play-level"]`) and `Reset Grid` are completely off-screen below `800px`!** In `public/style.css` (`main` `966671e` line `2532`), `#screen2 .editor-footer` is only pinned inside `@media (max-width: 899px)`.
  2. **Phone `390×844` Custom Arcade:** On Build 2 (*Comet Crystal Breaker*, [c6-25-b2-brickbreaker-phone-review.jpg](shots/c6-25-b2-brickbreaker-phone-review.jpg)) and *Sunstone Jump Runner* ([c6-06-sunstone-screen2-phone.jpg](shots/c6-06-sunstone-screen2-phone.jpg)), `#customModeBanner` (`y: 763..1045px`) lands directly **behind** the fixed `#screen2 .editor-footer` (`y: 773..834px`), hiding the custom genre pill, story, and `🎮 Controls` hint!
- **Why it matters:** `1280×800` is the standard laptop/projector demo viewport (`DEMO.md` Beat 2); judges shouldn't have to scroll to find `▶ Play Game` on desktop, and phone players need to see custom controls before starting.
- **Concrete fix:**
  1. In `public/style.css` (`@media (min-width: 900px)`), make `#screen2 .editor-footer` `position: sticky; bottom: 12px; z-index: 25; background: rgba(255, 255, 255, 0.94); backdrop-filter: blur(12px); padding: 8px 12px; border-radius: 999px; border: 1px solid rgba(125, 76, 224, 0.22); box-shadow: 0 10px 28px -10px rgba(44, 26, 87, 0.28);`, and cap `#screen2 #stampBoard` (`max-width: 510px; margin: 0 auto;`) so the full grid + `▶ Play Game` fit inside `1280×800` with zero scroll.
  2. On Screen 2 (`public/index.html` / `public/style.css` `<= 899px`), render `#customModeBanner` *above* `#remixChips` when `gameMode === "custom"` (and trim `~16px` of `#decisionCard` mobile padding) so the `🪄 Genre` + `🎮 Controls` line sits visibly above `y = 773px` on `390×844` phones.
- **Owner chat:** Chat 7
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 3. Custom Arcade `sdk.hud()` (`public/arcade.js:1757–1782` + `lib/arcade-prompt.js:29` on `main` `966671e`) freezes `#hudTime` at `"0:00"` for the entire 20s match (*Comet Crystal Breaker*, `c6-25`) and lets custom games silently wipe score/deaths instead of calling `sdk.lose()`
- **What we saw:**
  1. In Build 2 (*Comet Crystal Breaker*, [c6-25-b2-brickbreaker-phone-play-active.jpg](shots/c6-25-b2-brickbreaker-phone-play-active.jpg), [c6-25-b2-brickbreaker-phone-play-after20s.jpg](shots/c6-25-b2-brickbreaker-phone-play-after20s.jpg)), across **all 20 seconds** of active play (`tSec = 3, 5, 9, 13, 16, 20`), the top-left timer pill **`#hudTime` stayed frozen at `0:00`**!
  2. Root cause verified on `main` (`966671e`): `lib/arcade-prompt.js` line **29** says `sdk.hud({ score, total, deaths, timeLeftSec }) // call once in setup(sdk) with target total`. For score-based games without a countdown, Gemini passes `timeLeftSec: 0` (or passes `timeLeftSec: 60` once in `setup()` and omits it in `tick()`). In `public/arcade.js` line **1760**, `typeof h.timeLeftSec === "number"` sets `lastHudTimeLeft = 0` (or `60`), which `public/app.js` (`hud.timeLeftSec !== null`) renders instead of `timeSec` — freezing `#hudTime` at `0:00` (or `1:00`) forever!
  3. At `tSec = 9` and `tSec = 16`, losing the 3rd comet ball called `setup(sdk)` inside `tick()`, silently resetting HUD `coins` (`5/32 → 1/32`) and `deaths` (`2 → 0`) instead of calling `sdk.lose("Out of comet balls!")` to open the Defeat / Coach card.
- **Why it matters:** Custom sandbox games are one of the 4 core judging pillars (`SESSIONS.md` line 20). A dead `⏱️ 0:00` clock and silent mid-game score resets look broken during live play.
- **Concrete fix:**
  1. **Chat 5 (`public/arcade.js` lines 1752–1783):** Ignore `timeLeftSec <= 0` during `inSetup`/`inSmokeTest`; clear `lastHudTimeLeft = null` when a live `tick()` `sdk.hud(h)` call omits `timeLeftSec` (or auto-decrement `setup`-initialized `timeLeftSec` by `getElapsedPlaySec()`); if `tick()` passes `timeLeftSec: 0` for `> 1.5s` without calling `sdk.lose()`/`sdk.win()`, reset `lastHudTimeLeft = null` so elapsed `0:01, 0:02…` ticks cleanly; and never allow `lastHudDeaths` to drop below `deaths` within a run.
  2. **Chat 5 (`lib/arcade-prompt.js` lines 29 & 40):** Update line 29 to `sdk.hud({ score, total, deaths }) // omit timeLeftSec unless your game actively counts down a timer every tick and calls sdk.lose("Time's up!") at 0`, and add to line 40: `When finite lives run out, ALWAYS call sdk.lose(reason) — never call setup(sdk) inside tick() to silently reset score.`
- **Owner chat:** Chat 5
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 4. Space Blaster's `±16°` (`0.28 rad`) keyboard/D-pad aim-assist (`public/modes/blaster.js:476` on `main` `966671e`) leaves blind gaps between `45°` movement directions (`👾 5 left` after `22s` in Build 1, `c6-16`), and `public/game.js:1552` still freezes `S.backdropAlpha = 0` on external Stage backdrops
- **What we saw:**
  1. In Build 1 (*Cosmic Crystal Blaster*, [c6-16-b1-photoblaster-desktop-play-active.jpg](shots/c6-16-b1-photoblaster-desktop-play-active.jpg), [c6-16-b1-photoblaster-desktop-play-after20s.jpg](shots/c6-16-b1-photoblaster-desktop-play-after20s.jpg)), across **22 seconds** of keyboard movement + `Space` firing + canvas clicks, `5` UFOs remained undefeated (`2` deaths, `0/3` power cells).
  2. Root cause on `main` (`966671e`): `findAimAssistTarget` (`public/modes/blaster.js` line **476**) checks `diff <= 0.28` (`±16°`), whereas WASD / arrow keys / mobile touch D-pad aim in `45°` (`0.785 rad`) increments — leaving a **`13°` dead zone between every cardinal and diagonal direction** where pressing `Space` / `🔥 Fire` shoots right past nearby unobstructed UFOs!
  3. Also on `main` (`966671e`), `public/game.js` line **1552** (`if (!externalBackdrop && hasDrawableBackdrop && S.backdropAlpha < 1)`) still leaves `S.backdropAlpha = 0` whenever `#stageBackdrop.has-3d` is mounted, and `blaster.js` line **242** returns `false` from `hasExternalDarkStage` whenever `#screen3.stage-light` is active (painting an opaque dark box over light painted worlds despite `blaster.js:1405` already having a translucent `.stage-light` arena veil!).
- **Why it matters:** On laptops (WASD + `Space`) and phones (D-pad + `🔥 Fire`), kids expect pressing `Fire` while facing toward a UFO to reliably lock on within the forward cone.
- **Concrete fix:**
  1. **Chat 4 (`public/modes/blaster.js` lines 242 & 476):** Widen `diff <= 0.28` on line **476** to **`diff <= 0.58` (`±33°`)** within `9.5` tiles when `hasClearLineOfSight` is true (mouse/tap-to-aim passes `useAssist = false` so pointer precision is untouched!), and remove `|| screen3.classList.contains("stage-light")` on line **242** (checking `#stageBackdrop.has-3d` / `#stageBackdropImg.loaded` instead) so `blaster.js:1405`'s translucent veil blends cleanly over light 3D worlds too.
  2. **Chat 1 (`public/game.js` line 1552):** Change `if (!externalBackdrop && hasDrawableBackdrop && S.backdropAlpha < 1)` to `if ((hasDrawableBackdrop || S.backdropExternal) && S.backdropAlpha < 1)` (keeping `drawBackdropImage()` skipped when `externalBackdrop` is true on line 1560).
- **Owner chat:** Chat 4 & Chat 1
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 5. `heroEmoji` in `/api/level` & `/api/adapt` (`lib/gemini.js:355, 462` & `server.js:110` on `main` `966671e`) still allows inanimate props/flags — turning `"turn my hero into a knight"` into a floating shield `"🛡️"` (`Build 3`)
- **What we saw:** In Build 3 (*Lava Island Dragon Rescue*, `390×844` phone), asking Coach **`"make the islands wider and turn my hero into a knight"`** returned `hint: "Sir Knight is ready! The stone islands are wider now—hop up to rescue the baby dragon!"` with **`sprites: { hero: "🛡️" }`** (an inanimate shield prop instead of a knight character, matching C4 Build 3's `"🏴‍☠️"` pirate flag hero).
- **Why it matters:** Both `DEMO.md` Beat 4 and Chat 7's 1-tap Coach chips spotlight hero transformations. On `main` (`966671e`), `lib/gemini.js` lines **355** & **462** only ask for *"Single emoji for the player hero"*, and `sanitizeSpriteEmoji` (`server.js` line **110**) accepts any emoji including shields, weapons, and flags.
- **Concrete fix:**
  1. **Chat 6 (`lib/gemini.js` lines 355 & 462):** Update `heroEmoji` schema descriptions to: `"Single living character, person, creature, animal, robot, or vehicle emoji for the player hero (e.g. 🤺, 🧙, 🦸, 🦖, 🐧, 🚀, 🏎️) — NEVER an inanimate prop, shield 🛡️, weapon ⚔️, or flag 🏴‍☠️/🚩."`
  2. **Chat 6 (`server.js` line 110):** Add `sanitizeHeroEmoji(raw, fallback)` remapping common prop/flag misfires (`"🛡️"|"⚔️"|"🗡️"` → `"🤺"`, `"🏴‍☠️"` → `"🦜"`, `"🚩"|"🏁"|"🏳️"` → `fallback`) on both `/api/level` and `/api/adapt`.
- **Owner chat:** Chat 6
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 6. Coach Adapt (`loadStageBackdropAsync`, `public/app.js:2497–2525, 2924, 3214` on `main` `966671e`) immediately wipes `#stageBackdropImg` (`opacity: 0`) for `2.5–6.5s`, flashing the painted 3D world to blank right after Coach finishes (`c6-42`)
- **What we saw:** In Build 4 (*Candy Island Drift*, [c6-42-b4-gokart-desktop-after-coach.jpg](shots/c6-42-b4-gokart-desktop-after-coach.jpg)), asking Coach `"switch to an icy snow track and make my racer a snowmobile"` called `launchPlay({ showStart: false, openStage: inStageMode })` → `loadStageBackdropAsync(currentLevel)` (`public/app.js` lines **2499–2504** on `main` `966671e`), which **immediately stripped `bgImg.src` and hid `#stageBackdropImg`** (`backdropImgVisible: false, backdropImgOpacity: "0"`), dropping the live Stage back to a bare dark gradient while the new `/api/art` painting generated (`2.56s`).
- **Why it matters:** `DEMO.md` Beat 4 resumes gameplay immediately (`showStart: false`) right after Coach adapts the level; wiping the painted backdrop to blank mid-stage creates a jarring visual pop right when judges are watching the transformation.
- **Concrete fix:**
  In `public/app.js` lines **2497–2525** (`loadStageBackdropAsync(level, { preserveWhileLoading = false })`), pass `{ preserveWhileLoading: !showStart && inStageMode }` from `launchPlay()` (`line 2924`): keep `currentStageBackdropImg` and `#stageBackdropImg.loaded` displayed while awaiting `window.SketchMedia.backdrop(mediaLevel)`, then swap `bgImg.src = img.src` and call `mountStageScene3D(img)` to cross-fade the new world smoothly in-place with zero blank flash!
- **Owner chat:** Chat 7
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 7. Symmetrical 2-lap `Drift Racer` loops still score non-launch boost pads purely by `distCp` (`public/modes/racer.js:933–952` on `main` `966671e`), risking backwards-pointing boost pads on the post-`CP` return leg
- **What we saw:** In Build 4 (*Candy Island Drift*, [c6-42-b4-gokart-desktop-play-active.jpg](shots/c6-42-b4-gokart-desktop-play-active.jpg), [c6-42-b4-gokart-desktop-play-after20s.jpg](shots/c6-42-b4-gokart-desktop-play-after20s.jpg)), `CP` landed at `(12, 3)` and the 3 generated pads (`(4,1)`, `(10,2)`, `(1,7)`) happened to sit closer to `CP` clockwise — **but** inspecting `public/modes/racer.js` lines **933–952** on `main` (`966671e`) confirms `padDirs` STILL has **zero clockwise/counter-clockwise loop-direction term**: any boost pad placed *after* `CP` along the return straightaway (e.g., `(6, 8)` or right-side return leg when `CP` is bottom-center, as in C4 *Tuk-Tuk Night Drift*) has `flowDist` (`distCp`) decreasing **backwards** toward `CP`, aiming `<<<` head-on against the racing loop!
- **Why it matters:** Drift Racer is the #1 Home showcase card and a natural typed prompt (`go-kart`, `F1`, `auto rickshaw`); a backwards return-leg boost pad punishes players for driving the circuit properly.
- **Concrete fix:**
  In `public/modes/racer.js` lines **929–953** (`buildTrackMeta`), compute the launch loop chirality around grid center `(cx, cy)` (`const loopSign = lapsTotal > 1 ? Math.sign((startPos.x + 0.5 - cx) * Math.sin(initAngle) - (startPos.y + 0.5 - cy) * Math.cos(initAngle)) : 0;`), and inside the `CARDINAL_DIRS` loop add `if (loopSign !== 0 && Math.sign((x + 0.5 - cx) * dy - (y + 0.5 - cy) * dx) === loopSign) s += 18;` so every boost pad around a multi-lap circuit flows in one continuous loop direction before and after `CP`.
- **Owner chat:** Chat 2
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **DO NOW**

---

### 8. Exiting Full-Screen Stage (`Escape` / `✕`) to Standard Screen 3 on `1280×800` Desktop slices `.story-card` and `🔊 Listen` in half across the `800px` bottom edge (`c6-15`)
- **What we saw:** Pressing `Escape` to exit Full-Screen Stage on `1280×800` Desktop (*Cloud Hop Ledges*, [c6-15-skyjumper-nonstage-desktop.jpg](shots/c6-15-skyjumper-nonstage-desktop.jpg); Build 1, [c6-16-b1-photoblaster-desktop-after-exit.jpg](shots/c6-16-b1-photoblaster-desktop-after-exit.jpg); Build 4, [c6-42-b4-gokart-desktop-after-exit.jpg](shots/c6-42-b4-gokart-desktop-after-exit.jpg)) renders `#playCanvas` at `780×512` (`y: 164..676px`) + `.play-toolbar` (`y: 699..739px`), slicing `.story-card`'s text and its **`🔊 Listen`** button right across `y = 800px`.
- **Why it matters:** Judges testing `Esc` / `✕` Stage Exit on a `1280×800` screen immediately land on Standard Screen 3 with half-clipped bottom text.
- **Concrete fix:**
  In `public/style.css` (`@media (min-width: 900px)` when `body.is-play-screen:not(.is-stage-mode)`), cap `.board-card canvas#playCanvas, .board-card iframe.arcade-frame { max-height: 448px; width: auto; margin: 0 auto; }` and tighten `.board-card` / `.play-shell` vertical gap by `8px` so the Board, Toolbar, Story, and `🔊 Listen` pill all fit cleanly inside `1280×800` above the fold.
- **Owner chat:** Chat 7
- **Effort:** S
- **Build-time impact:** None (`0 ms`)
- **Suggestion:** **LATER**
