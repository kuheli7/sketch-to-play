# Chat 5 Report (Custom Arcade & Sharing)

## Done
### Run 1 (2026-11-28 01:05–01:25)
1. **Fixed Flappy / Custom Arcade keyboard & focus bug (`public/arcade.js`):**
   - Added capture-phase parent `keydown`/`keyup` forwarding in `SketchArcade.createHost` (ignoring `INPUT`/`TEXTAREA`/`SELECT`/contentEditable elements and checking iframe visibility) so Space, Enter, WASD, and Arrow keys work immediately on Play without clicking the iframe first.
   - Released button focus (`releaseButtonFocus()`) on `mount()`, `restart()`, `resume()`, and `arcade:ready` so pressing Space/Enter never accidentally re-clicks Play/Restart/Action buttons, while avoiding cross-origin `focus-without-user-activation` permissions policy violations in Chrome.
   - Added `arcade:ready` handshake + `pendingQueue` buffer so inputs sent while `iframe.srcdoc` is loading are flushed immediately rather than dropped.
   - Fixed edge-trigger latching (`pendingUpPress`, `pendingActionPress`, `pendingPointerPress`) inside the iframe so fast taps (<16ms between `keydown` and `keyup`) never miss `actionJustPressed` / `upJustPressed` / `pointer.justPressed`.
   - Added `e.preventDefault()` on Arrow keys inside the iframe, key clearing on window blur, and `pause()`/`resume()` host methods.
   - **How to test:** Open Flappy Arcade sample → click Play Game → press Space or ArrowUp immediately without clicking the iframe (and again after clicking Restart or clicking inside the iframe). Also tested via `node test-results/verify-chat5.mjs` and `npm run smoke -- --port 8085`.

2. **Freeze protection & graceful fallback (`public/arcade.js`):**
   - Implemented tokenizer-aware JS loop instrumentation (`SketchArcade.instrumentLoops`) covering `while`, `do...while`, C-style `for`, and braced/unbraced `for...in`/`for...of` loops without altering strings, template literals, comments, or regex literals.
   - Guarded every loop with `__stpLoopGuard()`, throwing a freeze error after 50,000 loop turns per `setup()` or `tick()` frame.
   - Kept the 1-frame smoke test in `bootUserGame()` (silencing HUD/SFX side effects during the smoke frame) and updated the animation loop so freeze errors fail immediately while non-freeze `tick` throws tolerate isolated transient hiccups and fall back after 3 consecutive (or 8 total) throws.
   - Added a friendly status banner (`[data-testid="arcade-fallback-notice"]`) above the canvas when falling back to `fallbackGenre` (e.g., `"Whoa, that custom game got stuck in a loop! Switched to Drift Racer so you can keep playing."`).
   - **How to test:** Run `node test-results/verify-chat5.mjs` (tests infinite `while`/`for`/`do`/`for...of`, repeated `tick` throws, transient recovery, and friendly fallback banner) and `npm run smoke -- --port 8085`.

3. **Richer ArcadeSDK + updated prompt (`public/arcade.js`, `lib/arcade-prompt.js`):**
   - Added `sdk.rect(x, y, w, h, fill, radiusOrOpts)`, `sdk.circle(x, y, r, fill, strokeOrOpts)`, `sdk.text(str, x, y, colorOrOpts, sizePx)`, `sdk.sfx(name)` (alias-normalized, rate-limited, forwarded to `window.SketchSFX.play`), `sdk.shake(strength, duration)` (with transform-safe `sdk.clear` so edges never tear), and `sdk.particles(x, y, opts)` (framerate-independent, multi-color, optional gravity, 180-particle cap).
   - Wired `sdk.hurt()` to trigger subtle screen shake + `"hurt"` SFX, and `sdk.win()`/`sdk.lose()` to trigger `"win"`/`"hurt"` SFX.
   - Documented all new helpers and the 50,000-turn loop guard concisely in `lib/arcade-prompt.js`.
   - **How to test:** Run `node test-results/verify-chat5.mjs` (verifies `sdk.rect`, `sdk.circle`, `sdk.text`, `sdk.shake`, `sdk.particles`, and `sdk.sfx` forwarding to `window.SketchSFX.play`) and `npm test` (verified live Gemini 4 Brick Breaker generation against updated `ARCADE_SDK_SPEC`).

4. **Compressed share links (`public/api.js`):**
   - Added `SketchAPI.encodeShareHashAsync(level)` using `CompressionStream("deflate-raw")` + base64url with `#lvlz=` prefix, preserving full `customGame.code` without the 1,400-character cutoff (Flappy Dragon compresses from 5,095 chars raw down to 2,044 chars `#lvlz=`, fitting inside a `qrcode(0, "M")` SVG).
   - Added `SketchAPI.decodeShareHashAsync(hash)` decoding both `#lvlz=` (deflate-raw) and legacy `#lvl=` links.
   - Kept synchronous `encodeShareHash` / `decodeShareHash` intact for backward compatibility so `app.js` never breaks before Chat 7 wires the async calls.
   - Falls back cleanly to uncompressed `#lvl=` if `CompressionStream` is absent or fails.
   - Also omitted redundant default fields (`ph` all-1s, `th: "pastel"`, `fg: "quest"`) in share payloads and added additive `SketchAPI.validateGrid({ grid, mode })` helper for `POST /api/validate`.
   - **How to test:** Run `node test-results/verify-chat5.mjs` (tests `#lvlz=` round-trip on full Flappy custom code, QR code SVG generation, legacy `#lvl=` decoding, and missing-`CompressionStream` fallback).

