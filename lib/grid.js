import { CONFIG } from "../config.js";

/**
 * Normalize any character a vision model or user might emit into one of `# . o x P F`.
 */
export function normalizeSymbol(ch) {
  if (!ch || typeof ch !== "string") return ".";
  if (ch === "#" || ch === "W" || ch === "w" || ch === "█" || ch === "■" || ch === "▓") return "#";
  if (ch === "o" || ch === "O" || ch === "0" || ch === "*" || ch === "c" || ch === "C") return "o";
  if (ch === "x" || ch === "X" || ch === "e" || ch === "E" || ch === "m" || ch === "M") return "x";
  if (ch === "P" || ch === "p" || ch === "s" || ch === "S") return "P";
  if (ch === "F" || ch === "f" || ch === "g" || ch === "G") return "F";
  if (ch === "." || ch === " " || ch === "_" || ch === "-") return ".";
  return ".";
}

function toCharMatrix(rawRows) {
  if (!rawRows) return [];
  let lines = rawRows;
  if (typeof rawRows === "string") {
    lines = rawRows.split(/\r?\n/).map(s => s.trimEnd()).filter(Boolean);
  }
  if (!Array.isArray(lines) || lines.length === 0) return [];

  return lines
    .map(row => {
      if (Array.isArray(row)) return row.map(c => normalizeSymbol(String(c)));
      if (typeof row === "string") return [...row].map(c => normalizeSymbol(c));
      return [];
    })
    .filter(r => r.length > 0);
}

function findAll(matrix, target) {
  const hits = [];
  for (let y = 0; y < matrix.length; y++) {
    for (let x = 0; x < matrix[0].length; x++) {
      if (matrix[y][x] === target) hits.push({ x, y });
    }
  }
  return hits;
}

function manhattan(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

/**
 * Shortest BFS distance on walkable cells (`#` blocked; `x` treated as walkable).
 */
export function shortestPathLength(matrix, start, goal) {
  const rows = matrix.length;
  const cols = matrix[0].length;
  const dist = Array.from({ length: rows }, () => Array(cols).fill(-1));
  const queue = [[start.x, start.y]];
  dist[start.y][start.x] = 0;
  let head = 0;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  while (head < queue.length) {
    const [cx, cy] = queue[head++];
    if (cx === goal.x && cy === goal.y) return dist[cy][cx];
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (matrix[ny][nx] === "#" || dist[ny][nx] !== -1) continue;
      dist[ny][nx] = dist[cy][cx] + 1;
      queue.push([nx, ny]);
    }
  }
  return -1;
}

/**
 * 0-1 BFS from start to target treating interior `#` as cost 1 (and outer border as impassable).
 * Returns the list of interior `#` coordinates that must be opened (empty if already reachable).
 */
function minimalWallBreachPath(matrix, start, target) {
  const rows = matrix.length;
  const cols = matrix[0].length;
  const INF = 1e9;
  const cost = Array.from({ length: rows }, () => Array(cols).fill(INF));
  const parent = Array.from({ length: rows }, () => Array(cols).fill(null));
  const deque = [];

  cost[start.y][start.x] = 0;
  deque.push([start.x, start.y]);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  while (deque.length > 0) {
    const [cx, cy] = deque.shift();
    if (cx === target.x && cy === target.y) break;
    const curCost = cost[cy][cx];

    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx <= 0 || ny <= 0 || nx >= cols - 1 || ny >= rows - 1) continue;
      const stepCost = matrix[ny][nx] === "#" ? 1 : 0;
      const nextCost = curCost + stepCost;
      if (nextCost < cost[ny][nx]) {
        cost[ny][nx] = nextCost;
        parent[ny][nx] = [cx, cy];
        if (stepCost === 0) deque.unshift([nx, ny]);
        else deque.push([nx, ny]);
      }
    }
  }

  if (cost[target.y][target.x] >= INF) return null;
  if (cost[target.y][target.x] === 0) return [];

  const wallsToOpen = [];
  let cur = [target.x, target.y];
  while (cur) {
    const [x, y] = cur;
    if (matrix[y][x] === "#") wallsToOpen.push({ x, y });
    cur = parent[y][x];
  }
  return wallsToOpen;
}

