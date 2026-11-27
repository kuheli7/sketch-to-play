# Chat 4 Report (SketchPad, Doodle Cutout, Space Blaster)

**Branch:** `s4-blaster` | **Port:** `8084` | **Last Run:** Run 3 (2026-11-28 01:46–02:13 IST)

## Done

1. **Full-Screen Drawing Pad (`public/sketchpad.js`) — `window.SketchPad.open(onDone)`**
   - **Run 1:** Built the full-screen drawing overlay styled directly after Screen 3 of `docs/design/3-sketch.png`: soft lavender backdrop, cat-face logo header with back/cancel button, "Sketch Your Game" title with sparkle accent, notebook paper card with binder holes, pink margin line, and toggleable faint grid; Pen, Eraser, Wall Box, Undo, Clear, Grid toggle, and "Generate Game ✨" (Done).
   - **Run 2:** Upgraded logical canvas to exact `4:3` (`960×720`) with height-coupled card width (zero stretching), `O(1)` live stroke drawing via `previewCanvas` + dashed eraser ring, undoable Clear via `{ tool: "clear" }` history marker, tappable symbol-legend ink swatches, keyboard shortcuts (`P`/`E`/`B`/`G`/`Esc`/`Ctrl+Z`), and double-submit lock.
   - **Run 3 polish & fixes:**
     - **Smart legend-swatch tool switching + active ink dot:** Tapping symbol swatches (`Coins`, `Foe`, `P Start`, `F Goal`) automatically switches `Box` or `Eraser` back to `Pen` (while `Walls` preserves `Box` if active), and a crisp colored dot on the Pen button shows the loaded ink color at a glance.
     - **Capture-phase keyboard isolation & focus restoration:** Captures and stops propagation for `Arrow*`, `Space`, `WASD`, and SketchPad shortcuts while open so background game controls never react behind the overlay; saves and restores `document.activeElement` on close with `:focus-visible` rings.
     - **Clear disabled state & interrupted-stroke safety:** Disables `Clear` when no visible ink strokes exist, and cancels any in-flight `currentStroke` cleanly on `Undo`, `Clear`, or `Done`.
   - **How to test:** Call `SketchPad.open(b => console.log(b))`, verify Clear/Undo start disabled, verify Arrow/Space don't leak behind the pad, switch Box → Coins (auto-switches to Pen + updates ink dot), test Clear → Undo recovery, click "Generate Game ✨", and verify a `960×720` white-paper `image/png` Blob (and `null` on Cancel). Verified on 390×844 phone and 1280×800 desktop in real Chrome.

2. **Doodle Sprite Cutout (`public/doodle.js`) — `window.SketchDoodle.cutout(source, box)`**
   - **Run 1:** Built normalized `[ymin, xmin, ymax, xmax]` (`0..1000`) cropper for `File`, `Blob`, URL/data URL, `HTMLImageElement`, `HTMLCanvasElement`, and `ImageBitmap`, outputting a centered square transparent canvas `<= 128×128` (or `null` for blank/invalid boxes).
   - **Run 2:** Added 2×2 corner illumination plane (`estimatePaperField`) for uneven desk shadows in phone photos, and 8-connected stray border wall-slice pruning (`pruneBorderArtifacts`).
   - **Run 3 upgrades:**
     - **Halo-free edge color-bleeding (`decontaminateEdges`):** Propagates interior opaque ink RGB into anti-aliased fringe and low-chroma paper-blend rim pixels touching transparent background, completely eliminating the bright 1px halo previously visible around shadowed phone-photo cutouts on dark backgrounds (visually verified on `shadow-cat` over `#291B54` with `halo=0`).
     - **Stronger pale ruled/margin-line suppression:** Dampens chroma/distance weight for pale pastel lines near local paper brightness while keeping vivid markers and graphite pencil sketches crisp (verified on a new `pencil-star` graphite sketch over blue ruled lines + pink margin line, plus all 3 `samples/*.png`).
   - **How to test:** Call `await SketchDoodle.cutout("/samples/2-kid-rough-doodle.png", [200, 180, 360, 290])` and inspect over both light lavender and `#291B54` dark backgrounds, or pass into `game.setHeroImage(cutout)`. Verified in real Chrome across 10 test cases (including shadowed lined-paper cat, pencil star on ruled paper with pink margin, `samples/*.png`, and blank/invalid boxes).