5. **Verification:**
   - `node test-results/verify-chat5.mjs`: ALL PASSED (0 console/page errors).
   - `npm run smoke -- --port 8085`: ALL SMOKE CHECKS PASSED (desktop + phone, 0 errors); visually inspected `test-results/desktop-flappy-dragon-play.png`, `test-results/phone-flappy-dragon-play.png`, and `test-results/desktop-landing.png`.
   - `npm test`: ALL HYBRID ANY-GAME VERIFICATIONS PASSED.

## Decisions
- **Focus without Chrome permissions policy errors:** Calling `window.focus()` / `canvas.focus()` inside an opaque-origin `<iframe sandbox="allow-scripts">` from `postMessage` triggers Chrome `console.error` (`Permissions policy violation: focus-without-user-activation is not allowed in this document.`). Instead, `SketchArcade` releases focused buttons on the parent page (`releaseButtonFocus()`) and bridges parent `keydown`/`keyup` in capture phase while still handling direct iframe `keydown`/`keyup` when the user clicks inside the canvas. Zero console errors and zero clicks required.
- **Additive async share API (`encodeShareHashAsync` / `decodeShareHashAsync`):** Because `CompressionStream("deflate-raw")` is asynchronous and `public/app.js` currently calls `encodeShareHash` / `decodeShareHash` synchronously, changing the existing function return types in place would immediately crash `app.js` on page load (`if (shared)` treats a Promise as truthy). Keeping sync methods backward-compatible and adding async methods avoids any merge-order breakage while Chat 7 updates the two call sites in `public/app.js`.
- **Per-frame loop guard (`__stpLoopGuard`) vs per-loop counters:** Using a single per-frame counter reset at `setup()` and each `tick()` avoids breaking unbraced conditional loops like `if (cond) while (x) step();` and cleanly handles `continue`, `do...while`, `for (;;)`, and unbraced `for...of` loops (like Flappy Dragon's `for (const g of s.gems) sdk.drawSprite(...)`).

## Requests for other chats
- **Chat 7 (`public/app.js`) — Use async compressed share links & QR fallback:**
  1. In the `#shareBtn` click handler (around line 676), make the listener `async` and encode with `encodeShareHashAsync`, with a QR error-correction fallback (`"M"` → `"L"` → plain URL) for extra-large custom games:
     ```js
     $("shareBtn").addEventListener("click", async () => {
       if (!currentLevel) return;
       const hash = window.SketchAPI.encodeShareHashAsync
         ? await window.SketchAPI.encodeShareHashAsync(currentLevel)
         : window.SketchAPI.encodeShareHash(currentLevel);
       latestShareUrl = `${window.location.origin}${window.location.pathname}${hash}`;
       const qrBox = $("qrBox");
       if (window.qrcode) {
         let rendered = false;
         for (const level of ["M", "L"]) {
           try {
             const qr = window.qrcode(0, level);
             qr.addData(latestShareUrl);
             qr.make();
             qrBox.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2 });
             rendered = true;
             break;
           } catch {}
         }
         if (!rendered) {
           qrBox.innerHTML = `<div style="font-size:0.8rem; word-break:break-all;">${latestShareUrl}</div>`;
         }
       } else {
         qrBox.innerHTML = `<div style="font-size:0.8rem; word-break:break-all;">${latestShareUrl}</div>`;
       }
       $("qrModal").classList.add("open");
     });
     ```
  2. On startup hash loading (around line 706), decode asynchronously so both `#lvlz=` compressed links and legacy `#lvl=` links open:
     ```js
     const sharedPromise = window.SketchAPI.decodeShareHashAsync
       ? window.SketchAPI.decodeShareHashAsync()
       : Promise.resolve(window.SketchAPI.decodeShareHash());
     Promise.all([loadSamples(), sharedPromise]).then(([, shared]) => {
       if (shared) {
         acceptLevel(shared, null);
         goStep(3);
         toast("Loaded shared game!");
       }
     });
     ```
  3. Note: Focus/keyboard for Flappy (`public/arcade.js`) is already fixed without requiring changes in `public/app.js`, though ignoring `TEXTAREA` and `SELECT` in `app.js`'s `keydown` guard (`["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)`) is recommended when adding the Coach custom-request input box.
  4. Note: `SketchAPI.validateGrid({ grid, mode })` is now available in `public/api.js` for Screen 2 validation.

- **Chat 1 (`public/game.js`) — Optional `pause()` / `resume()` forwarding to `arcadeHost`:**
  - `arcadeHost` now exposes `pause()` and `resume()`. When wiring `game.pause()` and `game.resume()` in `public/game.js`, calling `if (S.mode === "custom") arcadeHost?.pause();` and `if (S.mode === "custom") arcadeHost?.resume();` will also pause/resume custom arcade games cleanly when leaving Play or opening the win sheet.

## Problems
- None.