function findFarthestFloor(matrix, origin) {
  const rows = matrix.length;
  const cols = matrix[0].length;
  const dist = Array.from({ length: rows }, () => Array(cols).fill(-1));
  const queue = [[origin.x, origin.y]];
  dist[origin.y][origin.x] = 0;
  let best = { x: origin.x, y: origin.y, d: -1 };
  let head = 0;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  while (head < queue.length) {
    const [cx, cy] = queue[head++];
    if ((cx !== origin.x || cy !== origin.y) && dist[cy][cx] > best.d && matrix[cy][cx] !== "#") {
      best = { x: cx, y: cy, d: dist[cy][cx] };
    }
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx <= 0 || ny <= 0 || nx >= cols - 1 || ny >= rows - 1) continue;
      if (matrix[ny][nx] === "#" || dist[ny][nx] !== -1) continue;
      dist[ny][nx] = dist[cy][cx] + 1;
      queue.push([nx, ny]);
    }
  }

  if (best.d > 0) return { x: best.x, y: best.y };

  let fallback = { x: cols - 2, y: rows - 2, d: -1 };
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (x === origin.x && y === origin.y) continue;
      const d = manhattan({ x, y }, origin);
      if (matrix[y][x] !== "#" && d > fallback.d) fallback = { x, y, d };
    }
  }
  if (fallback.d > 0) return { x: fallback.x, y: fallback.y };
  return { x: Math.max(1, cols - 2), y: Math.max(1, rows - 2) };
}

function hasFullWallBorder(matrix) {
  const rows = matrix.length;
  const cols = matrix[0].length;
  for (let x = 0; x < cols; x++) {
    if (matrix[0][x] !== "#" || matrix[rows - 1][x] !== "#") return false;
  }
  for (let y = 0; y < rows; y++) {
    if (matrix[y][0] !== "#" || matrix[y][cols - 1] !== "#") return false;
  }
  return true;
}

/**
 * Validate and gently repair a raw grid into a guaranteed-playable rectangular level.
 * Preserves kid sketches as closely as possible using 0-1 BFS minimal wall opening.
 */
