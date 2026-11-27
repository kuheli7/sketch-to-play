# Chat 5 Report (Custom Arcade & Sharing)

## Done
### Run 3 (2026-11-28 02:04–02:22)
1. **Hardened Custom Arcade sandbox, HUD reset, input precision, security & feel (`public/arcade.js`):**
   - **Immediate HUD reset on Restart & boot:** Captured `total` and `timeLeftSec` from `sdk.hud(...)` during `setup()` and the smoke-test preview `tick()` (while keeping `deaths` and `timeSec` at `0`), and emitted a clean initial `arcade:hud` (`coinsGot: lastHudScore`, `coinsTotal`, `deaths: 0`, `timeSec: 0`) on `arcade:ready`. Fixes Restart leaving stale previous-run HUD stats on screen while waiting for first input.
   - **Preloaded doodle hero before static preview:** When `INIT.heroImageDataUrl` is present, waits up to 120ms for the cutout `Image` to decode before rendering the initial frozen preview frame so the kid's hand-drawn hero appears immediately on frame 0.
   - **Zero-loss fast-tap input & full directional edge triggers:** Added `leftJustPressed`, `rightJustPressed`, `downJustPressed` alongside `upJustPressed`/`actionJustPressed`/`pointer.justPressed`, plus 1-frame held-key latching (`latchedHeld`) so ultra-fast (<16ms) key taps waking the game from the start hint are never lost. Also guarded `beginPlayIfWaiting()` against unfreezing while paused.
   - **Deduplicated & gated `sendInput` in `SketchArcade.createHost`:** Added `lastSentInput` state tracking (reset on `mount`, `restart`, `hide`, `pause`, `blur`) so parent `app.js` bubble-phase key handlers and key auto-repeat never spam duplicate `postMessage` frames, and blocked `down: true` inputs when `paused`, `finished`, or an overlay/modal is open (while always letting key releases through so keys never stick).
   - **Defense-in-depth scope shadowing inside sandboxed `new Function`:** Rejected oversized code (>24,000 chars) and shadowed `parent`, `top`, `opener`, `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `localStorage`, `sessionStorage`, `indexedDB`, `document`, `location`, and `navigator` as `undefined` inside compiled user code so even crafted external `#lvlz=` share links cannot spoof `parent.postMessage` or tamper with iframe DOM.
   - **Richer helpers & visual polish:** Added `sdk.line(x1, y1, x2, y2, color, width)`, `sdk.lerp(a, b, t)`, and `sdk.rand(min, max)`; added crisp white halo strokes around `sdk.popup(...)` texts for legibility on dark/bright themes; added a joyful confetti animation on `sdk.win()` over a snapshot of the final frame (while `userTick` stays stopped); made `#startHint` responsive (`clamp(11px, 3.2vw, 14px)`, gentle pulse) for narrow phones.
   - **How to test:** Run `node test-results/verify-chat5.mjs` and `npm run smoke -- --port 8085`.

2. **Share link safety guards & TTS client helper (`public/api.js`):**
   - Added a 64 KB streaming decompression cap (`MAX_SHARE_DECOMPRESSED_BYTES = 65536`) in `inflateRawBytes()` so maliciously crafted `#lvlz=` payloads cannot zip-bomb a phone browser.
   - Hardened `hydrateSharedLevel()` to validate string grid rows, clamp dimensions (`5..30`), enforce allowed modes, and cap `customGame.code` (`<= 24000` chars); trimmed `buildCompactSharePayload()` `customGame` to only `{ code, genreLabel, controlsHint }`.
   - Added additive `SketchAPI.synthesizeSpeech({ text, style, voice })` helper (18s timeout) matching Chat 6's new `POST /api/tts` endpoint so Chat 7 can wire a `🔊 Listen` button cleanly.
   - **How to test:** Run `node test-results/verify-chat5.mjs` (section 6 tests compressed share round-trips, malformed grid rejection, 90 KB zip-bomb rejection, and `SketchAPI.synthesizeSpeech` presence).

