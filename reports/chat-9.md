# Chat 9 Report — Generated Art, Video & 3D Diorama (`s9-media`)

Last updated: 2026-11-28 (Run 2, ~03:21 IST)

## Done

### Run 2 Polish, Resilience, Visual Upgrades & 02:50 Mascot Poses (~02:50–03:21 IST)

0. **5 Transparent Mascot Pose PNGs (`scripts/make-mascots.mjs`, `public/img/mascot-*.png`) — 02:50 user request:**
   - Built reusable one-time generator `scripts/make-mascots.mjs` using `docs/design/mascot-laptop.png` as the visual reference with `gemini-nano-banana-2.1` + headless Chrome edge-seeded pure-white flood-fill (`minC >= 242 && sat <= 14`) with 1 px fringe softening, auto-trim, and `<= 384px` PNG export.
   - Generated, visually inspected, and committed all 5 consistent transparent fairy-cat mascot stickers:
     - `public/img/mascot-cheering.png` (154.5 KB, 352×384) — jumping/cheering with raised paws & golden stars (Win card / celebration)
     - `public/img/mascot-thinking.png` (154.1 KB, 359×384) — full-body tilted head, paw on chin, golden sparkle (Coach drawer / Generating / Review)
     - `public/img/mascot-waving.png` (142.9 KB, 370×384) — friendly full-body wave (Home / Start screen)
     - `public/img/mascot-sad.png` (148.5 KB, 384×295) — adorable puppy-cat eyes retry pose (Lose card / Bad photo tip)
     - `public/img/mascot-pencil.png` (171.6 KB, 377×384) — full-body hugging a chunky purple-and-gold pencil (Create / Draw screen)
   - **How to test:** Open `/img/mascot-cheering.png`, `/img/mascot-thinking.png`, `/img/mascot-waving.png`, `/img/mascot-sad.png`, and `/img/mascot-pencil.png` in a browser on both light lavender and dark backgrounds; confirm crisp transparency and consistent character art. Re-generate any pose optionally with `node scripts/make-mascots.mjs --only=<pose> --force`.

1. **Hardened `lib/media.js` trailer streaming, URI fallback & quota guards:**
   - Added a bounded read-through byte cache (`trailerVideoCache`, max 3 entries, 5-minute TTL) for `GET /api/trailer/:id/video` so multi-request browser `<video>` HTTP `Range` scrubbing/looping doesn't re-fetch the MP4 from Gemini on every chunk, while staying **100% stateless** across Cloud Run instances (cache miss fetches directly via `client.interactions.get(id)`).
   - Added Files API `video.uri` download fallback in `GET /api/trailer/:id/video` (using `x-goog-api-key` header only, never putting the key in URLs or logs, 15 MB cap) so trailers succeed whether Omni returns inline `video.data` or `video.uri`.
   - Fixed hourly cap accounting so failed `POST /api/trailer` starts never consume slots from the 20/hr server cap, latched `primaryKeyAuthFailed` on 401/403 auth errors across all trailer routes (updating `/api/media/status` immediately), and handled `"incomplete"` interaction statuses cleanly.
   - Expanded `THEME_PALETTES` (`detective`, `noir`, `forest`, `meadow`, `desert`, `sunset`, `snow`, `winter`, `galaxy`) and added night-star SVG motifs to `MEDIA_MOCK=1` backdrops.
   - **How to test:** Run backend mock/unit tests against `registerMediaRoutes`: verify 22 failed trailer starts do not trip `hourly_cap`, successful start + poll + `Range: bytes=0-15` (`206`) hits read-through cache, clearing all server state still streams `200 OK` statelessly, and 403 auth errors flip `/api/media/status` to `{ art: false, trailer: false }`.

2. **Upgraded `public/media.js` (`window.SketchMedia`) client performance & caching:**
   - Added automatic client-side downscaling of oversized `sketchDataUrl` style references (> 100 KB → max 384 px JPEG at 0.72 quality) before posting to `/api/art`, shrinking test uploads from ~385 KB to **~36.8 KB** (> 10× smaller on mobile).
   - Added `twist` and a lightweight sketch fingerprint to `makeCacheKey(level)` to prevent cache collisions across different twists/drawings, and bounded client `imageCache` / `dataUrlCache` to 24 LRU entries.
   - Exposed non-rejecting `SketchMedia.ready` promise, fast 0 ms short-circuit when server status explicitly reports `available.art === false`, and optional `{ signal }` (`AbortSignal`) cancellation on `backdrop(level, opts)` and `trailer(level, opts)`.
   - **How to test:** Call `await window.SketchMedia.ready`, fetch `backdrop()` with a large canvas `sketchDataUrl` (verify POST body < 60 KB), confirm identical call returns cached `HTMLImageElement` ref, distinct `twist` triggers a fresh art request, and an aborted `AbortController.signal` resolves `null` with 0 console errors.

