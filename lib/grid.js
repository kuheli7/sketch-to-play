import { CONFIG } from "../config.js";

/**
 * Normalize any character a vision model or user might emit into one of `# . o x P F`.
 */
export function normalizeSymbol(ch) {
  if (!ch || typeof ch !== "string") return ".";
  if (ch === "#" || ch === "W" || ch === "w" || ch === "█" || ch === "■" || ch === "▓") return "#";
  if (ch === "o" || ch === "O" || ch === "0" || ch === "*" || ch === "c" || ch === "C" || ch === "★" || ch === "☆" || ch === "⭐" || ch === "🪙") return "o";
  if (ch === "x" || ch === "X" || ch === "e" || ch === "E" || ch === "m" || ch === "M") return "x";
  if (ch === "P" || ch === "p" || ch === "s" || ch === "S") return "P";
  if (ch === "F" || ch === "f" || ch === "g" || ch === "G" || ch === "🏁" || ch === "🚩") return "F";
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

  // Collapse space-separated grids like "# . P . o . F #" without affecting normal grids
  const allStrings = lines.every(r => typeof r === "string");
  const isSpaceSeparated =
    allStrings &&
    lines.length >= 3 &&
    lines.every(r => /^[^\s](?: [^\s])+$/.test(r.trim()));

  return lines
    .map(row => {
      if (Array.isArray(row)) return row.map(c => normalizeSymbol(String(c)));
      if (typeof row === "string") {
        const src = isSpaceSeparated ? row.trim().replace(/ /g, "") : row;
        return [...src].map(c => normalizeSymbol(c));
      }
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

const PLATFORMER_MAX_JUMP_UP = 3;
const PLATFORMER_MAX_JUMP_ACROSS = 4;

function isStandable(matrix, x, y) {
  const rows = matrix.length;
  const cols = matrix[0].length;
  if (x <= 0 || y <= 0 || x >= cols - 1 || y >= rows - 1) return false;
  return matrix[y][x] !== "#" && matrix[y][x] !== "x" && matrix[y + 1][x] === "#";
}

function isSegmentClearY(matrix, x, yA, yB) {
  const lo = Math.min(yA, yB);
  const hi = Math.max(yA, yB);
  for (let y = lo; y <= hi; y++) {
    if (matrix[y][x] === "#") return false;
  }
  return true;
}

function isSegmentClearX(matrix, y, xA, xB) {
  const lo = Math.min(xA, xB);
  const hi = Math.max(xA, xB);
  for (let x = lo; x <= hi; x++) {
    if (matrix[y][x] === "#") return false;
  }
  return true;
}

/**
 * Checks whether a platformer jump/walk/fall arc from (x1, y1) to (x2, y2) is unobstructed.
 */
function hasClearJumpArc(matrix, x1, y1, x2, y2) {
  const rows = matrix.length;
  const cols = matrix[0].length;
  if (matrix[y2][x2] === "#") return false;
  if (x1 === x2 && y1 === y2) return true;

  const peakBase = Math.min(y1, y2);
  const peakCandidates = [peakBase];
  if (peakBase > 1 && y1 - (peakBase - 1) <= PLATFORMER_MAX_JUMP_UP) {
    peakCandidates.push(peakBase - 1);
  }

  for (const peakY of peakCandidates) {
    // Arc 1: jump up at x1 -> move horizontally at peakY -> land at x2
    if (
      isSegmentClearY(matrix, x1, y1, peakY) &&
      isSegmentClearX(matrix, peakY, x1, x2) &&
      isSegmentClearY(matrix, x2, peakY, y2)
    ) {
      return true;
    }
    // Arc 2: step horizontally at y1 -> move vertically to y2 (walk off / run under)
    if (
      isSegmentClearX(matrix, y1, x1, x2) &&
      isSegmentClearY(matrix, x2, y1, y2)
    ) {
      return true;
    }
    // Arc 3: step 1 tile out from an overhang, jump up to peakY, move across, land
    if (x1 !== x2) {
      const stepX = x1 + Math.sign(x2 - x1);
      if (
        stepX > 0 &&
        stepX < cols - 1 &&
        matrix[y1][stepX] !== "#" &&
        isSegmentClearY(matrix, stepX, y1, peakY) &&
        isSegmentClearX(matrix, peakY, stepX, x2) &&
        isSegmentClearY(matrix, x2, peakY, y2)
      ) {
        return true;
      }
      // Also allow stepping 1 tile away from target to clear an overhang right above x1
      const backX = x1 - Math.sign(x2 - x1);
      if (
        backX > 0 &&
        backX < cols - 1 &&
        Math.abs(x2 - backX) <= PLATFORMER_MAX_JUMP_ACROSS &&
        matrix[y1][backX] !== "#" &&
        isSegmentClearY(matrix, backX, y1, peakY) &&
        isSegmentClearX(matrix, peakY, backX, x2) &&
        isSegmentClearY(matrix, x2, peakY, y2)
      ) {
        return true;
      }
    }
  }
  return false;
}

/**
 * BFS over standable platformer tiles respecting reach (3 tiles up, 4 tiles across).
 */
export function checkPlatformerReachability(matrix, pPos, fPos) {
  const rows = matrix.length;
  const cols = matrix[0].length;
  const visited = Array.from({ length: rows }, () => Array(cols).fill(false));
  const reachable = [];
  const queue = [];

  if (isStandable(matrix, pPos.x, pPos.y)) {
    visited[pPos.y][pPos.x] = true;
    queue.push({ x: pPos.x, y: pPos.y });
  }

  let head = 0;
  let reachedGoal = false;

  while (head < queue.length) {
    const cur = queue[head++];
    reachable.push(cur);

    if (cur.x === fPos.x && cur.y === fPos.y) {
      reachedGoal = true;
    } else if (
      cur.y - fPos.y <= PLATFORMER_MAX_JUMP_UP &&
      Math.abs(fPos.x - cur.x) <= PLATFORMER_MAX_JUMP_ACROSS &&
      hasClearJumpArc(matrix, cur.x, cur.y, fPos.x, fPos.y)
    ) {
      reachedGoal = true;
    }

    const minX = Math.max(1, cur.x - PLATFORMER_MAX_JUMP_ACROSS);
    const maxX = Math.min(cols - 2, cur.x + PLATFORMER_MAX_JUMP_ACROSS);
    const minY = Math.max(1, cur.y - PLATFORMER_MAX_JUMP_UP);
    const maxY = rows - 2;

    for (let ny = minY; ny <= maxY; ny++) {
      for (let nx = minX; nx <= maxX; nx++) {
        if (visited[ny][nx] || !isStandable(matrix, nx, ny)) continue;
        if (hasClearJumpArc(matrix, cur.x, cur.y, nx, ny)) {
          visited[ny][nx] = true;
          queue.push({ x: nx, y: ny });
        }
      }
    }
  }

  return { reachedGoal, reachable };
}

/**
 * Enforce platformer playability:
 * 1. Start P stands on a solid wall tile (#) with jump headroom above it.
 * 2. Goal F is reachable with max jump 3 up and 4 across; otherwise add stepping-stone ledges.
 */
function repairPlatformerLevel(matrix, pPos, fPos, fixes) {
  const rows = matrix.length;
  const cols = matrix[0].length;
  let wallsOpened = 0;
  let ledgesAdded = 0;

  // 1. Ensure P stands on a solid `#` tile
  if (matrix[pPos.y + 1][pPos.x] !== "#") {
    let floorY = -1;
    for (let y = pPos.y + 1; y < rows; y++) {
      if (matrix[y][pPos.x] === "#") {
        floorY = y;
        break;
      }
    }
    const landY = floorY > 0 ? floorY - 1 : -1;
    if (landY > pPos.y && matrix[landY][pPos.x] !== "F") {
      matrix[pPos.y][pPos.x] = ".";
      pPos.y = landY;
      matrix[pPos.y][pPos.x] = "P";
      fixes.push("Grounded Start (P) onto the nearest solid platform");
    } else if (pPos.y + 1 < rows - 1 && matrix[pPos.y + 1][pPos.x] !== "F") {
      matrix[pPos.y + 1][pPos.x] = "#";
      ledgesAdded++;
      fixes.push("Added a solid platform ledge under Start (P)");
    } else {
      // Shift P onto the nearest standable cell anywhere in the interior
      let shifted = false;
      let bestSpot = null;
      let bestDist = Infinity;
      for (let y = 1; y < rows - 1; y++) {
        for (let x = 1; x < cols - 1; x++) {
          if (isStandable(matrix, x, y) && matrix[y][x] !== "F" && matrix[y][x] !== "x") {
            const d = manhattan({ x, y }, pPos);
            if (d < bestDist) {
              bestDist = d;
              bestSpot = { x, y };
            }
          }
        }
      }
      if (bestSpot) {
        matrix[pPos.y][pPos.x] = ".";
        pPos.x = bestSpot.x;
        pPos.y = bestSpot.y;
        matrix[pPos.y][pPos.x] = "P";
        shifted = true;
        fixes.push("Moved Start (P) onto a solid platform");
      }
      if (!shifted && pPos.y < rows - 2 && matrix[pPos.y + 1][pPos.x] !== "F") {
        matrix[pPos.y + 1][pPos.x] = "#";
        ledgesAdded++;
        fixes.push("Added a solid platform ledge under Start (P)");
      }
    }
  }

  // Ensure jump headroom above P
  if (pPos.y > 1 && matrix[pPos.y - 1][pPos.x] === "#") {
    matrix[pPos.y - 1][pPos.x] = ".";
    wallsOpened++;
    fixes.push("Cleared jump headroom above Start (P)");
  }

  // Re-check spawn safety after any P move (clear foes within manhattan <= 2 of grounded P)
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (Math.abs(dx) + Math.abs(dy) > 2) continue;
      const nx = pPos.x + dx;
      const ny = pPos.y + dy;
      if (nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && matrix[ny][nx] === "x") {
        matrix[ny][nx] = ".";
      }
    }
  }

  // 2. Check reachability with 3-up / 4-across physics and add stepping-stone ledges if needed
  let reach = checkPlatformerReachability(matrix, pPos, fPos);
  for (let iter = 0; iter < 28 && !reach.reachedGoal; iter++) {
    const candidates = reach.reachable.length > 0 ? reach.reachable : [pPos];
    let best = candidates[0];
    let bestScore = Infinity;
    for (const c of candidates) {
      const climbNeeded = Math.max(0, c.y - fPos.y);
      const horiz = Math.abs(c.x - fPos.x);
      const score = climbNeeded * 2.5 + horiz;
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }

    // Desired next standable cell (sx, sy) closer to F within (<= 2 up, <= 3 across)
    let sy;
    if (best.y - fPos.y > 2) {
      sy = Math.max(1, best.y - 2);
    } else if (best.y > fPos.y) {
      sy = Math.max(1, fPos.y);
    } else {
      sy = Math.min(rows - 3, Math.max(1, best.y));
    }

    const dxRaw = fPos.x - best.x;
    let stepDx;
    if (dxRaw === 0) {
      // Offset horizontally when climbing straight up so we don't cap our own head
      stepDx = best.x + 2 <= cols - 2 ? 2 : best.x - 2 >= 1 ? -2 : best.x + 1 <= cols - 2 ? 1 : -1;
    } else {
      stepDx = Math.sign(dxRaw) * Math.min(3, Math.abs(dxRaw));
    }
    const sx = Math.max(1, Math.min(cols - 2, best.x + stepDx));
    const ledgeY = Math.min(rows - 2, sy + 1);
    const standY = ledgeY - 1;

    let modified = false;
    // Place a 2-tile stepping-stone ledge at ledgeY (preserve P/F; gently nudge o/x up if blocking)
    const ledgeXs = [sx];
    const secondX = sx + (dxRaw >= 0 ? 1 : -1);
    if (secondX >= 1 && secondX <= cols - 2) ledgeXs.push(secondX);

    const isPlayerFloor = (x, y) => x === pPos.x && y === pPos.y + 1;

    for (const lx of ledgeXs) {
      const ch = matrix[ledgeY][lx];
      if (ch === ".") {
        matrix[ledgeY][lx] = "#";
        modified = true;
      } else if (ch === "o" && standY >= 1 && matrix[standY][lx] === ".") {
        matrix[standY][lx] = "o";
        matrix[ledgeY][lx] = "#";
        modified = true;
      } else if (ch === "x") {
        // Rise a solid island tile out of a lava/hazard basin so standY stays safe to land on
        matrix[ledgeY][lx] = "#";
        modified = true;
      }
      if (standY >= 1 && !isPlayerFloor(lx, standY) && (matrix[standY][lx] === "#" || matrix[standY][lx] === "x")) {
        if (matrix[standY][lx] === "#") wallsOpened++;
        matrix[standY][lx] = ".";
        modified = true;
      }
    }
    if (modified) ledgesAdded++;

    // Ensure clear jump arc from best to (sx, standY) so walls/ceilings never block the new ledge
    const arcPeakY = Math.min(best.y, standY);
    for (let cy = best.y - 1; cy >= arcPeakY; cy--) {
      if (matrix[cy][best.x] === "#" && !isPlayerFloor(best.x, cy)) {
        matrix[cy][best.x] = ".";
        wallsOpened++;
        modified = true;
      }
    }
    const xLo = Math.min(best.x, sx);
    const xHi = Math.max(best.x, sx);
    for (let cx = xLo; cx <= xHi; cx++) {
      if (cx > 0 && cx < cols - 1 && matrix[arcPeakY][cx] === "#" && !isPlayerFloor(cx, arcPeakY)) {
        matrix[arcPeakY][cx] = ".";
        wallsOpened++;
        modified = true;
      }
    }
    if (standY > arcPeakY) {
      for (let cy = arcPeakY; cy <= standY; cy++) {
        if (matrix[cy][sx] === "#" && !isPlayerFloor(sx, cy)) {
          matrix[cy][sx] = ".";
          wallsOpened++;
          modified = true;
        }
      }
    }

    if (!modified) {
      // Clear any remaining wall directly along the jump line from best toward F
      let clearedDirect = false;
      const fxLo = Math.min(best.x, fPos.x);
      const fxHi = Math.max(best.x, fPos.x);
      const targetY = Math.min(best.y, fPos.y);
      for (let cy = best.y - 1; cy >= targetY && !clearedDirect; cy--) {
        if (matrix[cy][best.x] === "#" && !isPlayerFloor(best.x, cy)) {
          matrix[cy][best.x] = ".";
          wallsOpened++;
          clearedDirect = true;
        }
      }
      for (let cx = fxLo; cx <= fxHi && !clearedDirect; cx++) {
        if (cx > 0 && cx < cols - 1 && matrix[targetY][cx] === "#" && !isPlayerFloor(cx, targetY)) {
          matrix[targetY][cx] = ".";
          wallsOpened++;
          clearedDirect = true;
        }
      }
      if (!clearedDirect) {
        const breach = minimalWallBreachPath(matrix, best, fPos);
        const safeWall = breach ? breach.find(w => !isPlayerFloor(w.x, w.y)) : null;
        if (safeWall) {
          matrix[safeWall.y][safeWall.x] = ".";
          wallsOpened++;
        } else {
          break;
        }
      }
    }

    reach = checkPlatformerReachability(matrix, pPos, fPos);
  }

  if (ledgesAdded > 0) {
    fixes.push(
      `Added ${ledgesAdded} stepping-stone ledge${ledgesAdded > 1 ? "s" : ""} so Goal is reachable by jumping`
    );
  }

  return {
    reachedGoal: reach.reachedGoal,
    wallsOpened,
    ledgesAdded
  };
}

/**
 * Validate and gently repair a raw grid into a guaranteed-playable rectangular level.
 * Preserves kid sketches as closely as possible using 0-1 BFS minimal wall opening.
 */
export function validateGrid(rawRows, { gameMode = "quest", preserveGoalPosition = false } = {}) {
  const fixes = [];
  const checks = [];
  let wallsOpened = 0;
  let matrix = toCharMatrix(rawRows);
  if (matrix.length === 0) {
    return {
      ok: false,
      grid: [],
      fixes: ["Empty grid"],
      stats: null,
      verification: {
        solvable: false,
        pathLength: 0,
        wallsOpened: 0,
        checks: []
      }
    };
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
            const dest = matrix[iy][ix];
            const isCritical = ch === "P" || ch === "F";
            if (
              dest === "." ||
              dest === "#" ||
              (isCritical && dest !== "P" && dest !== "F")
            ) {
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
      if (matrix[cy][cx] === "#") {
        matrix[cy][cx] = ".";
        wallsOpened++;
      }
    }
    while (cy !== fPos.y) {
      cy += cy < fPos.y ? 1 : -1;
      if (matrix[cy][cx] === "#") {
        matrix[cy][cx] = ".";
        wallsOpened++;
      }
    }
    fixes.push("Carved a clear path to the Goal");
  } else if (breach.length > 0) {
    for (const w of breach) matrix[w.y][w.x] = ".";
    wallsOpened += breach.length;
    fixes.push(`Opened ${breach.length} wall tile${breach.length > 1 ? "s" : ""} so Goal is reachable`);
  }

  // 6. Safety check: keep enemies safely away from Start P (prevent immediate spawn-camping)
  const foes = findAll(matrix, "x");
  const isMazeMode =
    gameMode === "quest" || gameMode === "treasure" || gameMode === "chase" || gameMode === "rush";
  let movedSpawnFoe = false;
  for (const foe of foes) {
    const tooClose = manhattan(foe, pPos) <= 2;
    const sameRowDanger =
      isMazeMode &&
      foe.y === pPos.y &&
      Math.abs(foe.x - pPos.x) <= 4 &&
      isSegmentClearX(matrix, pPos.y, pPos.x, foe.x);
    const sameColDanger =
      isMazeMode &&
      foe.x === pPos.x &&
      Math.abs(foe.y - pPos.y) <= 4 &&
      isSegmentClearY(matrix, pPos.x, pPos.y, foe.y);
    if (tooClose || sameRowDanger || sameColDanger) {
      matrix[foe.y][foe.x] = ".";
      movedSpawnFoe = true;
    }
  }
  if (movedSpawnFoe) fixes.push("Moved a foe away from Start so you never get trapped immediately");

  // Helper: collect empty floor tiles preferring tiles already reachable from P
  const collectFloorCandidates = (minDistFromP, minDistFromF) => {
    const reachable = [];
    const fallbackCells = [];
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        if (
          matrix[y][x] === "." &&
          manhattan({ x, y }, pPos) >= minDistFromP &&
          manhattan({ x, y }, fPos) >= minDistFromF
        ) {
          if (shortestPathLength(matrix, pPos, { x, y }) > 0) {
            reachable.push({ x, y });
          } else {
            fallbackCells.push({ x, y });
          }
        }
      }
    }
    return [...reachable, ...fallbackCells];
  };

  // 7. Mode-specific playability checks
  let coinList = findAll(matrix, "o");
  if (gameMode === "treasure" && coinList.length === 0) {
    const spots = collectFloorCandidates(2, 1);
    let added = 0;
    for (const spot of spots) {
      if (added >= 3) break;
      matrix[spot.y][spot.x] = "o";
      added++;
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
      wallsOpened += openedForCoins;
      fixes.push(`Opened ${openedForCoins} wall tile${openedForCoins > 1 ? "s" : ""} so every treasure can be reached`);
    }
  }

  if (gameMode === "racer") {
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const ensureCornerClearance = (pos, label) => {
      let openNeighbors = 0;
      let firstWall = null;
      for (const [dx, dy] of dirs) {
        const nx = pos.x + dx;
        const ny = pos.y + dy;
        if (nx <= 0 || ny <= 0 || nx >= cols - 1 || ny >= rows - 1) continue;
        if (matrix[ny][nx] !== "#") openNeighbors++;
        else if (!firstWall) firstWall = { x: nx, y: ny };
      }
      if (openNeighbors <= 1 && firstWall) {
        matrix[firstWall.y][firstWall.x] = ".";
        wallsOpened++;
        fixes.push(label);
      }
    };
    ensureCornerClearance(pPos, "Widened starting grid corner so your racer can steer smoothly");
    ensureCornerClearance(fPos, "Widened finish line approach so your racer can cross cleanly");

    if (coinList.length === 0) {
      const spots = collectFloorCandidates(2, 1);
      let added = 0;
      for (const spot of spots) {
        if (added >= 3) break;
        matrix[spot.y][spot.x] = "o";
        added++;
      }
      if (added > 0) {
        fixes.push(`Placed ${added} nitro boost pad${added > 1 ? "s" : ""} for Drift Racer mode`);
        coinList = findAll(matrix, "o");
      }
    }
  }

  if (gameMode === "rush" && coinList.length === 0) {
    const spots = collectFloorCandidates(2, 1);
    let added = 0;
    for (const spot of spots) {
      if (added >= 3) break;
      matrix[spot.y][spot.x] = "o";
      added++;
    }
    if (added > 0) {
      fixes.push(`Placed ${added} time-bonus pickup${added > 1 ? "s" : ""} for Time Dash mode`);
      coinList = findAll(matrix, "o");
    }
  }

  let platformerInfo = null;
  if (gameMode === "platformer") {
    platformerInfo = repairPlatformerLevel(matrix, pPos, fPos, fixes);
    wallsOpened += platformerInfo.wallsOpened;
    // Re-check 4-way connectivity in case stepping stones sealed a corridor (never remove P's floor)
    const postBreach = minimalWallBreachPath(matrix, pPos, fPos);
    if (postBreach && postBreach.length > 0) {
      let opened = 0;
      for (const w of postBreach) {
        if (w.x === pPos.x && w.y === pPos.y + 1) continue;
        matrix[w.y][w.x] = ".";
        opened++;
      }
      if (opened > 0) {
        wallsOpened += opened;
        platformerInfo.reachedGoal = checkPlatformerReachability(matrix, pPos, fPos).reachedGoal;
      }
    }
    // Prevent 4-second trivial platformer climbs on full-sized generated grids (Critique 0338 #3)
    // while respecting human-placed F coordinates in Screen 2 / Coach (preserveGoalPosition: true).
    if (!preserveGoalPosition && rows >= 7 && cols >= 10 && shortestPathLength(matrix, pPos, fPos) < 8) {
      const reachNow = checkPlatformerReachability(matrix, pPos, fPos);
      let bestGoal = null;
      let bestGoalScore = -1;
      for (const cand of reachNow.reachable) {
        if ((cand.x === pPos.x && cand.y === pPos.y) || matrix[cand.y][cand.x] === "x") continue;
        const d = shortestPathLength(matrix, pPos, cand);
        if (d < 8) continue;
        const climbBonus = Math.max(0, pPos.y - cand.y) * 2.5;
        const emptyBonus = matrix[cand.y][cand.x] === "." ? 0.5 : 0;
        const score = d + climbBonus + emptyBonus;
        if (score > bestGoalScore) {
          bestGoalScore = score;
          bestGoal = cand;
        }
      }
      if (bestGoal) {
        matrix[fPos.y][fPos.x] = ".";
        fPos = { x: bestGoal.x, y: bestGoal.y };
        matrix[fPos.y][fPos.x] = "F";
        platformerInfo.reachedGoal = true;
        fixes.push("Moved Goal (F) to a higher ledge for a fuller platformer climb");
      }
    }
  }

  if (gameMode === "blaster") {
    let foesNow = findAll(matrix, "x");
    if (foesNow.length === 0) {
      const spots = collectFloorCandidates(3, 1);
      let added = 0;
      for (const spot of spots) {
        if (added >= 2) break;
        matrix[spot.y][spot.x] = "x";
        added++;
      }
      if (added > 0) {
        fixes.push(`Spawned ${added} blaster targets for Space Blaster mode`);
        foesNow = findAll(matrix, "x");
      }
    }
    let openedForTargets = 0;
    for (const foe of foesNow) {
      const fBreach = minimalWallBreachPath(matrix, pPos, foe);
      if (fBreach && fBreach.length > 0) {
        for (const w of fBreach) matrix[w.y][w.x] = ".";
        openedForTargets += fBreach.length;
      }
    }
    if (openedForTargets > 0) {
      wallsOpened += openedForTargets;
      fixes.push(
        `Opened ${openedForTargets} wall tile${openedForTargets > 1 ? "s" : ""} so every blaster target can be reached`
      );
    }
  }

  if (gameMode === "chase") {
    let chasers = findAll(matrix, "x");
    if (chasers.length === 0) {
      const spots = collectFloorCandidates(3, 1);
      let added = 0;
      for (const spot of spots) {
        if (added >= 2) break;
        matrix[spot.y][spot.x] = "x";
        added++;
      }
      if (added > 0) {
        fixes.push(`Added ${added} chaser${added > 1 ? "s" : ""} for Monster Tag mode`);
        chasers = findAll(matrix, "x");
      }
    }
    if (chasers.length > 0 && chasers.every(ch => shortestPathLength(matrix, pPos, ch) < 0)) {
      const cBreach = minimalWallBreachPath(matrix, pPos, chasers[0]);
      if (cBreach && cBreach.length > 0) {
        for (const w of cBreach) matrix[w.y][w.x] = ".";
        wallsOpened += cBreach.length;
        fixes.push(
          `Opened ${cBreach.length} wall tile${cBreach.length > 1 ? "s" : ""} so a chaser can join the tag`
        );
      }
    }
  }

  const finalGrid = matrix.map(r => r.join(""));
  const pathLen = shortestPathLength(matrix, pPos, fPos);
  const solvable = pathLen > 0 && (gameMode !== "platformer" || Boolean(platformerInfo?.reachedGoal));
  const finalCoins = findAll(matrix, "o").length;
  const finalEnemies = findAll(matrix, "x").length;

  checks.push(`Rectangular ${rows}x${cols} grid with solid border`);
  checks.push("Exactly 1 Start (P) and 1 Goal (F)");
  checks.push("Safe spawn: no foe adjacent to P");
  if (solvable) {
    checks.push(
      wallsOpened > 0
        ? `Solvable P-to-F path (${pathLen} steps, ${wallsOpened} wall${wallsOpened > 1 ? "s" : ""} opened)`
        : `Solvable P-to-F path (${pathLen} steps)`
    );
  }
  if (gameMode === "treasure") {
    checks.push(`All ${finalCoins} treasure coin${finalCoins === 1 ? "" : "s"} reachable`);
  } else if (gameMode === "racer") {
    checks.push("Racer start clearance verified");
  } else if (gameMode === "platformer") {
    checks.push("Start (P) grounded on solid platform");
    if (platformerInfo?.reachedGoal) {
      checks.push("Jump reachability verified (3 tiles up, 4 across)");
    }
  } else if (gameMode === "blaster") {
    checks.push(`All ${finalEnemies} blaster target${finalEnemies === 1 ? "" : "s"} reachable`);
  } else if (gameMode === "chase") {
    checks.push(`${finalEnemies} chaser${finalEnemies === 1 ? "" : "s"} ready`);
  }

  return {
    ok: solvable,
    grid: finalGrid,
    fixes,
    verification: {
      solvable,
      pathLength: Math.max(0, pathLen),
      wallsOpened,
      checks
    },
    stats: {
      rows,
      cols,
      coins: finalCoins,
      enemies: finalEnemies,
      shortestPathLen: pathLen
    }
  };
}