3. **Updated ArcadeSDK prompt spec (`lib/arcade-prompt.js`):**
   - Documented `sdk.line`, `sdk.lerp`, `sdk.rand`, and `input.leftJustPressed`/`rightJustPressed`/`downJustPressed`, plus a concise frame-1 fairness rule ("Keep enemies and hazards safely spaced away from the player at start so frame 1 is always fair").
   - **Verification (Run 3):**
     - `node --check public/arcade.js && node --check public/api.js && node --check lib/arcade-prompt.js`: PASS.
     - `node test-results/verify-chat5.mjs`: ALL 6 SUITES PASSED (0 browser errors).
     - `npm run smoke -- --port 8085`: ALL SMOKE CHECKS PASSED (desktop + phone across all 8 samples + `print.html`, 0 errors); visually inspected `test-results/verify-flappy-start-hint.png`, `test-results/desktop-flappy-dragon-play.png`, and `test-results/phone-flappy-dragon-play.png`.
     - `npm test`: ALL HYBRID ANY-GAME VERIFICATIONS PASSED (including live Gemini 4 Brick Breaker `codeChars=2856` in 15.9s).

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
   - Added a friendly status banner (`[data-testid="arcade-fallback-notice"]`) above the canvas when falling back to `fallbackGenre`.
   - **How to test:** Run `node test-results/verify-chat5.mjs` and `npm run smoke -- --port 8085`.

3. **Richer ArcadeSDK + updated prompt (`public/arcade.js`, `lib/arcade-prompt.js`):**
   - Added `sdk.rect`, `sdk.circle`, `sdk.text`, `sdk.sfx(name)` (alias-normalized, rate-limited, forwarded to `window.SketchSFX.play`), `sdk.shake`, and `sdk.particles`.
   - Wired `sdk.hurt()` to trigger screen shake + `"hurt"` SFX, and `sdk.win()`/`sdk.lose()` to trigger `"win"`/`"hurt"` SFX.
   - Documented all new helpers and the 50,000-turn loop guard concisely in `lib/arcade-prompt.js`.

4. **Compressed share links (`public/api.js`):**
   - Added `SketchAPI.encodeShareHashAsync(level)` using `CompressionStream("deflate-raw")` + base64url (`#lvlz=`) and `SketchAPI.decodeShareHashAsync(hash)` supporting both `#lvlz=` and legacy `#lvl=` links, with clean fallback when `CompressionStream` is absent.
   - Kept synchronous `encodeShareHash` / `decodeShareHash` intact for backward compatibility and added `SketchAPI.validateGrid({ grid, mode })` for `POST /api/validate`.

### Run 2 (2026-11-28 01:25–02:05)
1. **Fixed live-testing request from `SESSIONS.md` — custom games wait for first input (`public/arcade.js`):**
   - Kept enemies, timers, and hazards completely frozen on load and after Restart until the player's first key press (Arrow/WASD/Space/Enter), Action button tap, or canvas tap/click.
   - Rendered the initial game preview safely during the 1-frame smoke test using a tiny `dt = 0.0001` (with `sdk.hurt`/`win`/`lose` suppressed during smoke test) so the level appears immediately with 0 deaths and `0:00` on the clock.
   - Displayed a translucent pill overlay (`[data-testid="arcade-start-hint"]`: `"Press an arrow or tap to start"`) over the canvas (`pointer-events: none`) that disappears immediately on first input while delivering that first key/tap straight into the game with zero wasted input.
   - **How to test:** Open Flappy Arcade (or any custom game) → click Play Game → wait without touching anything (verify `"Press an arrow or tap to start"` is shown, `💀 0`, `⏱️ 0:00`) → press Space, an arrow key, or tap the canvas (verify hint disappears and gameplay starts immediately). Verified visually in `test-results/verify-flappy-start-hint.png` and via `node test-results/verify-chat5.mjs` (including a hostile detective-style test that calls `sdk.hurt()` on tick 1).

2. **Doodle hero cutout support in Custom Arcade (`public/arcade.js`, `lib/arcade-prompt.js`):**
   - Added `arcadeHost.setHeroImage(imgOrCanvasOrNull)` converting `HTMLCanvasElement` / `HTMLImageElement` / `data:image/*` URLs to a CSP-safe PNG data URL (allowed by `img-src data:;`) and forwarding live updates via `arcade:hero-image`.
   - Added `sdk.drawHero(x, y, size, angle)` inside the sandbox iframe and updated `sdk.drawSprite(emoji, x, y, size, angle)` to support optional rotation AND automatically render the kid's hand-drawn hero cutout whenever `emoji === sdk.sprites.hero`.
   - **How to test:** Run `node test-results/verify-chat5.mjs` (section 5 mounts a custom game with `host.setHeroImage(heroCanvas)` and calls both `sdk.drawHero` and `sdk.drawSprite(sdk.sprites.hero, ...)`).

