export const ARCADE_SDK_SPEC = `
ArcadeSDK API available inside setup(sdk) and tick(dt, input, sdk):
- Canvas size: sdk.width (640), sdk.height (420), 2D context: sdk.ctx
- Game metadata: sdk.sprites ({ hero, coin, foe, goal }), sdk.theme, sdk.difficultyScale (number ~0.8..1.25; multiply hazard/enemy speed by this!)
- Sketch layout helper: sdk.sketchEntities() returns { cols, rows, player:{x,y}, goal:{x,y}, walls:[{x,y,w,h}], coins:[{x,y}], foes:[{x,y}] } mapped from the player's paper sketch into 640x420 pixel coordinates!
- Drawing helpers:
  - sdk.clear(bgHex)
  - sdk.drawSprite(emoji, x, y, sizePx)
  - sdk.drawBar(x, y, w, h, ratio0to1, fillColor)
  - sdk.burst(x, y, color)
  - sdk.popup(x, y, text, color)
- Math helpers: sdk.clamp(v, min, max), sdk.dist(x1, y1, x2, y2), sdk.overlap(ax, ay, ar, bx, by, br)
- Lifecycle callbacks:
  - sdk.hud({ score, total, deaths, timeLeftSec })
  - sdk.hurt()   // increments death counter & triggers visual feedback
  - sdk.win(stars1to3)
  - sdk.lose(reason)
- Input object passed every tick(dt, input, sdk) with dt in seconds (<= 0.05):
  - Held booleans: input.left, input.right, input.up, input.down, input.action
  - Edge triggers: input.upJustPressed, input.actionJustPressed
  - Pointer on canvas: input.pointer ({ x, y, down, justPressed })
Rules for customGame.code:
- Output plain JavaScript ONLY (NO markdown fences, NO HTML, NO import/fetch/eval/window/document/parent).
- Define BOTH: function setup(sdk) { ... } and function tick(dt, input, sdk) { ... }.
- Store state on sdk.state. Guard against ended state so sdk.win() / sdk.lose() only fires once.
- Support BOTH keyboard/D-pad AND touch/pointer controls smoothly! Keep code concise (<= 135 lines).
`;