3. **Upgraded `public/scene3d.js` (`window.SketchScene3D`) for all viewports, dark themes & GPU resilience:**
   - **Full-bleed aspect-preserving cyclorama:** Replaced fixed plane dimensions with dynamic FOV-based cover scaling (`16×9` concave cyclorama + 1.24× sway margin) and responsive landscape wing spread so there are **zero side/edge gaps** from `390×844` portrait phones to `1920×720` (`2.67:1`) ultrawides and **zero image stretching**.
   - **Race-free zero-flash mount:** Immediately mounts a CSS gradient/image placeholder before lazy-loading `/vendor/three.module.min.js` and merges concurrent `mount(el, ...)` calls in-place (`pendingMount`) instead of aborting/restarting; calling `mount(el, { palette })` without an `image` key now preserves the existing painted backdrop instead of clearing it.
   - **Nocturnal vs. Pastel themes:** Added luminance-aware lighting and an extruded 3D **crescent moon** + muted twilight clouds + twinkling firefly/stardust particles for dark themes (`space`, `lantern`, `lava`, `detective`, `noir`), plus live palette recoloring without texture disposal leaks.
   - **GPU & battery safety:** Added `webglcontextlost` listener that falls back seamlessly to the flat image layer, plus auto-pause when detached from DOM or zero-sized.
   - **How to test:** Mount `SketchScene3D.mount(stageEl, { image, palette })` in Chrome across desktop (`1280×800`), ultrawide (`1920×720`), portrait phone (`390×844`), and dark `space` palette (`#1f273c`); fire two concurrent `mount()` calls on open, dispatch `webglcontextlost`, then `unmount()` — 0 console errors, 1 layer cleanly removed.

4. **Optimized `public/media/hero.jpg` & cleaned `scripts/make-media.mjs`:**
   - Re-encoded `public/media/hero.jpg` to crisp `1280×720` (exact 16:9, quality 0.84), reducing size **5.3× from 794.2 KB to 147.6 KB** for instant Home screen poster load on mobile while keeping full visual clarity (visually verified before/after).
   - Aligned `--resolution` default in `scripts/make-media.mjs` to `"360p"` everywhere so regeneration stays under the 3 MB video cap.
   - **How to test:** Open `/media/hero.jpg` (147.6 KB, 1280×720) and `/media/hero.mp4` (1.92 MB, 640×360, 6.04 s) in Chrome and confirm smooth muted looping playback with matching frame-0 poster.

5. **Run 2 Verification:**
   - Backend unit + mock tests (`lib/media.js`): **ALL PASSED**.
   - Real Chrome tests (`public/media.js`, `public/scene3d.js` across desktop pastel, ultrawide `1920×720`, phone portrait `390×844`, dark space theme, `webglcontextlost`, and `hero.mp4` playback): **ALL PASSED, 0 console/page errors**; visually inspected all screenshots.
   - Visually inspected all 5 generated mascot PNGs (regenerated `thinking` and `pencil` with full-body closed outlines so transparency flood-fill stayed 100% outside the character).
   - `npm test` (`scripts/verify-core.js`): **ALL PASSED**.
   - `npm run smoke -- --port 8089` (desktop `1280×800` + phone `390×844` across all 8 samples + `print.html`): **ALL PASSED, 0 errors**; visually inspected screenshots.

---

### Run 1 Summary (~02:36 IST)
1. **`POST /api/art` and `GET /api/media/status` in `lib/media.js` (+ exact 2 lines in `server.js`):** Primary `gemini-3.1-flash-lite-image` (`512`, 16:9 JPEG, live-verified 123–207 KB in 3.6–12.3 s) with `gemini-nano-banana-2.1` fallback, 20 s timeout, LRU cache, rate limiting, `MEDIA_MOCK=1`, fail-soft HTTP 200 `{ imageDataUrl: null }`.
2. **`public/media.js` (`window.SketchMedia`):** Fail-soft `{ backdrop(level), trailer(level), available: { art, trailer } }` client helper.
3. **Home intro clip (`scripts/make-media.mjs`, `public/media/hero.jpg`, `public/media/hero.mp4`):** Pre-rendered 6.04 s 1.92 MB 16:9 watercolor notebook-comes-alive clip via `gemini-nano-banana-2.1` + `gemini-omni-1.2-flash`.
4. **Stateless on-demand game trailers (`POST /api/trailer`, `GET /api/trailer/:id`, `GET /api/trailer/:id/video`):** 5 s `360p` `gemini-omni-1.2-flash` clips polled statelessly via Gemini interaction ID, HTTP `Range` support, 20/hr server cap & 1-per-visitor lock (live-verified).
5. **3D Storybook Diorama (`public/scene3d.js`, `public/vendor/three.module.min.js`, `public/vendor/LICENSE`):** Vendored Three.js `0.169.0` (687 KB single ESM bundle, no `package.json` edits), lazy-loaded curved cyclorama + extruded paper cutouts + particles + pointer/tilt parallax + reduced-motion & flat fallback.