export function validateGrid(rawRows, { gameMode = "quest" } = {}) {
  const fixes = [];
  let matrix = toCharMatrix(rawRows);
  if (matrix.length === 0) {
    return { ok: false, grid: [], fixes: ["Empty grid"], stats: null };
  }

  // 1. Rectangularize rows (pad short rows with `#`)
  const maxWidth = Math.max(...matrix.map(r => r.length));
  let padded = false;
  matrix = matrix.map(r => {
    if (r.length < maxWidth) {
      padded = true;
      return [...r, ...Array(maxWidth - r.length).fill("#")];
    }
    return r;
  });
  if (padded) fixes.push("Aligned jagged rows into a neat rectangle");

  // 2. Clamp size to 5..25 rows and cols
  let rows = matrix.length;
  let cols = matrix[0].length;

  if (rows > CONFIG.MAX_ROWS || cols > CONFIG.MAX_COLS) {
    matrix = matrix.slice(0, CONFIG.MAX_ROWS).map(r => r.slice(0, CONFIG.MAX_COLS));
    rows = matrix.length;
    cols = matrix[0].length;
    fixes.push(`Trimmed oversized grid to ${rows}x${cols}`);
  }
  while (rows < CONFIG.MIN_ROWS) {
    matrix.push(Array(cols).fill("."));
    rows++;
    fixes.push("Expanded height to minimum 5 rows");
  }
  if (cols < CONFIG.MIN_COLS) {
    const add = CONFIG.MIN_COLS - cols;
    matrix = matrix.map(r => [...r, ...Array(add).fill(".")]);
    cols = CONFIG.MIN_COLS;
    fixes.push("Expanded width to minimum 5 columns");
  }

  // 3. Ensure solid `#` border without destroying edge `P`/`F`/`o`/`x`
  if (!hasFullWallBorder(matrix)) {
    if (rows <= CONFIG.MAX_ROWS - 2 && cols <= CONFIG.MAX_COLS - 2) {
      const borderRow = Array(cols + 2).fill("#");
      matrix = [borderRow, ...matrix.map(r => ["#", ...r, "#"]), [...borderRow]];
      rows += 2;
      cols += 2;
      fixes.push("Added a protective wall border around your sketch");
    } else {
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const isEdge = y === 0 || y === rows - 1 || x === 0 || x === cols - 1;
          if (!isEdge) continue;
          const ch = matrix[y][x];
          if (ch === "P" || ch === "F" || ch === "o" || ch === "x") {
            const ix = Math.min(cols - 2, Math.max(1, x));
            const iy = Math.min(rows - 2, Math.max(1, y));
            if (matrix[iy][ix] === "." || matrix[iy][ix] === "#") {
              matrix[iy][ix] = ch;
            }
          }
          matrix[y][x] = "#";
        }
      }
      fixes.push("Sealed the outer border with walls");
    }
  }

  // 4. Enforce exactly one `P` and one `F` inside the border
  const starts = findAll(matrix, "P");
  if (starts.length > 1) {
    for (let i = 1; i < starts.length; i++) matrix[starts[i].y][starts[i].x] = ".";
    fixes.push("Kept one Start (P) tile and cleared extras");
  }
  let pPos = starts[0] || null;

  const finishes = findAll(matrix, "F");
  if (finishes.length > 1) {
    for (let i = 1; i < finishes.length; i++) matrix[finishes[i].y][finishes[i].x] = ".";
    fixes.push("Kept one Goal (F) tile and cleared extras");
  }
  let fPos = finishes[0] || null;

  if (!pPos) {
    outerP: for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        if (matrix[y][x] === "." && (!fPos || fPos.x !== x || fPos.y !== y)) {
          pPos = { x, y };
          break outerP;
        }
      }
    }
    if (!pPos) pPos = { x: 1, y: 1 };
    matrix[pPos.y][pPos.x] = "P";
    fixes.push("Added a missing Start (P) tile");
  }

  if (!fPos || (fPos.x === pPos.x && fPos.y === pPos.y)) {
    fPos = findFarthestFloor(matrix, pPos);
    matrix[fPos.y][fPos.x] = "F";
    fixes.push("Added a missing Goal (F) tile");
  }

  // 5. Guarantee solvable path from P to F using 0-1 BFS minimal wall opening
  const breach = minimalWallBreachPath(matrix, pPos, fPos);
  if (breach === null) {
    let cx = pPos.x;
    let cy = pPos.y;
    while (cx !== fPos.x) {
      cx += cx < fPos.x ? 1 : -1;
      if (matrix[cy][cx] === "#") matrix[cy][cx] = ".";
    }
    while (cy !== fPos.y) {
      cy += cy < fPos.y ? 1 : -1;
      if (matrix[cy][cx] === "#") matrix[cy][cx] = ".";
    }
    fixes.push("Carved a clear path to the Goal");
  } else if (breach.length > 0) {
    for (const w of breach) matrix[w.y][w.x] = ".";
    fixes.push(`Opened ${breach.length} wall tile${breach.length > 1 ? "s" : ""} so Goal is reachable`);
  }

  // 6. Safety check: keep enemies >= 2 steps away from Start P
  const foes = findAll(matrix, "x");
  let movedSpawnFoe = false;
  for (const foe of foes) {
    if (manhattan(foe, pPos) <= 1) {
      matrix[foe.y][foe.x] = ".";
      movedSpawnFoe = true;
    }
  }
  if (movedSpawnFoe) fixes.push("Moved a foe away from Start so you never get trapped immediately");

  // 7. Mode-specific playability checks
  let coinList = findAll(matrix, "o");
  if (gameMode === "treasure" && coinList.length === 0) {
    let added = 0;
    for (let y = 1; y < rows - 1 && added < 3; y++) {
      for (let x = 1; x < cols - 1 && added < 3; x++) {
        if (matrix[y][x] === "." && manhattan({ x, y }, pPos) >= 2 && manhattan({ x, y }, fPos) >= 1) {
          matrix[y][x] = "o";
          added++;
        }
      }
    }
    if (added > 0) {
      fixes.push(`Placed ${added} treasure coins for Treasure Lock mode`);
      coinList = findAll(matrix, "o");
    }
  }

  if (gameMode === "treasure") {
    let openedForCoins = 0;
    for (const c of coinList) {
      const cBreach = minimalWallBreachPath(matrix, pPos, c);
      if (cBreach && cBreach.length > 0) {
        for (const w of cBreach) matrix[w.y][w.x] = ".";
        openedForCoins += cBreach.length;
      }
    }
    if (openedForCoins > 0) {
      fixes.push(`Opened ${openedForCoins} wall tile${openedForCoins > 1 ? "s" : ""} so every treasure can be reached`);
    }
  }

  if (gameMode === "racer") {
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let openNeighbors = 0;
    let firstWall = null;
    for (const [dx, dy] of dirs) {
      const nx = pPos.x + dx;
      const ny = pPos.y + dy;
      if (nx <= 0 || ny <= 0 || nx >= cols - 1 || ny >= rows - 1) continue;
      if (matrix[ny][nx] !== "#") openNeighbors++;
      else if (!firstWall) firstWall = { x: nx, y: ny };
    }
    if (openNeighbors <= 1 && firstWall) {
      matrix[firstWall.y][firstWall.x] = ".";
      fixes.push("Widened starting grid corner so your racer can steer smoothly");
    }
  }

  if (gameMode === "platformer") {
    if (pPos.y > 1 && matrix[pPos.y - 1][pPos.x] === "#") {
      matrix[pPos.y - 1][pPos.x] = ".";
      fixes.push("Cleared jump headroom above Start (P)");
    }
  }

  if (gameMode === "blaster" && findAll(matrix, "x").length === 0) {
    let added = 0;
    for (let y = 1; y < rows - 1 && added < 2; y++) {
      for (let x = 1; x < cols - 1 && added < 2; x++) {
        if (
          matrix[y][x] === "." &&
          manhattan({ x, y }, pPos) >= 3 &&
          manhattan({ x, y }, fPos) >= 1
        ) {
          matrix[y][x] = "x";
          added++;
        }
      }
    }
    if (added > 0) {
      fixes.push(`Spawned ${added} blaster targets for Space Blaster mode`);
    }
  }

  const finalGrid = matrix.map(r => r.join(""));
  const pathLen = shortestPathLength(matrix, pPos, fPos);

  return {
    ok: pathLen > 0,
    grid: finalGrid,
    fixes,
    stats: {
      rows,
      cols,
      coins: findAll(matrix, "o").length,
      enemies: findAll(matrix, "x").length,
      shortestPathLen: pathLen
    }
  };
}

