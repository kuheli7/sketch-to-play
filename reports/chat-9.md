# Chat 9 Report — Generated Art, Video & 3D Diorama (`s9-media`)

Last updated: 2026-11-28 (Run 7, ~06:55 IST)

## Done

### Run 7 — Full-Scenery 3D Cyclorama Framing, Sculptural Origami Paper Cutouts & Media Hardening (~06:11–06:55 IST)

1. **Full-Scenery Desktop & Portrait 3D Cyclorama Framing + Flat-Fallback Parity (`public/scene3d.js`):**
   - Fixed a major desktop visual crop where the previous `1.24×` overscan plus `+1.37` forward `zCurve` magnification zoomed `16:9` paintings by `~1.54×` on `1280×800` laptops, pushing most Gemini-painted perimeter scenery (desert mesas, botanical branches, coral fans, pastel ringed Saturn, fairytale castle spires, hanging parlor lanterns) off-screen.
   - Softened `createCurvedBackdropGeometry()` (`zCurve = nx² × 0.58 + ny² × 0.14`) and replaced generic overscan in `applyArtMeshScale()` with exact edge-aware frustum projection (`distSide` / `distTop` × `1.065` sway-safe margin, plus a capped `1.12×` aspect-harmony fit on `16:10`/`4:3` displays), bringing ~94% of each painted world onto the visible wings while staying 100% seam-free across extreme 4-corner pointer sweeps.
   - Refined portrait phone reframing in `buildPortraitBackdropCanvas()` (`bleedPad` tightened from `7.2%` to `3.2%`, `1.18×` vertical crown/foreground band presence) so mesas, coral, kelp, castle spires, and lantern arches sit clearly below the top HUD and above the bottom touch controls, and added automatic portrait wash re-framing on live Coach palette swaps (`recolorScene()`).
   - Upgraded `mountFlatFallback()` (used when WebGL is unavailable or context is lost) to use the same portrait-aware reframing + resize handling so non-WebGL phones get identical storybook framing.
   - **How to test:** Run `node test-results/verify-chat9-run7.mjs` and `npm run smoke -- --port 8089`; visually compare `test-results/desktop-turbo-drift-play.png`, `desktop-sky-jumper-play.png`, `desktop-pearl-reef-play.png`, `desktop-star-blaster-play.png`, `desktop-manor-detective-play.png`, `desktop-flappy-dragon-play.png`, and `phone-*-play.png`.

2. **Sculptural 3D Paper-Craft Cutouts & Rim Lighting (`public/scene3d.js`):**
   - Carved openwork arched windows into `createPaperShape("lantern")` and central paper-cutout veins into `createPaperShape("leaf")` with deeper `3`-segment bevels (`depth: 0.045`, `bevelSegments: 3`).
   - Rebalanced diorama lighting (lowered washout `ambient`/`emissiveIntensity`, strengthened warm top-left key light, added opposing cool-pastel rim `DirectionalLight`) and refined portrait cutout proportions (`lantern` & `space` moods) so floating 3D paper charms show tactile origami bevel depth without crowding the painted scenery.
   - **How to test:** Inspect `test-results/desktop-manor-detective-play.png`, `phone-manor-detective-play.png`, `desktop-sky-jumper-play.png`, and `phone-sky-jumper-play.png`.

3. **Backend Theme Aliases, Palette-Aware Trailers & `no-store` Poll Headers (`lib/media.js`):**
   - Added `res.set("Cache-Control", "no-store")` on `POST /api/art`, `POST /api/trailer`, and `GET /api/trailer/:id` so Cloud Run / CDN / mobile proxies never serve stale cached `"in_progress"` trailer poll ticks.
   - Added `THEME_ALIASES` + `canonicalizeTheme()` + `resolveThemeSceneHint()` mapping 30+ Gemini/Coach theme aliases (`ice/frost/crystal/arctic`, `volcano/magma`, `underwater/reef/beach`, `spooky/haunted`, `garden/orchard`, `kingdom`, `bakery`, etc.) and honoring strong title/story world cues on default-`pastel` built-in modes (so a backyard *Treehouse Splash Blaster* paints botanical scenery instead of generic deep space).
   - Wired `palette` + `resolveThemeSceneHint()` into `buildTrailerPrompt()` so text-only or fallback trailers harmonize with the game's world and palette.
   - **How to test:** Run `node test-results/verify-chat9-run7.mjs` (verifies `Cache-Control: no-store`, `crystal`/`spooky`/`underwater` aliases, pastel blaster garden inference, and palette-aware trailer prompts).

4. **Client Sketch Style-Reference Recovery & Non-Cached Trailer Polls (`public/media.js`):**
   - Updated `resolveSketchUrl(level)` so non-sample levels automatically recover the active uploaded/drawn sketch from Screen 2's `#sketchPreviewCard:not(.no-photo) #stampPhotoBox img[src^="data:image/"]` when the caller omits `level.sketchDataUrl` (resolving Critique 3 Issue #8's missing sketch style reference on photo builds immediately, while strictly skipping built-in static samples).
   - Passed `cache: "no-store"` on `/api/media/status` and `/api/trailer/:id` fetches.
   - **How to test:** Run `node test-results/verify-chat9-run7.mjs` (verifies DOM sketch auto-recovery for custom levels and static-world isolation for built-in samples).