/**
 * Deterministic fallback difficulty adapter when Gemini is unavailable or fails constraints.
 */
export function adaptGridFallback(gridRows, targetDifficulty = "easier", gameMode = "quest", request = "") {
  const matrix = toCharMatrix(gridRows);
  if (matrix.length < 5) return { grid: gridRows, hint: "Keep going — watch the enemy patrol rhythm!" };

  const rows = matrix.length;
  const cols = matrix[0].length;
  const pPos = findAll(matrix, "P")[0] || { x: 1, y: 1 };
  const fPos = findAll(matrix, "F")[0] || { x: cols - 2, y: rows - 2 };
  const req = String(request || "").toLowerCase();

  // Request-aware quick grid tweaks for local fallback
  if (req && /\b(no\s+(foes?|enem|monster|shark|ufo|ghost|slime)|remove\s+(foes?|enem|monster|all\s+foes?))\b/.test(req)) {
    for (const f of findAll(matrix, "x")) matrix[f.y][f.x] = ".";
    const res = validateGrid(matrix.map(r => r.join("")), { gameMode, preserveGoalPosition: true });
    return {
      grid: res.ok ? res.grid : gridRows,
      hint: "Cleared the hazards so you can explore freely!"
    };
  }

  if (
    req &&
    /\b(more|add|extra)\s+(?:(?:\d+|one|two|three|four|five|six|a\s+few|some|extra|more)\s+)*(coins?|stars?|pearls?|gems?|berries?|treasure|boosts?|nitro(?:\s+pads?)?|power(?:\s+cells?)?)\b/.test(
      req
    )
  ) {
    let addedCoins = 0;
    const coinSpots = [];
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        if (matrix[y][x] === "." && manhattan({ x, y }, pPos) >= 2 && manhattan({ x, y }, fPos) >= 1) {
          const nearLedge =
            gameMode === "platformer" &&
            (matrix[y + 1][x] === "#" || (y + 2 < rows && matrix[y + 2][x] === "#"));
          const reachable = shortestPathLength(matrix, pPos, { x, y }) > 0;
          coinSpots.push({
            x,
            y,
            priority: (nearLedge ? 20 : 0) + (reachable ? 10 : 0)
          });
        }
      }
    }
    coinSpots.sort((a, b) => b.priority - a.priority);
    for (const spot of coinSpots) {
      if (addedCoins >= 3) break;
      matrix[spot.y][spot.x] = "o";
      addedCoins++;
    }
    const res = validateGrid(matrix.map(r => r.join("")), { gameMode, preserveGoalPosition: true });
    return {
      grid: res.ok ? res.grid : gridRows,
      hint: `Scattered ${addedCoins || "extra"} shiny pickups across your level!`
    };
  }

  if (req && gameMode === "platformer" && /\b(lava|pit|spikes?|hazard\s*floor)\b/.test(req)) {
    let addedLava = 0;
    const floorRow = rows - 2;
    for (let x = 2; x < cols - 2 && addedLava < 3; x++) {
      if (
        matrix[floorRow][x] === "." &&
        manhattan({ x, y: floorRow }, pPos) >= 3 &&
        manhattan({ x, y: floorRow }, fPos) >= 2
      ) {
        matrix[floorRow][x] = "x";
        addedLava++;
      }
    }
    const res = validateGrid(matrix.map(r => r.join("")), { gameMode, preserveGoalPosition: true });
    return {
      grid: res.ok ? res.grid : gridRows,
      hint: "Added glowing lava floor hazards — leap across the platforms to stay safe!"
    };
  }

  if (req && /\b(wider|fewer\s+walls|less\s+walls|open\s+up|remove\s+walls|more\s+space|more\s+room)\b/.test(req)) {
    let opened = 0;
    for (let y = 2; y < rows - 2 && opened < 3; y++) {
      for (let x = 2; x < cols - 2 && opened < 3; x++) {
        if (gameMode === "platformer" && ((x === pPos.x && y === pPos.y + 1) || (x === fPos.x && y === fPos.y + 1))) {
          continue;
        }
        if (matrix[y][x] === "#") {
          matrix[y][x] = ".";
          opened++;
        }
      }
    }
    const res = validateGrid(matrix.map(r => r.join("")), { gameMode, preserveGoalPosition: true });
    return {
      grid: res.ok ? res.grid : gridRows,
      hint: "Opened extra breathing room so you can cruise smoothly!"
    };
  }

  if (targetDifficulty === "easier") {
    const foes = findAll(matrix, "x");
    const toRemove = Math.max(1, Math.ceil(foes.length / 2));
    for (let i = 0; i < Math.min(toRemove, foes.length); i++) {
      matrix[foes[i].y][foes[i].x] = ".";
    }
    let opened = 0;
    for (let y = 2; y < rows - 2 && opened < 2; y++) {
      for (let x = 2; x < cols - 2 && opened < 2; x++) {
        if (gameMode === "platformer" && ((x === pPos.x && y === pPos.y + 1) || (x === fPos.x && y === fPos.y + 1))) {
          continue;
        }
        if (matrix[y][x] === "#") {
          matrix[y][x] = ".";
          opened++;
        }
      }
    }
    const res = validateGrid(matrix.map(r => r.join("")), { gameMode, preserveGoalPosition: true });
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

  const isMazeMode =
    gameMode === "quest" || gameMode === "treasure" || gameMode === "chase" || gameMode === "rush";
  const existingFoes = findAll(matrix, "x");
  const placedFoes = [];
  const candidates = [];
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (matrix[y][x] !== ".") continue;
      if (manhattan({ x, y }, pPos) < 3 || manhattan({ x, y }, fPos) < 2) continue;
      if (isMazeMode) {
        const sameRow = y === pPos.y && Math.abs(x - pPos.x) <= 4 && isSegmentClearX(matrix, pPos.y, pPos.x, x);
        const sameCol = x === pPos.x && Math.abs(y - pPos.y) <= 4 && isSegmentClearY(matrix, pPos.x, pPos.y, y);
        if (sameRow || sameCol) continue;
      }
      const reachable = shortestPathLength(matrix, pPos, { x, y }) > 0;
      const standable = isStandable(matrix, x, y);
      const priority =
        (gameMode === "platformer" ? (standable ? 20 : 0) : 0) +
        (reachable ? 10 : 0) +
        Math.min(6, manhattan({ x, y }, pPos));
      candidates.push({ x, y, priority });
    }
  }
  candidates.sort((a, b) => b.priority - a.priority);
  for (const cand of candidates) {
    if (placedFoes.length >= 2) break;
    const tooCloseToOther = [...existingFoes, ...placedFoes].some(o => manhattan(cand, o) < 3);
    if (tooCloseToOther && candidates.length > 4) continue;
    matrix[cand.y][cand.x] = "x";
    placedFoes.push(cand);
  }
  const res = validateGrid(matrix.map(r => r.join("")), { gameMode, preserveGoalPosition: true });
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

const FLAPPY_DRAGON_CODE = `function drawCandyDragon(c, x, y, tilt, wingPhase, flapBoost) {
  if (!c || typeof c.save !== "function") return;
  const ink = "#4A223B", fb = Math.max(0, Number(flapBoost) || 0);
  const wf = Math.sin(wingPhase || 0) * (7 + fb * 5.5), wag = Math.sin((wingPhase || 0) * 0.65) * 2.8;
  c.save(); c.translate(x, y); if (tilt) c.rotate(tilt); c.lineJoin = "round"; c.lineCap = "round";
  c.fillStyle = "#6EC8BA"; c.strokeStyle = ink; c.lineWidth = 1.8;
  c.beginPath(); c.moveTo(-1, -4.5); c.quadraticCurveTo(-12, -19 - wf * 0.65, -20.5, -14.5 - wf * 0.7); c.quadraticCurveTo(-15.5, -6.5 - wf * 0.35, -7.5, -2.5); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = "#D95B86"; c.lineWidth = 2;
  c.beginPath(); c.moveTo(-10, 1.5); c.bezierCurveTo(-17, 6.2 + wag * 0.4, -23.5, -5.2 + wag * 0.8, -31, -2.4 + wag);
  c.bezierCurveTo(-23.5, 1.8 + wag * 0.85, -17, 10.8 + wag * 0.45, -9.5, 7.2); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = "#F5C259"; c.lineWidth = 1.6;
  c.beginPath(); c.moveTo(-29.5, -2.5 + wag); c.quadraticCurveTo(-34, -8.2 + wag, -36.5, -3.2 + wag);
  c.quadraticCurveTo(-33.5, -1.1 + wag, -35.8, 2.4 + wag); c.quadraticCurveTo(-32.2, 4.4 + wag, -29.5, -0.8 + wag); c.closePath(); c.fill(); c.stroke();
  for (const sp of [[-19.5, 1.2 + wag * 0.5, "#F5C259"], [-12.5, 0.2, "#8EE0D2"], [-5.5, -7.8, "#F5C259"], [0.5, -9.8, "#8EE0D2"]]) {
    c.fillStyle = sp[2]; c.beginPath(); c.moveTo(sp[0] - 2.2, sp[1] + 2.8); c.lineTo(sp[0] - 2.8, sp[1] - 4.1); c.lineTo(sp[0] + 2.4, sp[1] + 2.1); c.closePath(); c.fill(); c.stroke();
  }
  let bodyFill = "#E66892";
  if (typeof c.createLinearGradient === "function") {
    const g = c.createLinearGradient(-14, -11, 10, 14);
    g.addColorStop(0, "#FCA6C7"); g.addColorStop(0.55, "#E66892"); g.addColorStop(1, "#C44872"); bodyFill = g;
  }
  c.fillStyle = bodyFill; c.lineWidth = 2.1; c.beginPath(); c.ellipse(-3.5, 3.2, 12.6, 10.2, -0.08, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = "#FFF3E2"; c.beginPath(); c.ellipse(1.8, 5.2, 7.6, 6.0, -0.18, 0, Math.PI * 2); c.fill();
  c.strokeStyle = "rgba(184,132,96,0.45)"; c.lineWidth = 1.2;
  c.beginPath(); c.moveTo(-1.5, 3.5); c.quadraticCurveTo(3, 4.6, 7.2, 3.1); c.moveTo(-2, 6.8); c.quadraticCurveTo(2.5, 7.9, 6.5, 6.4); c.stroke();
  c.fillStyle = "#D95B86"; c.strokeStyle = ink; c.lineWidth = 1.7;
  for (const fx of [-4.5, 3.8]) { c.beginPath(); c.ellipse(fx, 12.2, 3.3, 2.1, 0.22, 0, Math.PI * 2); c.fill(); c.stroke(); }
  c.fillStyle = "#F5C259"; c.lineWidth = 1.6;
  for (const hx of [5.5, 9.2]) { c.beginPath(); c.moveTo(hx - 1.6, -11.6); c.lineTo(hx - 4.8, -18.8); c.lineTo(hx + 2.2, -12.0); c.closePath(); c.fill(); c.stroke(); }
  c.fillStyle = bodyFill; c.lineWidth = 2.1;
  c.beginPath(); c.moveTo(4, -9.6); c.bezierCurveTo(4.8, -16, 13.8, -16.2, 16, -9.6);
  c.quadraticCurveTo(21.5, -9.2, 25.6, -6.0); c.quadraticCurveTo(27.2, -3.0, 24.8, -0.1);
  c.quadraticCurveTo(20.4, 2.6, 14.4, 2.3); c.quadraticCurveTo(7.4, 2.8, 3.8, -1.8); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = "#FFF8FC"; c.beginPath(); c.arc(12.5, -7.2, 3.7, 0, Math.PI * 2); c.fill();
  c.fillStyle = "#240E1E"; c.beginPath(); c.arc(12.9, -7.1, 3.1, 0, Math.PI * 2); c.fill();
  c.fillStyle = "#FFFFFF"; c.beginPath(); c.arc(13.6, -8.0, 1.28, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(11.9, -5.9, 0.62, 0, Math.PI * 2); c.fill();
  c.fillStyle = "rgba(255,122,162,0.68)"; c.beginPath(); c.ellipse(11.6, -1.5, 2.9, 1.7, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = ink; c.beginPath(); c.arc(22.5, -5.1, 1.2, 0, Math.PI * 2); c.fill();
  c.fillStyle = "#8C294C"; c.strokeStyle = ink; c.lineWidth = 1.45;
  c.beginPath(); c.moveTo(16.6, -1.2); c.quadraticCurveTo(20.6, 2.1, 24.2, -0.9); c.quadraticCurveTo(20.5, -0.2, 16.6, -1.2); c.closePath(); c.fill(); c.stroke();
  if (fb > 0.12) {
    const pr = Math.max(1.2, 2.8 * fb);
    c.fillStyle = "rgba(245,158,11,0.84)"; c.beginPath(); c.arc(28.6, -3.5, pr, 0, Math.PI * 2); c.arc(31.4, -4.1, Math.max(1.0, pr * 0.72), 0, Math.PI * 2); c.fill();
    c.fillStyle = "rgba(255,244,184,0.9)"; c.beginPath(); c.arc(28.2, -3.5, Math.max(0.9, pr * 0.55), 0, Math.PI * 2); c.fill();
  }
  const wy = -6.2 - wf; c.fillStyle = "#9AF0E1"; c.strokeStyle = ink; c.lineWidth = 1.9;
  c.beginPath(); c.moveTo(-0.8, -1.2); c.quadraticCurveTo(-10.5, wy - 9.2, -21.2, wy - 2.2);
  c.quadraticCurveTo(-14.5, wy + 4.4, -10.2, wy + 3.8); c.quadraticCurveTo(-6.2, wy + 7.2, -1.5, 3.2); c.closePath(); c.fill(); c.stroke();
  c.strokeStyle = "rgba(74,34,59,0.55)"; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-1.8, -0.5); c.lineTo(-12.5, wy - 2.4); c.stroke();
  c.restore();
}

function drawCrystalGem(sdk, x, y, ph) {
  const c = sdk.ctx, b = Math.sin(ph || 0) * 1.8;
  if (!c || typeof c.save !== "function") { sdk.circle(x, y, 9, "#5FD3C6"); return; }
  c.save(); c.translate(x, y + b); c.lineJoin = "round";
  c.fillStyle = "rgba(95,211,198,0.22)"; c.beginPath(); c.arc(0, 0, 12, 0, Math.PI * 2); c.fill();
  c.fillStyle = "#48C4B7"; c.strokeStyle = "#226E68"; c.lineWidth = 1.5;
  c.beginPath(); c.moveTo(0, -10); c.lineTo(8, -2.5); c.lineTo(0, 10); c.lineTo(-8, -2.5); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = "#B8FFF6"; c.beginPath(); c.moveTo(0, -10); c.lineTo(8, -2.5); c.lineTo(0, -0.5); c.lineTo(-8, -2.5); c.closePath(); c.fill();
  c.fillStyle = "#FFFFFF"; c.beginPath(); c.arc(-2.4, -4.4, 1.6, 0, Math.PI * 2); c.fill(); c.restore();
}
function drawStarCore(sdk, x, y, ph) {
  const c = sdk.ctx;
  if (!c || typeof c.save !== "function") { sdk.circle(x, y, 7, "#F5C259"); return; }
  c.save(); c.translate(x, y); c.rotate(Math.sin(ph || 0) * 0.22); c.lineJoin = "round";
  c.fillStyle = "#FFCF56"; c.strokeStyle = "#B87A14"; c.lineWidth = 1.5; c.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 === 0 ? 8.8 : 4.1, a = -1.57 + i * 0.6283; if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r); else c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  c.closePath(); c.fill(); c.stroke(); c.restore();
}
function drawFinaleKeep(sdk, x, y, t) {
  sdk.circle(x, y, 21, "#FFEBA8", { alpha: 0.28 });
  sdk.drawBlock3D(x - 13, y - 4, 26, 17, "#E8D5E4", 4);
  sdk.drawBlock3D(x - 16, y - 12, 8, 23, "#F3E6F0", 3);
  sdk.drawBlock3D(x + 8, y - 12, 8, 23, "#F3E6F0", 3);
  sdk.rect(x - 4, y + 2, 8, 10, "#6E3A58", { r: 4 });
  const c = sdk.ctx;
  if (c && typeof c.save === "function") {
    c.save(); c.fillStyle = "#C75B82";
    for (const tx of [x - 12, x + 12]) { c.beginPath(); c.moveTo(tx - 5.5, y - 12); c.lineTo(tx, y - 20); c.lineTo(tx + 5.5, y - 12); c.closePath(); c.fill(); }
    c.strokeStyle = "#8C5A2B"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x, y - 21); c.stroke();
    c.fillStyle = "#F5C259"; c.beginPath(); c.moveTo(x, y - 21); c.lineTo(x + 8.5, y - 18 + Math.sin((t || 0) * 6) * 0.8); c.lineTo(x, y - 15); c.closePath(); c.fill();
    c.restore();
  }
}

function setup(sdk) {
  const stg = Math.max(1, Math.min(5, Number(sdk.level) || 1));
  const STAGE_CFG = [
    { target: 8, gap: 138, spd: 162, sway: 0, bg: "#F7EFF3", pillar: "#B87393", cap: "#8F5370", name: "Cotton Candy Sky" },
    { target: 10, gap: 132, spd: 172, sway: 0, bg: "#ECF7F5", pillar: "#5BA89C", cap: "#3E7D73", name: "Peppermint Clouds" },
    { target: 12, gap: 126, spd: 182, sway: 20, bg: "#FDF3E7", pillar: "#D48C46", cap: "#9E6229", name: "Honeycomb Sunset" },
    { target: 14, gap: 120, spd: 192, sway: 28, bg: "#EFEAF8", pillar: "#8468B8", cap: "#5C448A", name: "Berry Starlight" },
    { target: 16, gap: 115, spd: 202, sway: 34, bg: "#F9ECF2", pillar: "#C75B82", cap: "#8C3555", name: "Royal Sugar Castle" }
  ][stg - 1];
  const s = {
    stage: stg, totalStages: Math.max(5, Number(sdk.totalLevels) || 5), cfg: STAGE_CFG,
    y: sdk.height * 0.45, vy: 0, x: 132, wingPhase: 0.4, flapBoost: 0, hp: 3, maxHp: 3, pipes: [], gems: [], rings: [],
    clouds: [{ x: 110, y: 74, r: 24, v: 18 }, { x: 340, y: 116, r: 30, v: 14 }, { x: 540, y: 68, r: 22, v: 20 }],
    score: 0, spawnedCount: 3, streak: 0, target: STAGE_CFG.target, deaths: 0, invuln: 0.75, bannerT: 1.4, t: 0, ended: false, spawnT: 0.4
  };
  for (let i = 0; i < 3; i++) {
    const gY = 124 + ((i * 67 + stg * 29) % 136), px = 350 + i * 210;
    s.pipes.push({ x: px, baseGapY: gY, gapY: gY, gap: STAGE_CFG.gap, phase: i * 1.3, idx: i + 1, passed: false, hit: false });
    s.gems.push({ x: px, baseY: gY, y: gY, phase: i * 1.3, got: false });
    if (i === 1) s.rings.push({ x: px - 105, baseY: Math.max(98, Math.min(sdk.height - 98, (s.pipes[0].baseGapY + gY) * 0.5)), y: 180, phase: 0.8, got: false });
  }
  sdk.state = s;
  sdk.hud({ score: 0, total: s.target, deaths: 0, hp: s.hp, maxHp: s.maxHp });
}

function tick(dt, input, sdk) {
  const s = sdk.state;
  if (!s || s.ended) return;
  s.t = (s.t || 0) + dt;
  if (s.bannerT > 0) s.bannerT = Math.max(0, s.bannerT - dt);
  const cfg = s.cfg || { target: 8, gap: 130, spd: 168, sway: 0, bg: "#F7EFF3", pillar: "#B87393", cap: "#8F5370", name: "Candy Sky" };
  const baseScale = 1 + ((s.stage || 1) - 1) * 0.12;
  const coachMult = sdk.clamp((Number(sdk.difficultyScale) || baseScale) / baseScale, 0.72, 1.35);
  const spd = (cfg.spd + Math.min(56, s.score * 3.5)) * coachMult;
  if (s.invuln > 0) s.invuln -= dt;

  if (input.actionJustPressed || input.upJustPressed || input.pointer.justPressed) {
    s.vy = -285; s.flapBoost = 1.0; sdk.sfx("jump");
    sdk.particles(s.x - 14, s.y + 6, { color: ["#F5C259", "#FA9BC0", "#8EE0D2"], count: 8, speed: 2.2, life: 16 });
  }
  s.flapBoost = Math.max(0, (s.flapBoost || 0) - dt * 2.8);
  s.wingPhase = (s.wingPhase || 0) + dt * (s.flapBoost > 0.15 ? 18 : 8.5);
  s.vy += 680 * dt;
  s.y = sdk.clamp(s.y + s.vy * dt, 22, sdk.height - 22);
  if (s.y <= 22 || s.y >= sdk.height - 22) s.vy = 0;

  for (const c of s.clouds) { c.x -= c.v * dt; if (c.x < -50) c.x = sdk.width + 50; }

  s.spawnT -= dt;
  if (s.pipes.length < 4 && s.spawnedCount < s.target + s.deaths + 3 && s.spawnT <= 0) {
    const lp = s.pipes.length ? s.pipes[s.pipes.length - 1] : null;
    const lastX = lp ? lp.x : 400, prevGapY = lp ? lp.baseGapY : 210;
    const baseGapY = sdk.clamp(prevGapY + (Math.random() - 0.5) * 144, 112, sdk.height - 112);
    const nx = Math.max(sdk.width + 40, lastX + 210);
    s.spawnedCount++;
    const ph = s.spawnedCount * 1.25;
    s.pipes.push({ x: nx, baseGapY, gapY: baseGapY, gap: Math.max(110, cfg.gap - Math.min(22, s.score * 1.2)), phase: ph, idx: s.spawnedCount, passed: false, hit: false });
    s.gems.push({ x: nx, baseY: baseGapY, y: baseGapY, phase: ph, got: false });
    if (s.spawnedCount % 2 === 0) {
      const ry = sdk.clamp((prevGapY + baseGapY) * 0.5 + (Math.random() - 0.5) * 34, 96, sdk.height - 96);
      s.rings.push({ x: (lastX + nx) * 0.5, baseY: ry, y: ry, phase: ph + 0.7, got: false });
    }
    s.spawnT = 1.05;
  }

  for (const p of s.pipes) {
    p.x -= spd * dt;
    if (cfg.sway > 0) p.gapY = sdk.clamp(p.baseGapY + Math.sin(s.t * 1.75 + p.phase) * cfg.sway, 96, sdk.height - 96);
    const inX = Math.abs(s.x - p.x) < 28, inGap = s.y > p.gapY - p.gap / 2 + 9.5 && s.y < p.gapY + p.gap / 2 - 9.5;
    if (inX && !inGap && s.invuln <= 0) {
      p.hit = true; p.passed = true;
      s.hp = Math.max(0, s.hp - 1); s.deaths++; s.streak = 0; s.invuln = 1.15; s.vy = -175;
      sdk.burst(s.x, s.y, "#E05275", 14); sdk.hurt();
      sdk.hud({ score: s.score, total: s.target, deaths: s.deaths, hp: s.hp, maxHp: s.maxHp });
      if (s.hp <= 0) { sdk.popup(s.x, s.y - 22, "Out of Hearts!", "#D9486B"); s.ended = true; sdk.lose("Out of hearts! Watch those candy towers!"); return; }
      sdk.popup(s.x, s.y - 22, "-1 HP (" + s.hp + "/" + s.maxHp + ")", "#D9486B");
    }
    if (!p.passed && !p.hit && p.x + 26 < s.x) {
      p.passed = true; s.score++; sdk.sfx("boost");
      sdk.popup(s.x, s.y - 24, "+1 Gate", "#5D8768");
      sdk.hud({ score: s.score, total: s.target, deaths: s.deaths, hp: s.hp, maxHp: s.maxHp });
      if (s.score >= s.target) { s.ended = true; sdk.win(s.deaths === 0 ? 3 : s.deaths === 1 ? 2 : 1); return; }
    }
  }
  s.pipes = s.pipes.filter(p => p.x > -60);

  for (const g of s.gems) {
    g.x -= spd * dt;
    if (cfg.sway > 0 && typeof g.baseY === "number") g.y = sdk.clamp(g.baseY + Math.sin(s.t * 1.75 + (g.phase || 0)) * cfg.sway, 96, sdk.height - 96);
    if (!g.got && sdk.dist(s.x, s.y, g.x, g.y) < 30) {
      g.got = true; const prevBank = Math.floor(s.streak / 4); s.streak++;
      sdk.sfx("coin"); sdk.burst(g.x, g.y, "#48C4B7");
      if (Math.floor(s.streak / 4) > prevBank && s.hp < s.maxHp) {
        s.hp++; sdk.hud({ score: s.score, total: s.target, deaths: s.deaths, hp: s.hp, maxHp: s.maxHp });
        sdk.popup(g.x, g.y - 18, "+1 HP Sugar Heal!", "#D9486B");
      } else sdk.popup(g.x, g.y - 16, s.streak > 1 ? s.streak + "x Crystal!" : "+Crystal", "#2A8F84");
    }
  }
  s.gems = s.gems.filter(g => g.x > -40 && !g.got);

  for (const r of s.rings) {
    r.x -= spd * dt;
    r.y = sdk.clamp(r.baseY + Math.sin(s.t * 2.3 + r.phase) * 14, 92, sdk.height - 92);
    if (!r.got && sdk.dist(s.x, s.y, r.x, r.y) < 34) {
      r.got = true; const prevBank = Math.floor(s.streak / 4); s.streak += 2;
      sdk.sfx("boost"); sdk.burst(r.x, r.y, "#F5C259", 14);
      if (Math.floor(s.streak / 4) > prevBank && s.hp < s.maxHp) {
        s.hp++; sdk.hud({ score: s.score, total: s.target, deaths: s.deaths, hp: s.hp, maxHp: s.maxHp });
        sdk.popup(r.x, r.y - 20, "Star Ring +2 · +1 HP", "#D9486B");
      } else sdk.popup(r.x, r.y - 20, "Star Ring +2!", "#D99B26");
    }
  }
  s.rings = s.rings.filter(r => r.x > -48 && !r.got);

  const pal = sdk.palette || {};
  sdk.clear(cfg.bg || pal.bg || "#F7EFF3");
  sdk.circle(140, sdk.height + 95, 170, cfg.pillar || "#B87393", { alpha: sdk.backdrop ? 0.08 : 0.13 });
  sdk.circle(430, sdk.height + 95, 210, cfg.pillar || "#B87393", { alpha: sdk.backdrop ? 0.08 : 0.13 });
  for (const c of s.clouds) {
    sdk.circle(c.x, c.y, c.r, "#FFFFFF", { alpha: 0.45 });
    sdk.circle(c.x + c.r * 0.7, c.y + 4, c.r * 0.72, "#FFFFFF", { alpha: 0.42 });
  }
  const pillar = cfg.pillar || pal.accent || "#B87393", cap = cfg.cap || "#8F5370";
  for (const p of s.pipes) {
    const topH = Math.max(0, p.gapY - p.gap / 2), botY = p.gapY + p.gap / 2;
    if (topH > 12) sdk.drawBlock3D(p.x - 24, 0, 48, topH - 10, pillar, 6);
    sdk.drawBlock3D(p.x - 28, Math.max(0, topH - 12), 56, 12, cap, 5);
    sdk.drawBlock3D(p.x - 24, botY + 10, 48, Math.max(0, sdk.height - botY - 10), pillar, 6);
    sdk.drawBlock3D(p.x - 28, botY, 56, 12, cap, 5);
    if (p.idx === s.target + s.deaths) drawFinaleKeep(sdk, p.x, p.gapY, s.t);
  }
  for (const r of s.rings) {
    const pulse = 18 + Math.sin(s.t * 5 + r.phase) * 1.5;
    sdk.shadow(r.x, r.y + 22, 11);
    sdk.circle(r.x, r.y, pulse, "#F5C259", { alpha: 0.2, stroke: "#E09F2B", lineWidth: 3 });
    sdk.circle(r.x, r.y, Math.max(4, pulse - 5), "none", { stroke: "#FFF3B8", lineWidth: 1.5 });
    drawStarCore(sdk, r.x, r.y, s.t * 2.2 + r.phase);
  }
  for (const g of s.gems) {
    sdk.shadow(g.x, g.y + 14, 9);
    drawCrystalGem(sdk, g.x, g.y, s.t * 3.4 + (g.phase || 0));
  }
  const tilt = sdk.clamp(s.vy / 520, -0.38, 0.45);
  sdk.shadow(s.x, s.y + 18, 14);
  const hc = sdk.ctx, heroAlpha = s.invuln > 0 ? 0.5 + 0.38 * Math.abs(Math.sin(s.t * 20)) : 1;
  if (hc && typeof hc.save === "function") { hc.save(); hc.globalAlpha = heroAlpha; }
  if (sdk.hasCustomHero) sdk.drawHero(s.x, s.y, 34, tilt);
  else drawCandyDragon(hc, s.x, s.y, tilt, s.wingPhase, s.flapBoost);
  if (hc && typeof hc.restore === "function") hc.restore();
  sdk.drawBar(20, 16, 140, 7, s.score / s.target, "#5D8768");
  if (s.bannerT > 0 && s.t > 0.02) {
    const a = Math.min(1, s.bannerT * 1.4);
    sdk.rect(sdk.width / 2 - 114, 42, 228, 26, "#FFFFFF", { r: 13, alpha: 0.88 * a, stroke: pillar, lineWidth: 1.4 });
    sdk.text("Stage " + s.stage + " · " + cfg.name, sdk.width / 2, 55, { size: 12, color: "#3D2633", alpha: a });
  }
}`;