## Decisions

- **Run 2 — Optimized `public/media/hero.jpg` to 1280×720 JPEG (147.6 KB):** The original 1K poster (794.2 KB, 1376×768) was heavier than needed for a 640×360 Home video poster on mobile. Re-encoding to exact 16:9 `1280×720` cuts mobile download by > 5× with zero visible loss and zero new live API calls.
- **Run 2 — Read-through trailer byte cache (max 3 entries, 5 min TTL):** Keeps Cloud Run 100% stateless across instances (misses fetch directly from Gemini via the interaction ID) while avoiding redundant multi-MB Gemini fetches during browser `<video>` HTTP `Range` probing and looping.
- **Run 2 — Preserve art on palette-only `SketchScene3D.mount(el, { palette })`:** Only replaces or clears the backdrop texture when the `image` property is explicitly provided in `opts`, so live theme-swatch switches in the full-screen stage never wipe out generated art.
- **Run 1 — `image_size: "512"` on `gemini-3.1-flash-lite-image`, `resolution: "360p"` on `hero.mp4`, vendored `three@0.169.0`:** Keeps backdrops under ~250 KB, `hero.mp4` under 3 MB (1.92 MB), and Three.js as a single 687 KB ESM file with MIT `LICENSE`.
- **Run 2 — True transparent PNG cutouts for all 5 mascot poses (`<= 384px`):** Used `gemini-nano-banana-2.1` (`mime_type: "image/jpeg"` — API rejects `image/png` on `response_format`) on pure `#FFFFFF` with `docs/design/mascot-laptop.png` as reference, then applied border-seeded neutral-white flood-fill (`minC >= 242 && maxC - minC <= 14`) so warm cream fur is never touched while outer background becomes cleanly transparent on any light or dark UI surface.
- **Live quota used tonight (cumulative):** 10 live image calls (3 in Run 1 + 7 in Run 2 for the 5 mascot poses including 2 full-body refinements, within ~20 budget) + 3 live video calls (budget 3, none spent in Run 2).

## Requests for other chats

- **Chat 7 (`public/index.html`, `public/app.js`):**
  - **New transparent mascot poses ready in `public/img/` (02:50 user request):**
    - `/img/mascot-waving.png` (Home / Start screen)
    - `/img/mascot-pencil.png` (Create / Draw screen)
    - `/img/mascot-thinking.png` (Coach drawer / Generating / Review)
    - `/img/mascot-cheering.png` (Win card / celebration)
    - `/img/mascot-sad.png` (Lose card / Bad photo tip)
    - All 5 have true transparent backgrounds (no round white badge needed unless desired!) and match `/img/mascot-laptop.png`.
  - Add `<script src="/media.js"></script>` and `<script src="/scene3d.js"></script>` in `public/index.html` (e.g. right after `<script src="/api.js"></script>`). Neither blocks page load (`/vendor/three.module.min.js` is only fetched lazily when `SketchScene3D.mount(...)` runs).
  - Pre-rendered Home intro media is ready at `/media/hero.mp4` (1.92 MB, 6 s, 640×360, muted looping) and `/media/hero.jpg` (147.6 KB, 1280×720 matching frame-0 poster).
  - In the full-screen stage: call `window.SketchScene3D?.mount?.(stageEl, { image: null, palette })` on open, then when `await window.SketchMedia?.backdrop?.(level)` resolves, call `window.SketchScene3D?.mount?.(stageEl, { image: img, palette })` to cross-fade the painted world onto the 3D curved backdrop (if switching theme swatches later, calling `mount(stageEl, { palette: newPalette })` updates colors without clearing the painted art); call `window.SketchScene3D?.unmount?.()` on stage exit.
  - For the optional Win/Lose "🎬 Make a trailer" button, check `window.SketchMedia?.available?.trailer` (or `await window.SketchMedia?.ready`) and call `await window.SketchMedia?.trailer?.(level, { onProgress })` on click — it resolves `{ url }` (playable directly in `<video src={url} controls autoplay loop playsinline>`) or `null` if unavailable.
- **Chat 8 (`README.md`):**
  - Suggested bullet for **"How it uses Gemini 4"**:
    > - **Painted Game Worlds & Intro Video (`gemini-3.1-flash-lite-image`, `gemini-nano-banana-2.1`, `gemini-omni-1.2-flash`):** Image generation paints a soft, low-contrast storybook backdrop for each game asynchronously after Play starts (zero added build latency), and Gemini Omni 1.2 Flash generates the pre-rendered looping Home intro clip plus optional on-demand 5-second game trailers.

## Problems

- None. All Chat 9 items and Run 2 polish are complete, verified with `verify-chat9.mjs`, `npm test`, and `npm run smoke -- --port 8089` (0 errors).
