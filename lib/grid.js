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
  const ink = "#4A223B";
  const wf = Math.sin(wingPhase || 0) * (6.5 + (flapBoost || 0) * 5.5);
  const wag = Math.sin((wingPhase || 0) * 0.65) * 2.4;

  c.save();
  c.translate(x, y);
  if (tilt) c.rotate(tilt);
  c.lineJoin = "round";
  c.lineCap = "round";

  // 1. Back pastel-mint candy wing
  c.fillStyle = "#79CFC2";
  c.strokeStyle = ink;
  c.lineWidth = 1.8;
  c.beginPath();
  c.moveTo(-2, -5);
  c.quadraticCurveTo(-11, -17 - wf * 0.6, -17, -13 - wf * 0.65);
  c.quadraticCurveTo(-13, -6 - wf * 0.3, -7, -3);
  c.closePath();
  c.fill();
  c.stroke();

  // 2. Curving berry tail (extending left) + golden sugar spade tip
  c.fillStyle = "#D95B86";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(-9, 5);
  c.quadraticCurveTo(-19, 6 + wag * 0.6, -24, -1 + wag);
  c.quadraticCurveTo(-18, -3 + wag * 0.5, -10, -3);
  c.closePath();
  c.fill();
  c.stroke();

  c.fillStyle = "#F5C259";
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(-22, -1 + wag);
  c.lineTo(-27, -5 + wag);
  c.lineTo(-28.5, -0.5 + wag);
  c.lineTo(-26, 3.5 + wag);
  c.closePath();
  c.fill();
  c.stroke();

  // 3. Dorsal sugar-gold & mint candy spines
  const spines = [
    { x: -11, y: -5, col: "#F5C259" },
    { x: -5, y: -9.5, col: "#8EE0D2" },
    { x: 1.5, y: -11.5, col: "#F5C259" }
  ];
  c.lineWidth = 1.5;
  for (const sp of spines) {
    c.fillStyle = sp.col;
    c.beginPath();
    c.moveTo(sp.x - 2.6, sp.y + 3);
    c.lineTo(sp.x - 1.2, sp.y - 3.6);
    c.lineTo(sp.x + 2.8, sp.y + 2.2);
    c.closePath();
    c.fill();
    c.stroke();
  }

  // 4. Plump 2.5D strawberry-rose dragon body + cream vanilla belly
  let bodyFill = "#E66892";
  if (typeof c.createLinearGradient === "function") {
    const g = c.createLinearGradient(-12, -12, 10, 14);
    g.addColorStop(0, "#FA9BC0");
    g.addColorStop(0.55, "#E66892");
    g.addColorStop(1, "#C44872");
    bodyFill = g;
  }
  c.fillStyle = bodyFill;
  c.lineWidth = 2.1;
  c.beginPath();
  c.ellipse(-2, 2.5, 13.5, 11, 0, 0, Math.PI * 2);
  c.fill();
  c.stroke();

  c.fillStyle = "#FFF3E2";
  c.beginPath();
  c.ellipse(2, 4.8, 8.2, 6.4, -0.12, 0, Math.PI * 2);
  c.fill();

  // Subtle candy tummy stripes + tucked little feet
  c.strokeStyle = "rgba(196, 72, 114, 0.28)";
  c.lineWidth = 1.3;
  for (const ty of [2.8, 6.2]) {
    c.beginPath();
    c.moveTo(-2, ty);
    c.quadraticCurveTo(3, ty + 1.4, 7.5, ty - 0.3);
    c.stroke();
  }

  c.fillStyle = "#D95B86";
  c.strokeStyle = ink;
  c.lineWidth = 1.7;
  for (const fx of [-3.5, 4.5]) {
    c.beginPath();
    c.ellipse(fx, 12, 3.4, 2.2, 0.15, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }

  // 5. Tiny golden horns + unified right-facing head & snout (+X)
  c.fillStyle = "#F5C259";
  c.lineWidth = 1.6;
  for (const hx of [4.5, 8.5]) {
    c.beginPath();
    c.moveTo(hx - 2, -11.5);
    c.lineTo(hx - 0.5, -17.5);
    c.lineTo(hx + 2.4, -11.5);
    c.closePath();
    c.fill();
    c.stroke();
  }

  c.fillStyle = bodyFill;
  c.lineWidth = 2.1;
  c.beginPath();
  c.moveTo(1.5, -9.5);
  c.bezierCurveTo(5, -15.5, 15.5, -15, 17, -8.5);
  c.quadraticCurveTo(23.5, -7.2, 23, -2.5);
  c.quadraticCurveTo(22.5, 2.2, 15.5, 2.2);
  c.quadraticCurveTo(8, 2.8, 3.5, -1.5);
  c.closePath();
  c.fill();
  c.stroke();

  // Seamless neck-cheek blend so head & body read as one plush character
  c.fillStyle = "#E86C96";
  c.beginPath();
  c.ellipse(4.5, -2.5, 4.2, 5.2, 0.2, 0, Math.PI * 2);
  c.fill();

  // Glossy eye, white catchlight, rosy candy blush, nostril & smile (facing RIGHT)
  c.fillStyle = "#2B1324";
  c.beginPath();
  c.arc(12.2, -6.8, 3.1, 0, Math.PI * 2);
  c.fill();

  c.fillStyle = "#FFFFFF";
  c.beginPath();
  c.arc(11.3, -7.8, 1.25, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.arc(13.1, -5.9, 0.6, 0, Math.PI * 2);
  c.fill();

  c.fillStyle = "rgba(255, 122, 162, 0.65)";
  c.beginPath();
  c.ellipse(11.8, -2.1, 3.1, 1.8, 0, 0, Math.PI * 2);
  c.fill();

  c.fillStyle = "#7A2E4D";
  c.beginPath();
  c.arc(19.6, -4.8, 1.05, 0, Math.PI * 2);
  c.fill();

  c.strokeStyle = ink;
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(15.5, -1.2);
  c.quadraticCurveTo(18.2, 0.2, 20.5, -1.3);
  c.stroke();

  if ((flapBoost || 0) > 0.2) {
    c.fillStyle = "rgba(245, 194, 89, 0.78)";
    c.beginPath();
    c.arc(25.5, -4, 2.2 * (flapBoost || 0.5), 0, Math.PI * 2);
    c.fill();
  }

  // 6. Foreground flapping mint-cream candy wing
  const wy = -6 - wf;
  c.fillStyle = "#9AF0E1";
  c.strokeStyle = ink;
  c.lineWidth = 1.9;
  c.beginPath();
  c.moveTo(-1.5, -1);
  c.quadraticCurveTo(-9, wy - 7, -16.5, wy);
  c.quadraticCurveTo(-11.5, wy + 5, -7.5, wy + 4.5);
  c.quadraticCurveTo(-5, wy + 7, -1, 3.2);
  c.closePath();
  c.fill();
  c.stroke();

  c.restore();
}

function setup(sdk) {
  const s = {
    y: sdk.height * 0.45,
    vy: 0,
    x: 132,
    wingPhase: 0.4,
    flapBoost: 0,
    pipes: [],
    gems: [],
    clouds: [
      { x: 110, y: 74, r: 24, v: 18 },
      { x: 340, y: 116, r: 30, v: 14 },
      { x: 540, y: 68, r: 22, v: 20 }
    ],
    score: 0,
    streak: 0,
    target: 8,
    deaths: 0,
    invuln: 0.75,
    ended: false,
    spawnT: 0.4
  };
  for (let i = 0; i < 3; i++) {
    const gapY = 122 + ((i * 73) % 156);
    s.pipes.push({ x: 350 + i * 210, gapY, gap: 132, passed: false });
    s.gems.push({ x: 350 + i * 210, y: gapY, got: false });
  }
  sdk.state = s;
  sdk.hud({ score: 0, total: s.target, deaths: 0 });
}

function tick(dt, input, sdk) {
  const s = sdk.state;
  if (!s || s.ended) return;
  const spd = (165 + s.score * 6) * (sdk.difficultyScale || 1);
  if (s.invuln > 0) s.invuln -= dt;

  if (input.actionJustPressed || input.upJustPressed || input.pointer.justPressed) {
    s.vy = -285;
    s.flapBoost = 1.0;
    sdk.sfx("jump");
    sdk.particles(s.x - 14, s.y + 6, { color: ["#F5C259", "#FA9BC0", "#8EE0D2"], count: 8, speed: 2.2, life: 16 });
  }
  s.flapBoost = Math.max(0, (s.flapBoost || 0) - dt * 2.8);
  s.wingPhase = (s.wingPhase || 0) + dt * (s.flapBoost > 0.15 ? 18 : 8.5);
  s.vy += 680 * dt;
  s.y = sdk.clamp(s.y + s.vy * dt, 22, sdk.height - 22);
  if (s.y <= 22 || s.y >= sdk.height - 22) s.vy = 0;

  for (const c of s.clouds) {
    c.x -= c.v * dt;
    if (c.x < -50) c.x = sdk.width + 50;
  }

  s.spawnT -= dt;
  if (s.pipes.length < 4 && s.spawnT <= 0) {
    const lastX = s.pipes.length ? s.pipes[s.pipes.length - 1].x : 400;
    const gapY = 112 + Math.random() * 186;
    const nx = Math.max(sdk.width + 40, lastX + 210);
    s.pipes.push({ x: nx, gapY, gap: Math.max(114, 130 - s.score * 2), passed: false });
    s.gems.push({ x: nx, y: gapY, got: false });
    s.spawnT = 1.05;
  }

  for (const p of s.pipes) {
    p.x -= spd * dt;
    if (!p.passed && p.x + 26 < s.x) {
      p.passed = true;
      s.score++;
      sdk.sfx("boost");
      sdk.popup(s.x, s.y - 24, "+1 Gate", "#5D8768");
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
      s.streak = 0;
      s.invuln = 1.1;
      s.vy = -180;
      sdk.burst(s.x, s.y, "#C96A7A");
      sdk.popup(s.x, s.y - 20, "Ouch!", "#C96A7A");
      sdk.hurt();
      sdk.hud({ score: s.score, total: s.target, deaths: s.deaths });
    }
  }
  s.pipes = s.pipes.filter(p => p.x > -60);

  for (const g of s.gems) {
    g.x -= spd * dt;
    if (!g.got && sdk.dist(s.x, s.y, g.x, g.y) < 30) {
      g.got = true;
      s.streak++;
      sdk.sfx("coin");
      sdk.burst(g.x, g.y, "#D9A44E");
      sdk.popup(g.x, g.y - 16, s.streak > 1 ? s.streak + "x Sparkle!" : "Sparkle!", "#D9A44E");
    }
  }
  s.gems = s.gems.filter(g => g.x > -40 && !g.got);

  const pal = sdk.palette || {};
  sdk.clear(pal.bg || "#F7EFF3");
  for (const c of s.clouds) {
    sdk.circle(c.x, c.y, c.r, "#FFFFFF", { alpha: 0.42 });
    sdk.circle(c.x + c.r * 0.7, c.y + 4, c.r * 0.72, "#FFFFFF", { alpha: 0.42 });
  }
  const pillar = pal.accent || "#B87393";
  const cap = "#8F5370";
  const use3D = typeof sdk.drawBlock3D === "function";
  for (const p of s.pipes) {
    const topH = Math.max(0, p.gapY - p.gap / 2);
    const botY = p.gapY + p.gap / 2;
    if (use3D) {
      if (topH > 12) sdk.drawBlock3D(p.x - 24, 0, 48, topH - 10, pillar, 6);
      sdk.drawBlock3D(p.x - 28, Math.max(0, topH - 12), 56, 12, cap, 5);
      sdk.drawBlock3D(p.x - 24, botY + 10, 48, Math.max(0, sdk.height - botY - 10), pillar, 6);
      sdk.drawBlock3D(p.x - 28, botY, 56, 12, cap, 5);
    } else {
      sdk.rect(p.x - 24, 0, 48, topH, pillar, { r: 6 });
      sdk.rect(p.x - 22, 0, 10, topH, "#FFFFFF", { alpha: 0.16 });
      sdk.rect(p.x - 28, topH - 12, 56, 12, cap, { r: 5 });
      sdk.rect(p.x - 24, botY, 48, sdk.height - botY, pillar, { r: 6 });
      sdk.rect(p.x - 22, botY, 10, sdk.height - botY, "#FFFFFF", { alpha: 0.16 });
      sdk.rect(p.x - 28, botY, 56, 12, cap, { r: 5 });
    }
  }
  for (const g of s.gems) {
    if (typeof sdk.shadow === "function") sdk.shadow(g.x, g.y + 14, 9);
    sdk.drawSprite(sdk.sprites.coin || "💎", g.x, g.y, 22);
  }
  const tilt = sdk.clamp(s.vy / 520, -0.38, 0.45);
  if (typeof sdk.shadow === "function") sdk.shadow(s.x, s.y + 18, 14);
  if (s.deaths === 0 || s.invuln <= 0 || Math.floor(s.invuln * 12) % 2 === 0) {
    const heroSprite = (sdk.sprites && sdk.sprites.hero) || "🐉";
    if (!sdk.hasCustomHero && (heroSprite === "🐉" || heroSprite === "🐲")) {
      drawCandyDragon(sdk.ctx, s.x, s.y, tilt, s.wingPhase, s.flapBoost);
    } else if (typeof sdk.drawHero === "function") {
      sdk.drawHero(s.x, s.y, 34, tilt);
    } else {
      sdk.drawSprite(heroSprite, s.x, s.y, 34, tilt);
    }
  }
  sdk.drawBar(20, 18, 160, 10, s.score / s.target, "#5D8768");
}`;

const FRUIT_CATCHER_CODE = `function setup(sdk) {
  sdk.state = {
    x: sdk.width * 0.5,
    y: sdk.height - 46,
    items: [],
    score: 0,
    streak: 0,
    target: 14,
    deaths: 0,
    invuln: 0.85,
    spawnT: 0.35,
    ended: false
  };
  sdk.hud({ score: 0, total: 14, deaths: 0 });
}

function tick(dt, input, sdk) {
  const s = sdk.state;
  if (!s || s.ended) return;
  const scale = sdk.difficultyScale || 1;
  if (s.invuln > 0) s.invuln -= dt;

  const moveSpd = 340 * (input.action ? 1.32 : 1);
  if (input.left) s.x -= moveSpd * dt;
  if (input.right) s.x += moveSpd * dt;
  if (input.pointer.down || input.pointer.justPressed) {
    s.x += (input.pointer.x - s.x) * Math.min(1, dt * 14);
  }
  s.x = sdk.clamp(s.x, 42, sdk.width - 42);

  s.spawnT -= dt;
  if (s.spawnT <= 0) {
    const isHazard = s.items.length > 0 && Math.random() < Math.min(0.32, 0.18 * scale);
    const isStar = !isHazard && (s.streak > 0 && s.streak % 3 === 0);
    const fruits = ["🍎", "🍑", "🍐", "🍓"];
    s.items.push({
      x: 42 + Math.random() * (sdk.width - 84),
      y: -18,
      vy: (125 + s.score * 7 + Math.random() * 45) * scale,
      kind: isHazard ? "hazard" : isStar ? "star" : "fruit",
      emoji: isHazard ? (sdk.sprites.foe || "🌰") : isStar ? "🌟" : fruits[Math.floor(Math.random() * fruits.length)]
    });
    s.spawnT = Math.max(0.42, (0.86 - s.score * 0.022) / scale);
  }

  for (const it of s.items) {
    it.y += it.vy * dt;
    if (Math.abs(it.x - s.x) < 42 && Math.abs(it.y - s.y) < 30) {
      it.done = true;
      if (it.kind === "hazard") {
        if (s.invuln <= 0) {
          s.deaths++;
          s.streak = 0;
          s.invuln = 1.05;
          sdk.hurt();
          sdk.burst(it.x, it.y, "#B86B4B", 10);
          sdk.popup(s.x, s.y - 26, "Prickly!", "#B86B4B");
          sdk.hud({ score: s.score, total: s.target, deaths: s.deaths });
        }
      } else {
        const pts = it.kind === "star" ? 2 : 1;
        s.score = Math.min(s.target, s.score + pts);
        s.streak++;
        sdk.sfx(it.kind === "star" ? "boost" : "coin");
        sdk.particles(it.x, it.y, { color: ["#D9A44E", "#7DA678"], count: 9, speed: 2.4, life: 18 });
        sdk.popup(it.x, it.y - 16, it.kind === "star" ? "+2 Starfruit!" : s.streak >= 3 ? s.streak + "x Sweet!" : "+1", "#5D8768");
        sdk.hud({ score: s.score, total: s.target, deaths: s.deaths });
        if (s.score >= s.target) {
          s.ended = true;
          sdk.win(s.deaths === 0 ? 3 : s.deaths <= 2 ? 2 : 1);
          return;
        }
      }
    }
  }
  s.items = s.items.filter(it => !it.done && it.y < sdk.height + 30);

  const pal = sdk.palette || {};
  sdk.clear(pal.bg || "#EDF2EC");
  sdk.circle(96, 76, 36, "#FFFFFF", { alpha: 0.35 });
  sdk.circle(520, 92, 44, "#FFFFFF", { alpha: 0.3 });
  const groundY = sdk.height - 26;
  if (typeof sdk.drawBlock3D === "function") {
    sdk.drawBlock3D(0, groundY, sdk.width, 28, pal.accent || "#5D8768", 5);
  } else {
    sdk.rect(0, groundY, sdk.width, 28, pal.accent || "#5D8768");
  }
  for (const it of s.items) {
    if (typeof sdk.shadow === "function") sdk.shadow(it.x, Math.min(groundY, it.y + 18), 10);
    sdk.drawSprite(it.emoji, it.x, it.y, it.kind === "star" ? 30 : 24);
  }
  if (typeof sdk.shadow === "function") sdk.shadow(s.x, groundY + 2, 24);
  if (s.deaths === 0 || s.invuln <= 0 || Math.floor(s.invuln * 12) % 2 === 0) {
    if (typeof sdk.drawBlock3D === "function") {
      sdk.drawBlock3D(s.x - 32, s.y + 4, 64, 18, "#B8845A", 5);
    } else {
      sdk.rect(s.x - 32, s.y + 4, 64, 18, "#B8845A", { r: 6 });
    }
    if (typeof sdk.drawHero === "function") sdk.drawHero(s.x, s.y - 10, 30, 0);
    else sdk.drawSprite(sdk.sprites.hero || "🧺", s.x, s.y - 10, 30);
  }
  sdk.drawBar(20, 18, 160, 10, s.score / s.target, pal.accent || "#5D8768");
}`;

const MANOR_DETECTIVE_CODE = `function setup(sdk) {
  const clues = [
    { x: 118, y: 98, emoji: "🔑", found: false },
    { x: 525, y: 94, emoji: "📜", found: false },
    { x: 324, y: 152, emoji: "💎", found: false },
    { x: 142, y: 318, emoji: "🕯️", found: false },
    { x: 498, y: 312, emoji: "🗝️", found: false },
    { x: 320, y: 344, emoji: "💍", found: false }
  ];
  sdk.state = {
    x: 320,
    y: 220,
    ang: 0,
    clues,
    ghosts: [
      { x: 120, y: 210, vx: 72, vy: 48 },
      { x: 520, y: 210, vx: -64, vy: -52 }
    ],
    rugs: [
      { x: 215, y: 155, w: 210, h: 120 }
    ],
    found: 0,
    deaths: 0,
    invuln: 1.0,
    ended: false
  };
  sdk.hud({ score: 0, total: clues.length, deaths: 0 });
}

function tick(dt, input, sdk) {
  const s = sdk.state;
  if (!s || s.ended) return;
  const scale = sdk.difficultyScale || 1;
  if (s.invuln > 0) s.invuln -= dt;

  let dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  if (input.pointer.down) {
    const pdx = input.pointer.x - s.x;
    const pdy = input.pointer.y - s.y;
    if (Math.hypot(pdx, pdy) > 10) {
      dx = pdx;
      dy = pdy;
    }
  }
  const len = Math.hypot(dx, dy);
  if (len > 0.01) {
    const spd = input.action ? 235 : 178;
    s.x = sdk.clamp(s.x + (dx / len) * spd * dt, 34, sdk.width - 34);
    s.y = sdk.clamp(s.y + (dy / len) * spd * dt, 38, sdk.height - 34);
    s.ang = Math.atan2(dy, dx);
  }

  for (const g of s.ghosts) {
    g.x += g.vx * scale * dt;
    g.y += g.vy * scale * dt;
    if (g.x < 44 || g.x > sdk.width - 44) g.vx *= -1;
    if (g.y < 52 || g.y > sdk.height - 44) g.vy *= -1;
    if (s.invuln <= 0 && sdk.dist(s.x, s.y, g.x, g.y) < 28) {
      s.deaths++;
      s.invuln = 1.2;
      sdk.hurt();
      sdk.popup(s.x, s.y - 24, "Boo!", "#C9965B");
      sdk.hud({ score: s.found, total: s.clues.length, deaths: s.deaths });
    }
  }

  let nearest = null;
  let nearDist = 1e9;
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
      sdk.hud({ score: s.found, total: s.clues.length, deaths: s.deaths });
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
    sdk.rect(r.x, r.y, r.w, r.h, "#453A4E", { r: 12, alpha: sdk.backdrop ? 0.45 : 0.7 });
  }
  if (typeof sdk.drawBlock3D === "function") {
    sdk.drawBlock3D(42, 42, 68, 22, "#544761", 5);
    sdk.drawBlock3D(530, 42, 68, 22, "#544761", 5);
  }
  const beamR = input.action ? 132 : 104;
  sdk.circle(s.x, s.y, beamR, "#E7C98A", { alpha: 0.14 });
  if (nearest) {
    const a = Math.atan2(nearest.y - s.y, nearest.x - s.x);
    for (let i = 1; i <= 2; i++) {
      sdk.circle(s.x + Math.cos(a) * (28 * i), s.y + Math.sin(a) * (28 * i), 4, "#E0B973", { alpha: 0.55 - i * 0.15 });
    }
  }
  for (const c of s.clues) {
    if (c.found) continue;
    const d = sdk.dist(s.x, s.y, c.x, c.y);
    if (d < beamR + 28) {
      sdk.circle(c.x, c.y, 16, "#E0B973", { alpha: 0.22 });
      sdk.drawSprite(c.emoji, c.x, c.y, 24);
    } else {
      sdk.circle(c.x, c.y, 5, "#C9965B", { alpha: 0.32 });
    }
  }
  for (const g of s.ghosts) {
    if (typeof sdk.shadow === "function") sdk.shadow(g.x, g.y + 15, 11);
    sdk.drawSprite(sdk.sprites.foe || "👻", g.x, g.y, 26);
  }
  if (typeof sdk.shadow === "function") sdk.shadow(s.x, s.y + 16, 13);
  if (s.deaths === 0 || s.invuln <= 0 || Math.floor(s.invuln * 12) % 2 === 0) {
    if (typeof sdk.drawHero === "function") sdk.drawHero(s.x, s.y, 30, 0);
    else sdk.drawSprite(sdk.sprites.hero || "🕵️", s.x, s.y, 30);
  }
  sdk.drawBar(20, 10, 150, 8, s.found / s.clues.length, pal.accent || "#C9965B");
}`;

const SUNSTONE_RUNNER_CODE = `function setup(sdk) {
  sdk.state = {
    x: 118,
    y: 326,
    vy: 0,
    jumps: 0,
    groundY: 344,
    obstacles: [{ x: 420, w: 32, h: 34, smashed: false }],
    stones: [{ x: 300, y: 274, got: false }, { x: 520, y: 248, got: false }],
    score: 0,
    shieldCharge: 0,
    shield: false,
    target: 12,
    deaths: 0,
    invuln: 0.85,
    obsT: 1.0,
    stoneT: 0.65,
    scroll: 0,
    ended: false
  };
  sdk.hud({ score: 0, total: 12, deaths: 0 });
}