const FRUIT_CATCHER_CODE = `function drawOrchardItem(sdk, it, t) {
  const c = sdk.ctx, x = it.x, y = it.y, k = it.kind, v = it.variant || "apple";
  if (k === "star") {
    sdk.circle(x, y, 16, "#F6C445", { alpha: 0.22 });
    if (!c || typeof c.save !== "function") { sdk.circle(x, y, 11, "#F6C445"); return; }
    c.save(); c.translate(x, y); c.rotate((t || 0) * 1.8 + (it.rot || 0)); c.lineJoin = "round";
    c.fillStyle = "#F6C445"; c.strokeStyle = "#B57912"; c.lineWidth = 1.7;
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 13 : 6.2, a = -Math.PI / 2 + (i * Math.PI) / 5;
      if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r); else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath(); c.fill(); c.stroke();
    c.fillStyle = "#FFF3BA"; c.beginPath(); c.arc(-2.5, -2.5, 3.2, 0, Math.PI * 2); c.fill();
    c.restore();
    return;
  }
  if (k === "hazard") {
    sdk.circle(x, y, 13.5, "rgba(185, 88, 88, 0.16)");
    if (!c || typeof c.save !== "function") { sdk.circle(x, y, 10, "#6E4730"); return; }
    c.save(); c.translate(x, y); c.rotate((it.rot || 0) + (t || 0) * 1.4); c.lineJoin = "round";
    c.fillStyle = "#5C3A24"; c.strokeStyle = "#3B2214"; c.lineWidth = 1.6;
    c.beginPath();
    for (let i = 0; i < 12; i++) {
      const r = i % 2 === 0 ? 11.8 : 7.6, a = (i * Math.PI) / 6;
      if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r * 1.12); else c.lineTo(Math.cos(a) * r, Math.sin(a) * r * 1.12);
    }
    c.closePath(); c.fill(); c.stroke();
    c.fillStyle = "#8C5C3E"; c.beginPath(); c.ellipse(0, -1.5, 5.8, 6.8, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = "#3B2214"; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(-4, -2); c.lineTo(4, 2); c.moveTo(4, -2); c.lineTo(-4, 2); c.stroke();
    c.restore();
    return;
  }
  if (!c || typeof c.save !== "function") { sdk.circle(x, y, 10, "#D94B58"); return; }
  c.save(); c.translate(x, y); c.rotate(Math.sin((t || 0) * 2.4 + (it.rot || 0)) * 0.12); c.lineJoin = "round"; c.lineCap = "round";
  if (v === "pear") {
    c.fillStyle = "#98CA53"; c.strokeStyle = "#486B22"; c.lineWidth = 1.6;
    c.beginPath(); c.arc(0, 3.2, 8.6, 0, Math.PI * 2); c.fill(); c.stroke();
    c.beginPath(); c.arc(0, -4.2, 5.6, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#C9EC8C"; c.beginPath(); c.arc(-2.6, 1.5, 3.1, 0, Math.PI * 2); c.fill();
  } else if (v === "berry") {
    c.fillStyle = "#E04462"; c.strokeStyle = "#7D1E32"; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(0, 10.5); c.quadraticCurveTo(10.5, 2, 8.5, -5.5); c.quadraticCurveTo(0, -8.5, -8.5, -5.5); c.quadraticCurveTo(-10.5, 2, 0, 10.5); c.fill(); c.stroke();
    c.fillStyle = "#FFE38E";
    for (const p of [[-3, -1], [3, -1], [0, 3], [-2.2, 5.5], [2.2, 5.5]]) { c.beginPath(); c.arc(p[0], p[1], 1, 0, Math.PI * 2); c.fill(); }
  } else {
    const isPeach = v === "peach";
    c.fillStyle = isPeach ? "#F28B66" : "#DF4855"; c.strokeStyle = isPeach ? "#8C422B" : "#7A1F28"; c.lineWidth = 1.6;
    c.beginPath(); c.arc(0, 1, 9.6, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = isPeach ? "#FFD29D" : "#FF969E"; c.beginPath(); c.arc(-3.2, -2.2, 3.4, 0, Math.PI * 2); c.fill();
  }
  c.strokeStyle = "#5C3A21"; c.lineWidth = 1.8; c.beginPath(); c.moveTo(0, -7.5); c.quadraticCurveTo(1.5, -12, 3.5, -12.5); c.stroke();
  c.fillStyle = "#5BA352"; c.strokeStyle = "#2E5E29"; c.lineWidth = 1.2;
  c.beginPath(); c.moveTo(0.5, -8.5); c.quadraticCurveTo(6.5, -12.5, 8.5, -7.5); c.quadraticCurveTo(4, -5.5, 0.5, -8.5); c.fill(); c.stroke();
  c.fillStyle = "#FFFFFF"; c.beginPath(); c.arc(-3.4, -2.8, 1.4, 0, Math.PI * 2); c.fill();
  c.restore();
}

function drawHarvestBasket(sdk, x, y, caughtCount) {
  if (sdk.hasCustomHero) sdk.drawHero(x, y - 14, 28, 0);
  const c = sdk.ctx;
  if (caughtCount > 0) {
    sdk.circle(x - 12, y - 1, 5.5, "#DF4855");
    if (caughtCount > 3) sdk.circle(x + 11, y - 1.5, 5.5, "#F28B66");
    if (caughtCount > 7) sdk.circle(x, y - 3, 6, "#98CA53");
  }
  sdk.drawBlock3D(x - 32, y + 2, 64, 18, "#B8845A", 5);
  sdk.drawBlock3D(x - 36, y - 3, 72, 7, "#D19E70", 3);
  if (c && typeof c.save === "function") {
    c.save(); c.strokeStyle = "rgba(92, 54, 26, 0.48)"; c.lineWidth = 1.4;
    for (let wx = -24; wx <= 24; wx += 12) {
      c.beginPath(); c.moveTo(x + wx - 3, y + 4); c.lineTo(x + wx + 3, y + 17); c.stroke();
      c.beginPath(); c.moveTo(x + wx + 3, y + 4); c.lineTo(x + wx - 3, y + 17); c.stroke();
    }
    c.strokeStyle = "#8C5B34"; c.lineWidth = 2.6;
    c.beginPath(); c.arc(x, y - 2, 24, Math.PI * 1.08, Math.PI * 1.92); c.stroke();
    c.restore();
  }
}

const ORCHARD_STAGE_NAMES = ["Sunny Orchard", "Morning Dew", "Cider Breeze", "Golden Harvest", "Starlight Feast"];

function setup(sdk) {
  const stg = Math.max(1, Math.min(5, Number(sdk.level) || 1));
  const target = 18 + (stg - 1) * 4;
  sdk.state = {
    stage: stg, stageName: ORCHARD_STAGE_NAMES[stg - 1], totalStages: Math.max(5, Number(sdk.totalLevels) || 5),
    x: sdk.width * 0.5, y: sdk.height - 46, items: [], lastFruitX: null, lastHazardX: null,
    score: 0, streak: 0, hp: 3, maxHp: 3, target, deaths: 0, invuln: 0.85, bannerT: 1.4, spawnT: 0.35, t: 0, ended: false
  };
  sdk.hud({ score: 0, total: target, deaths: 0, hp: 3, maxHp: 3 });
}

function tick(dt, input, sdk) {
  const s = sdk.state;
  if (!s || s.ended) return;
  s.t = (s.t || 0) + dt;
  if (s.bannerT > 0) s.bannerT = Math.max(0, s.bannerT - dt);
  const baseScale = 1 + ((s.stage || 1) - 1) * 0.12;
  const coachMult = sdk.clamp((Number(sdk.difficultyScale) || baseScale) / baseScale, 0.72, 1.35);
  const baseVy = 122 + ((s.stage || 1) - 1) * 14;
  if (s.invuln > 0) s.invuln -= dt;

  const moveSpd = 340 * (input.action ? 1.32 : 1);
  if (input.left) s.x -= moveSpd * dt;
  if (input.right) s.x += moveSpd * dt;
  if (input.pointer.down || input.pointer.justPressed) {
    s.x += (input.pointer.x - s.x) * Math.min(1, dt * 14);
  }
  s.x = sdk.clamp(s.x, 44, sdk.width - 44);

  s.spawnT -= dt;
  if (s.spawnT <= 0) {
    const hazardChance = Math.min(0.35, (0.16 + ((s.stage || 1) - 1) * 0.025) * coachMult);
    const isHazard = s.items.length > 0 && Math.random() < hazardChance;
    const isStar = !isHazard && (s.streak > 0 && s.streak % 3 === 0);
    const avoidX = isHazard ? s.lastFruitX : s.lastHazardX;
    let spawnX = 44 + Math.random() * (sdk.width - 88);
    for (let tries = 0; tries < 8 && avoidX !== null && Math.abs(spawnX - avoidX) < 68; tries++) {
      spawnX = 44 + Math.random() * (sdk.width - 88);
    }
    if (avoidX !== null && Math.abs(spawnX - avoidX) < 68) {
      spawnX = avoidX < sdk.width * 0.5 ? Math.min(sdk.width - 44, avoidX + 96) : Math.max(44, avoidX - 96);
    }
    if (isHazard) s.lastHazardX = spawnX;
    else s.lastFruitX = spawnX;
    const variants = ["apple", "peach", "pear", "berry"];
    s.items.push({
      x: spawnX, y: -18, vx: 0,
      vy: (baseVy + Math.min(88, s.score * 3.4) + Math.random() * 38) * coachMult,
      kind: isHazard ? "hazard" : isStar ? "star" : "fruit",
      variant: variants[Math.floor(Math.random() * variants.length)],
      rot: Math.random() * 6.28
    });
    const stageTempo = 1 + ((s.stage || 1) - 1) * 0.06;
    s.spawnT = Math.max(0.42, (0.86 - Math.min(0.32, s.score * 0.013)) / (stageTempo * coachMult));
  }

  for (const it of s.items) {
    it.vx = s.stage >= 3 ? Math.sin(s.t * 2.2 + (it.rot || 0)) * (12 + (s.stage - 2) * 8) : 0;
    it.x = sdk.clamp(it.x + it.vx * dt, 38, sdk.width - 38);
    it.y += it.vy * dt;
    if (Math.abs(it.x - s.x) < 42 && Math.abs(it.y - s.y) < 30) {
      it.done = true;
      if (it.kind === "hazard") {
        if (s.invuln <= 0) {
          s.hp = Math.max(0, s.hp - 1);
          s.deaths++;
          s.streak = 0;
          s.invuln = 1.05;
          sdk.hurt();
          sdk.burst(it.x, it.y, "#B86B4B", 10);
          sdk.hud({ score: s.score, total: s.target, deaths: s.deaths, hp: s.hp, maxHp: s.maxHp });
          if (s.hp <= 0) {
            sdk.popup(s.x, s.y - 26, "Out of Hearts!", "#B86B4B");
            s.ended = true;
            sdk.lose("Out of hearts! Watch out for prickly pinecones!");
            return;
          }
          sdk.popup(s.x, s.y - 26, "Prickly! -1 HP", "#B86B4B");
        }
      } else {
        const pts = it.kind === "star" ? 2 : 1;
        s.score = Math.min(s.target, s.score + pts);
        s.streak++;
        const healed = s.streak > 0 && s.streak % 5 === 0 && s.hp < s.maxHp;
        if (healed) s.hp++;
        sdk.sfx(healed || it.kind === "star" ? "boost" : "coin");
        sdk.particles(it.x, it.y, { color: ["#D9A44E", "#7DA678"], count: 9, speed: 2.4, life: 18 });
        sdk.popup(
          it.x,
          it.y - 16,
          healed ? "+1 HP Orchard Heal!" : it.kind === "star" ? "+2 Starfruit!" : s.streak >= 3 ? s.streak + "x Sweet!" : "+1",
          healed ? "#D96B78" : "#5D8768"
        );
        sdk.hud({ score: s.score, total: s.target, deaths: s.deaths, hp: s.hp, maxHp: s.maxHp });
        if (s.score >= s.target) {
          s.ended = true;
          sdk.win(s.deaths === 0 ? 3 : s.deaths <= 1 ? 2 : 1);
          return;
        }
      }
    }
  }
  s.items = s.items.filter(it => !it.done && it.y < sdk.height + 30);

  const pal = sdk.palette || {};
  const bgAlpha = sdk.backdrop ? 0.28 : 0.82;
  sdk.clear(pal.bg || "#EDF2EC");
  sdk.circle(96, 72, 34, "#FFFFFF", { alpha: 0.42 });
  sdk.circle(520, 86, 40, "#FFFFFF", { alpha: 0.36 });
  sdk.circle(150, sdk.height + 64, 180, "#D3E2CE", { alpha: bgAlpha });
  sdk.circle(490, sdk.height + 76, 205, "#C5D9BF", { alpha: bgAlpha });
  const groundY = sdk.height - 26;
  for (const tx of [82, 558]) {
    sdk.rect(tx - 6, groundY - 58, 12, 60, "#8B6244", { r: 4, alpha: bgAlpha });
    sdk.circle(tx, groundY - 72, 32, "#73A173", { alpha: bgAlpha });
    sdk.circle(tx - 18, groundY - 60, 22, "#629164", { alpha: bgAlpha });
    sdk.circle(tx + 18, groundY - 60, 22, "#84B281", { alpha: bgAlpha });
  }
  sdk.drawBlock3D(0, groundY, sdk.width, 28, pal.accent || "#5D8768", 5);
  for (const it of s.items) {
    sdk.shadow(it.x, Math.min(groundY, it.y + 18), 10);
    drawOrchardItem(sdk, it, s.t);
  }
  sdk.shadow(s.x, groundY + 2, 26);
  if (s.deaths === 0 || s.invuln <= 0 || Math.floor(s.invuln * 12) % 2 === 0) {
    drawHarvestBasket(sdk, s.x, s.y, s.score);
  }
  sdk.drawBar(20, 16, 140, 7, s.score / s.target, pal.accent || "#5D8768");
  if (s.bannerT > 0 && s.t > 0.02) {
    const a = Math.min(1, s.bannerT * 1.4);
    sdk.rect(sdk.width / 2 - 116, 42, 232, 26, "#FFFFFF", { r: 13, alpha: 0.88 * a, stroke: pal.accent || "#5D8768", lineWidth: 1.4 });
    sdk.text("Stage " + s.stage + " · " + (s.stageName || "Sunny Orchard"), sdk.width / 2, 55, { size: 12, color: pal.ink || "#243328", alpha: a });
  }
}`;