3. **Space Blaster Upgrade (`public/modes/blaster.js`)**
   - **Run 1:** Added 2-wave UFO battles with Wave 2 Commander mini-boss, telegraphed dodgeable enemy plasma shots, hit flashes + shockwaves + recoil + HP pips, Triple-Laser power-up drop, `api.drawHero` support, `api.shake`/`api.flash`, and `SketchSFX` integration.
   - **Run 2:** Added corridor-aware UFO steering, distinct Wave 2 spawns, corner-peek laser spawn fix, subtle `±14°` keyboard/D-pad aim assist, vector status pill, high-contrast `3×` crystal, Commander shield ring & banner, thruster trails, kill-streak popups, and emerald Warp-Gate guide chevron.
   - **Run 3 upgrades, Chat 1 integration & User Request (02:10 — Starfield + Asteroids):**
     - **Complete Deep-Space Starfield & Asteroid Cover visual overhaul (answers the user's 02:10 request):**
       - Added `drawBackground` rendering a full-canvas midnight-indigo nebula sky with 3-layer drifting/twinkling starfield, 4-point star glints, and a sleek glowing cyan scanner perimeter with corner brackets — completely eliminating the maze grid floor and grey border wall box while keeping the exact same collision grid underneath.
       - Replaced all `#` wall blocks in `drawTile` with organic 3D faceted, cratered space asteroids (`drawAsteroidRock`) for interior cover and sparse floating space-rock pebbles along the outer asteroid belt.
       - Upgraded all entities for deep-space neon glow: luminous electric gold Power Cells (`o`), shielded crimson Warp Gate with remaining-foes counter → swirling emerald-cyan hyperspace Warp Portal (`F`), neon cyan/amber player laser bolts, bright `#5CEEFF` aim chevron, glowing white sticker halo for `S.heroImage` kid doodle cutouts, and frosted dark-indigo glass HUD pill.
     - **Fair opening grace & smart enemy firing:** Holds enemy shots until the player's first move/fire/tap (or `3.0s` idle grace) so nobody dies before touching controls (`idleDeaths=0` verified in Chrome), requires clear line-of-sight before UFOs charge/fire (no wasted wall-shots), and caps active enemy plasma orbs (`4` in Wave 1, `5` in Wave 2) for kid-friendly dodgeability.
     - **Migrated HUD pills & Wave Banner to `drawOverlay`:** Uses Chat 1's `drawOverlay` hook in `public/game.js` so particles and floating popups never obscure the status pill or wave banners; removed redundant `sfx("hurt")`/`sfx("win")`/`api.flash` calls now handled centrally by `game.js`'s `triggerDeath`/`triggerWin`.
   - **How to test:** Play the `star-blaster` sample on desktop or phone (`npm run smoke -- --port 8084` passed with 0 errors across all 8 samples on both desktop 1280×800 and phone 390×844 against the merged Chat 7 UI; `verify-chat4.mjs` also verified end-to-end `SketchDoodle.cutout` → `game.setHeroImage` inside the deep-space Starfield Blaster).

## Decisions

- **4:3 SketchPad canvas (`960×720`) with height-coupled card width:** Matches `docs/design/3-sketch.png`, gives comfortable vertical room on 390×844 phones, and guarantees zero horizontal stretching.
- **Undoable Clear via `{ tool: "clear" }` history marker & smart legend-swatch tool switching:** Prevents accidental data loss and prevents kids from drawing colored boxes when tapping Coin/Foe/P/F swatches.
- **Capture-phase keyboard isolation in SketchPad:** Stops `Arrow*`/`Space`/`WASD` from reaching background game listeners if SketchPad is opened after playing a game.
- **Edge color-bleeding (`decontaminateEdges`) over naive alpha subtraction in SketchDoodle:** Completely eliminates dark-background white/gray halos around anti-aliased strokes on shadowed phone photos while preserving crisp anti-aliasing.
- **Opening fire grace + line-of-sight check + foe-bullet cap in Space Blaster:** Prevents pre-input deaths during demos/live judging (matching the live testing feedback) while keeping the arena lively from frame 1.
- **Deep-space starfield + cratered asteroids with zero border wall box in Space Blaster:** Directly addresses the user's 02:10 request so Space Blaster immediately reads as an arcade space shooter while preserving 100% of the underlying grid, cover collision, and solvability guarantees.
- **White sticker halo behind `S.heroImage` in Space Blaster:** Ensures a kid's dark-ink hand-drawn hero stands out clearly against the deep-space nebula starfield.

## Requests for other chats

- None right now. `SketchPad.open(onDone)` and `SketchDoodle.cutout(source, box)` match all shared contracts in `SESSIONS.md` and `PARALLEL_BUILD.md`, and `blaster.js` integrates cleanly with Chat 1's updated `game.js` (`drawOverlay`, `api.drawHero`, `triggerDeath`, `triggerWin`).

## Problems

- None. Custom Playwright verification (`verify-chat4.mjs`) and `npm run smoke -- --port 8084` both passed with 0 console/page errors across desktop (1280×800) and phone (390×844).