5. **Run 7 Verification:**
   - Syntax check (`node --check` on all 5 owned scripts): **PASS**.
   - `npm test` (`scripts/verify-core.js`): **ALL PASSED**.
   - `node test-results/verify-chat9-run7.mjs`: **ALL PASSED (0 errors)** — backend checks + real Chrome desktop 4-corner pointer sweep, phone portrait framing + Coach palette swap, WebGL-less flat fallback portrait reframing, and DOM sketch recovery.
   - `npm run smoke -- --port 8089` (desktop + phone across all 11 samples + `print.html`, spending `0` live image/video calls): **ALL PASSED, 0 errors**; visually inspected 12 updated desktop & phone screenshots.

---

### Earlier Runs Summary
- **Run 6 (~05:34–06:06 IST):** Portrait-aware 3D cyclorama reframing (`buildPortraitBackdropCanvas`), orientation-flip texture swapping, 20-theme art prompts, cached static asset probes, `title::theme::gameMode` static world matching, in-flight backdrop await for trailers.
- **Run 5 (~04:55–05:30 IST):** Exported `mascotPoses` alongside `mascots` (lighting up all 5 transparent mascot poses), generated 7 pre-rendered showcase world backdrops (`public/media/worlds/*.jpg`) with instant static fast-path, added `lantern` 3D paper-craft mood and `palettesEqual` guard.
- **Run 4 (~03:55–04:45 IST):** World-matched 3D diorama moods (`space`, `ocean`, `nature`, `warm`, `dreamy`), single shared `WebGLRenderer`, `X-Forwarded-For` Cloud Run multi-visitor trailer isolation, 12 MB byte cap on `artCache`, custom-genre art prompts, client trailer cache & `sketchmedia:ready` event.
- **Run 3 (~03:28–03:48 IST):** Plug-and-play `public/media.js` handshake, in-place `SketchScene3D.setImage()` & `setPalette()`, full-body `public/img/mascot-sad.png`, luminance-aware prompts & RFC 7233 `HEAD`/suffix ranges on `/api/trailer/:id/video`.
- **Run 2 (~02:50–03:21 IST):** 5 transparent mascot pose PNGs (`scripts/make-mascots.mjs`, `public/img/mascot-*.png`), hardened `lib/media.js`, client sketch downscaling, dynamic FOV cyclorama, `hero.jpg` optimization.
- **Run 1 (~02:36 IST):** `POST /api/art`, `GET /api/media/status`, `public/media.js`, Home intro `hero.mp4` (1.92 MB, 6s) & `hero.jpg` (`scripts/make-media.mjs`), stateless on-demand `/api/trailer`, vendored Three.js `0.169.0` & `public/scene3d.js`.

## Decisions

- **Run 7 — Edge-aware `1.065×` cyclorama scaling with capped `1.12×` aspect-harmony fit:** Replacing the uniform `1.24×` overscan + steep `+1.37` forward curve revealed all outer Gemini-painted scenery on both `16:10` laptops (`1280×800`) and `16:9` monitors while still keeping >2.5× safety margin over the `±2.2%` max pointer parallax.
- **Run 7 — Zero live image/video API calls spent:** Preserved the remaining ~2 image call headroom inside the ~20-call budget (`18/20` image calls, `3/3` video calls cumulative tonight).
- **Run 7 — Safe DOM fallback for `sketchDataUrl` in `public/media.js`:** Recovers the uploaded/drawn sketch from `#sketchPreviewCard:not(.no-photo) #stampPhotoBox img[src^="data:image/"]` only for non-sample levels, ensuring photo builds already pass their sketch style reference to `/api/art` without touching `public/app.js` or leaking onto sample cards.

## Requests for other chats

- **Chat 7 (`public/app.js`):** *(Optional nice-to-have)* Everything works cleanly out of the box now (including automatic sketch style-reference recovery for photo builds!). Optionally passing `theme: levelRef.theme, gameMode: levelRef.gameMode` alongside `{ image, palette }` to `SketchScene3D.mount()` and `sketchDataUrl: uploadedDataUrl` to `SketchMedia.backdrop()` keeps both contracts explicit.
- **Chat 8 (`README.md`):**
  - Suggested bullet for **"How it uses Gemini 4"**:
    > - **Painted Game Worlds, Mascots & Intro Video (`gemini-3.1-flash-lite-image`, `gemini-nano-banana-2.1`, `gemini-omni-1.2-flash`):** Image generation paints a soft, low-contrast storybook backdrop for each game asynchronously after Play starts (zero added build latency, with 7 instant pre-rendered showcase worlds and a lazy Three.js 3D paper-craft diorama adapted for both desktop widescreen and portrait phones) and renders 5 transparent mascot poses, while Gemini Omni 1.2 Flash generates the pre-rendered looping Home intro clip plus optional stateless on-demand 5-second game trailers.

## Problems

- None. All Chat 9 items plus Run 7 full-scenery 3D cyclorama framing, sculptural openwork paper cutouts & rim lighting, WebGL-less flat fallback portrait parity, theme aliases, `no-store` trailer poll headers, and automatic sketch style-reference recovery are complete and verified with `npm test`, `test-results/verify-chat9-run7.mjs`, and `npm run smoke -- --port 8089` (0 errors).
