# Chat 9 Report — Generated Art, Video & 3D Diorama (`s9-media`)

Last updated: 2026-11-28 (Run 4, ~04:45 IST)

## Done

### Run 4 — World-Matched 3D Diorama Moods, Shared WebGL Renderer, Cloud Run Multi-Visitor Locks & Client Trailer Cache (~03:55–04:45 IST)

1. **World-Matched 3D Paper-Craft Diorama Moods & Shared WebGL Renderer (`public/scene3d.js`):**
   - Added automatic HSL palette + optional `theme`/`gameMode` mood classification (`inferWorldMood()`) so every game automatically gets bespoke 3D extruded paper-doodle framing around the outer viewport margins (keeping the middle 75% completely clear behind gameplay):
     - **`space`:** crescent moon, ringed planet cutouts (`ring` with inner `THREE.Path` hole), 5-point stars, and 4-point sparkles (zero daytime hills/clouds).
     - **`ocean`:** tapered scalloped ocean wave crests (`wave`), floating translucent bubble rings (`ring`), clouds, and sparkles.
     - **`nature`:** smoothly tapered rolling hills (`hill`), floating botanical paper leaves (`leaf`), clouds, and warm firefly sparkles.
     - **`warm`:** terracotta mesa/dune hills, faceted ember diamonds, sparkles, and dusk clouds/crescent.
     - **`dreamy`:** puffy clouds, tapered hills, paper stars, 4-point sparkles (`sparkle`), and crescent moon on nocturnal stages.
   - Positioned landscape cutouts precisely into the open outer left/right wings (`|x| ≈ 5.6–6.2`) around `#screen3.stage-mode .canvas-frame` and smoothly tapered `hill`/`wave` cutouts all the way down to the bottom edge so zero vertical seams appear on desktop or phone.
   - **Shared `WebGLRenderer` reuse (`acquireSharedRenderer` / `discardSharedRenderer`):** Replaced per-mount WebGL context creation & probe `loseContext()` calls with a single persistent `WebGLRenderer` cleanly detached on `unmount()` (while still disposing all per-stage geometries, materials, textures, and `renderLists`). Prevents Chromium's per-tab WebGL context-loss cap from downgrading 3D to flat after ~4–8 games and minimizes GPU RAM under tight memory.
   - Harmonized `artMat` blending on dark vs. light stages (`0.84` / subtle tint on dark stages vs. `0.94` full pastel on light stages), added live `prefers-reduced-motion` `change` listener, and eased pointer parallax back to center on `blur` / `pointerleave`.
   - **How to test:** Run `node test-results/verify-chat9-run4.mjs` (injects `<script src="/media.js">` with `MEDIA_MOCK=1`, tests all 5 moods across `star-blaster`, `pearl-reef`, `turbo-drift`, `sunlit-courtyard`, and phone `sky-jumper` + live `setPalette()` transition + 10 consecutive WebGL mount/unmount cycles) and inspect `test-results/verify-run4-*.png`.

2. **Cloud Run Multi-Visitor Trailer Isolation, Memory-Bounded Art Cache & Custom-Genre Art Prompts (`lib/media.js`):**
   - Fixed `getVisitorIp(req)` to read the leftmost client IP from `X-Forwarded-For` before falling back to `req.ip` / `req.socket.remoteAddress` (never logged), preventing two judges behind Cloud Run's proxy from colliding on the 1-at-a-time per-visitor trailer lock.
   - Added a strict 12 MB byte ceiling (`ART_CACHE_MAX_BYTES`) alongside the 40-entry LRU limit (`ART_CACHE_MAX`) on `artCache` to keep server memory tightly bounded.
   - Rebalanced model timeout budget (`ART_PRIMARY_BUDGET_MS = 12500` inside `ART_TIMEOUT_MS = 20000`) so `gemini-nano-banana-2.1` has a full 7.5 s fallback window if `gemini-3.1-flash-lite-image` ever stalls.
   - Added `inferCustomWorldMood()` and noir/mystery detection in `isDarkMood()` so `custom` games (e.g., detective/noir, flappy dragon, underwater, fruit catcher, candy) receive tailored painted storybook environments, and passed optional `twist` into `buildTrailerPrompt()`.
   - **How to test:** Run `node test-results/verify-chat9-run4.mjs` (backend suite verifies custom detective dark mood, custom dragon sky prompt, `X-Forwarded-For` visitor isolation, `twist` in trailer prompt, stateless polling, `HEAD` + RFC 7233 suffix `206` ranges) and `npm test`.