2. **Hardened sandbox safety, HUD timer, mobile touch & richer helpers (`public/arcade.js`, `lib/arcade-prompt.js`):**
   - Prevented `onParentKeyDown` from swallowing Space/Enter/Arrow keys when the game is `finished`, when a modal/win-sheet/dialog (`.modal-bg.open`, `.win-sheet.show`, `[role="dialog"]`) is open, or when browser modifier keys (`Ctrl`/`Cmd`/`Alt`) are held.
   - Coalesced duplicate consecutive queued messages in `pendingQueue` while the iframe boots.
   - Added `sdk.flash(color, duration)` (also wired subtly on `sdk.hurt()`), `sdk.hitRect(ax, ay, aw, ah, bx, by, bw, bh)`, and `sdk.circleRect(cx, cy, cr, rx, ry, rw, rh)`; made `sdk.text` and `sdk.particles` forgiving of swapped argument orders; expanded `sdk.sfx` aliases (`ding`, `chime`, `pop`, `flap`, `zap`, `boom`, `smash`, `shield`, `levelup`, etc.).
   - Added a wall-clock per-frame budget check inside `__stpLoopGuard()` (checked every 1,024 iterations: 1200ms in `setup`, 450ms in `tick`) to guard slow-body loops as well as 50,000-turn tight loops; added iframe `error`/`unhandledrejection` isolation so uncaught async/timer errors fall back cleanly without polluting page errors; stopped calling `userTick` after `ended === true`; isolated raw `ctx` state around `userTick` so leaked `ctx.translate`/`ctx.globalAlpha` never corrupts particles, popups, or flash overlays.
   - Added a 1-second HUD timer heartbeat so the `⏱️` clock ticks smoothly in Flappy Dragon and all custom games even when the game only calls `sdk.hud` on score changes, plus `visibilitychange` timer pause when the tab is hidden.
   - Improved mobile touch inside the iframe (`user-select: none`, `-webkit-touch-callout: none`, `<meta name="viewport">`, `setPointerCapture` on `pointerdown`, `pointercancel` cleanup, clamped pointer coordinates) and added a dismiss `×` button to `[data-testid="arcade-fallback-notice"]`.
   - Extended `instrumentLoops` tokenizer & ASI check to handle multi-line `&&`, `||`, `??`, `**`, `*`, `/`, `%` continuations inside unbraced `for...of`/`for...in` loops.
   - Documented `sdk.drawHero`, `sdk.flash`, `sdk.hitRect`, `sdk.circleRect` in `lib/arcade-prompt.js`.
   - **How to test:** Run `node test-results/verify-chat5.mjs`, `npm run smoke -- --port 8085`, and `npm test`.

3. **Hardened client API & share utilities (`public/api.js`):**
   - Added `fetchWithTimeout` (`AbortController`) to `buildLevel` (75s), `adaptLevel` (50s), `validateGrid` (12s), `transcribeVoice` (22s), and `fetchSamples` (12s) with a kid-friendly timeout error message so shaky Wi-Fi never leaves buttons stuck forever.
   - Used MIME-aware filenames for PNG sketches (`sketch.png` vs `sketch.jpg`) and iOS Safari audio (`idea.mp4` / `idea.ogg` / `idea.wav` / `idea.webm`), and guarded `downscaleImage` against empty 0-dimension images.
   - Added `SketchAPI.getShareInfo(level, baseUrl)` returning `{ hash, url, compressed, length, qrLevel, qrSafe }` (selecting QR level `"M"` <= 2300 chars, `"L"` <= 2900 chars, or `null` for link-only).
   - Hardened `decodeShareHash` and `decodeShareHashAsync` to tolerate full URLs, leading/trailing whitespace, and `%3D`-encoded hashes (`#lvlz%3D...` / `#lvl%3D...`), and stripped default sprite fields in compact share payloads without altering `customGame.code`.
   - **How to test:** Run `node test-results/verify-chat5.mjs` (section 6 verifies `getShareInfo`, full URL / `%3D` / legacy / missing-`CompressionStream` round-trips).

   - **Verification (Run 2, post-`main` merge with s1–s4):**
   - `node --check public/arcade.js && node --check public/api.js && node --check lib/arcade-prompt.js`: PASS.
   - `node test-results/verify-chat5.mjs`: ALL 6 SUITES PASSED (0 browser errors, including freeze-until-start hostile-game check).
   - `npm run smoke -- --port 8085`: ALL SMOKE CHECKS PASSED (desktop + phone across all 8 samples + print.html, 0 errors); visually inspected `test-results/verify-flappy-start-hint.png`, `test-results/desktop-flappy-dragon-play.png`, `test-results/phone-flappy-dragon-play.png`, and `test-results/desktop-flappy-dragon-screen2.png`.
   - `npm test`: ALL HYBRID ANY-GAME VERIFICATIONS PASSED (live Gemini 4 Brick Breaker generated cleanly in 11.9s with updated `ARCADE_SDK_SPEC`).