function tick(dt, input, sdk) {
  const s = sdk.state;
  if (!s || s.ended) return;
  const spd = (210 + s.score * 8) * (sdk.difficultyScale || 1);
  s.scroll = (s.scroll + spd * dt) % 64;
  if (s.invuln > 0) s.invuln -= dt;

  if ((input.actionJustPressed || input.upJustPressed || input.pointer.justPressed) && s.jumps < 2) {
    s.vy = s.jumps === 0 ? -420 : -360;
    s.jumps++;
    sdk.sfx("jump");
    sdk.particles(s.x, s.y + 14, { color: ["#D49F66", "#B86B4B"], count: 6, speed: 2.0, life: 15 });
  }
  s.vy += 1080 * dt;
  s.y += s.vy * dt;
  if (s.y >= s.groundY - 18) {
    s.y = s.groundY - 18;
    s.vy = 0;
    s.jumps = 0;
  }

  s.obsT -= dt;
  if (s.obsT <= 0) {
    const h = Math.random() < 0.45 ? 46 : 32;
    s.obstacles.push({ x: sdk.width + 40, w: 32, h, smashed: false });
    s.obsT = Math.max(0.88, 1.55 - s.score * 0.04);
  }
  s.stoneT -= dt;
  if (s.stoneT <= 0) {
    const y = s.groundY - (Math.random() < 0.5 ? 76 : 118);
    s.stones.push({ x: sdk.width + 36, y, got: false });
    s.stoneT = 0.92;
  }

  for (const o of s.obstacles) {
    o.x -= spd * dt;
    if (!o.smashed && sdk.hitRect(s.x - 14, s.y - 14, 28, 28, o.x - o.w / 2, s.groundY - o.h, o.w, o.h)) {
      if (s.shield) {
        s.shield = false;
        o.smashed = true;
        sdk.sfx("boost");
        sdk.shake(6, 0.16);
        sdk.burst(o.x, s.groundY - o.h / 2, "#D9A44E", 12);
        sdk.popup(o.x, s.groundY - o.h - 14, "Shield Smash!", "#D9A44E");
      } else if (s.invuln <= 0) {
        s.deaths++;
        s.invuln = 1.1;
        s.vy = -240;
        sdk.hurt();
        sdk.popup(s.x, s.y - 24, "Oof!", "#B86B4B");
        sdk.hud({ score: s.score, total: s.target, deaths: s.deaths });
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
      sdk.hud({ score: s.score, total: s.target, deaths: s.deaths });
      if (s.score >= s.target) {
        s.ended = true;
        sdk.win(s.deaths === 0 ? 3 : s.deaths <= 2 ? 2 : 1);
        return;
      }
    }
  }
  s.stones = s.stones.filter(st => !st.got && st.x > -40);

  const pal = sdk.palette || {};
  sdk.clear(pal.bg || "#F5ECE6");
  sdk.circle(510, 88, 38, "#E3C19D", { alpha: 0.45 });
  const use3D = typeof sdk.drawBlock3D === "function";
  if (use3D) {
    sdk.drawBlock3D(0, s.groundY, sdk.width, sdk.height - s.groundY, pal.accent || "#B86B4B", 6);
  } else {
    sdk.rect(0, s.groundY, sdk.width, sdk.height - s.groundY, pal.accent || "#B86B4B");
  }
  for (let gx = -s.scroll; gx < sdk.width; gx += 64) {
    sdk.rect(gx, s.groundY + 8, 28, 5, "#FFFFFF", { alpha: 0.18, r: 2 });
  }
  for (const o of s.obstacles) {
    if (use3D) sdk.drawBlock3D(o.x - o.w / 2, s.groundY - o.h, o.w, o.h, "#7A5244", 5);
    else sdk.rect(o.x - o.w / 2, s.groundY - o.h, o.w, o.h, "#7A5244", { r: 6 });
    sdk.drawSprite(sdk.sprites.foe || "🪨", o.x, s.groundY - o.h / 2, 22);
  }
  for (const st of s.stones) {
    if (typeof sdk.shadow === "function") sdk.shadow(st.x, s.groundY - 2, 8);
    sdk.drawSprite(sdk.sprites.coin || "☀️", st.x, st.y, 24);
  }
  if (typeof sdk.shadow === "function") sdk.shadow(s.x, s.groundY - 2, 14);
  if (s.shield) sdk.circle(s.x, s.y, 24, "#D9A44E", { alpha: 0.28, stroke: "#D9A44E", lineWidth: 2 });
  if (s.deaths === 0 || s.invuln <= 0 || Math.floor(s.invuln * 12) % 2 === 0) {
    const tilt = sdk.clamp(s.vy / 850, -0.3, 0.25);
    if (typeof sdk.drawHero === "function") sdk.drawHero(s.x, s.y, 32, tilt);
    else sdk.drawSprite(sdk.sprites.hero || "🏃", s.x, s.y, 32, tilt);
  }
  sdk.drawBar(20, 18, 160, 10, s.score / s.target, pal.accent || "#B86B4B");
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
    story: "Rev your pencil racer around the hairpin circuit! Hit glowing nitro pads for a boost, dodge slippery oil slicks, and cross the checkered line!",
    twist: "Every drift leaves dusty tire ribbons, and chaining nitro pads launches you past oil slicks!",
    theme: "terracotta",
    palette: { bg: "#F5ECE6", surface: "#FCF8F5", accent: "#B86B4B", ink: "#3A2820" },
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
      "################",
      "#............oF#",
      "#...........####",
      "#......o..x....#",
      "#.....#####....#",
      "#..o...........#",
      "#..####...x....#",
      "#P.....o..######",
      "################"
    ]
  },
  {
    id: "star-blaster",
    name: "Space Blaster",
    title: "Nebula Laser Arena",
    story: "Take cover behind asteroid blocks and blast every UFO out of the sky! Grab battery cells for rapid-fire lasers to open the warp gate!",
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
    twist: "Every candy gate hides a floating crystal gem right in the sweet spot of the gap!",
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
    sketchNotes: "Custom Arcade Sandbox — drag or use Left/Right arrows to catch 14 orchard fruits!",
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
    story: "Sweep your warm flashlight beam through the moonlit manor to uncover 6 hidden clues! Stay clear of drifting dust-ghosts while following the golden footprints.",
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
    sketchNotes: "Custom Arcade Sandbox — move with arrows or tap/drag to sweep your lantern and find 6 clues!",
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
    story: "Dash across the ancient sandstone temple! Double-jump over rolling boulders and snag 12 glowing sunstones to clear the trail.",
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
    sketchNotes: "Custom Arcade Sandbox — tap/Space/Up to double-jump over boulders and collect 12 sunstones!",
    grid: [
      "##############",
      "#...........F#",
      "#..o....o....#",
      "#.....##.....#",
      "#..o......o..#",
      "#P....x.....o#",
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
    story: "Your pencil hero wakes up inside a warm courtyard maze! Grab the golden coins and hop past the sneaky patrol bugs to reach the flag.",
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
