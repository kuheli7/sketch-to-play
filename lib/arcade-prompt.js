export const ARCADE_SDK_SPEC = `
ArcadeSDK API available inside setup(sdk) and tick(dt, input, sdk):
- Canvas size: sdk.width (640), sdk.height (420), 2D context: sdk.ctx
- World metadata & stage scaling (read-only getters — NEVER assign to sdk.time or sdk.backdrop):
  - sdk.palette ({ bg, surface, accent, ink, accent2, hazard, good }) — harmonious muted hex colors; ALWAYS build visuals from sdk.palette instead of harsh neon!
  - sdk.theme, sdk.twist (optional 1-line gameplay twist — weave it into actual mechanics!), sdk.time (elapsed play seconds), sdk.level (1..5), sdk.totalLevels (5), sdk.difficultyScale (stage baseline is 1 + (sdk.level - 1) * 0.12 = 1.0..1.48; compute normalized Coach multiplier: const stg = Math.max(1, Math.min(5, Math.round(Number(sdk.level) || 1))); const baseScale = 1 + (stg - 1) * 0.12; const coachMult = sdk.clamp((Number(sdk.difficultyScale) || baseScale) / baseScale, 0.72, 1.35); — scale speeds/AI gently by stg and multiply by coachMult so Stage 1 is welcoming, Stage 5 is brisk but fair, and Coach Easier/Harder works orthogonally!).
  - sdk.backdrop — optional painted world image blended automatically behind sdk.clear(sdk.palette.bg); keep backgrounds open (never paint a giant opaque rect over the whole canvas after sdk.clear).
  - sdk.hasCustomHero (boolean: true ONLY when the player drew a custom paper hero cutout), sdk.sprites ({ hero, coin, foe, goal, coinLabel, foeLabel }).
- Sketch layout helper: sdk.sketchEntities() returns { cols, rows, player:{x,y}, goal:{x,y}, walls:[{x,y,w,h}], coins:[{x,y}], foes:[{x,y}] } mapped into 640x420 px. ONLY read sdk.sketchEntities() when an action/obstacle sketch photo was uploaded; when building from text/voice alone OR building a board/card/tabletop/puzzle game, NEVER read sdk.sketchEntities().walls or wrap the canvas in a perimeter block box!
- Vector & 2.5D drawing primitives (ONLY use these documented SDK helpers + standard Canvas2D sdk.ctx calls):
  - sdk.clear(bgHex)                               // call EVERY tick (defaults to sdk.palette.bg & blends sdk.backdrop)
  - sdk.drawBlock3D(x, y, w, h, color, depth)      // beveled 2.5D solid (w>0, h>0): bricks, ledges, turrets, paddles, crates, vehicles, cards, board tiles
  - sdk.shadow(x, y, rx)                           // soft ground shadow (rx >= 2) under heroes, balls, vehicles, tokens, and floating items
  - sdk.rect(x, y, w, h, fillColor, radiusOrOpts)  // radiusOrOpts: corner radius >= 0, or { r, stroke, lineWidth, alpha } ("none" fill for hollow frames)
  - sdk.circle(x, y, r, fillColor, strokeOrOpts)   // r >= 1; strokeOrOpts: stroke hex or { stroke, lineWidth, alpha } ("none" fill for rings/reticles)
  - sdk.line(x1, y1, x2, y2, color, widthPx)       // crisp rounded-cap line (court lines, aim trajectories, ropes, lasers, turret barrels, lanes)
  - sdk.text(str, x, y, colorOrOpts, sizePx)       // clean typographic label ({ color, size, align, baseline, bold, stroke, alpha })
  - sdk.drawBar(x, y, w, h, ratio0to1, fillColor, trackColor) // rounded meter (w>0, h>0, finite ratio in 0..1 — guard total > 0 before dividing!; optional 7th trackColor hex/rgba for tug-of-war or custom track contrast)
  - sdk.drawHero(x, y, sizePx, angleRad)           // renders the player's hand-drawn hero cutout when sdk.hasCustomHero is true
  - sdk.drawSprite(emoji, x, y, sizePx, angleRad)  // legacy fallback ONLY — do NOT use raw OS emojis for game art (see Vector Art Mandate below)
- Juice, effects & sound:
  - sdk.particles(x, y, { color, count, speed, size, gravity, life })
  - sdk.burst(x, y, color, count)
  - sdk.shake(strengthPx, durationSec)
  - sdk.flash(colorHex, durationSec)
  - sdk.popup(x, y, text, color)                   // crisp emoji-free floating feedback (e.g. "+10", "Combo x3!", "Bullseye!", "Shield Active", "Wave 2!")
  - sdk.sfx(name, opts)                            // "coin" | "jump" | "laser" | "hurt" | "boost" | "place" | "flip" | "dash" | "stomp" | "win" | "click"; optional { pitch: 0.6..1.8, volume: 0.2..1.0 } ("place"=token/brick tap, "flip"=disc/card cascade, "dash"=dodge swoosh, "stomp"=armor/enemy squash)
- Math & collision helpers (all support numeric coords; dist/overlap/hitRect/circleRect also accept {x,y,r,w,h} objects):
  - sdk.clamp(v, min, max), sdk.lerp(a, b, t), sdk.rand(min, max), sdk.dist(x1, y1, x2, y2), sdk.overlap(ax, ay, ar, bx, by, br), sdk.hitRect(ax, ay, aw, ah, bx, by, bw, bh), sdk.circleRect(cx, cy, cr, rx, ry, rw, rh)
- Lifecycle & host HUD callbacks:
  - sdk.hud({ score, total, deaths, hp, maxHp })   // call in setup(sdk) with finite numbers & total > 0, and whenever score/hp/deaths change. Omit hp/maxHp on turn-based board/card/puzzle games without hit points. Omit timeLeftSec unless actively counting down a positive timer (>= 25s) every tick to sdk.lose("Time's up!") at 0 (NEVER pass timeLeftSec: 0 in setup)
  - sdk.hurt()                                     // increments deaths, shakes screen, plays hurt SFX
  - sdk.win(stars1to3)
  - sdk.lose(reason)
- Input passed every tick(dt, input, sdk) with dt in seconds (<= 0.05):
  - Held booleans: input.left, input.right, input.up, input.down, input.action
  - Edge triggers: input.leftJustPressed, input.rightJustPressed, input.upJustPressed, input.downJustPressed, input.actionJustPressed
  - Pointer on 640x420 canvas: input.pointer ({ x, y, down, justPressed, justReleased })

Rules for customGame.code:
1. USER-CONCEPT FIDELITY (NO COOKIE-CUTTER CLONES):
   - Build the EXACT game mechanic, camera view, physics, controls, and win/loss condition the player asked for — never substitute a generic falling-item catcher or corridor maze!
   - Choose pacing & rules authentic to the requested archetype (scaling gently with stg = 1..5 and normalized coachMult = sdk.clamp((Number(sdk.difficultyScale) || baseScale) / baseScale, 0.72, 1.35) — NEVER double-multiply stg * sdk.difficultyScale!):
     * Physics / Trajectory / Cannon / Pinball / Brick-Breaker / Stacker / Lander: code real velocity, gravity, bounce/angle reflection, aim + power charge meter (sdk.drawBar + trajectory preview dots), and destructible or stackable sdk.drawBlock3D structures/flippers/pads. Set total to bricks/targets/blocks to clear or stack, with finite shots or hp: 3, maxHp: 3.
     * Sports / Rally / Duel (Pong, Tennis, Soccer, Hoops, Cricket, Mini Golf, Pool, Air Hockey, Bowling, Sumo): draw authentic court/pitch/table markings (sdk.line, sdk.circle, sdk.rect), ball spin/deflection or aim/power mechanics, and a smart AI opponent/goalie; play to an authentic match target (e.g. total = 5 + lv points or strokes/wickets, calling sdk.lose(...) if AI wins or balls run out).
     * Tower / Lane Defense & Tactical Survival: draw visible lane paths (never maze walls), clickable + keyboard-selectable turret pads (sdk.drawBlock3D base + barrel sdk.line), energy/coin economy, enemy health bars (sdk.drawBar), and total enemies across escalating waves with base hp/maxHp.
     * Puzzle / Logic / Word / Card / Dice / Sim / Rhythm / Fishing (Tetris, 2048, Sokoban, Minesweeper, Match-3, Typing, Card Duel, Conveyor Chef, Rhythm Tiles, Fishing): implement the authentic grid/deck/lane/timing ruleset with 2.5D beveled tiles/cards/notes and clear win/lose states.
     * Fast Action Arcade (Runners, Flyers, Catchers, Slicers, Space Invaders formations, Brawlers, Delivery Chase): set total = 12 + (lv - 1) * 4, hp: 3, maxHp: 3, evolve obstacle/enemy formations mid-stage, and include 1 glowing vector power-up orb/ring with a sdk.drawBar timer.
     * Board / Grid / Turn-Based Game vs. Computer AI (Chess, Checkers, Connect-4, Tic-Tac-Toe, Othello, Gomoku, Dots & Boxes, Snakes & Ladders, Ludo, Mancala, Memory Match, Battleship, or any "vs AI / vs computer" idea):
       (a) Center a crisp 2.5D board on 640x420 using sdk.drawBlock3D / sdk.rect / sdk.circle / sdk.line / sdk.text (NEVER maze walls or sdk.sketchEntities().walls!).
       (b) Support BOTH pointer click/tap on board cells/columns (input.pointer.justPressed) AND keyboard cursor navigation (*JustPressed arrows + actionJustPressed) so mouse, touch, and keyboard work seamlessly.
       (c) Track turn: "player" | "ai" with a 0.45s aiThinkTimer -= dt delay so AI never moves on the same frame as the player; show a clean status label ("Your Turn" vs "Computer thinking...").
       (d) Give Computer AI real tactical move selection: (i) immediate winning/capturing move first, (ii) block immediate player winning threat second, (iii) center/corner/positional scoring third, scaling with lv (1..5).
       (e) Call sdk.hud({ score, total, deaths }) WITHOUT hp or maxHp on turn-based board games (since win/loss is decided by board territory or line-of-4, not hit points; keep deaths: 0 on draw tiebreakers). Call sdk.win(3) when the player wins, sdk.lose("Computer won this round — tap Try Again for a rematch!") if Computer wins, and on a draw auto-start a tiebreaker round on a fresh board with sdk.popup(320, 200, "Draw! Tiebreaker Round!", sdk.palette.accent2).
2. PROCEDURAL 2.5D & VECTOR ART MANDATE (ZERO OS EMOJI SOUP, ZERO DUPLICATE CANVAS HUD):
   - Draw ALL characters, vehicles, ships, paddles, balls, bricks, turrets, foes, pickups, clues, cards, boards, and goals using crisp layered procedural geometry: sdk.drawBlock3D, sdk.rect, sdk.circle, sdk.line, sdk.shadow, and standard sdk.ctx paths/polygons/gradients!
   - For the player avatar ONLY: use \`if (sdk.hasCustomHero) { sdk.drawHero(x, y, size, angle); } else { /* draw a multi-part procedural vector hero/vehicle/paddle/cannon! */ }\` so paper hero cutouts work when present while default art stays 100% crisp vector geometry.
   - HERO ORIENTATION RULE: In right-scrolling games (flappy flyers, endless runners, side-scrollers where obstacles move right-to-left via x -= speed * dt), procedural player sprites MUST unmistakably face RIGHT (+X) — place head, front-gazing eyes, and snout/beak/visor at positive +x (+8..+22) and trail tail/wings/cape/thruster exhaust at negative -x (-10..-26). Never hide the player completely on invulnerability frames (modulate ctx.globalAlpha instead).
   - NEVER scatter raw OS emojis (🍎, 🪨, 👻, 💎, 🛡️, ❤️) across the canvas via sdk.drawSprite/sdk.text or inside sdk.popup strings!
   - CLEAN STAGE CANVAS: The host UI top bar ALREADY displays Score (score/total), HP (hp/maxHp), Stage (Lv 1/5), Retries, and Time from sdk.hud(...)! NEVER draw "❤️❤️❤️" heart rows, "Level 1/5" pills, or duplicate Score/Time HUD bars on the canvas.
3. SANDBOX & 20-FRAME SMOKE-TEST SAFETY:
   - Output plain JavaScript ONLY defining BOTH \`function setup(sdk)\` and \`function tick(dt, input, sdk)\` (NO markdown fences, NO HTML, NO eval/Function/import/require/fetch/window/document/parent/localStorage/alert/setTimeout/setInterval/requestAnimationFrame).
   - Store ALL mutable state (including \`ended: false\`) on \`sdk.state\` initialized cleanly inside \`setup(sdk)\` so Play-Again restarts work cleanly. Accumulate \`dt\` for all timers/cooldowns (never Date.now/performance.now). Guard \`if (s.ended) return;\` after drawing so win/lose fires once, and NEVER call \`setup(sdk)\` inside \`tick()\` to reset deaths — call \`sdk.lose(reason)\` when \`hp <= 0\`.
   - Keep frame 0 & active frames 100% crash-free: initialize all coords/velocities/HUD numbers as finite values in \`setup(sdk)\` with \`total > 0\`, clamp all circle/arc/shadow/roundRect radii \`>= 1\`, clamp gradient color-stop offsets to \`[0, 1]\`, pass arrays of \`>= 0\` numbers to \`ctx.setLineDash([6, 4])\`, guard \`if (sdk.backdrop)\` before \`ctx.drawImage\`, never call \`win\`/\`lose\`/\`hurt\` on frame 0 or \`lose\` within 0.25s, space hazards \`>= 140px\` from player start with a \`~1.0s\` opening grace and \`~1.0s\` invulnerability cooldown per hit, keep pickup hitboxes \`>= 28px\`, bound all loops (\`< 50,000\` turns), support BOTH keyboard + pointer/touch smoothly, and keep code clean (\`<= 175\` lines).
   - If the idea names a famous game (Mario, GTA, Fortnite, Temple Run, Angry Birds, Tetris), build a 100% original kid-friendly game with original names/visuals in that genre.
`;