/**
 * Deterministic fallback difficulty adapter when Gemini is unavailable or fails constraints.
 */
export function adaptGridFallback(gridRows, targetDifficulty = "easier", gameMode = "quest") {
  const matrix = toCharMatrix(gridRows);
  if (matrix.length < 5) return { grid: gridRows, hint: "Keep going — watch the enemy patrol rhythm!" };

  const rows = matrix.length;
  const cols = matrix[0].length;
  const pPos = findAll(matrix, "P")[0] || { x: 1, y: 1 };
  const fPos = findAll(matrix, "F")[0] || { x: cols - 2, y: rows - 2 };

  if (targetDifficulty === "easier") {
    const foes = findAll(matrix, "x");
    const toRemove = Math.max(1, Math.ceil(foes.length / 2));
    for (let i = 0; i < Math.min(toRemove, foes.length); i++) {
      matrix[foes[i].y][foes[i].x] = ".";
    }
    let opened = 0;
    for (let y = 2; y < rows - 2 && opened < 2; y++) {
      for (let x = 2; x < cols - 2 && opened < 2; x++) {
        if (matrix[y][x] === "#") {
          matrix[y][x] = ".";
          opened++;
        }
      }
    }
    const res = validateGrid(matrix.map(r => r.join("")), { gameMode });
    const hint =
      gameMode === "racer"
        ? "I widened the track corners and cleared an oil slick so you can drift cleanly!"
        : gameMode === "platformer"
          ? "I softened gravity and removed a tricky jumper monster — aim for the high ledge!"
          : gameMode === "blaster"
            ? "I thinned the enemy wave and boosted your laser fire rate!"
            : "I cleared some guards and opened an extra lane to give you breathing room!";
    return {
      grid: res.ok ? res.grid : gridRows,
      hint
    };
  }

  let addedFoes = 0;
  for (let y = 1; y < rows - 1 && addedFoes < 2; y++) {
    for (let x = 1; x < cols - 1 && addedFoes < 2; x++) {
      if (
        matrix[y][x] === "." &&
        manhattan({ x, y }, pPos) >= 3 &&
        manhattan({ x, y }, fPos) >= 2
      ) {
        matrix[y][x] = "x";
        addedFoes++;
      }
    }
  }
  const res = validateGrid(matrix.map(r => r.join("")), { gameMode });
  const hint =
    gameMode === "racer"
      ? "Turbo speed unlocked! Watch out for extra oil slicks on the back straight!"
      : gameMode === "platformer"
        ? "Extra baddies on patrol — stomp them from above for a clean bounce!"
        : gameMode === "blaster"
          ? "More UFOs incoming! Grab power cells for rapid-fire lasers!"
          : "Nice speed! I added sneaky patrollers — time your dashes between their turns!";
  return {
    grid: res.ok ? res.grid : gridRows,
    hint
  };
}

