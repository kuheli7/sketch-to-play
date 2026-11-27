export const ARCADE_SDK_SPEC = `
ArcadeSDK API available inside setup(sdk) and tick(dt, input, sdk):
- Canvas size: sdk.width (640), sdk.height (420), 2D context: sdk.ctx
- Game metadata: sdk.sprites ({ hero, coin, foe, goal }), sdk.theme, sdk.difficultyScale (number ~0.8..1.25; multiply hazard/enemy speed by this!)
- Sketch layout helper: sdk.sketchEntities() returns { cols, rows, player:{x,y}, goal:{x,y}, walls:[{x,y,w,h}], coins:[{x,y}], foes:[{x,y}] } mapped from the player's paper sketch into 640x420 pixel coordinates!
- Drawing helpers (prefer these over verbose raw ctx calls to keep code short and bug-free):
  - sdk.clear(bgHex)
  - sdk.rect(x, y, w, h, fillColor, radiusOrOpts)  // radiusOrOpts: number corner radius, or { r, stroke, lineWidth, alpha }
  - sdk.circle(x, y, r, fillColor, strokeOrOpts)   // strokeOrOpts: stroke color string, or { stroke, lineWidth, alpha }
  - sdk.line(x1, y1, x2, y2, color, widthPx)
  - sdk.text(str, x, y, colorOrOpts, sizePx)       // colorOrOpts: color string, or { color, size, align, baseline, bold, stroke }
  - sdk.drawHero(x, y, sizePx, angleRad)           // draws kid's hand-drawn hero cutout (or hero emoji)
  - sdk.drawSprite(emoji, x, y, sizePx, angleRad)
  - sdk.drawBar(x, y, w, h, ratio0to1, fillColor)
- Juice, effects & sound:
  - sdk.particles(x, y, { color, count, speed, size, gravity, life })  // color can be a hex string or array of colors
  - sdk.burst(x, y, color, count)                  // quick radial particle burst
  - sdk.shake(strengthPx, durationSec)             // camera shake on impacts/explosions (e.g. sdk.shake(8, 0.2))
  - sdk.flash(colorHex, durationSec)               // brief screen flash overlay
  - sdk.popup(x, y, text, color)                   // floating score/feedback text
  - sdk.sfx(name)                                  // play sound: "coin" | "jump" | "laser" | "hurt" | "boost" | "win" | "click"
- Math & collision helpers: sdk.clamp(v, min, max), sdk.lerp(a, b, t), sdk.rand(min, max), sdk.dist(x1, y1, x2, y2), sdk.overlap(ax, ay, ar, bx, by, br), sdk.hitRect(ax, ay, aw, ah, bx, by, bw, bh), sdk.circleRect(cx, cy, cr, rx, ry, rw, rh)
- Lifecycle callbacks:
  - sdk.hud({ score, total, deaths, timeLeftSec })
  - sdk.hurt()   // increments death counter, shakes screen, and plays hurt SFX
  - sdk.win(stars1to3)
  - sdk.lose(reason)
- Input object passed every tick(dt, input, sdk) with dt in seconds (<= 0.05):
  - Held booleans: input.left, input.right, input.up, input.down, input.action
  - Edge triggers: input.leftJustPressed, input.rightJustPressed, input.upJustPressed, input.downJustPressed, input.actionJustPressed
  - Pointer on canvas: input.pointer ({ x, y, down, justPressed })
Rules for customGame.code:
- Output plain JavaScript ONLY (NO markdown fences, NO HTML, NO import/fetch/eval/window/document/parent).
- Define BOTH: function setup(sdk) { ... } and function tick(dt, input, sdk) { ... }.
- Store state on sdk.state. Guard against ended state so sdk.win() / sdk.lose() only fires once.
- Keep enemies and hazards safely spaced away from the player at start so frame 1 is always fair (never spawn an enemy on top of the player).
- Avoid unbounded loops; loops are guarded at 50,000 turns per frame.
- Use sdk.rect, sdk.circle, sdk.text, sdk.particles, sdk.shake, and sdk.sfx for crisp visuals and feel.
- Support BOTH keyboard/D-pad AND touch/pointer controls smoothly! Keep code concise (<= 115 lines).
`;