3. **Client-Side Trailer Cache & Ready Event (`public/media.js`):**
   - Added a 4-minute bounded `trailerCache` (8 entries) so clicking `"🎬 Make a trailer"` again on the same game returns `{ url, model }` immediately (firing `onProgress("completed")`) without spending an extra Omni video call.
   - Added `SketchMedia.getCachedBackdrop(level)` for instant synchronous cache lookup, passed `level.twist` to `POST /api/trailer`, and dispatched `window` event `sketchmedia:ready` when `/api/media/status` resolves.
   - **How to test:** Run `node test-results/verify-chat9-run4.mjs` (verifies `sketchmedia:ready` fires, `getCachedBackdrop` returns cached `HTMLImageElement`, and two consecutive `trailer(level)` calls hit `/api/trailer` exactly once).

4. **Run 4 Verification (0 live image/video quota spent this run):**
   - Syntax check (`node --check` on all 5 owned scripts): **PASS**.
   - `node test-results/verify-chat9-run4.mjs`: **ALL PASSED (0 errors)** — backend suite + real Chrome E2E across desktop (`1280×800`) and phone (`390×844`), Home `hero.mp4` (`640×360`), client trailer cache, all 5 3D diorama moods, and 10 consecutive WebGL mount/unmount cycles. Visually inspected all 6 `verify-run4-*.png` screenshots.
   - `npm test` (`scripts/verify-core.js`): **ALL PASSED**.
   - `npm run smoke -- --port 8089` (desktop `1280×800` + phone `390×844` across all 8 samples + `print.html`): **ALL PASSED, 0 errors**; visually inspected `desktop-landing.png`, `phone-landing.png`, `desktop-turbo-drift-play.png`, and `phone-sunlit-courtyard-play.png`.

---

### Run 3 Summary (~03:28–03:48 IST)
1. **Plug-and-Play `public/media.js` Handshake:** Exposed `available: { art, trailer, scene3d, heroVideo }`, `scene3dUrl`, `scene3dModule: false`, `heroVideoUrl`, `heroPosterUrl`, `mascots`, and shared-key `AbortSignal` safety (`raceWithAbort()`).
2. **In-Place `SketchScene3D.setImage()` & `setPalette()`:** Eliminated WebGL unmount/recreate flicker when async generated art arrives; added grounded corner hills, 3D bevel flutter, and particle shimmer.
3. **Full-Body `public/img/mascot-sad.png` Regeneration:** Regenerated `mascot-sad.png` (182.9 KB, `381×384`) with complete full-body silhouette down to rounded feet; visually verified all 6 mascot PNGs on light & dark backgrounds.
4. **Backend Luminance-Aware Prompts & RFC 7233 Ranges (`lib/media.js`):** Dark vs. pastel art prompts, `HEAD` + suffix byte ranges on `/api/trailer/:id/video`, `scene3d` & `heroPoster` status fields.

### Run 2 Summary (~02:50–03:21 IST)
1. **5 Transparent Mascot Pose PNGs (`scripts/make-mascots.mjs`, `public/img/mascot-*.png`):** Generated `cheering`, `thinking`, `waving`, `sad`, and `pencil` from `docs/design/mascot-laptop.png` via `gemini-nano-banana-2.1` + edge-seeded neutral-white flood-fill cutout.
2. **Hardened `lib/media.js`:** Bounded read-through trailer byte cache (100% stateless on miss), `video.uri` download fallback (`x-goog-api-key` header only), non-wasting hourly cap accounting, 401/403 auth latching, expanded `THEME_PALETTES`.
3. **Upgraded `public/media.js` & `public/scene3d.js`:** Client-side sketch downscaling, 24-entry LRU caches, dynamic FOV full-bleed cover cyclorama, race-free placeholder mount, `webglcontextlost` fallback.
4. **Optimized `public/media/hero.jpg`:** Re-encoded to 1280×720 JPEG (147.6 KB).

### Run 1 Summary (~02:36 IST)
1. **`POST /api/art` & `GET /api/media/status` (`lib/media.js` + exact 2 lines in `server.js`):** `gemini-3.1-flash-lite-image` (`512`, 16:9 JPEG) with `gemini-nano-banana-2.1` fallback, 20 s timeout, LRU cache, rate limiting, `MEDIA_MOCK=1`, fail-soft HTTP 200 `{ imageDataUrl: null }`.
2. **`public/media.js` (`window.SketchMedia`):** Fail-soft `{ backdrop(level), trailer(level), available }` helper.
3. **Home intro clip (`scripts/make-media.mjs`, `public/media/hero.jpg`, `public/media/hero.mp4`):** Pre-rendered 6.04 s 1.92 MB 16:9 looping clip via `gemini-nano-banana-2.1` + `gemini-omni-1.2-flash`.
4. **Stateless on-demand game trailers (`POST /api/trailer`, `GET /api/trailer/:id`, `GET /api/trailer/:id/video`):** 5 s `360p` `gemini-omni-1.2-flash` clips polled statelessly via Gemini interaction ID, 20/hr server cap & 1-per-visitor lock.
5. **3D Storybook Diorama (`public/scene3d.js`, `public/vendor/three.module.min.js`, `public/vendor/LICENSE`):** Vendored Three.js `0.169.0` (687 KB single ESM bundle, no `package.json` edits).