const FLAPPY_DRAGON_CODE = `function setup(sdk) {
  const ents = sdk.sketchEntities();
  const s = {
    y: sdk.height * 0.45,
    vy: 0,
    x: 130,
    pipes: [],
    gems: [],
    score: 0,
    target: 8,
    deaths: 0,
    invuln: 0,
    ended: false,
    spawnT: 0.4
  };
  for (let i = 0; i < 3; i++) {
    const gapY = 120 + ((i * 73) % 160);
    s.pipes.push({ x: 340 + i * 210, gapY, gap: 132, passed: false });
    s.gems.push({ x: 340 + i * 210, y: gapY, got: false });
  }
  sdk.state = s;
  sdk.hud({ score: 0, total: s.target, deaths: 0 });
}

function tick(dt, input, sdk) {
  const s = sdk.state;
  if (!s || s.ended) return;
  const spd = 165 * (sdk.difficultyScale || 1);
  if (s.invuln > 0) s.invuln -= dt;

  if (input.actionJustPressed || input.upJustPressed || input.pointer.justPressed) {
    s.vy = -285;
    sdk.burst(s.x - 10, s.y + 8, "#F4A261");
  }
  s.vy += 680 * dt;
  s.y = sdk.clamp(s.y + s.vy * dt, 22, sdk.height - 22);
  if (s.y <= 22 || s.y >= sdk.height - 22) s.vy = 0;

  s.spawnT -= dt;
  if (s.pipes.length < 4 && s.spawnT <= 0) {
    const lastX = s.pipes.length ? s.pipes[s.pipes.length - 1].x : 400;
    const gapY = 110 + Math.random() * 190;
    s.pipes.push({ x: Math.max(sdk.width + 40, lastX + 210), gapY, gap: 128, passed: false });
    s.gems.push({ x: Math.max(sdk.width + 40, lastX + 210), y: gapY, got: false });
    s.spawnT = 1.1;
  }

  for (const p of s.pipes) {
    p.x -= spd * dt;
    if (!p.passed && p.x + 26 < s.x) {
      p.passed = true;
      s.score++;
      sdk.popup(s.x, s.y - 24, "+1 Gate", "#4B9F78");
      sdk.hud({ score: s.score, total: s.target, deaths: s.deaths });
      if (s.score >= s.target) {
        s.ended = true;
        sdk.win(s.deaths === 0 ? 3 : s.deaths <= 2 ? 2 : 1);
        return;
      }
    }
    const inX = Math.abs(s.x - p.x) < 34;
    const inGap = s.y > p.gapY - p.gap / 2 + 12 && s.y < p.gapY + p.gap / 2 - 12;
    if (inX && !inGap && s.invuln <= 0) {
      s.deaths++;
      s.invuln = 1.1;
      s.vy = -180;
      sdk.burst(s.x, s.y, "#DE6B7D");
      sdk.popup(s.x, s.y - 20, "Ouch!", "#DE6B7D");
      sdk.hurt();
      sdk.hud({ score: s.score, total: s.target, deaths: s.deaths });
    }
  }
  s.pipes = s.pipes.filter(p => p.x > -60);

  for (const g of s.gems) {
    g.x -= spd * dt;
    if (!g.got && sdk.dist(s.x, s.y, g.x, g.y) < 30) {
      g.got = true;
      sdk.burst(g.x, g.y, "#E5A93C");
    }
  }
  s.gems = s.gems.filter(g => g.x > -40 && !g.got);

  sdk.clear("#FFF4FA");
  const ctx = sdk.ctx;
  for (const p of s.pipes) {
    ctx.fillStyle = "#D96592";
    ctx.fillRect(p.x - 24, 0, 48, p.gapY - p.gap / 2);
    ctx.fillRect(p.x - 24, p.gapY + p.gap / 2, 48, sdk.height - (p.gapY + p.gap / 2));
    ctx.fillStyle = "#B54772";
    ctx.fillRect(p.x - 28, p.gapY - p.gap / 2 - 10, 56, 10);
    ctx.fillRect(p.x - 28, p.gapY + p.gap / 2, 56, 10);
  }
  for (const g of s.gems) sdk.drawSprite(sdk.sprites.coin || "💎", g.x, g.y, 22);
  if (s.invuln <= 0 || Math.floor(s.invuln * 12) % 2 === 0) {
    sdk.drawSprite(sdk.sprites.hero || "🐉", s.x, s.y, 32);
  }
  sdk.drawBar(20, 18, 160, 10, s.score / s.target, "#4B9F78");
}`;