const MANOR_DETECTIVE_CODE = `function drawClueRelic(sdk, cl, t) {
  const x = cl.x, y = cl.y + Math.sin((t || 0) * 3.4 + x * 0.03) * 1.6, k = cl.kind || "key", c = sdk.ctx;
  sdk.circle(x, y, 15, "#E0B973", { alpha: 0.22 });
  if (!c || typeof c.save !== "function") { sdk.circle(x, y, 7, "#F2C96B"); return; }
  c.save(); c.translate(x, y); c.lineJoin = "round"; c.lineCap = "round";
  if (k === "key" || k === "ornateKey") {
    c.strokeStyle = "#F5D076"; c.fillStyle = "#B88428"; c.lineWidth = 2.2;
    c.beginPath(); c.arc(-5, 0, 4.6, 0, Math.PI * 2); c.stroke();
    if (k === "ornateKey") { c.beginPath(); c.arc(-5, 0, 1.8, 0, Math.PI * 2); c.fill(); }
    c.beginPath(); c.moveTo(-0.4, 0); c.lineTo(8.5, 0); c.moveTo(4.8, 0); c.lineTo(4.8, 3.8); c.moveTo(7.8, 0); c.lineTo(7.8, 4.4); c.stroke();
  } else if (k === "compass") {
    c.fillStyle = "#F8EED8"; c.strokeStyle = "#C9965B"; c.lineWidth = 2.2;
    c.beginPath(); c.arc(0, 0, 8.5, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = "#D1495B"; c.beginPath(); c.moveTo(0, -6.2); c.lineTo(2.4, 0); c.lineTo(-2.4, 0); c.closePath(); c.fill();
    c.fillStyle = "#4A5568"; c.beginPath(); c.moveTo(0, 6.2); c.lineTo(2.4, 0); c.lineTo(-2.4, 0); c.closePath(); c.fill();
  } else if (k === "scroll") {
    c.fillStyle = "#F5E6C8"; c.strokeStyle = "#9C7340"; c.lineWidth = 1.6;
    c.beginPath(); c.rect(-6.5, -7.5, 13, 15); c.fill(); c.stroke();
    c.fillStyle = "#C9965B"; c.fillRect(-8, -8.5, 16, 2.8); c.fillRect(-8, 5.7, 16, 2.8);
    c.fillStyle = "#C94A56"; c.beginPath(); c.arc(1.5, 1, 2.6, 0, Math.PI * 2); c.fill();
  } else if (k === "candle") {
    c.fillStyle = "#C9965B"; c.beginPath(); c.ellipse(0, 7.5, 7.5, 2.4, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#F7EFE2"; c.strokeStyle = "#B8A58E"; c.lineWidth = 1.3; c.fillRect(-3.4, -2, 6.8, 9.2);
    c.fillStyle = "#FFD166"; c.beginPath(); c.moveTo(0, -9.5); c.quadraticCurveTo(4, -4.5, 0, -2); c.quadraticCurveTo(-4, -4.5, 0, -9.5); c.fill();
  } else if (k === "lens") {
    c.strokeStyle = "#8C5B34"; c.lineWidth = 2.8; c.beginPath(); c.moveTo(3.2, 3.2); c.lineTo(8.8, 8.8); c.stroke();
    c.fillStyle = "rgba(168, 224, 245, 0.45)"; c.strokeStyle = "#E0B973"; c.lineWidth = 2.1;
    c.beginPath(); c.arc(-2, -2, 6.4, 0, Math.PI * 2); c.fill(); c.stroke();
  } else if (k === "ring") {
    c.strokeStyle = "#F5D076"; c.lineWidth = 2.4; c.beginPath(); c.arc(0, 1.8, 6.2, 0, Math.PI * 2); c.stroke();
    c.fillStyle = "#E05275"; c.strokeStyle = "#8C223C"; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(0, -8.5); c.lineTo(4.2, -4.2); c.lineTo(0, -1.5); c.lineTo(-4.2, -4.2); c.closePath(); c.fill(); c.stroke();
  } else {
    c.fillStyle = "#5FD3C6"; c.strokeStyle = "#226E68"; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(0, -8.8); c.lineTo(7.4, -1.8); c.lineTo(0, 8.8); c.lineTo(-7.4, -1.8); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = "#C8FFF8"; c.beginPath(); c.moveTo(0, -8.8); c.lineTo(7.4, -1.8); c.lineTo(0, -0.4); c.lineTo(-7.4, -1.8); c.closePath(); c.fill();
  }
  c.restore();
}

function drawDustGhost(sdk, g, t) {
  const c = sdk.ctx, bob = Math.sin((t || 0) * 4.2 + g.x * 0.04) * 2.4, x = g.x, y = g.y + bob;
  sdk.circle(x, y, 16, "rgba(168, 194, 240, 0.14)");
  if (!c || typeof c.save !== "function") { sdk.circle(x, y, 11, "#D8E2F8"); return; }
  c.save(); c.translate(x, y);
  c.fillStyle = "rgba(220, 230, 250, 0.84)"; c.strokeStyle = "rgba(120, 142, 196, 0.72)"; c.lineWidth = 1.5;
  c.beginPath(); c.arc(0, -3, 10.5, Math.PI, 0);
  c.lineTo(10.5, 9); c.quadraticCurveTo(7, 5.5, 3.5, 9.5); c.quadraticCurveTo(0, 6, -3.5, 9.5); c.quadraticCurveTo(-7, 5.5, -10.5, 9);
  c.closePath(); c.fill(); c.stroke();
  c.fillStyle = "#2A2542";
  c.beginPath(); c.arc(-3.6, -3.2, 1.8, 0, Math.PI * 2); c.arc(3.6, -3.2, 1.8, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(0, 1.2, 1.6, 2.2, 0, 0, Math.PI * 2); c.fill();
  c.restore();
}

function drawSleuth(sdk, s) {
  if (sdk.hasCustomHero) { sdk.drawHero(s.x, s.y, 30, 0); return; }
  const c = sdk.ctx, lx = s.x + Math.cos(s.ang) * 13, ly = s.y + Math.sin(s.ang) * 13;
  if (!c || typeof c.save !== "function") { sdk.circle(s.x, s.y, 11, "#7D6856"); return; }
  c.save();
  c.fillStyle = "#6E5846"; c.strokeStyle = "#2B211B"; c.lineWidth = 1.8;
  c.beginPath(); c.ellipse(s.x, s.y + 3, 11.5, 9.5, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = "#8B715C"; c.beginPath(); c.ellipse(s.x, s.y + 1, 9.2, 6.8, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = "#3E3128"; c.beginPath(); c.ellipse(s.x, s.y - 4.5, 11, 5.2, -0.08, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = "#524136"; c.beginPath(); c.arc(s.x, s.y - 6.8, 6.8, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
  c.strokeStyle = "#C9965B"; c.lineWidth = 2; c.beginPath(); c.moveTo(s.x - 6.5, s.y - 6.2); c.lineTo(s.x + 6.5, s.y - 6.2); c.stroke();
  c.fillStyle = "rgba(255, 217, 125, 0.45)"; c.beginPath(); c.arc(lx, ly, 7.5, 0, Math.PI * 2); c.fill();
  c.fillStyle = "#FFD97D"; c.strokeStyle = "#9C6B28"; c.lineWidth = 1.4; c.beginPath(); c.arc(lx, ly, 3.8, 0, Math.PI * 2); c.fill(); c.stroke();
  c.restore();
}

const MANOR_STAGE_NAMES = ["Foyer Whispers", "Velvet Parlor", "Clockwork Study", "Moonlit Gallery", "Grand Archive"];
const MANOR_ALCOVES = [
  [88, 92], [204, 78], [320, 76], [436, 78], [552, 92],
  [560, 178], [556, 274], [542, 354], [412, 358], [228, 358],
  [98, 354], [82, 218]
];
const RELIC_KINDS = ["key", "compass", "scroll", "candle", "lens", "ornateKey", "ring", "gem"];

function setup(sdk) {
  const stg = Math.max(1, Math.min(5, Number(sdk.level) || 1));
  const clueCount = [6, 7, 8, 9, 10][stg - 1];
  const ghostCount = [2, 2, 3, 3, 4][stg - 1];
  const clues = [];
  for (let i = 0; i < clueCount; i++) {
    const spot = MANOR_ALCOVES[(i * 5 + stg * 3) % MANOR_ALCOVES.length];
    clues.push({
      x: spot[0],
      y: spot[1],
      kind: RELIC_KINDS[(i + stg) % RELIC_KINDS.length],
      found: false
    });
  }
  const ghostPool = [
    { x: 118, y: 196, vx: 68, vy: 46, dazzled: false },
    { x: 522, y: 204, vx: -62, vy: -48, dazzled: false },
    { x: 320, y: 72, vx: 64, vy: 40, dazzled: false },
    { x: 320, y: 362, vx: -60, vy: -42, dazzled: false }
  ];
  const ghosts = ghostPool.slice(0, ghostCount);
  sdk.state = {
    stage: stg, stageName: MANOR_STAGE_NAMES[stg - 1], totalStages: Math.max(5, Number(sdk.totalLevels) || 5),
    x: 320, y: 220, ang: 0, clues, ghosts,
    rugs: [{ x: 215, y: 155, w: 210, h: 120 }],
    found: 0, hp: 3, maxHp: 3, deaths: 0, invuln: 1.0, bannerT: 1.4, t: 0, ended: false
  };
  sdk.hud({ score: 0, total: clues.length, deaths: 0, hp: 3, maxHp: 3 });
}

function tick(dt, input, sdk) {
  const s = sdk.state;
  if (!s || s.ended) return;
  s.t = (s.t || 0) + dt;
  if (s.bannerT > 0) s.bannerT = Math.max(0, s.bannerT - dt);
  const baseScale = 1 + ((s.stage || 1) - 1) * 0.12;
  const coachMult = sdk.clamp((Number(sdk.difficultyScale) || baseScale) / baseScale, 0.72, 1.35);
  const ghostScale = coachMult * (1 + ((s.stage || 1) - 1) * 0.08);
  if (s.invuln > 0) s.invuln -= dt;

  let dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  if (input.pointer.down) {
    const pdx = input.pointer.x - s.x, pdy = input.pointer.y - s.y;
    if (Math.hypot(pdx, pdy) > 10) { dx = pdx; dy = pdy; }
  }
  const len = Math.hypot(dx, dy);
  if (len > 0.01) {
    const spd = input.action ? 235 : 178;
    s.x = sdk.clamp(s.x + (dx / len) * spd * dt, 34, sdk.width - 34);
    s.y = sdk.clamp(s.y + (dy / len) * spd * dt, 38, sdk.height - 34);
    s.ang = Math.atan2(dy, dx);
  }

  for (const g of s.ghosts) {
    const gd = sdk.dist(s.x, s.y, g.x, g.y);
    g.dazzled = Boolean(input.action && gd < 150);
    const slowMult = g.dazzled ? 0.68 : 1;
    g.x += g.vx * ghostScale * slowMult * dt;
    g.y += g.vy * ghostScale * slowMult * dt;
    if (g.x < 44 || g.x > sdk.width - 44) g.vx *= -1;
    if (g.y < 52 || g.y > sdk.height - 44) g.vy *= -1;
    if (s.invuln <= 0 && gd < 28) {
      s.hp = Math.max(0, s.hp - 1);
      s.deaths++;
      s.invuln = 1.2;
      sdk.hurt();
      sdk.hud({ score: s.found, total: s.clues.length, deaths: s.deaths, hp: s.hp, maxHp: s.maxHp });
      if (s.hp <= 0) {
        sdk.popup(s.x, s.y - 24, "Out of Hearts!", "#C9965B");
        s.ended = true;
        sdk.lose("Out of hearts! Those dust-ghosts spooked you!");
        return;
      }
      sdk.popup(s.x, s.y - 24, "Spooked! -1 HP", "#C9965B");
    }
  }

  let nearest = null, nearDist = 1e9;
  for (const c of s.clues) {
    if (c.found) continue;
    const d = sdk.dist(s.x, s.y, c.x, c.y);
    if (d < nearDist) { nearDist = d; nearest = c; }
    if (d < 34) {
      c.found = true;
      s.found++;
      sdk.sfx("coin");
      sdk.burst(c.x, c.y, "#E0B973", 12);
      sdk.popup(c.x, c.y - 18, "Clue Found!", "#E0B973");
      sdk.hud({ score: s.found, total: s.clues.length, deaths: s.deaths, hp: s.hp, maxHp: s.maxHp });
      if (s.found >= s.clues.length) {
        s.ended = true;
        sdk.win(s.deaths === 0 ? 3 : s.deaths <= 2 ? 2 : 1);
        return;
      }
    }
  }

  const pal = sdk.palette || {};
  sdk.clear(pal.bg || "#26232E");
  sdk.rect(20, 26, sdk.width - 40, sdk.height - 46, pal.surface || "#332F3D", { r: 16, stroke: "#4A4358", lineWidth: 2, alpha: sdk.backdrop ? 0.42 : 0.92 });
  for (const r of s.rugs) {
    sdk.rect(r.x, r.y, r.w, r.h, "#4A3548", { r: 12, stroke: "rgba(201, 150, 91, 0.35)", lineWidth: 1.5, alpha: sdk.backdrop ? 0.45 : 0.72 });
  }
  sdk.drawBlock3D(42, 40, 72, 22, "#5E493E", 5);
  sdk.drawBlock3D(526, 40, 72, 22, "#5E493E", 5);
  sdk.drawBlock3D(284, 198, 72, 34, "#684F42", 6);
  const beamR = input.action ? 156 : 122;
  sdk.circle(s.x, s.y, input.action ? 66 : 48, "#E7C98A", { alpha: input.action ? 0.16 : 0.11 });
  const c = sdk.ctx;
  if (c && typeof c.save === "function") {
    c.save();
    let coneFill = "rgba(231, 201, 138, 0.18)";
    if (typeof c.createRadialGradient === "function") {
      const g = c.createRadialGradient(s.x, s.y, 6, s.x, s.y, beamR);
      g.addColorStop(0, "rgba(255, 228, 158, 0.34)");
      g.addColorStop(1, "rgba(231, 201, 138, 0)");
      coneFill = g;
    }
    c.fillStyle = coneFill;
    c.beginPath(); c.moveTo(s.x, s.y); c.arc(s.x, s.y, beamR, s.ang - 0.52, s.ang + 0.52); c.closePath(); c.fill();
    c.restore();
  }
  if (nearest) {
    const a = Math.atan2(nearest.y - s.y, nearest.x - s.x);
    for (let i = 1; i <= 2; i++) {
      sdk.circle(s.x + Math.cos(a) * (28 * i), s.y + Math.sin(a) * (28 * i), 3.6, "#E0B973", { alpha: 0.52 - i * 0.14 });
    }
  }
  for (const cl of s.clues) {
    if (cl.found) continue;
    const d = sdk.dist(s.x, s.y, cl.x, cl.y);
    if (d < beamR + 24) drawClueRelic(sdk, cl, s.t);
    else sdk.circle(cl.x, cl.y, 4.5, "#C9965B", { alpha: 0.34 });
  }
  for (const g of s.ghosts) {
    sdk.shadow(g.x, g.y + 15, 11);
    if (g.dazzled) {
      sdk.circle(g.x, g.y, 17 + Math.sin(s.t * 14) * 1.8, "rgba(255, 224, 140, 0.16)", { stroke: "rgba(255, 224, 140, 0.72)", lineWidth: 1.6 });
    }
    drawDustGhost(sdk, g, s.t);
  }
  sdk.shadow(s.x, s.y + 16, 13);
  if (s.deaths === 0 || s.invuln <= 0 || Math.floor(s.invuln * 12) % 2 === 0) {
    drawSleuth(sdk, s);
  }
  sdk.drawBar(20, 12, 140, 7, s.found / s.clues.length, pal.accent || "#C9965B");
  if (s.bannerT > 0 && s.t > 0.02) {
    const a = Math.min(1, s.bannerT * 1.4);
    sdk.rect(sdk.width / 2 - 118, 38, 236, 26, "#332F3D", { r: 13, alpha: 0.92 * a, stroke: pal.accent || "#C9965B", lineWidth: 1.4 });
    sdk.text("Stage " + s.stage + " · " + (s.stageName || "Foyer Whispers"), sdk.width / 2, 51, { size: 12, color: pal.ink || "#F3EDE4", alpha: a });
  }
}`;

const SUNSTONE_RUNNER_CODE = `function drawSunstone(sdk, x, y, t) {
  const c = sdk.ctx, bob = Math.sin((t || 0) * 4 + x * 0.03) * 2;
  sdk.circle(x, y + bob, 14, "#F5B841", { alpha: 0.24 });
  if (!c || typeof c.save !== "function") { sdk.circle(x, y + bob, 8.5, "#F59E0B"); return; }
  c.save(); c.translate(x, y + bob); c.rotate((t || 0) * 1.9); c.lineJoin = "round";
  c.fillStyle = "#F5B841"; c.strokeStyle = "#9C5B14"; c.lineWidth = 1.4;
  c.beginPath();
  for (let i = 0; i < 16; i++) {
    const r = i % 2 === 0 ? 11.5 : 6.8, a = (i * Math.PI) / 8;
    if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r); else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  c.closePath(); c.fill(); c.stroke();
  c.fillStyle = "#FFF2B2"; c.beginPath(); c.arc(0, 0, 5.2, 0, Math.PI * 2); c.fill();
  c.fillStyle = "#FFFFFF"; c.beginPath(); c.arc(-1.8, -1.8, 1.8, 0, Math.PI * 2); c.fill();
  c.restore();
}

function drawDesertSprinter(sdk, s, tilt) {
  if (sdk.hasCustomHero) { sdk.drawHero(s.x, s.y, 32, tilt); return; }
  const c = sdk.ctx;
  if (!c || typeof c.save !== "function") { sdk.circle(s.x, s.y, 11, "#2E6F8E"); return; }
  const stride = s.jumps > 0 ? 0.95 : Math.sin(s.runPhase || 0) * 0.85;
  const scarfWave = Math.sin((s.runPhase || 0) * 1.4) * 3.2;
  c.save(); c.translate(s.x, s.y); c.rotate((tilt || 0) + 0.1); c.lineCap = "round"; c.lineJoin = "round";
  c.fillStyle = "#D95D39"; c.strokeStyle = "#5C2214"; c.lineWidth = 1.4;
  c.beginPath(); c.moveTo(-3, -6); c.quadraticCurveTo(-15, -8 + scarfWave, -22, -2 + scarfWave); c.quadraticCurveTo(-14, -1 + scarfWave * 0.5, -3, -2.5); c.closePath(); c.fill(); c.stroke();
  c.strokeStyle = "#3A2820"; c.lineWidth = 3.2;
  c.beginPath(); c.moveTo(-1, 5); c.lineTo(-7 * stride, 15); c.moveTo(1, 5); c.lineTo(8 * stride, 14.5); c.stroke();
  c.strokeStyle = "#C97A52"; c.lineWidth = 2.8;
  c.beginPath(); c.moveTo(-2, -3); c.lineTo(7 * stride, 3); c.moveTo(2, -3); c.lineTo(-7 * stride, 3.5); c.stroke();
  c.fillStyle = "#2E7696"; c.strokeStyle = "#1A3D4F"; c.lineWidth = 1.7;
  c.beginPath(); c.roundRect(-5.5, -7, 11, 13.5, 4.5); c.fill(); c.stroke();
  c.fillStyle = "#E8A87C"; c.strokeStyle = "#4A2C1D"; c.lineWidth = 1.6;
  c.beginPath(); c.arc(1.5, -12.5, 5.8, 0, Math.PI * 2); c.fill(); c.stroke();
  c.strokeStyle = "#D95D39"; c.lineWidth = 2.4; c.beginPath(); c.moveTo(-4, -14.2); c.lineTo(7, -14.2); c.stroke();
  c.fillStyle = "#2A1B14"; c.beginPath(); c.arc(4, -12.2, 1.2, 0, Math.PI * 2); c.fill();
  c.restore();
}

const RUNNER_STAGE_NAMES = ["Sandstone Trail", "Amber Dunes", "Windcarved Arch", "Obsidian Canyon", "Solar Citadel"];

function setup(sdk) {
  const stg = Math.max(1, Math.min(5, Number(sdk.level) || 1));
  const target = 15 + (stg - 1) * 3;
  sdk.state = {
    stage: stg, stageName: RUNNER_STAGE_NAMES[stg - 1], totalStages: Math.max(5, Number(sdk.totalLevels) || 5),
    x: 118, y: 326, vy: 0, jumps: 0, jumpBuf: 0, groundY: 344,
    obstacles: [{ x: 420, y: 310, w: 32, h: 34, hover: false, smashed: false }],
    stones: [{ x: 300, y: 274, got: false }, { x: 520, y: 248, got: false }],
    score: 0, shieldCharge: 0, shield: false, hp: 3, maxHp: 3, target,
    deaths: 0, invuln: 0.85, bannerT: 1.4, obsT: 1.0, stoneT: 0.65, scroll: 0, runPhase: 0, t: 0, ended: false
  };
  sdk.hud({ score: 0, total: target, deaths: 0, hp: 3, maxHp: 3 });
}

function tick(dt, input, sdk) {
  const s = sdk.state;
  if (!s || s.ended) return;
  s.t = (s.t || 0) + dt;
  if (s.bannerT > 0) s.bannerT = Math.max(0, s.bannerT - dt);
  if (s.jumpBuf > 0) s.jumpBuf = Math.max(0, s.jumpBuf - dt);
  const baseScale = 1 + ((s.stage || 1) - 1) * 0.12;
  const coachMult = sdk.clamp((Number(sdk.difficultyScale) || baseScale) / baseScale, 0.72, 1.35);
  const spd = (206 + Math.min(104, s.score * 4.8)) * coachMult * (1 + ((s.stage || 1) - 1) * 0.06);
  s.scroll = (s.scroll + spd * dt) % 64;
  s.runPhase = (s.runPhase || 0) + dt * (spd * 0.052);
  if (s.invuln > 0) s.invuln -= dt;

  const jumpPressed = Boolean(input.actionJustPressed || input.upJustPressed || input.pointer.justPressed);
  if (jumpPressed) {
    if (s.jumps < 2) {
      s.vy = s.jumps === 0 ? -420 : -360;
      s.jumps++;
      s.jumpBuf = 0;
      sdk.sfx("jump");
      sdk.particles(s.x, s.y + 14, { color: ["#D49F66", "#B86B4B"], count: 6, speed: 2.0, life: 15 });
    } else {
      s.jumpBuf = 0.11;
    }
  }
  s.vy += 1080 * dt;
  s.y += s.vy * dt;
  if (s.y >= s.groundY - 18) {
    s.y = s.groundY - 18;
    s.vy = 0;
    s.jumps = 0;
    if (s.jumpBuf > 0) {
      s.jumpBuf = 0;
      s.vy = -420;
      s.jumps = 1;
      sdk.sfx("jump");
      sdk.particles(s.x, s.y + 14, { color: ["#D49F66", "#B86B4B"], count: 6, speed: 2.0, life: 15 });
    }
  }

  s.obsT -= dt;
  if (s.obsT <= 0) {
    const obsX = sdk.width + 40;
    const isHover = s.stage >= 3 && Math.random() < 0.3;
    const h = isHover ? 24 : (Math.random() < 0.45 ? 46 : 32);
    const w = isHover ? 44 : 32;
    const oy = isHover ? s.groundY - 74 : s.groundY - h;
    s.obstacles.push({ x: obsX, y: oy, w, h, hover: isHover, smashed: false });
    for (const st of s.stones) {
      if (!st.got && Math.abs(st.x - obsX) < 62 && st.y > s.groundY - 116) st.y = s.groundY - 124;
    }
    s.obsT = Math.max(0.88, 1.55 - s.score * 0.036);
  }
  s.stoneT -= dt;
  if (s.stoneT <= 0) {
    const spawnX = sdk.width + 36;
    const nearPillar = s.obstacles.find(o => !o.smashed && Math.abs(o.x - spawnX) < 62);
    const y = nearPillar ? s.groundY - 124 : s.groundY - (Math.random() < 0.5 ? 76 : 118);
    s.stones.push({ x: spawnX, y, got: false });
    s.stoneT = 0.92;
  }

  for (const o of s.obstacles) {
    o.x -= spd * dt;
    const oy = o.hover ? o.y : s.groundY - o.h;
    if (!o.smashed && sdk.hitRect(s.x - 14, s.y - 14, 28, 28, o.x - o.w / 2, oy, o.w, o.h)) {
      if (s.shield) {
        s.shield = false;
        o.smashed = true;
        sdk.sfx("boost");
        sdk.shake(6, 0.16);
        sdk.burst(o.x, oy + o.h / 2, "#D9A44E", 12);
        sdk.popup(o.x, oy - 14, "Shield Smash!", "#D9A44E");
      } else if (s.invuln <= 0) {
        s.hp = Math.max(0, s.hp - 1);
        s.deaths++;
        s.invuln = 1.1;
        s.vy = -240;
        sdk.hurt();
        sdk.hud({ score: s.score, total: s.target, deaths: s.deaths, hp: s.hp, maxHp: s.maxHp });
        if (s.hp <= 0) {
          sdk.popup(s.x, s.y - 24, "Out of Hearts!", "#B86B4B");
          s.ended = true;
          sdk.lose("Out of hearts! Jump over those temple pillars!");
          return;
        }
        sdk.popup(s.x, s.y - 24, "Stumbled! -1 HP", "#B86B4B");
      }
    }
  }
  s.obstacles = s.obstacles.filter(o => !o.smashed && o.x > -50);

  for (const st of s.stones) {
    st.x -= spd * dt;
    if (!st.got && sdk.dist(s.x, s.y, st.x, st.y) < 30) {
      st.got = true;
      s.score++;
      s.shieldCharge++;
      if (!s.shield && s.shieldCharge >= 3) {
        s.shield = true;
        s.shieldCharge = 0;
        sdk.sfx("boost");
        sdk.popup(s.x, s.y - 30, "Golden Shield!", "#D9A44E");
      } else {
        sdk.sfx("coin");
        sdk.popup(st.x, st.y - 16, "+1 Sunstone", "#B86B4B");
      }
      sdk.burst(st.x, st.y, "#D9A44E", 8);
      sdk.hud({ score: s.score, total: s.target, deaths: s.deaths, hp: s.hp, maxHp: s.maxHp });
      if (s.score >= s.target) {
        s.ended = true;
        sdk.win(s.deaths === 0 ? 3 : s.deaths <= 1 ? 2 : 1);
        return;
      }
    }
  }
  s.stones = s.stones.filter(st => !st.got && st.x > -40);

  const pal = sdk.palette || {};
  const bgAlpha = sdk.backdrop ? 0.26 : 0.62;
  sdk.clear(pal.bg || "#F5ECE6");
  sdk.circle(512, 86, 40, "#F2C98A", { alpha: bgAlpha });
  const c = sdk.ctx;
  if (c && typeof c.save === "function") {
    c.save(); c.globalAlpha = bgAlpha; c.fillStyle = "#E2C3AE";
    c.beginPath(); c.moveTo(40, s.groundY); c.lineTo(135, 232); c.lineTo(230, s.groundY); c.closePath(); c.fill();
    c.fillStyle = "#D8B39A";
    c.beginPath(); c.moveTo(350, s.groundY); c.lineTo(465, 208); c.lineTo(580, s.groundY); c.closePath(); c.fill();
    c.restore();
  }
  sdk.drawBlock3D(0, s.groundY, sdk.width, sdk.height - s.groundY, pal.accent || "#B86B4B", 6);
  for (let gx = -s.scroll; gx < sdk.width; gx += 64) {
    sdk.rect(gx, s.groundY + 8, 28, 5, "#FFFFFF", { alpha: 0.2, r: 2 });
  }
  for (const o of s.obstacles) {
    const oy = o.hover ? o.y : s.groundY - o.h;
    sdk.shadow(o.x, s.groundY + 1, o.hover ? 13 : 18, o.hover ? 0.16 : 0.24);
    if (o.hover) {
      sdk.drawBlock3D(o.x - o.w / 2, oy, o.w, o.h, "#8C6352", 5);
      sdk.rect(o.x - o.w / 2 + 5, oy + 6, o.w - 10, 6, "#F0B865", { r: 2, alpha: 0.78 });
    } else {
      sdk.drawBlock3D(o.x - o.w / 2, oy + 6, o.w, Math.max(8, o.h - 6), "#7A5244", 5);
      sdk.drawBlock3D(o.x - o.w / 2 - 3, oy, o.w + 6, 9, "#9C6B56", 3);
      sdk.rect(o.x - 5, oy + 13, 10, Math.max(6, o.h - 20), "#E6A95C", { r: 2, alpha: 0.72 });
    }
  }
  for (const st of s.stones) {
    sdk.shadow(st.x, s.groundY - 2, 8);
    drawSunstone(sdk, st.x, st.y, s.t);
  }
  sdk.shadow(s.x, s.groundY - 2, 14);
  if (s.shield) sdk.circle(s.x, s.y - 2, 24, "#D9A44E", { alpha: 0.25, stroke: "#EAB338", lineWidth: 2 });
  if (s.deaths === 0 || s.invuln <= 0 || Math.floor(s.invuln * 12) % 2 === 0) {
    const tilt = sdk.clamp(s.vy / 850, -0.3, 0.25);
    drawDesertSprinter(sdk, s, tilt);
  }
  sdk.drawBar(20, 16, 140, 7, s.score / s.target, pal.accent || "#B86B4B");
  if (s.bannerT > 0 && s.t > 0.02) {
    const a = Math.min(1, s.bannerT * 1.4);
    sdk.rect(sdk.width / 2 - 118, 42, 236, 26, "#FFFFFF", { r: 13, alpha: 0.88 * a, stroke: pal.accent || "#B86B4B", lineWidth: 1.4 });
    sdk.text("Stage " + s.stage + " · " + (s.stageName || "Sandstone Trail"), sdk.width / 2, 55, { size: 12, color: pal.ink || "#3A2820", alpha: a });
  }
}`;