## Decisions

- **Run 4 — Single shared `WebGLRenderer` across stage mounts (`public/scene3d.js`):** Calling `forceContextLoss()` or creating throwaway probe WebGL contexts on every stage open can trip Chromium's per-tab WebGL context-loss limit after ~4–8 games and leak GPU memory. Reusing one `WebGLRenderer` (detaching its canvas and disposing all stage geometries/materials/textures/`renderLists` on `unmount()`) keeps 10+ consecutive stage opens in WebGL with 0 errors and minimal RAM.
- **Run 4 — Automatic HSL palette mood inference in `SketchScene3D`:** Inferring `space`, `ocean`, `nature`, `warm`, and `dreamy` directly from `palette` (while also accepting optional `theme`/`gameMode`) upgrades every stage immediately with zero changes required in Chat 7's `mount(el, { image, palette })` call.
- **Run 4 — `X-Forwarded-For` leftmost IP for Cloud Run visitor lock (`lib/media.js`):** Express in `server.js` doesn't enable `trust proxy`, so reading the sanitized leftmost `X-Forwarded-For` IP (never logged) ensures multiple judges testing live on Cloud Run don't block each other's trailer button.
- **Run 4 — Tapered `hill` and `wave` endpoints to bottom edge (`y = -1.25`):** Visual screenshot inspection caught a subtle vertical inner edge on bottom corner hills/waves; tapering both endpoints down to `-1.25` removed the seam completely on both desktop and phone.
- **Live quota used tonight (cumulative):** 11 live image calls (0 in Run 4, well within ~20 budget) + 3 live video calls (budget 3, 0 in Runs 2–4).

## Requests for other chats

- **Chat 7 (`public/index.html`, `public/app.js`):**
  1. **Add `<script src="/media.js"></script>` in `public/index.html`** (right after `<script src="/api.js"></script>` and before `/app.js`). Once that single tag is added, everything in `app.js` lights up automatically:
     - `initHomeHeroVideo()` activates `/media/hero.mp4` + `/media/hero.jpg` via `SketchMedia.heroVideoUrl` / `heroPosterUrl`.
     - `ensureScene3DLoaded()` lazy-loads `/scene3d.js` (`scene3dModule: false`) only when the stage opens — now with automatic world-matched 3D paper-cutout moods (`space`, `ocean`, `nature`, `warm`, `dreamy`)!
     - `mountStageScene3D(img)` calls `SketchScene3D.setImage(img, palette)` in-place with zero WebGL flicker.
     - `syncWinTrailerUi()` enables `"🎬 Make a trailer"` once `SketchMedia.available.trailer` resolves true (and `window` also receives a `sketchmedia:ready` event).
  2. **All 5 transparent mascot poses are ready in `public/img/`** (and listed on `window.SketchMedia.mascots`):
     - `/img/mascot-waving.png`, `/img/mascot-pencil.png`, `/img/mascot-thinking.png`, `/img/mascot-cheering.png`, `/img/mascot-sad.png` (all full-body with crisp transparent backgrounds on light & dark themes).
  3. *(Optional nice-to-have)* Passing `theme: levelRef.theme, gameMode: levelRef.gameMode` alongside `{ image, palette }` to `SketchScene3D.mount()` lets `space`/`blaster` and `ocean`/`nature` moods stay exact even when a custom `level.palette` uses unusual accent hues.
- **Chat 8 (`README.md`):**
  - Suggested bullet for **"How it uses Gemini 4"**:
    > - **Painted Game Worlds, Mascots & Intro Video (`gemini-3.1-flash-lite-image`, `gemini-nano-banana-2.1`, `gemini-omni-1.2-flash`):** Image generation paints a soft, low-contrast storybook backdrop for each game asynchronously after Play starts (zero added build latency) and renders consistent transparent mascot poses, while Gemini Omni 1.2 Flash generates the pre-rendered looping Home intro clip plus optional stateless on-demand 5-second game trailers.

## Problems

- None. All Chat 9 items plus Run 4 world-matched 3D diorama moods, shared WebGL renderer, Cloud Run multi-visitor trailer isolation, and client trailer caching are complete and verified with `test-results/verify-chat9-run4.mjs`, `npm test`, and `npm run smoke -- --port 8089` (0 errors).
