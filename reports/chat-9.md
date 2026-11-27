# Chat 9 Report — Generated Art & Video (`s9-media`)

Last updated: 2026-11-28 (Run 1, ~02:36 IST)

## Done

1. **`POST /api/art` and `GET /api/media/status` in `lib/media.js` (+ exact 2 lines in `server.js`):**
   - Wired `import { registerMediaRoutes } from "./lib/media.js";` and `registerMediaRoutes(app, { rateLimit: apiRateLimit });` in `server.js` (zero changes to `/api/level`, zero added build time).
   - `POST /api/art` takes `{ title, story, theme, gameMode, palette, twist?, sketchDataUrl? }` and returns `{ imageDataUrl, model, ms }`.
   - Uses `gemini-3.1-flash-lite-image` (`aspect_ratio: "16:9"`, `mime_type: "image/jpeg"`, `image_size: "512"`) as the fast primary model, falling back to `gemini-nano-banana-2.1` (`image_size: "1K"`), inside a strict 20 s total timeout budget.
   - Prompts for soft, muted, low-contrast storybook gouache/watercolor scenery framing the outer edges with a calm open center and zero text, optionally echoing the kid's `sketchDataUrl`.
   - In-memory LRU cache (max 60 entries) keyed by SHA-256 of normalized inputs, plus in-flight request deduplication and Express `apiRateLimit`.
   - Fails soft everywhere: on any error, timeout, missing key, auth error, or backup key active (`getActiveKeySlot() === "backup"`), returns HTTP 200 `{ imageDataUrl: null, model: null, ms }`. Never logs keys, headers, or full requests.
   - `MEDIA_MOCK=1` returns a lightweight theme/palette-tinted SVG backdrop data URL (`model: "media-mock"`) with zero Gemini calls.
   - **Live test results (3 live image calls used tonight):**
     - `gemini-3.1-flash-lite-image` (`512`, text only): **207.2 KB** JPEG in **12.3 s**.
     - `gemini-3.1-flash-lite-image` (`512`, with `samples/2-kid-rough-doodle.png` reference): **123.6 KB** JPEG in **3.6 s**.
   - **How to test:**
     - Mock: start server with `MEDIA_MOCK=1` and `POST /api/art` with `{ title, story, theme, gameMode, palette }` → returns HTTP 200 `{ imageDataUrl: "data:image/svg+xml;base64,...", model: "media-mock" }`.
     - Live: `POST /api/art` with `{ title: "Sunny Notebook Quest", theme: "pastel", gameMode: "quest" }` → returns HTTP 200 `{ imageDataUrl: "data:image/jpeg;base64,...", model: "gemini-3.1-flash-lite-image", ms }` under 20 s and ~120–210 KB; second identical call returns `cached: true` in < 2 ms.

2. **`public/media.js` (`window.SketchMedia`):**
   - Exposes `window.SketchMedia = { backdrop(level), trailer(level, opts), available: { art, trailer } }`.
   - Never throws and resolves `null` on any network error, timeout (22 s), invalid input, or unavailable server status.
   - Caches loaded `HTMLImageElement` backdrops client-side (with in-flight deduplication) and remembers generated `artDataUrl` per level so `trailer(level)` automatically animates that game's art.
   - Non-blocking startup sync with `GET /api/media/status` updates `available.art` and `available.trailer` in place.
   - **How to test:** Load `/media.js` in the browser console (or after Chat 7 adds the script tag), call `await window.SketchMedia.backdrop({ title: "Lantern Meadow", theme: "moss", gameMode: "platformer" })` → resolves an `HTMLImageElement` with `naturalWidth > 0`; calling `await window.SketchMedia.backdrop(null)` resolves `null` with zero console errors.

3. **Pre-rendered Home-page intro clip (`scripts/make-media.mjs`, `public/media/hero.jpg`, `public/media/hero.mp4`):**
   - `scripts/make-media.mjs` generates `public/media/hero.jpg` via `gemini-nano-banana-2.1` (16:9 cozy grid-paper notebook doodle blooming into a pastel game world, no text) and uses it as the first-frame reference for `gemini-omni-1.2-flash` (`duration: "6s"`, `resolution: "360p"`, `aspect_ratio: "16:9"`) to create `public/media/hero.mp4`.
   - Skips existing files unless `--force` is passed so video quota isn't spent accidentally.
   - Saved and verified in Chrome:
     - `public/media/hero.jpg`: 794 KB, 16:9 poster matching frame 0 seamlessly.
     - `public/media/hero.mp4`: **1.92 MB** (under 3 MB cap), **6.04 s**, 640×360, single unbroken shot showing the pencil badger hopping up the lavender staircase collecting glowing coins while clouds and sparkles drift, zero text.
   - **How to test:** Open `/media/hero.jpg` and `/media/hero.mp4` from the running server; verify `hero.mp4` plays muted in a loop with zero glitches and matches `hero.jpg` as poster. Re-generation (optional, uses 1 image + 1 video call): `node scripts/make-media.mjs --force`.