const FOUR_IN_A_ROW_AI_CODE = `const COLS = 7, ROWS = 6, CELL = 48;
const BOARD_W = COLS * CELL + 28, BOARD_H = ROWS * CELL + 24;
const BOARD_X = (640 - BOARD_W) / 2, BOARD_Y = 78;
const GRID_X = BOARD_X + 14, GRID_Y = BOARD_Y + 12, PREVIEW_Y = 54;
const RANKS = ["Rookie Bot", "Clever Bot", "Tactician Bot", "Master Bot", "Grandmaster Bot"];
const AXES = [[0, 1], [1, 0], [1, 1], [1, -1]];
const WIN_DIRS = [[0, 1], [1, 0], [1, 1], [-1, 1]];

function makeEmptyBoard() { return Array.from({ length: ROWS }, () => [0, 0, 0, 0, 0, 0, 0]); }
function getDropRow(board, col) {
  if (col < 0 || col >= COLS) return -1;
  for (let r = ROWS - 1; r >= 0; r--) if (board[r][col] === 0) return r;
  return -1;
}
function hasFourAt(board, r, c, who) {
  for (const [dr, dc] of AXES) {
    let cnt = 1;
    for (let k = 1; k < 4; k++) { const nr = r + dr * k, nc = c + dc * k; if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || board[nr][nc] !== who) break; cnt++; }
    for (let k = 1; k < 4; k++) { const nr = r - dr * k, nc = c - dc * k; if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || board[nr][nc] !== who) break; cnt++; }
    if (cnt >= 4) return true;
  }
  return false;
}
function findWinLine(board, who) {
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (board[r][c] !== who) continue;
    for (const [dr, dc] of WIN_DIRS) {
      const er = r + dr * 3, ec = c + dc * 3;
      if (er >= 0 && er < ROWS && ec >= 0 && ec < COLS && board[r + dr][c + dc] === who && board[r + dr * 2][c + dc * 2] === who && board[er][ec] === who) {
        return [{ r, c }, { r: r + dr, c: c + dc }, { r: r + dr * 2, c: c + dc * 2 }, { r: er, c: ec }];
      }
    }
  }
  return null;
}
function maxRunFor(board, who) {
  let best = 0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (board[r][c] === who && best < 1) best = 1;
    for (const [dr, dc] of WIN_DIRS) {
      const er = r + dr * 3, ec = c + dc * 3;
      if (er < 0 || er >= ROWS || ec < 0 || ec >= COLS) continue;
      let own = 0, blocked = false;
      for (let k = 0; k < 4; k++) { const v = board[r + dr * k][c + dc * k]; if (v === who) own++; else if (v !== 0) { blocked = true; break; } }
      if (!blocked && own > best) best = own;
    }
  }
  return Math.min(4, best);
}
function isBoardFull(board) { for (let c = 0; c < COLS; c++) if (board[0][c] === 0) return false; return true; }
function countImmediateWins(board, who) {
  let wins = 0;
  for (let c = 0; c < COLS; c++) { const r = getDropRow(board, c); if (r >= 0) { board[r][c] = who; if (hasFourAt(board, r, c, who)) wins++; board[r][c] = 0; } }
  return wins;
}
function evalBoardForAi(board) {
  let total = 0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    for (const [dr, dc] of WIN_DIRS) {
      const er = r + dr * 3, ec = c + dc * 3;
      if (er < 0 || er >= ROWS || ec < 0 || ec >= COLS) continue;
      let ai = 0, pl = 0;
      for (let k = 0; k < 4; k++) { const v = board[r + dr * k][c + dc * k]; if (v === 2) ai++; else if (v === 1) pl++; }
      if (ai === 0 || pl === 0) total += ai === 3 ? 18 : ai === 2 ? 5.5 : pl === 3 ? -15 : pl === 2 ? -4 : 0;
    }
  }
  return total;
}

function chooseAiCol(board, level) {
  const valid = [];
  for (let c = 0; c < COLS; c++) if (getDropRow(board, c) >= 0) valid.push(c);
  if (!valid.length) return -1;
  for (const c of valid) {
    const r = getDropRow(board, c);
    board[r][c] = 2; const win = hasFourAt(board, r, c, 2); board[r][c] = 0;
    if (win) return c;
  }
  const blocks = [];
  for (const c of valid) {
    const r = getDropRow(board, c);
    board[r][c] = 1; if (hasFourAt(board, r, c, 1)) blocks.push(c); board[r][c] = 0;
  }
  if (blocks.length && (level >= 2 || Math.random() < 0.7)) {
    blocks.sort((a, b) => Math.abs(a - 3) - Math.abs(b - 3));
    return blocks[0];
  }
  let pool = valid;
  if (level >= 3) {
    const safe = valid.filter(c => {
      const r = getDropRow(board, c);
      if (r <= 0) return true;
      board[r][c] = 2; board[r - 1][c] = 1;
      const gift = hasFourAt(board, r - 1, c, 1);
      board[r - 1][c] = 0; board[r][c] = 0;
      return !gift;
    });
    if (safe.length) pool = safe;
  }
  const jitter = [16, 10, 5.5, 2.2, 0.35][Math.max(0, Math.min(4, level - 1))];
  let bestCol = pool[0], bestScore = -1e9;
  for (const c of pool) {
    const r = getDropRow(board, c);
    board[r][c] = 2;
    let sc = (3 - Math.abs(c - 3)) * 4.5 + evalBoardForAi(board);
    if (level >= 4 && countImmediateWins(board, 2) >= 2) sc += 36;
    if (level >= 5) {
      for (const pc of valid) {
        const pr = getDropRow(board, pc);
        if (pr < 0) continue;
        board[pr][pc] = 1; if (countImmediateWins(board, 1) >= 2) sc -= 26; board[pr][pc] = 0;
      }
    }
    board[r][c] = 0;
    sc += Math.random() * jitter;
    if (sc > bestScore) { bestScore = sc; bestCol = c; }
  }
  return bestCol;
}

function drawTokenDisc(sdk, cx, cy, who, alpha) {
  const isP1 = who === 1, c = sdk.ctx;
  sdk.circle(cx + 1.2, cy + 2.4, 18, "rgba(30, 20, 56, 0.26)", { alpha });
  sdk.circle(cx, cy + 1.5, 17.6, isP1 ? "#C7881A" : "#553096", { alpha });
  sdk.circle(cx, cy - 0.7, 17.6, isP1 ? "#F6C445" : "#8E62DC", { alpha, stroke: isP1 ? "#FFF3BA" : "#E4D2FF", lineWidth: 2 });
  sdk.circle(cx, cy - 0.7, 12.2, isP1 ? "#E0A428" : "#7348C2", { alpha: 0.78 * alpha, stroke: isP1 ? "#FFE99E" : "#CBB2FF", lineWidth: 1.5 });
  sdk.circle(cx, cy - 0.7, 7.6, isP1 ? "#FFE284" : "#A982F2", { alpha: 0.55 * alpha });
  sdk.circle(cx - 5.2, cy - 6.2, 3.0, "#FFFFFF", { alpha: 0.68 * alpha });
  if (isP1 && sdk.hasCustomHero && alpha >= 0.9) {
    sdk.drawHero(cx, cy - 0.5, 22, 0);
  } else if (c && typeof c.save === "function") {
    c.save(); c.globalAlpha = 0.72 * (alpha == null ? 1 : alpha);
    c.fillStyle = isP1 ? "#FFF7D1" : "#EFE6FF";
    c.beginPath(); c.moveTo(cx, cy - 5.2); c.lineTo(cx + 4.5, cy - 0.7); c.lineTo(cx, cy + 3.8); c.lineTo(cx - 4.5, cy - 0.7); c.closePath(); c.fill();
    c.restore();
  }
}

function setup(sdk) {
  const stg = Math.max(1, Math.min(5, Number(sdk.level) || 1));
  const baseScale = 1 + (stg - 1) * 0.12;
  const coachRatio = (Number(sdk.difficultyScale) || baseScale) / baseScale;
  const aiLevel = sdk.clamp(Math.round(stg + (coachRatio < 0.88 ? -1 : coachRatio > 1.14 ? 1 : 0)), 1, 5);
  sdk.state = {
    stage: stg, aiLevel, totalStages: Math.max(5, Number(sdk.totalLevels) || 5), rankName: RANKS[aiLevel - 1],
    board: makeEmptyBoard(), turn: 1, selCol: 3, lastPtrX: null, lastPtrY: null,
    dropAnim: null, aiThink: 0, playerMoves: 0, aiMoves: 0, bestChain: 0, aiWins: 0,
    winLine: null, winner: 0, endTimer: 0, t: 0, ended: false
  };
  sdk.hud({ score: 0, total: 4, deaths: 0 });
}

function tick(dt, input, sdk) {
  const s = sdk.state;
  if (!s || s.ended) return;
  s.t += dt;

  const ptr = input.pointer || { x: 320, y: 210, down: false, justPressed: false };
  const ptrMoved = s.lastPtrX !== null && (Math.abs(ptr.x - s.lastPtrX) > 1.5 || Math.abs(ptr.y - s.lastPtrY) > 1.5);
  s.lastPtrX = ptr.x;
  s.lastPtrY = ptr.y;
  const nearBoardX = ptr.x >= BOARD_X - 24 && ptr.x <= BOARD_X + BOARD_W + 24;
  if ((ptr.justPressed || ptr.down || ptrMoved) && nearBoardX) {
    s.selCol = sdk.clamp(Math.floor((ptr.x - GRID_X) / CELL), 0, COLS - 1);
  }
  if (!ptr.justPressed) {
    if (input.leftJustPressed) { s.selCol = (s.selCol + COLS - 1) % COLS; sdk.sfx("click"); }
    else if (input.rightJustPressed) { s.selCol = (s.selCol + 1) % COLS; sdk.sfx("click"); }
  }

  if (s.winLine) {
    s.endTimer -= dt;
    if (s.endTimer <= 0) {
      s.ended = true;
      if (s.winner === 1) sdk.win(3);
      else sdk.lose("The AI connected 4! Tap Try Again for a rematch!");
    }
  } else if (s.dropAnim) {
    const a = s.dropAnim;
    a.vy += 2150 * dt;
    a.y += a.vy * dt;
    if (a.y >= a.targetY) {
      a.y = a.targetY; s.board[a.row][a.col] = a.who; s.dropAnim = null;
      if (a.who === 1) s.playerMoves++; else s.aiMoves++;
      const lx = GRID_X + a.col * CELL + CELL / 2, ly = a.targetY;
      sdk.sfx("place"); sdk.shake(2.5, 0.09);
      sdk.particles(lx, ly + 8, { color: a.who === 1 ? ["#F6C445", "#FFE699", "#FFFFFF"] : ["#8E62DC", "#DFC9FF", "#6E56CF"], count: 9, speed: 2.1, life: 15 });
      s.bestChain = maxRunFor(s.board, 1);
      const line = findWinLine(s.board, a.who);
      if (line) {
        s.winLine = line; s.winner = a.who; s.endTimer = 0.34;
        if (a.who === 1) {
          s.bestChain = 4; sdk.sfx("boost"); sdk.burst(lx, ly, "#F6C445", 18); sdk.popup(sdk.width / 2, GRID_Y + 24, "4 IN A ROW!", "#D4951A");
        } else {
          s.aiWins++; sdk.shake(6, 0.18); sdk.flash("#C96A7B", 0.18); sdk.burst(lx, ly, "#8E62DC", 16); sdk.popup(sdk.width / 2, GRID_Y + 24, "AI Connected 4!", "#7A4EC4");
        }
        sdk.hud({ score: s.bestChain, total: 4, deaths: s.aiWins });
      } else if (isBoardFull(s.board)) {
        sdk.sfx("boost"); sdk.flash("#FFFFFF", 0.18); sdk.popup(sdk.width / 2, GRID_Y + 138, "Draw Board! Sudden-Death Rematch!", "#6E56CF");
        s.board = makeEmptyBoard(); s.playerMoves = 0; s.aiMoves = 0; s.bestChain = 0; s.turn = 1;
        sdk.hud({ score: 0, total: 4, deaths: s.aiWins });
      } else {
        sdk.hud({ score: s.bestChain, total: 4, deaths: s.aiWins });
        if (a.who === 1) { s.turn = 2; s.aiThink = 0.42; } else { s.turn = 1; }
      }
    }
  } else if (s.turn === 1) {
    if ((ptr.justPressed && nearBoardX) || input.actionJustPressed || input.downJustPressed) {
      const col = ptr.justPressed && nearBoardX ? sdk.clamp(Math.floor((ptr.x - GRID_X) / CELL), 0, COLS - 1) : s.selCol;
      s.selCol = col;
      const row = getDropRow(s.board, col);
      if (row < 0) {
        sdk.sfx("click"); sdk.shake(2.2, 0.08); sdk.popup(GRID_X + col * CELL + CELL / 2, GRID_Y + 18, "Column Full!", "#C96A7B");
      } else {
        sdk.sfx("jump"); s.dropAnim = { who: 1, col, row, y: PREVIEW_Y, targetY: GRID_Y + row * CELL + CELL / 2, vy: 210 };
      }
    }
  } else if (s.turn === 2) {
    s.aiThink -= dt;
    if (s.aiThink <= 0) {
      const aiCol = chooseAiCol(s.board, s.aiLevel || s.stage), aiRow = aiCol >= 0 ? getDropRow(s.board, aiCol) : -1;
      if (aiRow >= 0) {
        sdk.sfx("click"); s.dropAnim = { who: 2, col: aiCol, row: aiRow, y: PREVIEW_Y, targetY: GRID_Y + aiRow * CELL + CELL / 2, vy: 210 };
      } else {
        s.board = makeEmptyBoard(); s.turn = 1;
      }
    }
  }

  const pal = sdk.palette || {};
  sdk.clear(pal.bg || "#F4F0FA");
  sdk.circle(82, 68, 42, "#FFFFFF", { alpha: sdk.backdrop ? 0.24 : 0.48 }); sdk.circle(564, 78, 48, "#FFFFFF", { alpha: sdk.backdrop ? 0.2 : 0.42 });
  const bannerText = s.winLine
    ? (s.winner === 1 ? "4 in a Row! You Beat " + s.rankName + "!" : "AI Bot (" + s.rankName + ") Connected 4!")
    : (s.turn === 1 && (!s.dropAnim || s.dropAnim.who === 1) ? "Your Turn — Drop 4 in a Row" : "AI Bot (" + s.rankName + ") Thinking…");
  sdk.rect(sdk.width / 2 - 162, 8, 324, 26, "#FFFFFF", { r: 13, alpha: 0.94, stroke: s.turn === 1 ? "#D9A438" : "#7E62D6", lineWidth: 1.6 });
  sdk.text(bannerText, sdk.width / 2, 21, { size: 12, color: pal.ink || "#2A2140" });

  sdk.rect(16, 108, 106, 152, "#FFFFFF", { r: 14, alpha: 0.9, stroke: "rgba(217, 164, 56, 0.45)", lineWidth: 1.5 });
  sdk.text("YOU", 69, 126, { size: 11.5, color: "#96650E" }); drawTokenDisc(sdk, 69, 160, 1, 1);
  sdk.text("Chain " + s.bestChain + "/4", 69, 198, { size: 11.5, color: "#2A2140" }); sdk.drawBar(28, 212, 82, 8, s.bestChain / 4, "#EAB338");
  sdk.text("Tokens: " + s.playerMoves, 69, 238, { size: 10.5, color: "#65587F", bold: false });

  sdk.rect(518, 108, 106, 152, "#FFFFFF", { r: 14, alpha: 0.9, stroke: "rgba(110, 86, 207, 0.42)", lineWidth: 1.5 });
  sdk.text("AI LV " + s.stage + "/" + s.totalStages, 571, 126, { size: 11.5, color: "#583FB8" }); drawTokenDisc(sdk, 571, 160, 2, 1);
  sdk.text(s.rankName, 571, 198, { size: 10.5, color: "#2A2140" }); sdk.text("Tokens: " + s.aiMoves, 571, 238, { size: 10.5, color: "#65587F", bold: false });

  if (!s.dropAnim && !s.winLine) {
    if (s.turn === 1) drawTokenDisc(sdk, GRID_X + s.selCol * CELL + CELL / 2, PREVIEW_Y + Math.sin(s.t * 5.2) * 2.5, 1, 0.95);
    else drawTokenDisc(sdk, GRID_X + Math.floor((Math.sin(s.t * 4.5) * 0.5 + 0.5) * (COLS - 0.01)) * CELL + CELL / 2, PREVIEW_Y, 2, 0.55);
  }
  sdk.shadow(320, 405, 192);
  sdk.drawBlock3D(BOARD_X - 14, 386, BOARD_W + 28, 18, "#513D9C", 6);
  sdk.drawBlock3D(BOARD_X, BOARD_Y, BOARD_W, BOARD_H, pal.accent || "#6E56CF", 10);
  sdk.rect(GRID_X - 6, GRID_Y - 6, COLS * CELL + 12, ROWS * CELL + 12, "#5A43B5", { r: 12 });
  if (s.turn === 1 && !s.winLine) sdk.rect(GRID_X + s.selCol * CELL + 3, GRID_Y - 2, CELL - 6, ROWS * CELL + 4, "#FFFFFF", { r: 10, alpha: 0.14 });

  const threatRows = [-1, -1, -1, -1, -1, -1, -1];
  if ((s.aiLevel || s.stage) <= 2 && s.turn === 1 && !s.winLine) {
    for (let tc = 0; tc < COLS; tc++) {
      const tr = getDropRow(s.board, tc);
      if (tr >= 0 && hasFourAt(s.board, tr, tc, 2)) threatRows[tc] = tr;
    }
  }

  const ghostRow = s.turn === 1 && !s.dropAnim && !s.winLine ? getDropRow(s.board, s.selCol) : -1;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cx = GRID_X + c * CELL + CELL / 2, cy = GRID_Y + r * CELL + CELL / 2, v = s.board[r][c];
      sdk.circle(cx, cy - 1.2, 20.2, "#3D2B82");
      sdk.circle(cx, cy, 19, pal.bg || "#F4F0FA", { stroke: "rgba(42, 33, 64, 0.2)", lineWidth: 1.4 });
      if (v !== 0) drawTokenDisc(sdk, cx, cy, v, 1);
      else {
        if (r === ghostRow && c === s.selCol) sdk.circle(cx, cy, 15.5, "#F6C445", { alpha: 0.24, stroke: "rgba(246, 196, 69, 0.72)", lineWidth: 2 });
        if (threatRows[c] === r) {
          const alertR = 16.8 + Math.sin(s.t * 7.2) * 1.4;
          sdk.circle(cx, cy, alertR, "rgba(235, 122, 74, 0.18)", { stroke: "#EB7A4A", lineWidth: 2.3, alpha: 0.76 + Math.sin(s.t * 7.2) * 0.18 });
        }
      }
    }
  }
  if (s.dropAnim) drawTokenDisc(sdk, GRID_X + s.dropAnim.col * CELL + CELL / 2, s.dropAnim.y, s.dropAnim.who, 1);
  for (let c = 0; c < COLS; c++) sdk.text(String(c + 1), GRID_X + c * CELL + CELL / 2, 393, { size: 10, color: s.turn === 1 && c === s.selCol ? "#FFE699" : "rgba(255, 255, 255, 0.72)" });
  if (s.winLine && s.winLine.length === 4) {
    const p0 = s.winLine[0], p3 = s.winLine[3], pulseR = 20 + Math.sin(s.t * 14) * 2.5;
    const x1 = GRID_X + p0.c * CELL + CELL / 2, y1 = GRID_Y + p0.r * CELL + CELL / 2, x2 = GRID_X + p3.c * CELL + CELL / 2, y2 = GRID_Y + p3.r * CELL + CELL / 2;
    sdk.line(x1, y1, x2, y2, s.winner === 1 ? "#FFE074" : "#D8BEFF", 11); sdk.line(x1, y1, x2, y2, "#FFFFFF", 4.5);
    for (const cell of s.winLine) sdk.circle(GRID_X + cell.c * CELL + CELL / 2, GRID_Y + cell.r * CELL + CELL / 2, pulseR, "none", { stroke: "#FFFFFF", lineWidth: 2.8 });
  }
}`;