## Decisions
- **Focus without Chrome permissions policy errors:** Calling `window.focus()` / `canvas.focus()` inside an opaque-origin `<iframe sandbox="allow-scripts">` from `postMessage` triggers Chrome `console.error` (`Permissions policy violation: focus-without-user-activation is not allowed in this document.`). Instead, `SketchArcade` releases focused buttons on the parent page (`releaseButtonFocus()`) and bridges parent `keydown`/`keyup` in capture phase (skipping inputs, open modals/win-sheets, finished games, and modifier shortcuts) while still handling direct iframe `keydown`/`keyup` when clicked.
- **Additive async share API (`encodeShareHashAsync` / `decodeShareHashAsync` / `getShareInfo`):** Keeping sync `encodeShareHash` / `decodeShareHash` backward-compatible avoids breaking `public/app.js` before Chat 7 wires the async calls.
- **Verbatim `customGame.code` in compressed share links:** Rather than stripping whitespace/comments from `customGame.code` before `deflate-raw` (which could subtly risk ASI/regex edge cases or break exact round-trip equality), we keep `customGame.code` verbatim and trim redundant default metadata fields; `deflate-raw` already compresses Flappy Dragon to 2,044 chars (fits QR Level M).
- **Avoid `iframe.style.height = "auto"` with `aspect-ratio`:** Keeping `width: 100%; max-width: 100%; aspect-ratio: 640 / 420` (without `height: auto`) avoids Chromium's replaced-element `300x150` sizing quirk on mobile. Also kept the internal canvas backing store at `640x420` (no DPR scaling) so Gemini-generated code calling raw `ctx.setTransform` or `ctx.clearRect(0, 0, 640, 420)` never breaks.
- **Per-frame loop guard (`__stpLoopGuard`) + wall-clock budget:** Single per-frame op counter (50,000 turns) plus a 1,024-iteration-sampled wall-clock check (450ms/tick, 1200ms/setup) protects against both tight infinite loops and slow-body loops while preserving JS semantics for unbraced/nested loops.
- **Defense-in-depth scope shadowing + share decompression cap (Run 3):** Shadowing `parent`/`document`/`fetch`/storage globals as `undefined` parameters in the user-code `new Function` wrapper (on top of `sandbox="allow-scripts"` + strict CSP) and capping `inflateRawBytes` at 64 KB protects kids even when opening untrusted `#lvlz=` share links, without restricting normal JS math/array/state idioms.
- **Preserve `setup(sdk)` initial HUD score on ready reset (Run 3):** Emitting `coinsGot: lastHudScore` (reset to `0` at start of `bootUserGame()`) on `arcade:ready` resets stale HUD values immediately on Restart while still honoring games that set a non-zero initial HUD counter inside `setup(sdk)`.

## Requests for other chats
- **Chat 7 (`public/app.js`) — Use async compressed share links & QR fallback:**
  1. In the `#shareBtn` click handler (around line 676), make the listener `async` and use `getShareInfo` / `encodeShareHashAsync` with QR error-correction fallback (`"M"` → `"L"` → plain URL):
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
  4. Note: `SketchAPI.validateGrid({ grid, mode })`, `SketchAPI.getShareInfo(level)`, and `SketchAPI.synthesizeSpeech({ text, style, voice })` are available in `public/api.js`.

- **Chat 1 (`public/game.js`) — Forward `pause()`, `resume()`, and `setHeroImage(img)` to `arcadeHost`:**
  - `arcadeHost` now exposes `pause()`, `resume()`, and `setHeroImage(canvasOrNull)`.
  - In `public/game.js`:
    - Inside `pause()`: `if (S.mode === "custom") arcadeHost?.pause();`
    - Inside `resume()`: `if (S.mode === "custom") arcadeHost?.resume();`
    - Inside `setHeroImage(img)`: `S.heroImage = img || null; arcadeHost?.setHeroImage?.(S.heroImage);` (and in `buildPlayState()` right after creating `arcadeHost`, pass `if (S.heroImage) arcadeHost.setHeroImage(S.heroImage);` so kids' hand-drawn heroes automatically appear in custom arcade games too!).

## Problems
- None. (Note: In headless Chromium `scripts/smoke.mjs`, `phone-flappy-dragon-play.png` shows an intermittent Chromium `fullPage: true` OOPIF compositor tile scale artifact after switching from the 1280px desktop context to the 390px phone context; standalone 390px layout measurements confirm the iframe is `320x210` and inner canvas is full-bleed `318x208` with 0 errors.)
