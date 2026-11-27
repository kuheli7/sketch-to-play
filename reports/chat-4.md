# Chat 4 Report (SketchPad, Doodle Cutout, Space Blaster)

**Branch:** `s4-blaster` | **Port:** `8084` | **Last Run:** Run 4 (2026-11-28 02:14–02:42 IST)

## Done

1. **Full-Screen Drawing Pad (`public/sketchpad.js`) — `window.SketchPad.open(onDone)`**
   - **Run 1–3:** Full-screen lavender notebook overlay matching `docs/design/3-sketch.png` with exact `4:3` (`960×720`) canvas, height-coupled card width, `O(1)` live stroke preview, Pen/Eraser/Wall Box/Undo/undoable Clear/Grid toggle, tappable symbol-legend ink swatches with active ink dot, and white-paper `image/png` Blob export.
   - **Run 4 fixes & polish (answers Chat 7 Round 2 request + real modal-focus bug):**
     - **Fixed active Pen/Grid hover specificity bug (Chat 7 Round 2 request):** `.sp-tool-btn:hover:not(:disabled)` `(0,3,0)` previously beat `.sp-tool-btn.active` `(0,2,0)`, turning the active Pen button white-on-white whenever the pointer stayed over it right after clicking `#quickDrawBtn` on phones. Scoped hover rules to `:not(.active)` and explicitly styled `.sp-tool-btn.active, .sp-tool-btn.active:hover:not(:disabled)` with `#6B36D6` fallback + deep-purple gradient + `#FFFFFF` text/icon (and preserved lavender active styling on hovered `.sp-pill-btn.active` and `.sp-legend-btn.active`).
     - **Fixed modal focus leak on `Space`:** Moved keyboard focus into `.sp-overlay` (`tabIndex = -1`) on open and called `preventDefault()` on `Arrow*` keys and non-button `Space` presses so pressing `Space` after opening via `#quickDrawBtn` can never re-trigger the background button and wipe an in-progress drawing.
     - **Typography, compact phone layout, accessibility & Redo:** Matched Chat 7's `Plus Jakarta Sans` + `DM Sans` headings (instead of serif fallback), added `@media (max-height: 700px)` rules so compact `375×667` phones fit with zero scrolling, synced `aria-pressed` on tool/legend buttons, refined `.sp-ink-dot` contrast, and added `Ctrl+Shift+Z` / `Ctrl+Y` redo support.
   - **How to test:** On a `390×844` phone viewport, click `#quickDrawBtn` ("Draw here"), hover directly over the Pen button, and verify it renders crisp white icon/label on deep purple (never white-on-white); test pressing `Space` and `ArrowRight` while open (must not leak or reset canvas); test `Clear` → `Undo` → `Ctrl+Shift+Z` Redo → `Ctrl+Z` Undo → "Generate Game ✨" (`960×720` white-paper PNG Blob). Verified in real Chrome on `390×844`, `375×667`, and `1280×800`.

2. **Doodle Sprite Cutout (`public/doodle.js`) — `window.SketchDoodle.cutout(source, box)`**
   - **Run 1–3:** Normalized `[ymin, xmin, ymax, xmax]` (`0..1000`) cropper with 2×2 corner illumination plane (`estimatePaperField`), edge color-bleeding (`decontaminateEdges`, halo-free on dark backgrounds), 8-connected stray border wall-slice pruning (`pruneBorderArtifacts`), and centered square transparent canvas output (`<= 128×128` or `null`).
   - **Run 4 upgrades:**
     - **White-balance-invariant paper-relative chroma (`relChroma`):** Replaced raw RGB saturation with chroma relative to the local bilinear paper color (`max(dr,dg,db) - min(dr,dg,db)`), so strongly yellow/warm indoor lamp-lit notebook photos strip cleanly to 100% transparent without leaving yellow paper residue, while keeping pale-line suppression targeted (`relChroma < 48`) so bright yellow marker details (like golden eyes/coins) remain crisp and opaque.
     - **Additive object-box support:** `parseBox` accepts both standard `[ymin, xmin, ymax, xmax]` arrays and `{ ymin, xmin, ymax, xmax }` objects safely.
   - **How to test:** Run `SketchDoodle.cutout` on `samples/*.png`, shadowed lined-paper drawings, pencil sketches, and warm yellow lamp-lit paper (`warm-lamp` verified at `108×108`, `halo=0`, golden eyes intact, yellow paper stripped cleanly).