const OTHELLO_TACTICS_AI_CODE = `const SIZE = 6, CELL = 48;
const BOARD_W = SIZE * CELL + 24, BOARD_H = SIZE * CELL + 24;
const BOARD_X = (640 - BOARD_W) / 2, BOARD_Y = 66;
const GRID_X = BOARD_X + 12, GRID_Y = BOARD_Y + 12;
const RANKS = ["Rookie Bot", "Clever Bot", "Tactician Bot", "Master Bot", "Grandmaster Bot"];
const POS_W = [
  [92, -16, 18, 18, -16, 92],
  [-16, -28, -4, -4, -28, -16],
  [18, -4, 6, 6, -4, 18],
  [18, -4, 6, 6, -4, 18],
  [-16, -28, -4, -4, -28, -16],
  [92, -16, 18, 18, -16, 92]
];

function makeStartBoard() {
  const b = Array.from({ length: SIZE }, () => [0, 0, 0, 0, 0, 0]);
  b[2][2] = 2; b[2][3] = 1; b[3][2] = 1; b[3][3] = 2;
  return b;
}
function countDiscs(b) {
  let gold = 0, violet = 0, empty = 0;
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
    if (b[r][c] === 1) gold++; else if (b[r][c] === 2) violet++; else empty++;
  }
  return { gold, violet, empty };
}
function scanDir(b, r, c, dr, dc, opp, who, out) {
  let nr = r + dr, nc = c + dc;
  if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE || b[nr][nc] !== opp) return;
  const base = out.length;
  while (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && b[nr][nc] === opp) {
    out.push({ r: nr, c: nc }); nr += dr; nc += dc;
  }
  if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE || b[nr][nc] !== who) out.length = base;
}
function getFlips(b, r, c, who) {
  if (r < 0 || r >= SIZE || c < 0 || c >= SIZE || b[r][c] !== 0) return [];
  const opp = 3 - who, out = [];
  scanDir(b, r, c, -1, -1, opp, who, out); scanDir(b, r, c, -1, 0, opp, who, out);
  scanDir(b, r, c, -1, 1, opp, who, out);  scanDir(b, r, c, 0, -1, opp, who, out);
  scanDir(b, r, c, 0, 1, opp, who, out);   scanDir(b, r, c, 1, -1, opp, who, out);
  scanDir(b, r, c, 1, 0, opp, who, out);   scanDir(b, r, c, 1, 1, opp, who, out);
  return out;
}
function getLegalMoves(b, who) {
  const moves = [];
  const chk = (r, c) => { if (b[r][c] === 0) { const flips = getFlips(b, r, c, who); if (flips.length > 0) moves.push({ r, c, flips }); } };
  for (let r = 0; r < SIZE; r++) { chk(r, 0); chk(r, 1); chk(r, 2); chk(r, 3); chk(r, 4); chk(r, 5); }
  return moves;
}
function applyMoveCopy(b, mv, who) {
  const nb = b.map(r => r.slice());
  nb[mv.r][mv.c] = who;
  for (const f of mv.flips) nb[f.r][f.c] = who;
  return nb;
}
let aiNodes = 0;
function evalBoardForAi(b) {
  let gold = 0, violet = 0, pos = 0;
  const add = (v, w, cFilled) => {
    if (!v) return;
    if (v === 1) gold++; else violet++;
    const ew = w < 0 && cFilled ? 4 : w;
    pos += v === 2 ? ew : -ew;
  };
  const scRow = r => {
    const row = b[r], pw = POS_W[r], cr = b[r <= 1 ? 0 : 5], cL = cr[0] !== 0, cR = cr[5] !== 0;
    add(row[0], pw[0], cL); add(row[1], pw[1], cL); add(row[2], pw[2], cR);
    add(row[3], pw[3], cR); add(row[4], pw[4], cR); add(row[5], pw[5], cR);
  };
  scRow(0); scRow(1); scRow(2); scRow(3); scRow(4); scRow(5);
  const empty = 36 - gold - violet;
  if (empty === 0) return (violet - gold) * 200;
  return pos + (violet - gold) * (empty <= 8 ? 14 : 2.5);
}
function minimax(b, depth, alpha, beta, who) {
  if (depth <= 0 || ++aiNodes > 120) return evalBoardForAi(b);
  const moves = getLegalMoves(b, who);
  if (!moves.length) {
    if (!getLegalMoves(b, 3 - who).length) {
      const { gold, violet } = countDiscs(b);
      return (violet - gold) * 250;
    }
    return minimax(b, depth - 1, alpha, beta, 3 - who);
  }
  moves.sort((a, c) => POS_W[c.r][c.c] - POS_W[a.r][a.c]);
  const mob = (who === 2 ? moves.length : -moves.length) * 5;
  if (who === 2) {
    let best = -1e9;
    for (const mv of moves) {
      const val = minimax(applyMoveCopy(b, mv, 2), depth - 1, alpha, beta, 1);
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best + mob;
  }
  let best = 1e9;
  for (const mv of moves) {
    const val = minimax(applyMoveCopy(b, mv, 1), depth - 1, alpha, beta, 2);
    if (val < best) best = val;
    if (best < beta) beta = best;
    if (beta <= alpha) break;
  }
  return best + mob;
}
function chooseAiMove(b, level) {
  const moves = getLegalMoves(b, 2);
  if (!moves.length) return null;
  if (level <= 2) {
    let best = moves[0], bestSc = -1e9;
    for (const mv of moves) {
      const corner = (mv.r === 0 || mv.r === 5) && (mv.c === 0 || mv.c === 5);
      const sc = mv.flips.length * 4.5 + (level === 2 && corner ? 65 : 0) + Math.random() * (level === 1 ? 24 : 13);
      if (sc > bestSc) { bestSc = sc; best = mv; }
    }
    return best;
  }
  aiNodes = 0;
  const depth = level >= 5 ? 3 : level === 4 ? 2 : 1;
  const jitter = level >= 5 ? 0.35 : level === 4 ? 1.8 : 5.5;
  moves.sort((a, c) => POS_W[c.r][c.c] - POS_W[a.r][a.c]);
  let best = moves[0], bestSc = -1e9;
  for (const mv of moves) {
    const nb = applyMoveCopy(b, mv, 2);
    const sc = (depth === 1 ? evalBoardForAi(nb) : minimax(nb, depth - 1, bestSc - jitter, 1e9, 1)) + Math.random() * jitter;
    if (sc > bestSc) { bestSc = sc; best = mv; }
  }
  return best;
}

function drawOthelloDisc(sdk, cx, cy, who, scaleX, hopY, alpha) {
  const isGold = who === 1, c = sdk.ctx, sx = Math.max(0.08, Math.min(1.15, Number(scaleX) || 1));
  const lift = Math.max(0, Number(hopY) || 0), a = alpha == null ? 1 : sdk.clamp(alpha, 0, 1);
  sdk.shadow(cx + 1.2, cy + 3.2, Math.max(3, 17 * sx), 0.24 * a);
  if (!c || typeof c.save !== "function") {
    sdk.circle(cx, cy - lift, Math.max(2, 17 * sx), isGold ? "#F6C445" : "#8E62DC", { alpha: a });
    return;
  }
  c.save(); c.globalAlpha = a; c.translate(cx, cy - lift); c.scale(sx, 1);
  c.fillStyle = isGold ? "#B87914" : "#4E2A8E";
  c.beginPath(); c.arc(0, 2.2, 17.6, 0, Math.PI * 2); c.fill();
  c.fillStyle = isGold ? "#F6C445" : "#8E62DC";
  c.strokeStyle = isGold ? "#FFF3BA" : "#E5D4FF"; c.lineWidth = 2;
  c.beginPath(); c.arc(0, -0.5, 17.6, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = isGold ? "#E2A526" : "#7347C2";
  c.strokeStyle = isGold ? "#FFE28A" : "#C9B0FF"; c.lineWidth = 1.4;
  c.beginPath(); c.arc(0, -0.5, 12.2, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = "#FFFFFF"; c.globalAlpha = 0.65 * a;
  c.beginPath(); c.arc(-5.2, -5.8, 2.9, 0, Math.PI * 2); c.fill();
  c.restore();
  if (isGold && sdk.hasCustomHero && sx > 0.72 && a >= 0.85) sdk.drawHero(cx, cy - lift - 0.5, 21, 0);
}

function startMoveCascade(s, sdk, mv, who) {
  s.board[mv.r][mv.c] = who;
  s.lastMove = { r: mv.r, c: mv.c, who, pulse: 1 };
  if (who === 1) s.playerMoves++; else s.aiMoves++;
  const px = GRID_X + mv.c * CELL + CELL / 2, py = GRID_Y + mv.r * CELL + CELL / 2;
  sdk.sfx("place");
  sdk.particles(px, py, { color: who === 1 ? ["#F6C445", "#FFF0B3"] : ["#8E62DC", "#E0CEFF"], count: 8, speed: 2.0, life: 15 });
  const sorted = mv.flips.slice().sort((a, b) =>
    Math.max(Math.abs(a.r - mv.r), Math.abs(a.c - mv.c)) - Math.max(Math.abs(b.r - mv.r), Math.abs(b.c - mv.c))
  );
  s.flips = sorted.map((f, idx) => {
    const dist = Math.max(1, Math.max(Math.abs(f.r - mv.r), Math.abs(f.c - mv.c)));
    return { r: f.r, c: f.c, from: 3 - who, to: who, delay: (dist - 1) * 0.075 + idx * 0.018, prog: 0, switched: false, idx };
  });
  s.pendingMover = who;
}

function snapToNearestLegal(s, moves) {
  if (!moves.length || moves.some(m => m.r === s.selR && m.c === s.selC)) return;
  let nearest = moves[0], bestD = 1e9;
  for (const m of moves) {
    const d = Math.hypot(m.r - s.selR, m.c - s.selC);
    if (d < bestD) { bestD = d; nearest = m; }
  }
  s.selR = nearest.r; s.selC = nearest.c;
}

function setup(sdk) {
  const rawStg = Math.max(1, Math.min(5, Number(sdk.level) || 1));
  const baseScale = 1 + (rawStg - 1) * 0.12;
  const coachRatio = (Number(sdk.difficultyScale) || baseScale) / baseScale;
  const aiLevel = sdk.clamp(Math.round(rawStg + (coachRatio < 0.88 ? -1 : coachRatio > 1.14 ? 1 : 0)), 1, 5);
  sdk.state = {
    stage: rawStg, aiLevel, totalStages: Math.max(5, Number(sdk.totalLevels) || 5),
    rankName: RANKS[aiLevel - 1], board: makeStartBoard(), turn: 1, selR: 1, selC: 2,
    lastPtrX: null, lastPtrY: null, flips: [], pendingMover: 0, lastMove: null,
    aiThink: 0, passBannerT: 0, passMsg: "", playerMoves: 0, aiMoves: 0,
    rematches: 0, winner: 0, endTimer: 0, t: 0, ended: false
  };
  sdk.hud({ score: 2, total: 36, deaths: 0 });
}

function tick(dt, input, sdk) {
  const s = sdk.state;
  if (!s || s.ended) return;
  s.t += dt;
  if (s.passBannerT > 0) s.passBannerT = Math.max(0, s.passBannerT - dt);
  if (s.lastMove && s.lastMove.pulse > 0) s.lastMove.pulse = Math.max(0, s.lastMove.pulse - dt * 1.8);

  const legal = s.turn === 1 && s.flips.length === 0 && !s.winner ? getLegalMoves(s.board, 1) : [];
  const legalMap = new Map();
  for (const m of legal) legalMap.set(m.r + "," + m.c, m);

  const ptr = input.pointer || { x: 320, y: 210, down: false, justPressed: false };
  const ptrMoved = s.lastPtrX !== null && (Math.abs(ptr.x - s.lastPtrX) > 1.5 || Math.abs(ptr.y - s.lastPtrY) > 1.5);
  s.lastPtrX = ptr.x; s.lastPtrY = ptr.y;
  const overGrid = ptr.x >= GRID_X && ptr.x < GRID_X + SIZE * CELL && ptr.y >= GRID_Y && ptr.y < GRID_Y + SIZE * CELL;

  if ((ptr.justPressed || ptr.down || ptrMoved) && overGrid) {
    s.selC = sdk.clamp(Math.floor((ptr.x - GRID_X) / CELL), 0, SIZE - 1);
    s.selR = sdk.clamp(Math.floor((ptr.y - GRID_Y) / CELL), 0, SIZE - 1);
  }
  if (!ptr.justPressed && s.turn === 1 && s.flips.length === 0 && !s.winner) {
    if (input.leftJustPressed) { s.selC = (s.selC + SIZE - 1) % SIZE; sdk.sfx("click"); }
    else if (input.rightJustPressed) { s.selC = (s.selC + 1) % SIZE; sdk.sfx("click"); }
    else if (input.upJustPressed) { s.selR = (s.selR + SIZE - 1) % SIZE; sdk.sfx("click"); }
    else if (input.downJustPressed) { s.selR = (s.selR + 1) % SIZE; sdk.sfx("click"); }
  }

  if (s.winner !== 0) {
    s.endTimer -= dt;
    if (s.endTimer <= 0) {
      s.ended = true;
      const { gold, violet } = countDiscs(s.board);
      if (s.winner === 1) sdk.win(gold - violet >= 10 ? 3 : gold - violet >= 4 ? 2 : 1);
      else sdk.lose("AI claimed " + violet + " vs " + gold + " discs! Capture the corners next round!");
    }
  } else if (s.flips.length > 0) {
    let active = 0;
    for (const f of s.flips) {
      if (f.delay > 0) { f.delay -= dt; active++; continue; }
      if (f.prog < 1) {
        f.prog = Math.min(1, f.prog + dt * 4.4);
        if (f.prog >= 0.5 && !f.switched) {
          f.switched = true;
          s.board[f.r][f.c] = f.to;
          const fx = GRID_X + f.c * CELL + CELL / 2, fy = GRID_Y + f.r * CELL + CELL / 2;
          sdk.sfx(f.to === 1 ? "coin" : "flip", { pitch: sdk.clamp(0.96 + f.idx * 0.07, 0.8, 1.85) });
          sdk.particles(fx, fy, { color: f.to === 1 ? ["#FFE284", "#F6C445"] : ["#CBB2FF", "#8E62DC"], count: 6, speed: 1.8, life: 13 });
        }
        if (f.prog < 1) active++;
      }
    }
    if (active === 0) {
      s.flips = [];
      const counts = countDiscs(s.board);
      sdk.hud({ score: counts.gold, total: 36, deaths: 0 });
      const nextWho = 3 - s.pendingMover;
      const nextMoves = getLegalMoves(s.board, nextWho);
      const sameMoves = getLegalMoves(s.board, s.pendingMover);
      if (nextMoves.length > 0) {
        s.turn = nextWho;
        if (nextWho === 2) s.aiThink = 0.44;
        else snapToNearestLegal(s, nextMoves);
      } else if (sameMoves.length > 0) {
        s.turn = s.pendingMover;
        s.passBannerT = 1.35;
        s.passMsg = nextWho === 2 ? "AI Has No Legal Moves — Your Turn Again!" : "No Legal Moves — AI Plays Again!";
        sdk.sfx("boost");
        sdk.popup(sdk.width / 2, GRID_Y + 22, nextWho === 2 ? "AI Passed! Go Again!" : "Pass Turn!", "#3B7A75");
        if (s.turn === 2) s.aiThink = 0.55;
        else snapToNearestLegal(s, sameMoves);
      } else if (counts.gold === counts.violet) {
        s.rematches++;
        sdk.sfx("boost"); sdk.flash("#FFFFFF", 0.2);
        sdk.popup(sdk.width / 2, GRID_Y + 140, "18-18 Tie! Sudden-Death Rematch!", "#3B7A75");
        s.board = makeStartBoard(); s.turn = 1; s.selR = 1; s.selC = 2; s.playerMoves = 0; s.aiMoves = 0;
        sdk.hud({ score: 2, total: 36, deaths: 0 });
      } else {
        s.winner = counts.gold > counts.violet ? 1 : 2;
        s.endTimer = 0.52;
        if (s.winner === 1) {
          sdk.sfx("boost"); sdk.burst(320, 210, "#F6C445", 20);
          sdk.popup(320, GRID_Y + 24, "Victory! " + counts.gold + " - " + counts.violet + "!", "#C7881A");
        } else {
          sdk.shake(5, 0.16); sdk.flash("#C96A7B", 0.16);
          sdk.popup(320, GRID_Y + 24, "AI Leads " + counts.violet + " - " + counts.gold, "#7347C2");
        }
      }
    }
  } else if (s.turn === 1) {
    if ((ptr.justPressed && overGrid) || input.actionJustPressed) {
      const mv = legalMap.get(s.selR + "," + s.selC);
      if (mv) {
        const isCorner = (mv.r === 0 || mv.r === 5) && (mv.c === 0 || mv.c === 5);
        startMoveCascade(s, sdk, mv, 1);
        if (isCorner) sdk.popup(GRID_X + mv.c * CELL + CELL / 2, GRID_Y + mv.r * CELL + 12, "Corner Locked!", "#D4951A");
        else if (mv.flips.length >= 3) sdk.popup(GRID_X + mv.c * CELL + CELL / 2, GRID_Y + mv.r * CELL + 12, "+" + mv.flips.length + " Chain Flip!", "#3B7A75");
      } else if (legal.length > 0) {
        snapToNearestLegal(s, legal);
        sdk.sfx("click"); sdk.shake(2, 0.07);
        sdk.popup(GRID_X + s.selC * CELL + CELL / 2, GRID_Y + s.selR * CELL + 14, "Tap a Glowing Ring!", "#3B7A75");
      }
    }
  } else if (s.turn === 2) {
    s.aiThink -= dt;
    if (s.aiThink <= 0) {
      const aiMv = chooseAiMove(s.board, s.aiLevel);
      if (aiMv) startMoveCascade(s, sdk, aiMv, 2);
      else s.turn = 1;
    }
  }

  const counts = countDiscs(s.board);
  const totalDiscs = Math.max(1, counts.gold + counts.violet);
  const pal = sdk.palette || {};
  sdk.clear(pal.bg || "#ECF3F5");
  sdk.circle(78, 66, 42, "#FFFFFF", { alpha: sdk.backdrop ? 0.22 : 0.48 });
  sdk.circle(566, 76, 48, "#FFFFFF", { alpha: sdk.backdrop ? 0.2 : 0.42 });

  const statusTxt = s.winner !== 0
    ? (s.winner === 1 ? "Board Cleared! Gold Wins " + counts.gold + " to " + counts.violet + "!" : "Round Over — AI Wins " + counts.violet + " to " + counts.gold)
    : s.passBannerT > 0 ? s.passMsg
    : (s.turn === 1 && (s.flips.length === 0 || s.pendingMover === 1) ? "Your Turn — Trap Violet Discs to Flip Them Gold" : "AI Bot (" + s.rankName + ") Plotting Move…");
  sdk.rect(sdk.width / 2 - 178, 7, 356, 24, "#FFFFFF", { r: 12, alpha: 0.94, stroke: s.turn === 1 ? "#D9A438" : "#7E62D6", lineWidth: 1.5 });
  sdk.text(statusTxt, sdk.width / 2, 19, { size: 11.5, color: pal.ink || "#1F3238" });

  sdk.rect(BOARD_X, 37, BOARD_W, 18, "#291F44", { r: 9, alpha: 0.9 });
  sdk.drawBar(BOARD_X + 2, 39, BOARD_W - 4, 14, counts.gold / totalDiscs, "#F2B830", "#7E57C8");
  sdk.line(320, 37, 320, 55, "rgba(255,255,255,0.75)", 1.5);
  sdk.text("Gold " + counts.gold, BOARD_X + 44, 46, { size: 10, color: "#2B1D03" });
  sdk.text("Violet " + counts.violet, BOARD_X + BOARD_W - 46, 46, { size: 10, color: "#FFFFFF" });

  sdk.rect(16, 98, 132, 174, "#FFFFFF", { r: 14, alpha: 0.91, stroke: "rgba(217, 164, 56, 0.46)", lineWidth: 1.5 });
  sdk.text("YOU · GOLD", 82, 118, { size: 11, color: "#96650E" });
  drawOthelloDisc(sdk, 82, 152, 1, 1, 0, 1);
  sdk.text(counts.gold + " Discs", 82, 191, { size: 13, color: "#1F3238" });
  sdk.text(legal.length + " Legal Move" + (legal.length === 1 ? "" : "s"), 82, 214, { size: 10.5, color: "#3B7A75" });
  sdk.text("Corners lock edges!", 82, 248, { size: 9.5, color: "#5E6E73", bold: false });

  sdk.rect(492, 98, 132, 174, "#FFFFFF", { r: 14, alpha: 0.91, stroke: "rgba(110, 86, 207, 0.44)", lineWidth: 1.5 });
  sdk.text("AI · LV " + s.stage + "/" + s.totalStages, 558, 118, { size: 11, color: "#583FB8" });
  drawOthelloDisc(sdk, 558, 152, 2, 1, 0, 1);
  sdk.text(counts.violet + " Discs", 558, 191, { size: 13, color: "#1F3238" });
  sdk.text(s.rankName, 558, 214, { size: 10.5, color: "#583FB8" });
  sdk.text(counts.empty + " Empty Left", 558, 248, { size: 9.5, color: "#5E6E73", bold: false });

  sdk.shadow(320, BOARD_Y + BOARD_H + 8, 172, 0.24);
  sdk.drawBlock3D(BOARD_X - 8, BOARD_Y + BOARD_H - 6, BOARD_W + 16, 16, "#285854", 5);
  sdk.drawBlock3D(BOARD_X, BOARD_Y, BOARD_W, BOARD_H, pal.accent || "#3B7A75", 9);
  sdk.rect(GRID_X - 4, GRID_Y - 4, SIZE * CELL + 8, SIZE * CELL + 8, "#1D4744", { r: 10 });

  const hovMove = legalMap.get(s.selR + "," + s.selC) || null;
  const previewSet = new Set();
  if (hovMove) for (const fp of hovMove.flips) previewSet.add(fp.r + "," + fp.c);
  const flipLookup = new Map();
  for (const fa of s.flips) flipLookup.set(fa.r + "," + fa.c, fa);

  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const cx = GRID_X + c * CELL + CELL / 2, cy = GRID_Y + r * CELL + CELL / 2;
      const isCorner = (r === 0 || r === 5) && (c === 0 || c === 5);
      sdk.rect(GRID_X + c * CELL + 1.5, GRID_Y + r * CELL + 1.5, CELL - 3, CELL - 3, (r + c) % 2 === 0 ? "#29635E" : "#235753", { r: 6 });
      if (isCorner && s.board[r][c] === 0) sdk.circle(cx, cy, 4, "rgba(255, 234, 168, 0.28)");
      if (s.turn === 1 && r === s.selR && c === s.selC && s.flips.length === 0 && !s.winner) {
        sdk.rect(GRID_X + c * CELL + 2.5, GRID_Y + r * CELL + 2.5, CELL - 5, CELL - 5, "none", {
          r: 6, stroke: hovMove ? "#FFE074" : "rgba(255,255,255,0.48)", lineWidth: 2.2
        });
      }
      const v = s.board[r][c], anim = flipLookup.get(r + "," + c);
      if (anim && anim.delay <= 0 && anim.prog < 1) {
        const sx = Math.max(0.08, Math.abs(Math.cos(anim.prog * Math.PI)));
        drawOthelloDisc(sdk, cx, cy, anim.prog < 0.5 ? anim.from : anim.to, sx, Math.sin(anim.prog * Math.PI) * 7.5, 1);
      } else if (v !== 0) {
        if (previewSet.has(r + "," + c)) sdk.circle(cx, cy, 20.5, "none", { stroke: "#FFE074", lineWidth: 2.4, alpha: 0.85 });
        drawOthelloDisc(sdk, cx, cy, v, 1, 0, 1);
        if (s.lastMove && s.lastMove.r === r && s.lastMove.c === c && s.lastMove.pulse > 0) {
          sdk.circle(cx, cy, 19.5, "none", { stroke: "#FFFFFF", lineWidth: 2, alpha: 0.7 * s.lastMove.pulse });
        }
      } else {
        const lm = legalMap.get(r + "," + c);
        if (lm) {
          if (r === s.selR && c === s.selC) drawOthelloDisc(sdk, cx, cy, 1, 1, 1.5, 0.44);
          else sdk.circle(cx, cy, 13.5 + Math.sin(s.t * 5 + r + c) * 1.4, "rgba(246, 196, 69, 0.16)", { stroke: "rgba(255, 226, 132, 0.82)", lineWidth: 2 });
          sdk.text("+" + lm.flips.length, cx, cy, { size: 9.5, color: "#FFF4C2" });
        }
      }
    }
  }
  const colsLbl = ["A", "B", "C", "D", "E", "F"];
  for (let i = 0; i < SIZE; i++) {
    sdk.text(colsLbl[i], GRID_X + i * CELL + CELL / 2, BOARD_Y + BOARD_H + 15, { size: 9.5, color: "rgba(31, 50, 56, 0.68)" });
  }
}`;

