# Chat 3 Report (Platformer)

## Done
- **Grounded floating spawns & safe foe placement (`public/modes/platformer.js`):**
  - Added `findGroundedRow()` so if Start (`P`) is floating in mid-air, the hero immediately spawns planted on the nearest `#` floor directly below (and respawns there on death) with `onGround = true`.
  - Added `findSafeFoeSpawn()` so patrol foes (`x`) are grounded cleanly and nudged along the ledge (or to a safe grounded column) if dropping them down would place them within `1.65` tiles of the hero spawn, plus a subtle `0.55s` initial spawn grace window.
  - Added a pit safety net (`plat.y > S.playGrid.length + 0.6`) so even an edited grid with an open bottom border triggers clean death + respawn.
  - How to test: Run `node test-results/verify-platformer.mjs` (verifies floating `P` drops from row 1 to floor row 5 and a foe directly underneath is nudged >= `1.65` tiles away with `0` spawn deaths).
- **Coyote time, jump buffering, variable jump height & guaranteed reach (`public/modes/platformer.js`):**
  - Enforced the shared platformer reach contract (**>= 3 tiles up** and **>= 4 tiles across** on a single full jump) even under harsh Gemini/Coach physics overrides (`gravity: 1.6, jumpForce: 0.6, speed: 0.6`). Verified: default single jump reaches **3.35 tiles up / 5.56 tiles across**; harsh physics still reaches **3.13 tiles up / 4.44 tiles across**; verified landing directly on a 3-tile-high ledge and clearing a 4-tile-wide gap between ledges.
  - **Coyote time (`0.13s`):** walking off a ledge preserves a full ground jump for 130 ms and keeps the 1 mid-air double jump intact; once coyote expires, mid-air jumps clamp to 1.
  - **Jump buffering (`0.15s`):** pressing Jump just before landing queues the jump and fires it immediately upon touching down.
  - **Variable jump height:** releasing Jump early cuts upward velocity (`* 0.54` + `1.85x` cut gravity) for crisp short hops (~1.18 tiles) while holding Jump reaches full height (~3.35 tiles); tapping anywhere on the canvas (`onPointerDown`) performs a full jump with zero dead tap zones on mobile.
  - Added apex hang softening (`0.85x` gravity near apex while Jump is held), snappier fall gravity (`1.22x`), ceiling corner-bonk forgiveness (`0.22` tile nudge), and Coach-scaled foe patrol speed (`1.9 * clamp(speed, 0.75, 1.35)`).
  - How to test: Play `Cloud Hop Ledges` or run `node test-results/verify-platformer.mjs` (26 assertions covering reach, ledge landing, gap clear, short vs. full jump, coyote window, jump buffer, and canvas tap).
- **Stomping, block-bump KO, coin bounce, following camera & visual polish (`public/modes/platformer.js`):**
  - **Anti-tunneling head-stomp & block-bump KO:** checks both `plat.y` and `prevY` so fast falls (even on `dt = 0.05` lag spikes) register cleanly as stomps, snaps hero cleanly above the foe, grants `0.16s` post-stomp invuln against adjacent foes, plays 380 ms squash animation, stomp impact ring, higher bounce when Jump is held/buffered, combo popups (`2x STOMP!`), refreshed air jump, bonus bouncing coin, `api.shake(4)`, and `"boost"` SFX. Bumping a ceiling `#` tile from underneath also collects any coin (`BUMP +1!`) AND KOs any patrol foe standing atop that block (`BUMP KO!`).
  - **Coin bounce & air/run juice:** forgiving hero-box coin pickup, spinning parabolic coin bounce (`S.platCoinPops`) with `"coin"` SFX, expanding double-jump air rings (`S.platRings`), turnaround skid dust & sprint puffs (`S.platDust`), dynamic airborne stretch/squash, and translucent (`0.42` alpha) post-death invulnerability blink so the hero never disappears completely.
  - **Following camera & 4-directional goal beacon:** when `layout.tile < 36` (wide or tall levels), zooms to readable tiles (up to 46 px) and smoothly tracks the hero horizontally (with smoothed velocity-aware look-ahead) and vertically; auto-syncs if the canvas dimensions change. Shows a 4-directional/diagonal off-screen goal indicator pill (`→`, `←`, `↑`, `↓`, `↗`, `↘`, `↖`, `↙`) whenever the flag is off-screen.
  - **Theme-aware skies & side-view ledge readability:** adapts sky gradient, clouds, optional twinkling twilight stars (`lantern`/`space`/`castle`), and subtle top-edge surface trim on exposed walkable `#` ledges to the active theme swatch, plus subtle goal sparkles and grounded shadows under both hero and patrol foes.
  - **Hero sprite & SFX integration:** draws the hero with `api.drawHero` (supports Chat 1's kid doodle cutout seamlessly) and triggers `SketchSFX.play` for `"jump"`, `"coin"`, `"boost"`, `"hurt"`, and `"win"`, plus `api.shake` and `api.flash` on death.
  - How to test: Run `npm run smoke -- --port 8083` (0 errors across desktop 1280×800 and phone 390×844) and `node test-results/verify-platformer.mjs` (26/26 passed, 0 errors); inspect `test-results/desktop-sky-jumper-play.png`, `test-results/phone-sky-jumper-play.png`, `test-results/platformer-wide-start.png`, `test-results/platformer-wide-scrolled.png`, and `test-results/platformer-tall-tower.png`.

## Decisions
- **Camera activation threshold (`layout.tile < 36`):** Keeps standard levels like 16×9 `Cloud Hop Ledges` (`layout.tile = 38`) fully visible without clipping, while automatically zooming and scrolling smoothly on wider or taller levels (e.g., 24×9 canyons or 14×16 towers).
- **Full-canvas tap jump:** Removed the old `cy < height * 0.6` restriction on `onPointerDown` so kids tapping anywhere on the game canvas on a phone always jump reliably without hitting a dead bottom zone.
- **Translucent invulnerability blink (`alpha = 0.42`):** Dimmed instead of hiding the hero on blink frames so kids never lose sight of their character after respawning (and screenshots never capture a missing hero).
- **Safe foe grounding nudge:** When floating `P` drops down near a foe, nudging the foe along the same ledge (rather than leaving it floating or overlapping spawn) prevents unfair frame-1 deaths while keeping foes grounded.
- **4-directional off-screen goal pill (`14px` margin):** Extended the indicator pill to top/bottom/diagonal edges so tall climbing towers also show where the summit flag is without overlapping a visible goal.
- **Self-contained camera transform & resize guard:** Applied camera transform in `drawUnderTiles` (auto-resyncing if canvas width/height changes) and restored `ctx` in `drawActors`, keeping `public/game.js` untouched and compatible with Chat 1's screen-space `shake`, `flash`, and win overlay.
- **Safe `api.pop` compatibility:** Checks whether `api.pop` is still a no-op stub; uses `api.addPopup` while stubbed and switches to `api.pop` automatically once Chat 1 implements it.

## Requests for other chats
- None.

## Problems
- None.