4. **Stateless on-demand game trailers (`POST /api/trailer`, `GET /api/trailer/:id`, `GET /api/trailer/:id/video`):**
   - Starts a 5 s `360p` `16:9` clip via `gemini-omni-1.2-flash` with `background: true, store: true` from the game's generated art (triggered only on button press via `SketchMedia.trailer(level)`).
   - Returns Gemini's own interaction ID (`v1_...`) and polls statelessly via `client.interactions.get(id)` — zero in-memory job map, safe across Cloud Run instances.
   - `GET /api/trailer/:id/video` streams `video/mp4` statelessly with HTTP `Range` (`206 Partial Content` / `Accept-Ranges: bytes`) for iOS Safari compatibility.
   - Enforces hard caps: max 20 trailer starts per server per rolling hour, and max 1 active trailer per visitor IP (with 2-minute TTL lock). Fails soft with HTTP 200 `{ status: "unavailable" }` on any error, backup key, or cap.
   - **Live test result (video call #3 of 3 tonight):** Started in 3.4 s, cleared all server memory before polling to prove statelessness, completed in ~16 s, streamed 1.46 MB `video/mp4` (`200 OK`).
   - **How to test:** With `MEDIA_MOCK=1`, `POST /api/trailer` returns `{ status: "completed", url: "/media/hero.mp4" }`. Live: `POST /api/trailer` with `{ title, story, theme, gameMode, artDataUrl }` returns `{ id, status: "in_progress" }`, poll `GET /api/trailer/:id` until `{ status: "completed", url }`, then load `url` in a `<video>` element.

5. **3D Storybook Diorama (`public/scene3d.js`, `public/vendor/three.module.min.js`, `public/vendor/LICENSE`) — 02:35 user request:**
   - Vendored official Three.js `0.169.0` (`build/three.module.min.js`, 687 KB single self-contained ESM bundle) + MIT `LICENSE` into `public/vendor/` via `npm pack three@0.169.0` (zero changes to `package.json` or `package-lock.json`).
   - Built `public/scene3d.js` exposing `window.SketchScene3D = { mount(el, { image, palette }), unmount() }`.
   - Lazy-loads `/vendor/three.module.min.js` only when `mount()` is first called (zero 3D download on Home/Create/Review).
   - Renders a gently curved cyclorama backdrop (smooth gradient immediately, then cross-fades generated art texture when `image` arrives or when `mount()` is called again on the same container), framed by extruded 3D pastel paper-doodle cutouts (clouds, stars, diamonds) around the perimeter wings (auto-adapted for portrait phone vs. landscape desktop) and soft drifting glow particles at multiple depths.
   - Smooth camera breathing sway + damped pointer parallax (`pointermove`) + mobile tilt parallax (`deviceorientation`).
   - Performance & accessibility: pauses automatically on `visibilitychange`, caps mobile/coarse-pointer viewports to 30 fps (`dpr <= 1.5`), honours `prefers-reduced-motion` (renders one static diorama frame and stops RAF), always prepends with `pointer-events: none; z-index: 0` so it never covers or blocks the game, and falls back cleanly to a flat gradient + `<img>` if WebGL is missing.
   - **How to test:** Load `/scene3d.js` in the browser and call `await window.SketchScene3D.mount(stageEl, { image, palette })` → mounts WebGL diorama (`{ mode: "webgl" }`), reacts to pointer movement, unmounts cleanly with `window.SketchScene3D.unmount()`. With WebGL disabled, falls back cleanly to `{ mode: "flat" }`.

6. **Verification completed:**
   - Unit & mock tests (`MEDIA_MOCK=1`, primary→fallback model chain, cache hit, missing key fail-soft, stateless trailer poll + HTTP Range `206` + 1-per-visitor lock + 20/hr cap): **ALL PASSED**.
   - Real Chrome browser test of `public/media.js` (`SketchMedia.available`, `backdrop`, client cache hit, `trailer`, static `/media/hero.jpg` & `/media/hero.mp4`): **0 console/page errors**.
   - Real Chrome WebGL test of `public/scene3d.js` (desktop 1280×800 + portrait phone 390×844 + `prefers-reduced-motion: reduce` + no-WebGL flat fallback + clean `unmount()`): **0 console/page errors**, visually inspected screenshots.
   - `npm run smoke -- --port 8089` (desktop 1280×800 + phone 390×844 across all 8 samples + `print.html`): **0 errors**, visually inspected screenshots.
   - `npm test` (`scripts/verify-core.js`): passed.

## Decisions

- **`image_size: "512"` on `gemini-3.1-flash-lite-image` (and `"1K"` on `gemini-nano-banana-2.1`):** Live testing showed `"1K"` JPEGs from `3.1-flash-lite-image` were ~641 KB, whereas `"512"` (688×384 16:9) produced crisp painterly JPEGs at 123–207 KB (under the ~250 KB target) in 3.6–12.3 s.
- **`resolution: "360p"` at `6s` for `public/media/hero.mp4`:** A `720p` 6 s clip weighed 3.27 MB (slightly over the 3 MB cap, with no local `ffmpeg` to re-encode), while `360p` (640×360) weighed **1.92 MB** with crisp watercolor animation and fast mobile loading.
- **Stateless `/api/trailer/:id/video` with HTTP `Range` support:** Rather than returning multi-MB base64 strings in poll JSON, `GET /api/trailer/:id` returns `{ status: "completed", url: "/api/trailer/<id>/video" }`, and the video endpoint fetches statelessly via `interactions.get(id)` and handles `Range` (`206`) for iOS Safari `<video>` playback.
- **Primary-key auth latch (`primaryKeyAuthFailed`):** If a live media call hits a 401/403 key auth error (`isKeyAuthError`), `lib/media.js` latches off live media for the process lifetime so `/api/media/status` immediately reports `{ art: false, trailer: false }` and `/api/art` / `/api/trailer` fail soft in 0 ms.
- **Vendored `three@0.169.0` (`three.module.min.js`, 687 KB):** Latest `three@0.187.0` removed the minified single-file build and split into unminified `three.module.js` + `three.core.js` (~2.1 MB). `three@0.169.0` provides the official self-contained `build/three.module.min.js` + `LICENSE` requested in `SESSIONS.md` with zero sibling-file dependency and 3× smaller download.
- **In-place `mount()` texture update:** Calling `window.SketchScene3D.mount(stageEl, { image: null, palette })` immediately when the stage opens and calling `mount(stageEl, { image: img, palette })` again when `SketchMedia.backdrop(level)` resolves updates the backdrop texture smoothly in-place without recreating the WebGL context.
- **Live quota used tonight:** 3 live image calls (budget ~20) + 3 live video calls (budget 3: initial 720p hero test, final 360p hero.mp4, and 1 live stateless trailer verification). All remaining tests use `MEDIA_MOCK=1`.

## Requests for other chats

- **Chat 7 (`public/index.html`, `public/app.js`):**
  - Add `<script src="/media.js"></script>` and `<script src="/scene3d.js"></script>` in `public/index.html` (e.g. right after `<script src="/api.js"></script>`). Neither blocks page load (`/vendor/three.module.min.js` is only fetched lazily when `SketchScene3D.mount(...)` runs).
  - Pre-rendered Home intro media is ready at `/media/hero.mp4` (1.92 MB, 6 s, 640×360, muted looping) and `/media/hero.jpg` (matching frame-0 poster).
  - In the full-screen stage: call `window.SketchScene3D?.mount?.(stageEl, { image: null, palette })` on open, then when `await window.SketchMedia?.backdrop?.(level)` resolves, call `window.SketchScene3D?.mount?.(stageEl, { image: img, palette })` to cross-fade the painted world onto the 3D curved backdrop; call `window.SketchScene3D?.unmount?.()` on stage exit.
  - For the optional Win/Lose "🎬 Make a trailer" button, check `window.SketchMedia?.available?.trailer` and call `await window.SketchMedia?.trailer?.(level, { onProgress })` on click — it resolves `{ url }` (playable directly in `<video src={url} controls autoplay loop playsinline>`) or `null` if unavailable.
- **Chat 8 (`README.md`):**
  - Suggested bullet for **"How it uses Gemini 4"**:
    > - **Painted Game Worlds & Intro Video (`gemini-3.1-flash-lite-image`, `gemini-nano-banana-2.1`, `gemini-omni-1.2-flash`):** Image generation paints a soft, low-contrast storybook backdrop for each game asynchronously after Play starts (zero added build latency), and Gemini Omni 1.2 Flash generates the pre-rendered looping Home intro clip plus optional on-demand 5-second game trailers.

## Problems

- None. All 4 items on Chat 9's list are complete, live-verified, mock-tested, and smoke-tested with 0 errors.