const CRYSTAL_BRICK_BREAKER_CODE = `const W = 640, H = 420, PAD_Y = 382, PAD_H = 15, BALL_R = 7;
const GEM_COLS = ["#F06A7E", "#F2B44B", "#48BF91", "#4EA8DE", "#9B7BF2"];

function buildBricks(stg) {
  const cols = stg >= 5 ? 10 : 9, rows = stg <= 1 ? 4 : stg <= 3 ? 5 : 6, px = stg >= 5 ? 34 : 42, gap = 6, bh = 20;
  const bw = Math.floor((W - px * 2 - gap * (cols - 1)) / cols), out = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if ((stg === 1 && r === 3 && (c === 0 || c === cols - 1)) || (stg === 2 && ((r === 0 && (c === 0 || c === cols - 1)) || (r === 4 && c === 4))) || (stg === 3 && r === 2 && (c === 1 || c === cols - 2)) || (stg === 4 && r === 5 && c % 2 === 1)) continue;
    let maxHp = 1, kind = "gem", col = GEM_COLS[(r + stg - 1) % 5];
    if ((stg >= 4 && r === 0 && c >= 2 && c <= cols - 3) || (stg >= 5 && r === 2 && (c === 1 || c === 4 || c === 5 || c === cols - 2))) { maxHp = 3; kind = "gold"; col = "#EAB308"; }
    else if (stg >= 3 && ((r === 1 && (c + stg) % 2 === 0) || (stg >= 4 && r === 3 && (c === 2 || c === cols - 3)))) { maxHp = 2; kind = "silver"; col = "#94A3B8"; }
    out.push({ x: px + c * (bw + gap), y: 52 + r * 26, w: bw, h: bh, hp: maxHp, maxHp, kind, col, flash: 0 });
  }
  return out;
}

function makeBall(x, spd, docked) { return { x, y: PAD_Y - BALL_R - 2, vx: spd * 0.28, vy: -spd * 0.96, r: BALL_R, docked, trail: [] }; }

function clampVel(b, spd) {
  const mag = Math.hypot(b.vx, b.vy) || 1, minVy = spd * 0.28;
  let vx = (b.vx / mag) * spd, vy = (b.vy / mag) * spd;
  if (Math.abs(vy) < minVy) { vy = (vy < 0 ? -1 : 1) * minVy; vx = (vx < 0 ? -1 : 1) * Math.sqrt(Math.max(1, spd * spd - vy * vy)); }
  b.vx = vx; b.vy = vy;
}

function cRect(sdk, cx, cy, r, rx, ry, rw, rh) {
  if (sdk.circleRect) return sdk.circleRect(cx, cy, r, rx, ry, rw, rh);
  const nx = Math.max(rx, Math.min(cx, rx + rw)), ny = Math.max(ry, Math.min(cy, ry + rh));
  return (cx - nx) * (cx - nx) + (cy - ny) * (cy - ny) < r * r;
}
function dLine(sdk, x1, y1, x2, y2, col, w) { if (sdk.line) sdk.line(x1, y1, x2, y2, col, w); }

function setup(sdk) {
  const stg = Math.max(1, Math.min(5, Math.round(Number(sdk.level) || 1))), bs = 1 + (stg - 1) * 0.12;
  const coachMult = sdk.clamp((Number(sdk.difficultyScale) || bs) / bs, 0.72, 1.35);
  const basePadW = sdk.clamp((110 - (stg - 1) * 5) / Math.sqrt(coachMult), 76, 132), baseSpeed = (252 + (stg - 1) * 17) * coachMult;
  const bricks = buildBricks(stg);
  sdk.state = {
    stg, coachMult, basePadW, baseSpeed, padX: W * 0.5, padVx: 0, padSq: 0, lpx: 320, ptrOn: false,
    bricks, total: bricks.length, broken: 0, pts: 0, hp: 3, deaths: 0, combo: 0, comboT: 0,
    wideT: 0, laserT: 0, laserCd: 0, serveT: 0.75, bannerT: 1.6, t: 0, ended: false,
    balls: [makeBall(W * 0.5, baseSpeed, true)], caps: [], lasers: [],
    stars: Array.from({ length: 18 }, (_, i) => ({ x: (i * 97 + 31) % W, y: (i * 53 + 19) % (H - 60), r: 1 + (i % 3) * 0.6, ph: i * 0.9 }))
  };
  sdk.hud({ score: 0, total: bricks.length, deaths: 0, hp: 3, maxHp: 3 });
}

function hitBrick(sdk, s, br, hx, hy) {
  br.hp -= 1; br.flash = 1; s.combo = Math.min(9, s.combo + 1); s.comboT = 2.8;
  const mult = Math.min(5, Math.max(1, s.combo));
  if (br.hp > 0) {
    s.pts += 15 * mult; sdk.sfx(br.kind === "gold" ? "stomp" : "place", { pitch: 1.1 + (br.maxHp - br.hp) * 0.12 });
    sdk.particles(hx, hy, { color: [br.col, "#FFFFFF"], count: 6, speed: 2.2, size: 3 }); return;
  }
  const gain = br.maxHp * 25 * mult;
  s.broken += 1; s.pts += gain; sdk.sfx("coin", { pitch: sdk.clamp(0.95 + mult * 0.08, 0.9, 1.55) }); sdk.burst(hx, hy, br.col, 11);
  if (mult >= 2) sdk.popup(hx, hy - 8, "x" + mult + " +" + gain, "#FDE68A");
  if (s.caps.length < 3 && Math.random() < (s.broken === 2 ? 1 : 0.24)) {
    s.caps.push({ x: br.x + br.w * 0.5, y: br.y + br.h * 0.5, vy: 112 + s.stg * 8, kind: ["multi", "wide", "laser"][(s.broken + s.stg) % 3] });
  }
}

function tick(dt, input, sdk) {
  const s = sdk.state; if (!s || s.ended) return;
  const step = Math.min(0.033, Math.max(0.001, dt || 0.016));
  s.t += step;
  if (s.bannerT > 0) s.bannerT = Math.max(0, s.bannerT - step);
  if (s.padSq > 0) s.padSq = Math.max(0, s.padSq - step * 5);
  if (s.comboT > 0 && (s.comboT = Math.max(0, s.comboT - step)) === 0) s.combo = 0;
  if (s.wideT > 0) s.wideT = Math.max(0, s.wideT - step);
  if (s.laserT > 0) s.laserT = Math.max(0, s.laserT - step);
  if (s.laserCd > 0) s.laserCd = Math.max(0, s.laserCd - step);

  const padW = s.basePadW * (s.wideT > 0 ? 1.42 : 1), halfW = padW * 0.5, prevX = s.padX;
  const ptr = input.pointer || { x: s.lpx, down: false, justPressed: false };
  if (Math.abs((ptr.x || 0) - s.lpx) > 0.75 || ptr.down) { s.lpx = ptr.x; s.ptrOn = true; }
  if (input.left || input.right) s.ptrOn = false;
  if (s.ptrOn && isFinite(ptr.x)) {
    const tx = sdk.clamp(ptr.x, halfW + 14, W - halfW - 14), k = Math.min(1, step * 22);
    s.padX = sdk.lerp ? sdk.lerp(s.padX, tx, k) : s.padX + (tx - s.padX) * k;
  } else s.padX = sdk.clamp(s.padX + ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * 470 * step, halfW + 14, W - halfW - 14);
  s.padVx = (s.padX - prevX) / step;

  const launch = input.actionJustPressed || input.upJustPressed || ptr.justPressed;
  for (let i = 0; i < s.balls.length; i++) {
    const b = s.balls[i];
    if (b.docked) {
      b.x = s.padX; b.y = PAD_Y - b.r - 2; s.serveT -= step;
      if ((launch && s.t > 0.08) || s.serveT <= 0) {
        const aim = sdk.clamp(s.padVx / 600, -0.45, 0.45);
        b.docked = false; b.vx = Math.sin(aim) * s.baseSpeed; b.vy = -Math.cos(aim) * s.baseSpeed;
        clampVel(b, s.baseSpeed); sdk.sfx("jump", { pitch: 1.08 });
      }
    }
  }

  if (s.laserT > 0 && s.laserCd <= 0 && !s.balls.some(b => b.docked) && s.lasers.length < 8) {
    const off = Math.max(16, padW * 0.38);
    s.lasers.push({ x: s.padX - off, y: PAD_Y - 6 }, { x: s.padX + off, y: PAD_Y - 6 });
    s.laserCd = 0.34; sdk.sfx("laser", { pitch: 1.18 });
  }
  for (let i = s.lasers.length - 1; i >= 0; i--) {
    const lz = s.lasers[i]; lz.y -= 520 * step;
    if (lz.y < 38) { s.lasers.splice(i, 1); continue; }
    for (let j = 0; j < s.bricks.length; j++) {
      const br = s.bricks[j];
      if (br.hp > 0 && sdk.hitRect(lz.x - 2, lz.y - 8, 4, 14, br.x, br.y, br.w, br.h)) { hitBrick(sdk, s, br, lz.x, lz.y); s.lasers.splice(i, 1); break; }
    }
  }

  const spd = s.baseSpeed * (1 + Math.min(0.14, (s.broken / Math.max(1, s.total)) * 0.14));
  for (let bi = s.balls.length - 1; bi >= 0; bi--) {
    const b = s.balls[bi]; if (b.docked) continue;
    b.trail.push({ x: b.x, y: b.y }); if (b.trail.length > 6) b.trail.shift();
    for (let sub = 0; sub < 2; sub++) {
      b.x += b.vx * step * 0.5; b.y += b.vy * step * 0.5;
      if (b.x - b.r < 12) { b.x = 12 + b.r; b.vx = Math.abs(b.vx); sdk.sfx("click", { pitch: 1.25 }); }
      else if (b.x + b.r > W - 12) { b.x = W - 12 - b.r; b.vx = -Math.abs(b.vx); sdk.sfx("click", { pitch: 1.25 }); }
      if (b.y - b.r < 38) { b.y = 38 + b.r; b.vy = Math.abs(b.vy); sdk.sfx("click", { pitch: 1.35 }); }
      if (b.vy > 0 && cRect(sdk, b.x, b.y, b.r, s.padX - halfW, PAD_Y, padW, PAD_H)) {
        const rel = sdk.clamp((b.x - s.padX) / halfW, -0.96, 0.96), ang = rel * 1.1 + sdk.clamp(s.padVx / 2400, -0.14, 0.14);
        b.x = sdk.clamp(b.x, 14 + b.r, W - 14 - b.r); b.y = PAD_Y - b.r - 0.5;
        b.vx = Math.sin(ang) * spd; b.vy = -Math.abs(Math.cos(ang) * spd); clampVel(b, spd); s.padSq = 1;
        sdk.sfx("jump", { pitch: 0.94 + Math.abs(rel) * 0.22 }); sdk.particles(b.x, PAD_Y, { color: ["#7DD3FC", "#E0F2FE"], count: 5, speed: 1.8, size: 2.5 });
      }
      for (let j = 0; j < s.bricks.length; j++) {
        const br = s.bricks[j];
        if (br.hp <= 0 || !cRect(sdk, b.x, b.y, b.r, br.x, br.y, br.w, br.h)) continue;
        const cx = sdk.clamp(b.x, br.x, br.x + br.w), cy = sdk.clamp(b.y, br.y, br.y + br.h), ox = b.x - cx, oy = b.y - cy;
        if (Math.abs(ox) > Math.abs(oy) && Math.abs(ox) > 0.01) { b.vx = ox > 0 ? Math.abs(b.vx) : -Math.abs(b.vx); b.x += ox > 0 ? 1.5 : -1.5; }
        else { b.vy = oy >= 0 ? Math.abs(b.vy) : -Math.abs(b.vy); b.y += oy >= 0 ? 1.5 : -1.5; }
        clampVel(b, spd); hitBrick(sdk, s, br, cx, cy); break;
      }
    }
    if (b.y - b.r > H + 8) s.balls.splice(bi, 1);
  }

  for (let i = s.caps.length - 1; i >= 0; i--) {
    const cap = s.caps[i]; cap.y += cap.vy * step;
    if (sdk.hitRect(cap.x - 16, cap.y - 9, 32, 18, s.padX - halfW, PAD_Y - 2, padW, PAD_H + 6)) {
      s.caps.splice(i, 1); s.pts += 50; sdk.sfx("boost");
      if (cap.kind === "multi") {
        const ref = s.balls[0] || { x: s.padX, y: PAD_Y - 14 };
        for (const aOff of [-0.42, 0.42]) {
          if (s.balls.length >= 6) break;
          const nb = { x: ref.x, y: Math.min(PAD_Y - 12, ref.y), vx: Math.sin(aOff) * spd, vy: -Math.cos(aOff) * spd, r: BALL_R, docked: false, trail: [] };
          clampVel(nb, spd); s.balls.push(nb);
        }
        sdk.popup(s.padX, PAD_Y - 24, "MULTI-BALL!", "#7DD3FC");
      } else if (cap.kind === "wide") { s.wideT = 11; sdk.popup(s.padX, PAD_Y - 24, "WIDE PADDLE!", "#6EE7B7"); }
      else { s.laserT = 10; s.laserCd = 0.05; sdk.popup(s.padX, PAD_Y - 24, "TWIN LASER!", "#FDE68A"); }
      sdk.burst(cap.x, PAD_Y, "#FFFFFF", 10);
    } else if (cap.y > H + 20) s.caps.splice(i, 1);
  }

  let lost = false;
  if (s.broken < s.total && s.balls.length === 0) {
    s.hp = Math.max(0, s.hp - 1); s.deaths += 1; s.combo = 0; s.comboT = 0; sdk.hurt();
    if (s.hp <= 0) lost = true; else { s.serveT = 0.9; s.balls.push(makeBall(s.padX, spd, true)); }
  }
  sdk.hud({ score: s.broken, total: s.total, deaths: s.deaths, hp: s.hp, maxHp: 3 });

  const pal = sdk.palette || {};
  sdk.clear(sdk.backdrop ? "rgba(24,32,56,0.78)" : "#182038");
  for (let i = 0; i < s.stars.length; i++) { const st = s.stars[i]; sdk.circle(st.x, st.y, st.r, "#CFE2FF", { alpha: 0.16 + 0.14 * Math.sin(s.t * 2.2 + st.ph) }); }
  sdk.drawBlock3D(2, 30, W - 4, 9, pal.accent || "#5B7CE6", 3);
  sdk.drawBlock3D(2, 30, 10, H - 32, "#33446E", 3); sdk.drawBlock3D(W - 12, 30, 10, H - 32, "#33446E", 3);

  sdk.text("STAGE " + s.stg + "/5", 22, 16, { size: 12, color: "#BFD4FF", align: "left" });
  sdk.text("PTS " + s.pts, W * 0.5, 16, { size: 13, color: "#F8FAFC", align: "center" });
  if (s.combo >= 2) sdk.text("x" + Math.min(5, s.combo) + " COMBO", W * 0.5 + 86, 16, { size: 12, color: "#FDE68A", align: "left" });
  if (s.wideT > 0) { sdk.text("WIDE", W - 154, 15, { size: 10, color: "#6EE7B7", align: "right" }); sdk.drawBar(W - 148, 10, 52, 9, s.wideT / 11, "#34D399", "rgba(255,255,255,0.16)"); }
  if (s.laserT > 0) { sdk.text("LASER", W - 68, 15, { size: 10, color: "#FDE68A", align: "right" }); sdk.drawBar(W - 62, 10, 50, 9, s.laserT / 10, "#F59E0B", "rgba(255,255,255,0.16)"); }

  for (let i = 0; i < s.bricks.length; i++) {
    const br = s.bricks[i]; if (br.hp <= 0) continue;
    if (br.flash > 0) br.flash = Math.max(0, br.flash - step * 6);
    sdk.drawBlock3D(br.x, br.y, br.w, br.h, br.flash > 0.35 ? "#FFFFFF" : br.col, 5);
    sdk.rect(br.x + 5, br.y + 3, br.w - 10, 4, "rgba(255,255,255,0.32)", { r: 2 });
    if (br.maxHp >= 2) {
      sdk.circle(br.x + 5, br.y + 5, 1.6, "#FFFBEB"); sdk.circle(br.x + br.w - 5, br.y + 5, 1.6, "#FFFBEB");
      if (br.hp < br.maxHp) {
        dLine(sdk, br.x + br.w * 0.28, br.y + 3, br.x + br.w * 0.52, br.y + br.h - 5, "rgba(15,23,42,0.72)", 1.8);
        if (br.maxHp === 3 && br.hp === 1) dLine(sdk, br.x + br.w * 0.72, br.y + 3, br.x + br.w * 0.46, br.y + br.h - 4, "rgba(15,23,42,0.78)", 1.8);
      }
    }
  }

  for (let i = 0; i < s.caps.length; i++) {
    const cap = s.caps[i], cc = cap.kind === "multi" ? "#38BDF8" : cap.kind === "wide" ? "#34D399" : "#F59E0B";
    sdk.shadow(cap.x, cap.y + 11, 13, 0.26); sdk.drawBlock3D(cap.x - 16, cap.y - 9, 32, 18, cc, { depth: 4, r: 8 });
    if (cap.kind === "multi") { sdk.circle(cap.x - 6, cap.y - 1, 2.5, "#FFFFFF"); sdk.circle(cap.x + 1, cap.y - 3, 2.5, "#FFFFFF"); sdk.circle(cap.x + 6, cap.y + 1, 2.5, "#FFFFFF"); }
    else if (cap.kind === "wide") { dLine(sdk, cap.x - 9, cap.y - 1, cap.x + 9, cap.y - 1, "#FFFFFF", 2); dLine(sdk, cap.x - 9, cap.y - 1, cap.x - 5, cap.y - 4, "#FFFFFF", 2); dLine(sdk, cap.x + 9, cap.y - 1, cap.x + 5, cap.y - 4, "#FFFFFF", 2); }
    else { dLine(sdk, cap.x - 4, cap.y + 3, cap.x - 4, cap.y - 5, "#FFFFFF", 2.2); dLine(sdk, cap.x + 4, cap.y + 3, cap.x + 4, cap.y - 5, "#FFFFFF", 2.2); }
  }

  for (let i = 0; i < s.lasers.length; i++) { const lz = s.lasers[i]; sdk.rect(lz.x - 2.5, lz.y - 8, 5, 15, "#FDE047", { r: 2.5 }); sdk.rect(lz.x - 1, lz.y - 6, 2, 11, "#FFFFFF", { r: 1 }); }

  const sqY = s.padSq * 2.5, padCol = s.laserT > 0 ? "#F59E0B" : s.wideT > 0 ? "#34D399" : (pal.accent || "#6C8AE8");
  sdk.shadow(s.padX, PAD_Y + PAD_H + 5, halfW * 0.92, 0.34);
  sdk.drawBlock3D(s.padX - halfW, PAD_Y + sqY, padW, PAD_H, padCol, { depth: 5, r: 7 });
  sdk.rect(s.padX - halfW + 10, PAD_Y + 3 + sqY, padW - 20, 4, "rgba(255,255,255,0.42)", { r: 2 });
  if (s.laserT > 0) { const off = Math.max(16, padW * 0.38); sdk.drawBlock3D(s.padX - off - 4, PAD_Y - 6 + sqY, 8, 8, "#FEF08A", 2); sdk.drawBlock3D(s.padX + off - 4, PAD_Y - 6 + sqY, 8, 8, "#FEF08A", 2); }
  if (sdk.hasCustomHero) sdk.drawHero(s.padX, PAD_Y - 10 + sqY, 22, sdk.clamp(s.padVx / 1800, -0.18, 0.18));
  else { sdk.circle(s.padX, PAD_Y + 7.5 + sqY, 4.2, "#E0F2FE", { stroke: "#38BDF8", lineWidth: 1.4 }); sdk.circle(s.padX - 1.2, PAD_Y + 6.2 + sqY, 1.5, "#FFFFFF"); }

  for (let i = 0; i < s.balls.length; i++) {
    const b = s.balls[i];
    if (b.docked) { const aim = sdk.clamp(s.padVx / 600, -0.45, 0.45); for (let d = 1; d <= 4; d++) sdk.circle(b.x + Math.sin(aim) * d * 16, b.y - Math.cos(aim) * d * 16, 2.2, "#BAE6FD", { alpha: 0.7 - d * 0.12 }); }
    for (let ti = 0; ti < b.trail.length; ti++) { const tr = b.trail[ti], frac = (ti + 1) / (b.trail.length + 1); sdk.circle(tr.x, tr.y, Math.max(1.2, b.r * frac * 0.85), "#7DD3FC", { alpha: frac * 0.28 }); }
    sdk.shadow(b.x + 2, b.y + 8, b.r * 1.05, 0.24); sdk.circle(b.x, b.y, b.r, "#E0F2FE", { stroke: "#38BDF8", lineWidth: 2 }); sdk.circle(b.x - 2.2, b.y - 2.2, b.r * 0.38, "#FFFFFF");
  }

  if (s.bannerT > 0) {
    const a = Math.min(1, s.bannerT * 1.4);
    sdk.rect(W * 0.5 - 128, H * 0.54 - 22, 256, 44, "rgba(15,23,42,0.84)", { r: 12, stroke: "rgba(125,211,252,0.55)", lineWidth: 1.5, alpha: a });
    sdk.text("STAGE " + s.stg + " · CRYSTAL VAULT", W * 0.5, H * 0.54 - 5, { size: 14, color: "#F8FAFC", alpha: a });
    sdk.text("Aim paddle edges · Catch power capsules", W * 0.5, H * 0.54 + 12, { size: 10.5, color: "#BAE6FD", alpha: a });
  }
  if (s.broken >= s.total) { s.ended = true; sdk.win(s.deaths === 0 ? 3 : s.deaths === 1 ? 2 : 1); }
  else if (lost) { s.ended = true; sdk.lose("All crystal spheres lost! Shattered " + s.broken + "/" + s.total + " bricks."); }
}`;

export const MODE_REMIX_DEFAULTS = {
  quest: {
    physics: { speed: 1.0, drift: 1.0, gravity: 1.0, jumpForce: 1.0, fireRate: 1.0, laps: 1 },
    sprites: { hero: "🦊", coin: "🪙", foe: "👾", goal: "🏁", coinLabel: "Coins", foeLabel: "Bugs" }
  },
  treasure: {
    physics: { speed: 1.0, drift: 1.0, gravity: 1.0, jumpForce: 1.0, fireRate: 1.0, laps: 1 },
    sprites: { hero: "🐠", coin: "💎", foe: "🦈", goal: "🐚", coinLabel: "Treasures", foeLabel: "Guards" }
  },
  chase: {
    physics: { speed: 1.05, drift: 1.0, gravity: 1.0, jumpForce: 1.0, fireRate: 1.0, laps: 1 },
    sprites: { hero: "🚀", coin: "⭐", foe: "👽", goal: "🛸", coinLabel: "Stars", foeLabel: "Chasers" }
  },
  rush: {
    physics: { speed: 1.1, drift: 1.0, gravity: 1.0, jumpForce: 1.0, fireRate: 1.0, laps: 1 },
    sprites: { hero: "🦕", coin: "🍓", foe: "🔥", goal: "🥚", coinLabel: "Time Berries", foeLabel: "Sparks" }
  },
  racer: {
    physics: { speed: 1.12, drift: 0.92, gravity: 1.0, jumpForce: 1.0, fireRate: 1.0, laps: 2 },
    sprites: { hero: "🏎️", coin: "⚡", foe: "🛢️", goal: "🏁", coinLabel: "Nitro Pads", foeLabel: "Oil Slicks" }
  },
  platformer: {
    physics: { speed: 1.0, drift: 1.0, gravity: 1.0, jumpForce: 1.08, fireRate: 1.0, laps: 1 },
    sprites: { hero: "🐸", coin: "⭐", foe: "👾", goal: "🚩", coinLabel: "Stars", foeLabel: "Slimes" }
  },
  blaster: {
    physics: { speed: 1.05, drift: 1.0, gravity: 1.0, jumpForce: 1.0, fireRate: 1.2, laps: 1 },
    sprites: { hero: "🚀", coin: "🔋", foe: "🛸", goal: "🌀", coinLabel: "Power Cells", foeLabel: "UFOs" }
  }
};