export const SAMPLE_LEVELS = [
  {
    id: "turbo-drift",
    name: "Drift Racer",
    title: "Turbo Paper Speedway",
    story: "Rev your pencil racer around the hairpin circuit! Hit glowing nitro pads for a boost, dodge slippery oil slicks, and cross the checkered line!",
    theme: "terracotta",
    gameMode: "racer",
    physics: { speed: 1.12, drift: 0.92, gravity: 1.0, jumpForce: 1.0, fireRate: 1.0, laps: 2 },
    sprites: {
      hero: "🏎️",
      coin: "⚡",
      foe: "🛢️",
      goal: "🏁",
      coinLabel: "Nitro Pads",
      foeLabel: "Oil Slicks"
    },
    sketchNotes: "Drift Racer mode — steer with smooth turning, drift corners, and hit boost pads!",
    grid: [
      "################",
      "#P..o......o...#",
      "#..####..####..#",
      "#..#........#x.#",
      "#o.#..####..#..#",
      "#..x..#F.#..o..#",
      "#.....#..#.....#",
      "#..o........x..#",
      "################"
    ]
  },
  {
    id: "sky-jumper",
    name: "Platformer",
    title: "Cloud Hop Ledges",
    story: "Gravity is on! Run and leap across floating notebook platforms, stomp patrol slimes from above, and reach the summit flag!",
    theme: "moss",
    gameMode: "platformer",
    physics: { speed: 1.0, drift: 1.0, gravity: 1.0, jumpForce: 1.08, fireRate: 1.0, laps: 1 },
    sprites: {
      hero: "🐸",
      coin: "⭐",
      foe: "👾",
      goal: "🚩",
      coinLabel: "Stars",
      foeLabel: "Slimes"
    },
    sketchNotes: "Side-View Platformer — use Left/Right + Jump (Space / Up / Action) and stomp enemies!",
    grid: [
      "################",
      "#............oF#",
      "#...........####",
      "#......o..x....#",
      "#.....#####....#",
      "#..o...........#",
      "#..####...x....#",
      "#P.....o..#####",
      "################"
    ]
  },
  {
    id: "star-blaster",
    name: "Space Blaster",
    title: "Nebula Laser Arena",
    story: "Take cover behind asteroid blocks and blast every UFO out of the sky! Grab battery cells for rapid-fire lasers to open the warp gate!",
    theme: "space",
    gameMode: "blaster",
    physics: { speed: 1.05, drift: 1.0, gravity: 1.0, jumpForce: 1.0, fireRate: 1.2, laps: 1 },
    sprites: {
      hero: "🚀",
      coin: "🔋",
      foe: "🛸",
      goal: "🌀",
      coinLabel: "Power Cells",
      foeLabel: "UFOs"
    },
    sketchNotes: "Arcade Blaster mode — tap Fire/Space or click canvas to shoot lasers and clear all UFOs!",
    grid: [
      "################",
      "#P...o....x...F#",
      "#..##......##..#",
      "#......x.......#",
      "#..o........o..#",
      "#....##..##....#",
      "#..x........x..#",
      "################"
    ]
  },
  {
    id: "flappy-dragon",
    name: "Flappy Arcade",
    title: "Flappy Candy Dragon",
    story: "A custom Any-Game arcade remix! Tap to flap your wings between candy pillars, snag sparkles, and fly past 8 gates to reach the castle!",
    theme: "candy",
    gameMode: "custom",
    fallbackGenre: "platformer",
    physics: { speed: 1.0, drift: 1.0, gravity: 1.0, jumpForce: 1.0, fireRate: 1.0, laps: 1 },
    sprites: {
      hero: "🐉",
      coin: "💎",
      foe: "🔥",
      goal: "🏰",
      coinLabel: "Gems",
      foeLabel: "Fire Pillars"
    },
    sketchNotes: "Custom Arcade Sandbox powered by ArcadeSDK — tap/Space to flap through 8 gates!",
    grid: [
      "##############",
      "#P..o..x..o.F#",
      "#......#.....#",
      "#..#......#..#",
      "#..#..o...#..#",
      "#.....x......#",
      "##############"
    ],
    customGame: {
      genreLabel: "Flappy Arcade",
      controlsHint: "Tap screen, Space, or Action button to Flap through 8 gates!",
      code: FLAPPY_DRAGON_CODE
    }
  },
  {
    id: "sunlit-courtyard",
    name: "Sunny Maze",
    title: "Sunny Notebook Quest",
    story: "Your pencil hero wakes up inside a warm courtyard maze! Grab the golden coins and hop past the sneaky patrol bugs to reach the flag.",
    theme: "pastel",
    gameMode: "quest",
    sprites: {
      hero: "🦊",
      coin: "🪙",
      foe: "👾",
      goal: "🏁",
      coinLabel: "Coins",
      foeLabel: "Patrol Bugs"
    },
    sketchNotes: "Classic kid notebook maze with simple corridor turns.",
    grid: [
      "############",
      "#P..#..o..F#",
      "#.#.#.###.##",
      "#..o..x....#",
      "###.###.##.#",
      "#..o.....x.#",
      "############"
    ]
  },
  {
    id: "pearl-reef",
    name: "Pearl Lock",
    title: "Coral Pearl Lock",
    story: "The giant clam gate is locked tight! Swim through the reef, collect all 4 glowing pearls, and dodge the patrolling sharks to unlock the exit.",
    theme: "coastal",
    gameMode: "treasure",
    sprites: {
      hero: "🐠",
      coin: "🫧",
      foe: "🦈",
      goal: "🐚",
      coinLabel: "Pearls",
      foeLabel: "Sharks"
    },
    sketchNotes: "Treasure Lock mode — collect every pearl before the gate opens!",
    grid: [
      "##############",
      "#P..o..#....F#",
      "#.##.###.##.##",
      "#....x...o...#",
      "####.##.####.#",
      "#o.....x....o#",
      "##############"
    ]
  },
  {
    id: "space-tag",
    name: "Star Tag",
    title: "Starlight Monster Tag",
    story: "Whoa! These cosmic critters chase right after you! Zig-zag around the asteroid pillars, snag floating stars, and reach the rocket pad.",
    theme: "space",
    gameMode: "chase",
    sprites: {
      hero: "🚀",
      coin: "⭐",
      foe: "👽",
      goal: "🛸",
      coinLabel: "Stars",
      foeLabel: "Chasers"
    },
    sketchNotes: "Monster Tag mode — enemies actively follow your footsteps!",
    grid: [
      "##############",
      "#P.....#..o..#",
      "#..##..#..##.#",
      "#o....x......#",
      "#..##.###.##.#",
      "#....o...x..F#",
      "##############"
    ]
  },
  {
    id: "dino-dash",
    name: "Time Dash",
    title: "Volcano Dino Dash",
    story: "The volcano clock is ticking! Sprint to the safe nest before time runs out — every glowing berry adds 3 extra seconds to your timer.",
    theme: "terracotta",
    gameMode: "rush",
    sprites: {
      hero: "🦕",
      coin: "🍓",
      foe: "🔥",
      goal: "🥚",
      coinLabel: "Time Berries",
      foeLabel: "Sparks"
    },
    sketchNotes: "Time Dash mode — beat the countdown clock; coins grant +3s!",
    grid: [
      "##############",
      "#P.o.#...o...#",
      "#.##.#.#####.#",
      "#....x.....o.#",
      "###.####.###.#",
      "#o.....x....F#",
      "##############"
    ]
  }
];