3. **Space Blaster (`public/modes/blaster.js`)**
   - **Run 1–3:** 2-wave UFO battles with Wave 2 Commander mini-boss, telegraphed dodgeable enemy plasma shots, hit flashes/shockwaves/shake, Triple-Laser `3×` power-up + Rapid-Fire cells, deep-space 3-layer twinkling starfield with cratered 3D asteroids and zero maze border box (answering the 02:10 user request), `api.drawHero` with white sticker halo for kid doodle cutouts, `drawOverlay` HUD pills/wave banner, and `SketchSFX` audio.
   - **Run 4 upgrades (includes 02:20 muted palette + backdrop-clear & 02:35 2.5D depth requests):**
     - **Muted low-saturation cosmic palettes + backdrop-clear support (02:20 request):** Softened all theme-responsive space palettes (`default`, `lava`/`terracotta`, `moss`/`jungle`, `ocean`/`coastal`, `candy`) to dusty low-saturation tones that harmonize with the full-screen stage; when an external painted backdrop is active (`S.backdrop || S.backdropImage || S.hasBackdrop || api.hasBackdrop?.()`), `drawBackground` leaves the sky transparent and renders only a subtle twinkling star shimmer + scanner brackets so generated art shows cleanly behind the starfield (`[verify:blaster-backdrop-clear] OK`).
     - **2.5D top-left-lit depth look (02:35 request):** Upgraded `drawAsteroidRock` with a soft bottom-right drop shadow, darker extruded 2.5D side/bottom rock face, and lighter top-left-lit plateau face with bevel rim and craters; added soft floating drop shadows beneath the player ship, UFO foes, and Power Cells, plus gentle hover bob on both ship and foes with zero camera tilt.
     - **Pre-input patrol fairness guard:** During the opening grace window (`!S.blasterPlayerActed && S.blasterElapsed < 3.0`), patrolling UFOs now also steer away from the stationary ship if approaching within `1.85` tiles (in addition to holding fire), making pre-input deaths impossible while keeping space dynamic from frame 1.
     - **Arcade juice & visual polish:** Upgraded UFO foes with luminous muted underglow auras, translucent energy pods, and dashed charge-up aiming sightlines; added animated plasma thruster flames, firing kickback recoil, and orbiting power-up sparks to the player ship; added asteroid laser-impact spark rings, subtle periodic shooting stars, `Plus Jakarta Sans` wave banners, and a `"SECTOR CLEAR • ENTER GATE"` status pill for custom 0-foe levels.
   - **How to test:** Play `star-blaster` on desktop (`1280×800`) and phone (`390×844`) via `npm run smoke -- --port 8084` (**0 errors** across all 8 samples + `print.html`) and verify 2.5D asteroids, muted palette, backdrop transparency check, Commander wave, lava-themed 0-foe sector clear, and `SketchDoodle.cutout` → `game.setHeroImage` integration.

## Decisions

- **Scope SketchPad `:hover` rules to `:not(.active)` + explicit active hover gradient:** Directly fixes Chat 7's Round 2 finding (white-on-white Pen button on phone open) and prevents the same specificity collision on the active Grid and legend buttons.
- **Move keyboard focus into `.sp-overlay` on SketchPad open:** Follows accessible modal dialog semantics and prevents `Space` from activating `#quickDrawBtn` behind the overlay.
- **Paper-relative chroma (`relChroma`) with targeted pale-line dampening (`relChroma < 48`):** Makes `SketchDoodle.cutout` robust under warm indoor lamp lighting at hackathon venues without erasing bright yellow/gold marker details.
- **Pre-input UFO proximity steering, muted 2.5D space aesthetics & flexible backdrop detection in Space Blaster:** Guarantees zero unfair pre-input deaths during live demos, fulfills the 02:20 muted-palette + clear-when-backdrop-set contract (checking `S.backdrop`, `S.backdropImage`, `S.hasBackdrop`, and `api.hasBackdrop?.()` so it integrates cleanly as soon as Chat 1 merges `setBackdrop`), and adds tactile 2.5D top-left-lit depth to asteroids and floating sprites without tilting controls.

## Requests for other chats

- None. Chat 7's Round 2 request for `public/sketchpad.js` is fixed and verified in real Chrome (`#quickDrawBtn` → hovered Pen button on `390×844` phone).

## Problems

- None. `node --check`, `test-results/verify-chat4.mjs` (SketchPad on `390×844`, `375×667`, `1280×800`; 11 Doodle cutout cases including warm-lamp & shadowed paper; Space Blaster gameplay, doodle hero, and lava 0-foe sector), and `npm run smoke -- --port 8084` all passed with **0 console/page errors**.