export const SAMPLE_LEVELS = [
  {
    id: "turbo-drift",
    name: "Drift Racer",
    title: "Turbo Paper Speedway",
    story: "Rev your pencil racer around the Grand Prix circuit! Hit 6 glowing nitro pads for a boost, dodge slippery oil slicks across S-curves, and complete 3 laps!",
    twist: "Every drift leaves dusty tire ribbons, and chaining nitro pads launches you past oil slicks!",
    theme: "terracotta",
    palette: { bg: "#F5ECE6", surface: "#FCF8F5", accent: "#B86B4B", ink: "#3A2820" },
    gameMode: "racer",
    physics: { speed: 1.12, drift: 0.92, gravity: 1.0, jumpForce: 1.0, fireRate: 1.0, laps: 3 },
    sprites: {
      hero: "🏎️",
      coin: "⚡",
      foe: "🛢️",
      goal: "🏁",
      coinLabel: "Nitro Pads",
      foeLabel: "Oil Slicks"
    },
    sketchNotes: "Drift Racer mode — steer through Grand Prix S-curves, hit 6 boost pads, and finish 3 laps!",
    grid: [
      "####################",
      "#P..o.....####..o..#",
      "#.........####.....#",
      "#..#####.......x...#",
      "#..#...#####..###..#",
      "#o.#.......#..###.o#",
      "#..#.x.##..#.......#",
      "#......##..#####...#",
      "#...o..........x...#",
      "#..x....o....F.....#",
      "####################"
    ]
  },
  {
    id: "sky-jumper",
    name: "Platformer",
    title: "Cloud Hop Ledges",
    story: "Gravity is on! Run and leap across multi-tier floating sky islands, stomp patrol slimes from above, collect 7 stars, and reach the summit flag!",
    twist: "Stomping a patrol slime bounces your frog even higher toward the secret sky stars!",
    theme: "moss",
    palette: { bg: "#EDF2EC", surface: "#F8FAF7", accent: "#5D8768", ink: "#243328" },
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
      "######################",
      "#.................o.F#",
      "#................#####",
      "#...........o..x.....#",
      "#.....o..x..#####....#",
      "#.o...#####..........#",
      "#####................#",
      "#....o..x.....o..x...#",
      "#....#####...######..#",
      "#P..o................#",
      "######################"
    ]
  },
  {
    id: "star-blaster",
    name: "Space Blaster",
    title: "Nebula Laser Arena",
    story: "Take cover behind asteroid clusters and blast 3 waves of UFOs out of the sky! Grab 5 battery cells for rapid-fire lasers to open the warp gate!",
    twist: "Every battery cell supercharges your cartoon star-blaster into rapid-fire mode!",
    theme: "space",
    palette: { bg: "#1D2436", surface: "#283148", accent: "#7F95C9", ink: "#EAEFF7" },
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
    sketchNotes: "Arcade Blaster mode — tap Fire/Space or click canvas to shoot lasers and clear all UFO waves!",
    grid: [
      "##################",
      "#P...o......x...F#",
      "#..##....##......#",
      "#......x.....##..#",
      "#..o........o....#",
      "#....##....##..x.#",
      "#........o.......#",
      "#..##........##..#",
      "#....x......x....#",
      "#.......o........#",
      "##################"
    ]
  },
  {
    id: "flappy-dragon",
    name: "Flappy Arcade",
    title: "Flappy Candy Dragon",
    story: "A custom Any-Game arcade remix! Tap to flap your wings between candy pillars, fly through golden Star Rings for +2 sparkles, and clear 8 gates to reach the castle!",
    twist: "Golden Star Rings hover between candy towers and burst into +2 bonus sugar sparkles!",
    theme: "candy",
    palette: { bg: "#F7EFF3", surface: "#FFF9FB", accent: "#B87393", ink: "#3D2633" },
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
    sketchNotes: "Custom Arcade Sandbox powered by ArcadeSDK — tap/Space to flap through 8+ gates & Star Rings!",
    grid: [
      "##############",
      "#..........oF#",
      "#.........####",
      "#.....o.x....#",
      "#.....####...#",
      "#P.o......x.o#",
      "##############"
    ],
    customGame: {
      genreLabel: "Flappy Arcade",
      controlsHint: "Tap screen, Space, or Action button to Flap through gates & golden Star Rings!",
      code: FLAPPY_DRAGON_CODE
    }
  },
  {
    id: "four-in-a-row-ai",
    name: "Board vs AI",
    title: "Starlight Four-in-a-Row",
    story: "Challenge the studio Computer AI on a tactile 2.5D crystal board! Drop 4 golden tokens in a row horizontally, vertically, or diagonally before the AI connects 4.",
    twist: "Each level upgrades the Computer AI's tactics from Lv 1 Rookie Bot up to Lv 5 Grandmaster Bot!",
    theme: "pastel",
    palette: { bg: "#F4F0FA", surface: "#FFFFFF", accent: "#6E56CF", ink: "#2A2140" },
    gameMode: "custom",
    fallbackGenre: "quest",
    physics: { speed: 1.0, drift: 1.0, gravity: 1.0, jumpForce: 1.0, fireRate: 1.0, laps: 1 },
    sprites: {
      hero: "🟡",
      coin: "⭐",
      foe: "🟣",
      goal: "🏆",
      coinLabel: "Moves",
      foeLabel: "AI Tokens"
    },
    sketchNotes: "Custom Board Game vs Computer AI — tap a column or use Left/Right + Space to connect 4!",
    grid: [
      "##############",
      "#P..o..#..o..#",
      "#..##..#..##.#",
      "#..o......x..#",
      "#..##.###.##.#",
      "#.....o......#",
      "#.##..#..##..#",
      "#..x..o....oF#",
      "##############"
    ],
    customGame: {
      genreLabel: "Board Game vs AI",
      controlsHint: "Click/tap a column or use Left/Right + Space to drop your token against the AI!",
      code: FOUR_IN_A_ROW_AI_CODE
    }
  },
  {
    id: "othello-tactics-ai",
    name: "Flip Tactics",
    title: "Othello Flip Tactics vs AI",
    story: "Outsmart the studio Computer AI on a carved 2.5D emerald-slate board! Trap Violet discs between your Gold tokens to trigger cascading flips across rows, columns, and diagonals.",
    twist: "Corners can never be flipped back — seize the four corner sanctuaries to lock down whole edges!",
    theme: "coastal",
    palette: { bg: "#ECF3F5", surface: "#FFFFFF", accent: "#3B7A75", ink: "#1F3238" },
    gameMode: "custom",
    fallbackGenre: "quest",
    physics: { speed: 1.0, drift: 1.0, gravity: 1.0, jumpForce: 1.0, fireRate: 1.0, laps: 1 },
    sprites: {
      hero: "🟡",
      coin: "⭐",
      foe: "🟣",
      goal: "🏆",
      coinLabel: "Gold Discs",
      foeLabel: "AI Discs"
    },
    sketchNotes: "Custom 6x6 Reversi Strategy Board vs AI — tap any glowing legal-move ring or use Arrows + Space!",
    grid: [
      "##############",
      "#P..o..#..o..#",
      "#..##..#..##.#",
      "#.....ox.....#",
      "#.....xo.....#",
      "#..##..#..##.#",
      "#..x..o....oF#",
      "##############"
    ],
    customGame: {
      genreLabel: "Strategy Board vs AI",
      controlsHint: "Click/tap any highlighted cell, or use Arrows/WASD + Space to place & flip discs!",
      code: OTHELLO_TACTICS_AI_CODE
    }
  },
  {
    id: "crystal-brick-breaker",
    name: "Brick Breaker",
    title: "Crystal Brick Breaker",
    story: "Shatter 2.5D beveled crystal vaults across 5 stages! Aim paddle ricochets, catch Multi-Ball, Wide-Paddle, and Twin-Laser capsules, and crack armored fortress bricks.",
    twist: "Aim paddle edges for x5 shatter combos and catch capsules for Multi-Ball, Wide Paddle, and Twin Lasers!",
    theme: "space",
    palette: { bg: "#182038", surface: "#242F4D", accent: "#6C8AE8", ink: "#EEF2FF" },
    gameMode: "custom",
    fallbackGenre: "blaster",
    physics: { speed: 1.0, drift: 1.0, gravity: 1.0, jumpForce: 1.0, fireRate: 1.0, laps: 1 },
    sprites: {
      hero: "🛸",
      coin: "💎",
      foe: "🧱",
      goal: "👑",
      coinLabel: "Crystals",
      foeLabel: "Armored Bricks"
    },
    sketchNotes: "Custom 2.5D Brick Breaker — move mouse/drag or Left/Right arrows; Space/tap launches & fires Twin Lasers!",
    grid: [
      "##############",
      "#..o..xx..o..#",
      "#..########..#",
      "#..o......o..#",
      "#............#",
      "#P..........F#",
      "##############"
    ],
    customGame: {
      genreLabel: "Brick Breaker",
      controlsHint: "Move mouse / drag or Left/Right arrows · Space or Tap launches & fires Twin Lasers!",
      code: CRYSTAL_BRICK_BREAKER_CODE
    }
  },
  {
    id: "fruit-catcher",
    name: "Fruit Catcher",
    title: "Starfruit Orchard Catch",
    story: "Slide your woven basket across the sunlit orchard to catch ripe fruits and glowing starfruits! Dodge prickly pinecones as the harvest speeds up.",
    twist: "Catching 3 fruits in a row summons a glowing Golden Starfruit worth double points!",
    theme: "moss",
    palette: { bg: "#EDF2EC", surface: "#F8FAF7", accent: "#5D8768", ink: "#243328" },
    gameMode: "custom",
    fallbackGenre: "quest",
    physics: { speed: 1.0, drift: 1.0, gravity: 1.0, jumpForce: 1.0, fireRate: 1.0, laps: 1 },
    sprites: {
      hero: "🧺",
      coin: "🍎",
      foe: "🌰",
      goal: "🌟",
      coinLabel: "Fruits",
      foeLabel: "Pinecones"
    },
    sketchNotes: "Custom Arcade Sandbox — drag or use Left/Right arrows to catch 18+ orchard fruits!",
    grid: [
      "##############",
      "#P..o..x..o.F#",
      "#............#",
      "#..o......o..#",
      "#.....x......#",
      "#..o......o..#",
      "##############"
    ],
    customGame: {
      genreLabel: "Fruit Catcher",
      controlsHint: "Left/Right arrows or drag/tap to catch fruits & dodge pinecones!",
      code: FRUIT_CATCHER_CODE
    }
  },
  {
    id: "manor-detective",
    name: "Clue Detective",
    title: "Lantern Manor Clues",
    story: "Sweep your warm flashlight beam through the moonlit manor to uncover 8 hidden clues! Stay clear of drifting dust-ghosts while following the golden footprints.",
    twist: "Your warm lantern beam reveals glowing hidden footprints pointing straight toward the next clue!",
    theme: "lantern",
    palette: { bg: "#26232E", surface: "#332F3D", accent: "#C9965B", ink: "#F3EDE4" },
    gameMode: "custom",
    fallbackGenre: "quest",
    physics: { speed: 1.0, drift: 1.0, gravity: 1.0, jumpForce: 1.0, fireRate: 1.0, laps: 1 },
    sprites: {
      hero: "🕵️",
      coin: "🔑",
      foe: "👻",
      goal: "🔍",
      coinLabel: "Clues",
      foeLabel: "Dust Ghosts"
    },
    sketchNotes: "Custom Arcade Sandbox — move with arrows or tap/drag to sweep your lantern and find 8 clues!",
    grid: [
      "##############",
      "#P..o..x..o.F#",
      "#..##....##..#",
      "#..o......o..#",
      "#.....x......#",
      "#..o......o..#",
      "##############"
    ],
    customGame: {
      genreLabel: "Clue Detective",
      controlsHint: "Arrows/WASD or drag to move; hold Space/Action to widen lantern beam!",
      code: MANOR_DETECTIVE_CODE
    }
  },
  {
    id: "sunstone-runner",
    name: "Temple Runner",
    title: "Sunstone Jump Runner",
    story: "Dash across the ancient sandstone temple! Double-jump over rolling boulders and snag 15 glowing sunstones to clear the trail.",
    twist: "Collecting 3 sunstones wraps your runner in a Golden Shield that smashes through the next boulder!",
    theme: "terracotta",
    palette: { bg: "#F5ECE6", surface: "#FCF8F5", accent: "#B86B4B", ink: "#3A2820" },
    gameMode: "custom",
    fallbackGenre: "platformer",
    physics: { speed: 1.05, drift: 1.0, gravity: 1.0, jumpForce: 1.05, fireRate: 1.0, laps: 1 },
    sprites: {
      hero: "🏃",
      coin: "☀️",
      foe: "🪨",
      goal: "🏛️",
      coinLabel: "Sunstones",
      foeLabel: "Boulders"
    },
    sketchNotes: "Custom Arcade Sandbox — tap/Space/Up to double-jump over boulders and collect 15+ sunstones!",
    grid: [
      "##############",
      "#..........oF#",
      "#.........####",
      "#....o..x....#",
      "#....#####...#",
      "#P..o.....x.o#",
      "##############"
    ],
    customGame: {
      genreLabel: "Temple Runner",
      controlsHint: "Tap screen, Space, or Up arrow to Jump (double-jump enabled)!",
      code: SUNSTONE_RUNNER_CODE
    }
  },
  {
    id: "sunlit-courtyard",
    name: "Sunny Maze",
    title: "Sunny Notebook Quest",
    story: "Your pencil hero wakes up inside a grand sunlit courtyard maze! Grab the golden coins and hop past the sneaky patrol bugs to reach the flag.",
    twist: "A burst-speed Dash lets your fox zip two tiles ahead to slip past patrolling bugs!",
    theme: "pastel",
    palette: { bg: "#F4F0FA", surface: "#FFFFFF", accent: "#7C5CBF", ink: "#2F2640" },
    gameMode: "quest",
    sprites: {
      hero: "🦊",
      coin: "🪙",
      foe: "👾",
      goal: "🏁",
      coinLabel: "Coins",
      foeLabel: "Patrol Bugs"
    },
    sketchNotes: "Classic kid notebook maze with multi-corridor courtyard loops and 6 golden coins.",
    grid: [
      "##################",
      "#P..#...o...#..o.#",
      "#.#.#.#####.#.##.#",
      "#.#.o...x.....#..#",
      "#.#.###.#.###.##.#",
      "#...#...o...#..x.#",
      "###.#.#####.#.##.#",
      "#o..#.....x.#....#",
      "#.#####.###.####.#",
      "#.....o.....#...F#",
      "##################"
    ]
  },
  {
    id: "pearl-reef",
    name: "Pearl Lock",
    title: "Coral Pearl Lock",
    story: "The giant clam gate is locked tight! Swim through the coral reef lagoons, collect all 6 glowing pearls, and dodge the patrolling sharks to unlock the exit.",
    twist: "The giant clam shell stays sealed until every glowing reef pearl chimes open the lock!",
    theme: "coastal",
    palette: { bg: "#EAF1F5", surface: "#F7FAFC", accent: "#4E8399", ink: "#20333D" },
    gameMode: "treasure",
    sprites: {
      hero: "🐠",
      coin: "🫧",
      foe: "🦈",
      goal: "🐚",
      coinLabel: "Pearls",
      foeLabel: "Sharks"
    },
    sketchNotes: "Treasure Lock mode — collect all 6 reef pearls across the coral lagoons before the gate opens!",
    grid: [
      "##################",
      "#P..o..#.....o...#",
      "#.##.#.#.#####.#.#",
      "#....#...x.....#.#",
      "####.###.#.###.#.#",
      "#o.....#.#.#..o..#",
      "#.####.#...#.###.#",
      "#....x.###.#...x.#",
      "#.##.#.....###.#.#",
      "#..o...###..o...F#",
      "##################"
    ]
  },
  {
    id: "space-tag",
    name: "Star Tag",
    title: "Starlight Monster Tag",
    story: "Whoa! These cosmic critters chase right after you! Zig-zag around the looping asteroid pillars, snag 7 floating stars, and reach the rocket pad.",
    twist: "The space critters track your footsteps, so loop around asteroid pillars to fake them out!",
    theme: "space",
    palette: { bg: "#1D2436", surface: "#283148", accent: "#7F95C9", ink: "#EAEFF7" },
    gameMode: "chase",
    sprites: {
      hero: "🚀",
      coin: "⭐",
      foe: "👽",
      goal: "🛸",
      coinLabel: "Stars",
      foeLabel: "Chasers"
    },
    sketchNotes: "Monster Tag mode — 4 alien chasers actively follow your footsteps around the pillars!",
    grid: [
      "##################",
      "#P...o..##..o....#",
      "#..###......###..#",
      "#....x..##....x..#",
      "#.##...o..o...##.#",
      "#.##..######..##.#",
      "#................#",
      "#..###..##..###..#",
      "#o...x......x...o#",
      "#....o.####.....F#",
      "##################"
    ]
  },
  {
    id: "dino-dash",
    name: "Time Dash",
    title: "Volcano Dino Dash",
    story: "The volcano clock is ticking! Sprint through the canyon to the safe nest before time runs out — each of the 7 glowing berries adds 3 extra seconds.",
    twist: "Each glowing volcano berry rewinds the countdown clock by 3 precious seconds!",
    theme: "terracotta",
    palette: { bg: "#F5ECE6", surface: "#FCF8F5", accent: "#B86B4B", ink: "#3A2820" },
    gameMode: "rush",
    sprites: {
      hero: "🦕",
      coin: "🍓",
      foe: "🔥",
      goal: "🥚",
      coinLabel: "Time Berries",
      foeLabel: "Sparks"
    },
    sketchNotes: "Time Dash mode — beat the countdown clock across the canyon; 7 berries grant +3s each!",
    grid: [
      "##################",
      "#P.o.#...o...#..o#",
      "#.##.#.#####.#.#.#",
      "#....x.....o...#.#",
      "###.####.###.###.#",
      "#o.....#...x.....#",
      "#.####.###.#####.#",
      "#....x.....o...x.#",
      "#.##.#####.###...#",
      "#..o.....#......F#",
      "##################"
    ]
  }
];

const STAGE_TITLES = [
  "Stage 1 · Opening Run",
  "Stage 2 · Rising Tempo",
  "Stage 3 · Midpoint Twist",
  "Stage 4 · Starlight Rush",
  "Stage 5 · Grand Finale"
];

export function evolveGridForStage(baseGrid, gameMode = "quest", stage = 1) {
  const safeStage = Math.max(1, Math.min(5, Math.round(Number(stage) || 1)));
  const gridMode = gameMode === "custom" ? "quest" : gameMode;
  if (safeStage === 1 || !Array.isArray(baseGrid) || baseGrid.length < 3) {
    return validateGrid(baseGrid, { gameMode: gridMode, preserveGoalPosition: true });
  }

  const mat = baseGrid.map(row => [...String(row)]);
  const rows = mat.length;
  const cols = mat[0]?.length || 0;
  let pPos = { x: 1, y: 1 };
  let fPos = { x: Math.max(1, cols - 2), y: Math.max(1, rows - 2) };
  const foeSpots = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (mat[y][x] === "P") pPos = { x, y };
      else if (mat[y][x] === "F") fPos = { x, y };
      else if (mat[y][x] === "x") foeSpots.push({ x, y });
    }
  }

  const isMazeMode =
    gridMode === "quest" || gridMode === "treasure" || gridMode === "chase" || gridMode === "rush";
  const floorCandidates = [];
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (mat[y][x] !== ".") continue;
      const distP = Math.abs(x - pPos.x) + Math.abs(y - pPos.y);
      const distF = Math.abs(x - fPos.x) + Math.abs(y - fPos.y);
      if (distP < 3 || distF < 2) continue;
      const onFloor = y + 1 < rows && mat[y + 1][x] === "#";
      const openAround =
        mat[y - 1]?.[x] === "." &&
        mat[y + 1]?.[x] === "." &&
        mat[y]?.[x - 1] === "." &&
        mat[y]?.[x + 1] === ".";
      const hash = ((x * 37 + y * 53 + safeStage * 97) % 101) / 101;
      floorCandidates.push({ x, y, distP, onFloor, openAround, hash });
    }
  }

  floorCandidates.sort((a, b) => a.hash - b.hash);

  // Add interior obstacle/ledge variations on stages 3..5 when open space exists
  const extraBlocks = safeStage >= 5 ? 2 : safeStage >= 3 ? 1 : 0;
  let blocksAdded = 0;
  if (extraBlocks > 0 && gridMode !== "platformer") {
    for (const c of floorCandidates) {
      if (blocksAdded >= extraBlocks) break;
      if (c.openAround && c.distP >= 4 && mat[c.y][c.x] === ".") {
        mat[c.y][c.x] = "#";
        blocksAdded++;
      }
    }
  } else if (extraBlocks > 0 && gridMode === "platformer") {
    for (const c of floorCandidates) {
      if (blocksAdded >= extraBlocks) break;
      if (!c.onFloor && c.y >= 2 && c.y <= rows - 3 && c.distP >= 4 && mat[c.y + 1][c.x] === ".") {
        mat[c.y + 1][c.x] = "#";
        blocksAdded++;
      }
    }
  }

  // Add escalating pickups ('o') & hazards ('x') scaled by stage
  const extraCoins = safeStage;
  const extraFoes = Math.min(3, Math.floor(safeStage / 2) + 1);
  let addedCoins = 0;
  let addedFoes = 0;

  const canPlaceFoe = c => {
    if (c.distP < 4) return false;
    if (isMazeMode) {
      if (c.y === pPos.y && Math.abs(c.x - pPos.x) <= 4) return false;
      if (c.x === pPos.x && Math.abs(c.y - pPos.y) <= 4) return false;
    }
    if (foeSpots.some(f => Math.abs(f.x - c.x) + Math.abs(f.y - c.y) < 2)) return false;
    return true;
  };

  for (const c of floorCandidates) {
    if (mat[c.y][c.x] !== ".") continue;
    if (gridMode === "platformer") {
      const standNow = c.y + 1 < rows && mat[c.y + 1][c.x] === "#";
      if (addedFoes < extraFoes && standNow && canPlaceFoe(c)) {
        mat[c.y][c.x] = "x";
        foeSpots.push({ x: c.x, y: c.y });
        addedFoes++;
        continue;
      }
      if (addedCoins < extraCoins) {
        mat[c.y][c.x] = "o";
        addedCoins++;
      }
    } else {
      if (addedFoes < extraFoes && canPlaceFoe(c)) {
        mat[c.y][c.x] = "x";
        foeSpots.push({ x: c.x, y: c.y });
        addedFoes++;
        continue;
      }
      if (addedCoins < extraCoins) {
        mat[c.y][c.x] = "o";
        addedCoins++;
      }
    }
    if (addedCoins >= extraCoins && addedFoes >= extraFoes) break;
  }

  return validateGrid(
    mat.map(r => r.join("")),
    { gameMode: gridMode, preserveGoalPosition: true }
  );
}

export function buildFiveLevelPack(baseLevel) {
  if (!baseLevel || !Array.isArray(baseLevel.grid)) return [];
  const gm = baseLevel.gameMode || "quest";
  const gridMode = gm === "custom" ? baseLevel.fallbackGenre || "quest" : gm;
  const basePhys = {
    speed: 1,
    drift: 1,
    gravity: 1,
    jumpForce: 1,
    fireRate: 1,
    laps: gm === "racer" ? 2 : 1,
    ...(baseLevel.physics || {})
  };
  const stages = [];
  const stage1 = validateGrid(baseLevel.grid, { gameMode: gridMode, preserveGoalPosition: true });

  for (let stage = 1; stage <= 5; stage++) {
    const evolved = stage === 1
      ? stage1
      : evolveGridForStage(stage1.grid, gridMode, stage);
    const speedMult = [1.0, 1.05, 1.1, 1.15, 1.2][stage - 1];
    const diffScale = Number(([1.0, 1.12, 1.24, 1.36, 1.48][stage - 1]).toFixed(2));
    const stageLaps = gm === "racer"
      ? (stage >= 5 ? Math.min(3, Math.max(basePhys.laps || 2, 3)) : Math.max(1, basePhys.laps || 2))
      : basePhys.laps || 1;
    stages.push({
      stage,
      totalLevels: 5,
      stageTitle: STAGE_TITLES[stage - 1],
      grid: evolved.grid,
      physics: {
        ...basePhys,
        speed: Number(Math.min(1.85, (basePhys.speed || 1) * speedMult).toFixed(2)),
        laps: stageLaps
      },
      difficultyScale: diffScale,
      verification: evolved.verification,
      stats: evolved.stats
    });
  }
  return stages;
}
