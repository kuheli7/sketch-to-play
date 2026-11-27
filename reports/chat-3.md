# Chat 3 Report (Platformer)

## Done
- **Grounded floating spawns (`public/modes/platformer.js`):**
  - Added `findGroundedRow()` so if Start (`P`) is floating in mid-air, the hero immediately spawns planted on the nearest `#` floor directly below (and respawns there on death) with `onGround = true`.
  - Also grounded floating patrol foes (`x`) onto the nearest floor below them (unless that would drop a foe within 1.5 tiles of the hero spawn), preventing mid-air foe jitter.
  - How to test: Load a platformer level with `P` floating above a floor (e.g., `node test-results/verify-platformer.mjs`) and verify the hero spawns at `row + 1 - 0.36 - 0.002` with `onGround === true`.
- **Coyote time, jump buffering, variable jump height & guaranteed reach (`public/modes/platformer.js`):**
  - Enforced the shared platformer reach contract (**>= 3 tiles up** and **>= 4 tiles across** on a single full jump) even under harsh Gemini/Coach physics overrides (`gravity: 1.6, jumpForce: 0.6, speed: 0.6`). Verified: default single jump reaches **3.35 tiles up / 5.56 tiles across**; harsh physics still reaches **3.13 tiles up / 4.44 tiles across**.
  - **Coyote time (`0.13s`):** walking off a ledge preserves a full ground jump for 130 ms and keeps the 1 mid-air double jump intact; once coyote expires, mid-air jumps clamp to 1 so you cannot get two free air jumps.
  - **Jump buffering (`0.15s`):** pressing Jump just before landing queues the jump and fires it immediately upon touching down.
  - **Variable jump height:** releasing Jump early cuts upward velocity (`* 0.54` + `1.85x` cut gravity) for short hops (~1.18 tiles) while holding Jump reaches full height (~3.35 tiles); canvas tap (`onPointerDown`) still performs a full jump without premature cut.
  - Added apex hang softening (`0.85x` gravity near apex while Jump is held), snappier fall gravity (`1.22x`), and ceiling corner-bonk forgiveness (`0.22` tile nudge).
  - How to test: Play `Cloud Hop Ledges` or run `node test-results/verify-platformer.mjs` (17 assertions verify reach, short vs. full jump, coyote window, and jump buffer).
- **Stomping, coin bounce, following camera & sounds (`public/modes/platformer.js`):**
  - **Head-stomp:** forgiving stomp detection, 360 ms foe squash animation, stomp bounce (higher bounce when Jump is held or buffered), airborne stomp combo text (`2x STOMP!`), refreshed air jump, bouncing bonus coin, `api.shake(4)`, and `"boost"` SFX.
  - **Coin bounce:** forgiving hero-box coin pickup plus Mario-style ceiling-block bump pickup when a coin sits atop a bumped `#` tile; every collected coin plays a spinning parabolic bounce animation (`S.platCoinPops`) with `"coin"` SFX and popup.
  - **Following camera:** when a level is too wide/tall to render comfortably (`layout.tile < 36`, e.g., 18–25 columns), zooms to a readable tile size (up to 46 px) and smoothly tracks the hero horizontally (with directional look-ahead) and vertically via balanced `ctx.save()`/`ctx.restore()` across `drawUnderTiles` and `drawActors`. Includes parallax clouds, distant rolling hills, grounded hero shadow, screen-space coordinate mapping for `burst`/`pop`/`getHeroPos`, and an off-screen `🚩 →` goal indicator pill when the goal is outside the viewport.
  - **Hero sprite & SFX integration:** draws the hero with `api.drawHero` (supports Chat 1's kid doodle cutout seamlessly, hiding the solid backing disc when `S.heroImage` is present) plus squash-and-stretch and walk bob. Calls `SketchSFX.play` for `"jump"`, `"coin"`, `"boost"`, `"hurt"`, and `"win"`, plus `api.shake` and `api.flash` on death.
  - How to test: Run `npm run smoke -- --port 8083` (passed: 0 errors across desktop 1280×800 and phone 390×844) and inspect `test-results/desktop-sky-jumper-play.png`, `test-results/phone-sky-jumper-play.png`, `test-results/platformer-wide-start.png`, and `test-results/platformer-wide-scrolled.png`.

## Decisions
- **Camera activation threshold (`layout.tile < 36`):** On standard-sized levels like the 16×9 `Cloud Hop Ledges` sample (`layout.tile = 38`), keeping the full level visible avoids awkwardly clipping 1 column off the right edge. When a level is wider or taller (`layout.tile < 36`, such as 18–25 column levels), the camera automatically zooms to readable tiles and scrolls smoothly.
- **Off-screen goal pill threshold (`goalScreenX > cw + 6 || goalScreenX < -6`):** Only shows the edge arrow pill when the goal flag is truly outside the canvas so it never overlaps a visible flag.
- **Self-contained camera transform:** Applied the camera transform inside `drawUnderTiles` and restored `ctx` at the end of `drawActors` (while mapping `burst`, `pop`, and `getHeroPos` into screen-aligned layout coordinates). This keeps `public/game.js` untouched and stays 100% compatible with Chat 1's screen-space `shake`, `flash`, and win overlay.
- **Safe `api.pop` compatibility:** Checked whether `api.pop` is still a no-op stub; uses `api.addPopup` while stubbed and switches to `api.pop` automatically once Chat 1 implements it, avoiding duplicate popups.
- **Tap-to-jump without variable cut:** Because canvas taps (`onPointerDown`) do not hold `S.held.up`/`S.held.action`, distinguished tap jumps from held jumps so mobile taps still clear full-height ledges.

## Requests for other chats
- None.

## Problems
- None.
