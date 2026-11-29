import assert from "node:assert/strict";
import http from "node:http";
import vm from "node:vm";
import { CONFIG } from "../config.js";
import {
  validateGrid,
  adaptGridFallback,
  checkPlatformerReachability,
  MODE_REMIX_DEFAULTS,
  SAMPLE_LEVELS
} from "./grid.js";
import {
  generateLevelFromSketch,
  adaptLevelWithCoach,
  transcribeIdeaAudio,
  sanitizeAndValidateArcadeCode,
  smokeTestArcadeCode,
  sanitizeBaseMimeType,
  inferFallbackMode,
  inferDifficultyFromRequest,
  isObviouslyUnsafePrompt,
  sanitizeBoundingBox,
  sanitizeHeroEmoji,
  sanitizePalette,
  sanitizeTwist,
  getDefaultPaletteForTheme,
  isKeyAuthError,
  safeErrorMessage,
  getActiveKeySlot,
  __setClientFactoryForTest,
  __resetKeySlotForTest,
  __clearTtsCacheForTest
} from "./gemini.js";
import { app, pickSampleFallback, __resetRateLimitForTest } from "../server.js";
import { ARCADE_SDK_SPEC } from "./arcade-prompt.js";

const SAMPLE_GRID = [
  "############",
  "#P..#..o..F#",
  "#.#.#.###.##",
  "#..o..x....#",
  "###.###.##.#",
  "#..o.....x.#",
  "############"
];

function makeLevelJson(overrides = {}) {
  return JSON.stringify({
    title: "Test Sketch Quest",
    story: "A brave doodle leaps across paper! Reach the star flag to win.",
    twist: "The coins are glowing fireflies that light up the shadowy corridors!",
    theme: "pastel",
    palette: { bg: "#F4F0FA", surface: "#FFFFFF", accent: "#7C5CBF", ink: "#2F2640" },
    gameMode: "quest",
    coinLabel: "Coins",
    foeLabel: "Bugs",
    heroEmoji: "🦊",
    coinEmoji: "🪙",
    foeEmoji: "👾",
    goalEmoji: "🏁",
    sketchNotes: "Saw clear walls and a drawn hero.",
    voiceSummary: "",
    physics: { speed: 1, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
    heroBox: [100, 120, 260, 280],
    goalBox: [110, 720, 270, 890],
    grid: SAMPLE_GRID,
    ...overrides
  });
}

async function withEnvAndFactory(envPatch, factory, fn) {
  const prevPrimary = process.env.GEMINI_API_KEY;
  const prevPrimary2 = process.env.GEMINI_API_KEY_2;
  const prevBackup = process.env.GEMINI_API_KEY_BACKUP;
  __resetKeySlotForTest();
  __setClientFactoryForTest(factory);
  if ("GEMINI_API_KEY" in envPatch) {
    if (envPatch.GEMINI_API_KEY === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = envPatch.GEMINI_API_KEY;
  }
  if ("GEMINI_API_KEY_2" in envPatch) {
    if (envPatch.GEMINI_API_KEY_2 === undefined) delete process.env.GEMINI_API_KEY_2;
    else process.env.GEMINI_API_KEY_2 = envPatch.GEMINI_API_KEY_2;
  } else {
    delete process.env.GEMINI_API_KEY_2;
  }
  if ("GEMINI_API_KEY_BACKUP" in envPatch) {
    if (envPatch.GEMINI_API_KEY_BACKUP === undefined) delete process.env.GEMINI_API_KEY_BACKUP;
    else process.env.GEMINI_API_KEY_BACKUP = envPatch.GEMINI_API_KEY_BACKUP;
  }
  try {
    return await fn();
  } finally {
    __setClientFactoryForTest(null);
    __resetKeySlotForTest();
    if (prevPrimary === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevPrimary;
    if (prevPrimary2 === undefined) delete process.env.GEMINI_API_KEY_2;
    else process.env.GEMINI_API_KEY_2 = prevPrimary2;
    if (prevBackup === undefined) delete process.env.GEMINI_API_KEY_BACKUP;
    else process.env.GEMINI_API_KEY_BACKUP = prevBackup;
  }
}

function testGridVerificationAndPlatformer() {
  // 1. Verification proof fields on walled-off maze
  const walled = [
    "########",
    "#P.#..F#",
    "#..#...#",
    "#..#...#",
    "########"
  ];
  const rWalled = validateGrid(walled, { gameMode: "quest" });
  assert.equal(rWalled.ok, true);
  assert.equal(rWalled.verification.solvable, true);
  assert.ok(rWalled.verification.pathLength > 0);
  assert.equal(rWalled.verification.wallsOpened, 1);
  assert.ok(Array.isArray(rWalled.verification.checks) && rWalled.verification.checks.length >= 4);

  // 2. Platformer: floating P gets grounded on a '#' tile
  const floatingP = [
    "##########",
    "#P.......#",
    "#........#",
    "#........#",
    "#.......F#",
    "##########"
  ];
  const rFloat = validateGrid(floatingP, { gameMode: "platformer" });
  assert.equal(rFloat.ok, true);
  assert.equal(rFloat.verification.solvable, true);
  let pPos = null;
  for (let y = 0; y < rFloat.grid.length; y++) {
    const x = rFloat.grid[y].indexOf("P");
    if (x !== -1) pPos = { x, y };
  }
  assert.ok(pPos, "P must exist");
  assert.equal(rFloat.grid[pPos.y + 1][pPos.x], "#", "P must stand on a '#' wall tile");

  // 3. Platformer: high unreachable F (7 tiles above floor) gets stepping-stone ledges
  const highGoal = [
    "############",
    "#.........F#",
    "#..........#",
    "#..........#",
    "#..........#",
    "#..........#",
    "#..........#",
    "#..........#",
    "#P.........#",
    "############"
  ];
  const rHigh = validateGrid(highGoal, { gameMode: "platformer" });
  assert.equal(rHigh.ok, true);
  assert.equal(rHigh.verification.solvable, true);
  const matrixHigh = rHigh.grid.map(r => [...r]);
  let hp = null;
  let hf = null;
  for (let y = 0; y < matrixHigh.length; y++) {
    for (let x = 0; x < matrixHigh[0].length; x++) {
      if (matrixHigh[y][x] === "P") hp = { x, y };
      if (matrixHigh[y][x] === "F") hf = { x, y };
    }
  }
  assert.equal(matrixHigh[hp.y + 1][hp.x], "#", "P stands on wall");
  const reachHigh = checkPlatformerReachability(matrixHigh, hp, hf);
  assert.equal(reachHigh.reachedGoal, true, "High goal must be reachable after stepping-stone repair");
  assert.ok(
    rHigh.fixes.some(f => /stepping-stone/i.test(f)),
    "Fixes should note stepping-stone ledges were added"
  );

  // 4. Adversarial platformer layouts: split vertical wall, overhang, narrow chimney, P over F + thick floor
  const adversarialPlatformers = [
    {
      name: "split-wall-low-doorway",
      grid: [
        "############",
        "#....#....F#",
        "#....#.....#",
        "#....#.....#",
        "#....#.....#",
        "#....#.....#",
        "#P.........#",
        "############"
      ]
    },
    {
      name: "overhang-ceiling-above-P",
      grid: [
        "############",
        "#.........F#",
        "#..........#",
        "#########..#",
        "#P.........#",
        "############"
      ]
    },
    {
      name: "narrow-chimney",
      grid: [
        "#####",
        "#..F#",
        "#...#",
        "#...#",
        "#...#",
        "#...#",
        "#...#",
        "#P..#",
        "#####"
      ]
    },
    {
      name: "floating-P-above-F-thick-floor",
      grid: [
        "##########",
        "#........#",
        "#...P....#",
        "#...F....#",
        "##########",
        "##########"
      ]
    }
  ];

  for (const tc of adversarialPlatformers) {
    const res = validateGrid(tc.grid, { gameMode: "platformer" });
    assert.equal(res.ok, true, `Adversarial platformer ${tc.name} must validate ok`);
    assert.equal(res.verification.solvable, true, `Adversarial platformer ${tc.name} must be solvable`);
    const mat = res.grid.map(r => [...r]);
    let tp = null;
    let tf = null;
    for (let y = 0; y < mat.length; y++) {
      for (let x = 0; x < mat[0].length; x++) {
        if (mat[y][x] === "P") tp = { x, y };
        if (mat[y][x] === "F") tf = { x, y };
      }
    }
    assert.ok(tp && tf, `${tc.name} must have P and F`);
    assert.equal(mat[tp.y + 1][tp.x], "#", `${tc.name}: P must stand on '#'`);
    assert.equal(
      checkPlatformerReachability(mat, tp, tf).reachedGoal,
      true,
      `${tc.name}: F must be jump-reachable`
    );
  }

  // 5. Request-aware adaptGridFallback (remove foes / add coins)
  const noFoes = adaptGridFallback(SAMPLE_GRID, "balanced", "quest", "remove all foes please");
  assert.equal(noFoes.grid.join("").includes("x"), false, "remove all foes must clear x tiles");
  const baseCoins = SAMPLE_GRID.join("").split("o").length - 1;
  const moreCoins = adaptGridFallback(SAMPLE_GRID, "balanced", "quest", "add more coins");
  const nextCoins = moreCoins.grid.join("").split("o").length - 1;
  assert.ok(nextCoins > baseCoins, "add more coins must increase coin count");

  // 5b. Space-separated grid collapses cleanly without turning walls into swiss cheese
  const spaced = [
    "# # # # # #",
    "# P . o F #",
    "# . # # . #",
    "# . . . . #",
    "# # # # # #"
  ];
  const rSpaced = validateGrid(spaced, { gameMode: "quest" });
  assert.equal(rSpaced.ok, true);
  assert.equal(rSpaced.grid[0], "######", "Space-separated walls must collapse cleanly");
  assert.equal(rSpaced.grid[1], "#P.oF#");

  // 5c. Tall 25x25 max-size platformer tower + coin on stepping-stone path still converges
  const tallTower = [];
  for (let y = 0; y < 25; y++) {
    if (y === 0 || y === 24) tallTower.push("#".repeat(12));
    else if (y === 1) tallTower.push("#.........F#");
    else if (y === 23) tallTower.push("#P.........#");
    else if (y === 20) tallTower.push("#..oo......#");
    else tallTower.push("#..........#");
  }
  const rTall = validateGrid(tallTower, { gameMode: "platformer" });
  assert.equal(rTall.ok, true, "25x25 platformer tower must validate ok");
  assert.equal(rTall.verification.solvable, true, "25x25 platformer tower must converge to solvable");
  const tallMat = rTall.grid.map(r => [...r]);
  let tallP = null;
  let tallF = null;
  for (let y = 0; y < tallMat.length; y++) {
    for (let x = 0; x < tallMat[0].length; x++) {
      if (tallMat[y][x] === "P") tallP = { x, y };
      if (tallMat[y][x] === "F") tallF = { x, y };
    }
  }
  assert.equal(checkPlatformerReachability(tallMat, tallP, tallF).reachedGoal, true);

  // 5d. Chase mode spawns chasers when 0 foes exist; treasure prefers already-reachable floor tiles
  const noFoesMaze = [
    "##########",
    "#P......F#",
    "#..####..#",
    "#..#..#..#",
    "#..####..#",
    "#........#",
    "##########"
  ];
  const rChase = validateGrid(noFoesMaze, { gameMode: "chase" });
  assert.equal(rChase.ok, true);
  assert.ok(rChase.stats.enemies >= 1, "Chase mode should auto-spawn at least 1 chaser");
  const rTreasurePocket = validateGrid(noFoesMaze, { gameMode: "treasure" });
  assert.equal(rTreasurePocket.ok, true);
  assert.ok(rTreasurePocket.stats.coins >= 1);
  assert.equal(
    rTreasurePocket.verification.wallsOpened,
    0,
    "Treasure auto-coins should prefer already-reachable floor tiles without carving sealed pockets"
  );

  // 6. All built-in sample levels validate with verification.solvable = true
  for (const s of SAMPLE_LEVELS) {
    const mode = s.gameMode === "custom" ? s.fallbackGenre || "quest" : s.gameMode;
    const res = validateGrid(s.grid, { gameMode: mode });
    assert.equal(res.ok, true, `Sample ${s.id} ok`);
    assert.equal(res.verification.solvable, true, `Sample ${s.id} solvable`);
    assert.ok(res.verification.pathLength > 0);
  }

  console.log("[PASS] Grid verification, adversarial platformer solver & request-aware fallback");
}

function testBoundingBoxesAndErrorRedaction() {
  assert.deepEqual(sanitizeBoundingBox([10, 20, 200, 300]), [10, 20, 200, 300]);
  assert.deepEqual(sanitizeBoundingBox([0.1, 0.2, 0.3, 0.4]), [100, 200, 300, 400]); // 0..1 float rescue
  assert.equal(sanitizeBoundingBox([]), null);
  assert.equal(sanitizeBoundingBox([500, 500, 400, 600]), null); // inverted
  assert.equal(sanitizeBoundingBox([10, 10, 15, 15]), null); // too tiny
  assert.equal(sanitizeBoundingBox([0, 0, 1000, 1000]), null); // whole page
  assert.equal(sanitizeBoundingBox([50, 50, 800, 800]), null); // whole-maze area rejected

  assert.equal(isKeyAuthError({ status: 401, message: "Unauthorized" }), true);
  assert.equal(isKeyAuthError({ status: 403, message: "PERMISSION_DENIED" }), true);
  assert.equal(isKeyAuthError(new Error("API_KEY_INVALID: key disabled")), true);
  assert.equal(isKeyAuthError({ status: 429, message: "Rate limit" }), false);
  assert.equal(isKeyAuthError({ status: 503, message: "Unavailable" }), false);
  assert.equal(
    isKeyAuthError(new Error('400 API error occurred: {"httpMeta":{"response":{},"request":{}}}')),
    true,
    "Opaque empty-body 400 from a deleted key must trigger failover"
  );
  assert.equal(isKeyAuthError({ status: 400, message: "Invalid JSON schema" }), false);

  const redacted = safeErrorMessage(new Error("Bad key AIzaSyFakeExampleSecret1234567890"));
  assert.ok(!redacted.includes("AIzaSyFakeExampleSecret"), "Key pattern must be redacted");
  assert.ok(redacted.includes("[REDACTED]"));

  // Arcade code security + syntax validation
  assert.equal(
    sanitizeAndValidateArcadeCode(
      "const setup = sdk => { sdk.state = { x: 1 }; }; const tick = (dt, input, sdk) => { sdk.clear('#fff'); };"
    ).ok,
    true,
    "Arrow setup/tick should be accepted"
  );
  assert.equal(
    sanitizeAndValidateArcadeCode(
      "function setup(sdk){ eval('alert(1)'); } function tick(dt,i,sdk){ sdk.clear('#fff'); }"
    ).ok,
    false,
    "eval() must be rejected"
  );
  assert.equal(
    sanitizeAndValidateArcadeCode(
      "function setup(sdk){ fetch('https://evil.example'); } function tick(dt,i,sdk){ sdk.clear('#fff'); }"
    ).ok,
    false,
    "fetch() must be rejected"
  );
  assert.equal(
    sanitizeAndValidateArcadeCode(
      "function setup(sdk){ window.parent.location='x'; } function tick(dt,i,sdk){ sdk.clear('#fff'); }"
    ).ok,
    false,
    "window.parent must be rejected"
  );
  assert.equal(
    sanitizeAndValidateArcadeCode(
      "function setup(sdk){ localStorage.setItem('a','b'); } function tick(dt,i,sdk){ sdk.clear('#fff'); }"
    ).ok,
    false,
    "localStorage must be rejected"
  );
  assert.equal(
    sanitizeAndValidateArcadeCode(
      "function setup(sdk){ window.open('https://example.com'); } function tick(dt,i,sdk){ sdk.clear('#fff'); }"
    ).ok,
    false,
    "window.open must be rejected"
  );

  // Palette muting, contrast guard, twist sanitization & theme coverage
  const mutedNeon = sanitizePalette(
    { bg: "#FF00FF", surface: "#00FF00", accent: "#00FFFF", ink: "#FF00FF" },
    "space"
  );
  assert.match(mutedNeon.bg, /^#[0-9A-F]{6}$/);
  assert.notEqual(mutedNeon.bg, "#FF00FF", "Harsh neon bg must be muted");
  assert.notEqual(mutedNeon.accent, "#00FFFF", "Harsh neon accent must be muted");
  assert.notEqual(mutedNeon.ink, mutedNeon.bg, "Low-contrast ink must be auto-repaired");

  const expanded3 = sanitizePalette({ bg: "#abc", surface: "#def", accent: "#68a", ink: "#111" }, "coastal");
  assert.equal(expanded3.bg.length, 7);
  assert.equal(expanded3.ink, "#111111");

  const fallbackPal = sanitizePalette(null, "jungle");
  assert.deepEqual(fallbackPal, getDefaultPaletteForTheme("jungle"));

  for (const theme of CONFIG.ALLOWED_THEMES) {
    const p = getDefaultPaletteForTheme(theme);
    assert.match(p.bg, /^#[0-9A-F]{6}$/, `${theme} bg hex`);
    assert.match(p.surface, /^#[0-9A-F]{6}$/, `${theme} surface hex`);
    assert.match(p.accent, /^#[0-9A-F]{6}$/, `${theme} accent hex`);
    assert.match(p.ink, /^#[0-9A-F]{6}$/, `${theme} ink hex`);
  }

  for (const s of SAMPLE_LEVELS) {
    assert.ok(typeof s.twist === "string" && s.twist.length > 10, `Sample ${s.id} must have a twist`);
    assert.ok(s.palette && /^#[0-9A-F]{6}$/.test(s.palette.bg), `Sample ${s.id} must have muted palette`);
  }

  assert.equal(sanitizeTwist('  "Coins glow like fireflies!"  '), "Coins glow like fireflies!");
  assert.equal(sanitizeTwist("   "), null);

  console.log("[PASS] Bounding box validation, muted palette/twist, key auth/redaction & arcade security checks");
}

async function testDeadLabKeysOpaque400Failover() {
  const calls = [];
  const opaque400 = () => new Error('400 API error occurred: {"httpMeta":{"response":{},"request":{}}}');
  const fakeFactory = ({ keySlot }) => ({
    decisions: {
      create: async () => {
        calls.push({ kind: "decision", keySlot });
        throw opaque400();
      }
    },
    interactions: {
      create: async params => {
        calls.push({ kind: "interaction", keySlot, model: params.model });
        if (keySlot === "primary") throw opaque400();
        assert.ok(CONFIG.BACKUP_MODELS.includes(params.model));
        return { id: "int_backup_400", output_text: makeLevelJson() };
      }
    }
  });
  // Both lab keys (k1 and k2) are dead and return the opaque 400: one request must still reach backup.
  await withEnvAndFactory(
    { GEMINI_API_KEY: "dead-lab-1", GEMINI_API_KEY_2: "dead-lab-2", GEMINI_API_KEY_BACKUP: "test-backup-key" },
    fakeFactory,
    async () => {
      const res = await generateLevelFromSketch({
        imageBuffer: Buffer.from("fake-png"),
        imageMimeType: "image/png",
        preferredMode: "auto"
      });
      assert.equal(getActiveKeySlot(), "backup");
      assert.ok(CONFIG.BACKUP_MODELS.includes(res.model), `expected backup model, got ${res.model}`);
      assert.ok(calls.some(c => c.keySlot === "backup" && c.kind === "interaction"));
    }
  );
  console.log("[PASS] Dead lab keys returning opaque 400 fail over to backup in one request");
}

async function testBackupKeyFailover() {
  const calls = [];
  const fakeFactory = ({ keySlot }) => ({
    decisions: {
      create: async params => {
        calls.push({ kind: "decision", keySlot, model: params.model });
        if (keySlot === "primary") {
          const err = new Error("API_KEY_INVALID: lab key disabled");
          err.status = 403;
          throw err;
        }
        throw new Error("Decision should never be called on backup key");
      }
    },
    interactions: {
      create: async params => {
        calls.push({ kind: "interaction", keySlot, model: params.model });
        if (keySlot === "primary") {
          const err = new Error("PERMISSION_DENIED");
          err.status = 403;
          throw err;
        }
        assert.ok(
          CONFIG.BACKUP_MODELS.includes(params.model),
          `Backup key must only call BACKUP_MODELS, got ${params.model}`
        );
        return { id: "int_backup_1", output_text: makeLevelJson() };
      }
    }
  });

  // 1. Primary 403 -> switches permanently to backup and uses BACKUP_MODELS only
  await withEnvAndFactory(
    { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: "test-backup-key" },
    fakeFactory,
    async () => {
      assert.equal(getActiveKeySlot(), "primary");
      const res1 = await generateLevelFromSketch({
        imageBuffer: Buffer.from("fake-png"),
        imageMimeType: "image/png",
        preferredMode: "auto"
      });
      assert.equal(getActiveKeySlot(), "backup");
      assert.equal(res1.decision.keySlot, "backup");
      assert.equal(res1.decision.model, CONFIG.BACKUP_MODELS[0]);
      assert.equal(res1.decision.modelUsed, CONFIG.BACKUP_MODELS[0]);
      assert.equal(res1.decision.escalated, false);
      assert.equal(res1.model, CONFIG.BACKUP_MODELS[0]);

      // 2. Subsequent call must go straight to backup without touching primary or decision-1
      calls.length = 0;
      const res2 = await generateLevelFromSketch({
        imageBuffer: Buffer.from("fake-png"),
        imageMimeType: "image/png",
        preferredMode: "auto"
      });
      assert.equal(res2.decision.keySlot, "backup");
      assert.equal(res2.decision.model, CONFIG.BACKUP_MODELS[0]);
      assert.equal(
        calls.every(c => c.keySlot === "backup" && c.kind === "interaction"),
        true,
        "Subsequent calls must stay on backup and skip decision-1"
      );

      // 3. Transcribe on backup skips gemini-3.5-transcribe and uses BACKUP_MODELS
      calls.length = 0;
      const tr = await transcribeIdeaAudio({
        audioBuffer: Buffer.from("fake-audio"),
        audioMimeType: "audio/webm"
      });
      assert.equal(tr.keySlot, "backup");
      assert.ok(CONFIG.BACKUP_MODELS.includes(tr.model));
      assert.equal(calls.every(c => c.keySlot === "backup" && c.model !== CONFIG.TRANSCRIBE_MODEL), true);
    }
  );

  // 4. Failover directly inside interactions.create (e.g., when preferredMode skips decision or decision succeeded)
  const directCalls = [];
  await withEnvAndFactory(
    { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: "test-backup-key" },
    ({ keySlot }) => ({
      decisions: {
        create: async () => ({
          answers: {
            is_kid_safe: { noul: 0.99 },
            best_engine: { choice: "quest", confidence: 0.9 },
            sketch_complexity: { score: 0.4 }
          }
        })
      },
      interactions: {
        create: async params => {
          directCalls.push({ keySlot, model: params.model });
          if (keySlot === "primary") {
            const err = new Error("Request unauthorized");
            err.status = 401;
            throw err;
          }
          // Simulate first backup model failing 404, second backup model succeeding
          if (params.model === CONFIG.BACKUP_MODELS[0]) {
            const err = new Error("Model not found");
            err.status = 404;
            throw err;
          }
          return { id: "int_backup_2", output_text: makeLevelJson() };
        }
      }
    }),
    async () => {
      const res = await generateLevelFromSketch({
        userPrompt: "A simple maze",
        preferredMode: "quest"
      });
      assert.equal(getActiveKeySlot(), "backup");
      assert.equal(res.decision.keySlot, "backup");
      assert.equal(res.decision.model, CONFIG.BACKUP_MODELS[1]);
      assert.ok(directCalls.some(c => c.keySlot === "primary"));
      assert.ok(directCalls.some(c => c.keySlot === "backup" && c.model === CONFIG.BACKUP_MODELS[1]));
    }
  );

  // 5. When GEMINI_API_KEY_BACKUP is NOT set, keep today's behavior (no switch)
  await withEnvAndFactory(
    { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
    () => ({
      decisions: {
        create: async () => {
          const err = new Error("API_KEY_INVALID");
          err.status = 403;
          throw err;
        }
      },
      interactions: {
        create: async () => {
          const err = new Error("API_KEY_INVALID");
          err.status = 403;
          throw err;
        }
      }
    }),
    async () => {
      await assert.rejects(
        () => generateLevelFromSketch({ userPrompt: "maze", preferredMode: "quest" }),
        /API_KEY_INVALID/
      );
      assert.equal(getActiveKeySlot(), "primary", "Must remain primary when backup key is not set");
    }
  );

  // 6. Non-auth error (503) must NOT trigger backup switch
  await withEnvAndFactory(
    { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: "test-backup-key" },
    () => ({
      decisions: {
        create: async () => ({
          answers: {
            is_kid_safe: { noul: 0.99 },
            best_engine: { choice: "quest", confidence: 0.9 },
            sketch_complexity: { score: 0.4 }
          }
        })
      },
      interactions: {
        create: async () => {
          const err = new Error("Service temporarily unavailable");
          err.status = 503;
          throw err;
        }
      }
    }),
    async () => {
      await assert.rejects(
        () => generateLevelFromSketch({ userPrompt: "maze", preferredMode: "quest" }),
        /unavailable/i
      );
      assert.equal(getActiveKeySlot(), "primary", "503 must not switch away from primary");
    }
  );

  // 7. Missing/empty primary key with backup key set auto-activates backup slot
  await withEnvAndFactory(
    { GEMINI_API_KEY: "", GEMINI_API_KEY_BACKUP: "test-backup-only" },
    ({ keySlot }) => ({
      interactions: {
        create: async params => {
          assert.equal(keySlot, "backup");
          assert.ok(CONFIG.BACKUP_MODELS.includes(params.model));
          return { id: "int_backup_only", output_text: makeLevelJson() };
        }
      }
    }),
    async () => {
      const res = await generateLevelFromSketch({ userPrompt: "maze", preferredMode: "quest" });
      assert.equal(getActiveKeySlot(), "backup");
      assert.equal(res.decision.keySlot, "backup");
      assert.ok(CONFIG.BACKUP_MODELS.includes(res.model));
    }
  );

  console.log("[PASS] Backup API key permanent failover, model restriction & no-backup compatibility");
}

async function testEscalationParallelHealingBadPhotoAndBoxes() {
  // 1. Low confidence (< 0.75) escalates to Gemini 4 Neon and sets decision.escalated = true
  let seenModel = null;
  await withEnvAndFactory(
    { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
    () => ({
      decisions: {
        create: async () => ({
          answers: {
            is_kid_safe: { noul: 0.99 },
            best_engine: { choice: "platformer", confidence: 0.62 },
            sketch_complexity: { score: 0.5 },
            photo_quality: { choice: "usable", confidence: 0.95 }
          }
        })
      },
      interactions: {
        create: async params => {
          seenModel = params.model;
          return { id: "int_neon_1", output_text: makeLevelJson({ gameMode: "platformer" }) };
        }
      }
    }),
    async () => {
      const res = await generateLevelFromSketch({
        imageBuffer: Buffer.from("fake-png"),
        imageMimeType: "image/png",
        preferredMode: "auto"
      });
      assert.equal(seenModel, CONFIG.ESCALATION_MODEL);
      assert.equal(res.decision.escalated, true);
      assert.equal(res.decision.keySlot, "primary");
      assert.equal(res.decision.model, CONFIG.ESCALATION_MODEL);
      assert.deepEqual(res.data.heroBox, [100, 120, 260, 280]);
      assert.deepEqual(res.data.goalBox, [110, 720, 270, 890]);
    }
  );

  // 2. Parallel speed: explicit preferredMode runs Decision 1 & generation concurrently and still blocks unsafe input
  let decisionStart = 0;
  let decisionDone = false;
  let genStartedWhileDecisionPending = false;
  let genStart = 0;
  await withEnvAndFactory(
    { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
    () => ({
      decisions: {
        create: async () => {
          decisionStart = Date.now();
          await new Promise(r => setTimeout(r, 120));
          decisionDone = true;
          return {
            answers: {
              is_kid_safe: { noul: 0.99 },
              best_engine: { choice: "racer", confidence: 0.92 },
              sketch_complexity: { score: 0.4 },
              photo_quality: { choice: "usable", confidence: 0.9 }
            }
          };
        }
      },
      interactions: {
        create: async () => {
          genStart = Date.now();
          genStartedWhileDecisionPending = !decisionDone;
          await new Promise(r => setTimeout(r, 120));
          return { id: "int_par_1", output_text: makeLevelJson({ gameMode: "racer" }) };
        }
      }
    }),
    async () => {
      await generateLevelFromSketch({
        imageBuffer: Buffer.from("fake-png"),
        imageMimeType: "image/png",
        preferredMode: "racer"
      });
      assert.equal(
        genStartedWhileDecisionPending,
        true,
        "Generation must start before Decision 1 finishes (true parallel execution)"
      );
      assert.ok(Math.abs(genStart - decisionStart) < 100, "Decision and generation must start together");
    }
  );

  // Kid-safety gate still blocks unsafe input in parallel mode
  await withEnvAndFactory(
    { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
    () => ({
      decisions: {
        create: async () => ({
          answers: {
            is_kid_safe: { noul: 0.05 },
            best_engine: { choice: "racer", confidence: 0.9 },
            sketch_complexity: { score: 0.2 }
          }
        })
      },
      interactions: {
        create: async () => ({ id: "int_unsafe", output_text: makeLevelJson() })
      }
    }),
    async () => {
      await assert.rejects(
        () => generateLevelFromSketch({ userPrompt: "bad content", preferredMode: "racer" }),
        /not kid-safe/i
      );
    }
  );

  // 3. Bad photo detection returns decision.unusablePhoto and friendly photoTip
  await withEnvAndFactory(
    { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
    () => ({
      decisions: {
        create: async () => ({
          answers: {
            is_kid_safe: { noul: 0.99 },
            best_engine: { choice: "quest", confidence: 0.4 },
            sketch_complexity: { score: 0.2 },
            photo_quality: { choice: "dark", confidence: 0.91 }
          }
        })
      },
      interactions: {
        create: async () => {
          throw new Error("Should skip slow vision generation on blank/dark photo without text");
        }
      }
    }),
    async () => {
      const res = await generateLevelFromSketch({
        imageBuffer: Buffer.from("black-jpg"),
        imageMimeType: "image/jpeg",
        preferredMode: "auto"
      });
      assert.equal(res.unusablePhoto, true);
      assert.equal(res.decision.unusablePhoto, true);
      assert.ok(res.decision.photoTip && /dark|light/i.test(res.decision.photoTip));
    }
  );

  // 3b. Bad photo in PARALLEL mode (explicit preferredMode) also short-circuits with unusablePhoto
  await withEnvAndFactory(
    { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
    () => ({
      decisions: {
        create: async () => ({
          answers: {
            is_kid_safe: { noul: 0.99 },
            best_engine: { choice: "racer", confidence: 0.4 },
            sketch_complexity: { score: 0.1 },
            photo_quality: { choice: "blank", confidence: 0.93 }
          }
        })
      },
      interactions: {
        create: async () => {
          await new Promise(r => setTimeout(r, 200));
          return { id: "int_slow", output_text: makeLevelJson({ gameMode: "racer" }) };
        }
      }
    }),
    async () => {
      const t0 = Date.now();
      const res = await generateLevelFromSketch({
        imageBuffer: Buffer.from("blank-png"),
        imageMimeType: "image/png",
        preferredMode: "racer"
      });
      assert.equal(res.unusablePhoto, true);
      assert.equal(res.decision.unusablePhoto, true);
      assert.ok(res.decision.photoTip && /blank/i.test(res.decision.photoTip));
      assert.ok(Date.now() - t0 < 150, "Parallel bad photo should short-circuit before slow vision call");
    }
  );

  // 4. Self-healing custom game retries once with previous_interaction_id and syntax error
  let customAttempt = 0;
  let seenPrevId = null;
  let seenErrorInPrompt = false;
  await withEnvAndFactory(
    { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
    () => ({
      decisions: {
        create: async () => ({
          answers: {
            is_kid_safe: { noul: 0.99 },
            best_engine: { choice: "custom", confidence: 0.92 },
            sketch_complexity: { score: 0.5 }
          }
        })
      },
      interactions: {
        create: async params => {
          customAttempt++;
          if (customAttempt === 1) {
            return {
              id: "int_broken_1",
              output_text: makeLevelJson({
                gameMode: "custom",
                fallbackGenre: "blaster",
                customGame: {
                  genreLabel: "Brick Breaker",
                  controlsHint: "Arrows to move",
                  code: "function setup(sdk) { const a = ; } function tick(dt, input, sdk) {}"
                }
              })
            };
          }
          seenPrevId = params.previous_interaction_id;
          seenErrorInPrompt = typeof params.input === "string" && /unexpected token/i.test(params.input);
          return {
            id: "int_fixed_2",
            output_text: makeLevelJson({
              gameMode: "custom",
              fallbackGenre: "blaster",
              customGame: {
                genreLabel: "Brick Breaker",
                controlsHint: "Arrows to move paddle",
                code: "function setup(sdk) { sdk.state = { x: 100 }; } function tick(dt, input, sdk) { sdk.clear('#fff'); }"
              }
            })
          };
        }
      }
    }),
    async () => {
      const res = await generateLevelFromSketch({
        userPrompt: "Brick breaker",
        preferredMode: "custom"
      });
      assert.equal(customAttempt, 2);
      assert.equal(seenPrevId, "int_broken_1");
      assert.equal(seenErrorInPrompt, true);
      assert.equal(res.data.gameMode, "custom");
      assert.ok(res.data.customGame?.code.includes("sdk.clear"));
      assert.equal(res.interactionId, "int_fixed_2");
    }
  );

  // 5. /api/adapt passes optional request text + previous_interaction_id
  let adaptSeenReq = "";
  let adaptSeenPrev = null;
  await withEnvAndFactory(
    { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
    () => ({
      interactions: {
        create: async params => {
          adaptSeenReq = String(params.input || "");
          adaptSeenPrev = params.previous_interaction_id;
          return {
            id: "int_adapt_2",
            output_text: JSON.stringify({
              grid: SAMPLE_GRID,
              physics: { speed: 1.35, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
              theme: "lava",
              hint: "Volcano mode activated and turbo speed boosted!",
              difficultyChange: "balanced"
            })
          };
        }
      }
    }),
    async () => {
      const res = await adaptLevelWithCoach({
        grid: SAMPLE_GRID,
        gameMode: "quest",
        previousInteractionId: "int_orig_1",
        request: "add lava and make me faster"
      });
      assert.equal(adaptSeenPrev, "int_orig_1");
      assert.ok(adaptSeenReq.includes("add lava and make me faster"));
      assert.equal(res.data.theme, "lava");
      assert.equal(res.data.physics.speed, 1.35);
    }
  );

  // 6. Voice-only audio input is forwarded natively to Decision 1 (and blocks unsafe spoken ideas)
  let decisionSawAudio = false;
  await withEnvAndFactory(
    { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
    () => ({
      decisions: {
        create: async params => {
          decisionSawAudio = Array.isArray(params.input) && params.input.some(b => b.type === "audio");
          return {
            answers: {
              is_kid_safe: { noul: 0.03 },
              best_engine: { choice: "quest", confidence: 0.8 },
              sketch_complexity: { score: 0.2 }
            }
          };
        }
      },
      interactions: {
        create: async () => ({ id: "int_never", output_text: makeLevelJson() })
      }
    }),
    async () => {
      await assert.rejects(
        () =>
          generateLevelFromSketch({
            audioBuffer: Buffer.from("fake-wav"),
            audioMimeType: "audio/wav",
            preferredMode: "auto"
          }),
        err => err?.code === "KID_SAFETY_BLOCKED"
      );
      assert.equal(decisionSawAudio, true, "Decision 1 must receive audio input block for voice-only builds");
    }
  );

  // 7. Idea routing: detective/hidden-object/puzzle/sports/music ideas route to custom (not treasure maze)
  let detectiveTargetCustom = false;
  await withEnvAndFactory(
    { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
    () => ({
      decisions: {
        create: async () => ({
          answers: {
            is_kid_safe: { noul: 0.99 },
            best_engine: { choice: "custom", confidence: 0.92 },
            sketch_complexity: { score: 0.3 }
          }
        })
      },
      interactions: {
        create: async params => {
          detectiveTargetCustom = String(params.system_instruction || "").includes('Target Game Engine: "custom"');
          return {
            id: "int_detective_1",
            output_text: makeLevelJson({
              gameMode: "custom",
              fallbackGenre: "quest",
              customGame: {
                genreLabel: "House Detective",
                controlsHint: "Click or move to inspect hidden clues",
                code: "function setup(sdk){ sdk.state={ clues: 3 }; } function tick(dt,i,sdk){ sdk.clear('#FAF9FE'); }"
              }
            })
          };
        }
      }
    }),
    async () => {
      const res = await generateLevelFromSketch({
        userPrompt: "a detective game where I find hidden clues in a house",
        preferredMode: "auto"
      });
      assert.equal(detectiveTargetCustom, true, "Detective hidden-clues idea must route to custom");
      assert.equal(res.data.gameMode, "custom");
    }
  );

  // 8. Famous game names ("mini GTA", "temple runner") route to custom, stay on Hydrogen, and include original-remix/twist/palette prompt rules
  let remixSys = "";
  let remixModel = "";
  await withEnvAndFactory(
    { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
    () => ({
      decisions: {
        create: async () => ({
          answers: {
            is_kid_safe: { noul: 0.95 },
            best_engine: { choice: "custom", confidence: 0.94 },
            sketch_complexity: { score: 0.3 }
          }
        })
      },
      interactions: {
        create: async params => {
          remixSys = String(params.system_instruction || "");
          remixModel = params.model;
          return {
            id: "int_gta_remix",
            output_text: makeLevelJson({
              title: "Turbo Pizza Scooter Chase",
              twist: "Every hot pizza box delivered boosts your scooter siren for 3 seconds!",
              theme: "lantern",
              palette: { bg: "#26232E", surface: "#332F3D", accent: "#C9965B", ink: "#F3EDE4" },
              gameMode: "custom",
              fallbackGenre: "racer",
              customGame: {
                genreLabel: "Pizza Delivery Chase",
                controlsHint: "Arrows to drive, Space to honk boost",
                code: "function setup(sdk){ sdk.state={ score: 0 }; } function tick(dt,i,sdk){ sdk.clear('#26232E'); }"
              }
            })
          };
        }
      }
    }),
    async () => {
      const res = await generateLevelFromSketch({
        userPrompt: "mini GTA in a city",
        preferredMode: "auto"
      });
      assert.equal(remixModel, CONFIG.PRIMARY_MODEL, "Custom famous-game remix must stay on Hydrogen");
      assert.equal(res.data.gameMode, "custom");
      assert.ok(remixSys.includes("pizza-delivery"), "Prompt must guide famous-game kid-friendly remixes");
      assert.ok(remixSys.includes("twist"), "Prompt must request creative twist");
      assert.ok(remixSys.includes("palette"), "Prompt must request muted palette");
      assert.ok(res.data.twist && res.data.twist.includes("pizza"), "Twist must be returned");
      assert.equal(res.data.palette.bg, "#26232E");
    }
  );

  console.log("[PASS] Escalation, parallel routing, kid-safety, bad photos, self-healing, twist/palette & adapt request");
}

async function testHttpValidateAndAdaptEndpoints() {
  __resetRateLimitForTest();
  const server = http.createServer(app);
  server.keepAliveTimeout = 60000;
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 0. Health endpoints: both /health (Cloud Run) and /healthz (local) return 200 ok
    for (const ep of ["/health", "/healthz"]) {
      const hRes = await fetch(`${baseUrl}${ep}`);
      assert.equal(hRes.status, 200, `${ep} must return 200`);
      assert.equal(await hRes.text(), "ok");
    }

    // 1. POST /api/validate on clean grid -> changed: false
    const v1 = await fetch(`${baseUrl}/api/validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ grid: SAMPLE_GRID, mode: "quest" })
    });
    assert.equal(v1.status, 200);
    const d1 = await v1.json();
    assert.equal(d1.changed, false);
    assert.equal(d1.verification.solvable, true);
    assert.equal(d1.verification.wallsOpened, 0);
    assert.ok(d1.verification.pathLength > 0);

    // 2. POST /api/validate on walled-off grid -> changed: true, wallsOpened: 1
    const v2 = await fetch(`${baseUrl}/api/validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        grid: ["########", "#P.#..F#", "#..#...#", "#..#...#", "########"],
        mode: "quest"
      })
    });
    assert.equal(v2.status, 200);
    const d2 = await v2.json();
    assert.equal(d2.changed, true);
    assert.equal(d2.verification.solvable, true);
    assert.equal(d2.verification.wallsOpened, 1);

    // 3. POST /api/validate on invalid empty grid -> 400
    const v3 = await fetch(`${baseUrl}/api/validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ grid: [], mode: "quest" })
    });
    assert.equal(v3.status, 400);

    // 4. POST /api/adapt with request text (using fake client -> checks theme, verification, decision)
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        interactions: {
          create: async () => ({
            id: "int_adapt_http",
            output_text: JSON.stringify({
              grid: SAMPLE_GRID,
              physics: { speed: 1.4, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
              theme: "lava",
              hint: "Turned the floor to lava and boosted your speed!",
              difficultyChange: "balanced"
            })
          })
        }
      }),
      async () => {
        const aRes = await fetch(`${baseUrl}/api/adapt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            grid: SAMPLE_GRID,
            gameMode: "quest",
            previousInteractionId: "int_prev",
            request: "add lava and make me faster"
          })
        });
        assert.equal(aRes.status, 200);
        const aData = await aRes.json();
        assert.equal(aData.theme, "lava");
        assert.deepEqual(aData.palette, getDefaultPaletteForTheme("lava"));
        assert.equal(aData.verification.solvable, true);
        assert.equal(aData.decision.keySlot, "primary");
        assert.equal(aData.decision.modelUsed, CONFIG.PRIMARY_MODEL);
        assert.equal(aData.physics.speed, 1.4);
      }
    );

    // 4b. POST /api/level kid-safety gate returns friendly kid-safe note + decision.kidSafe=false
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({
            answers: {
              is_kid_safe: { noul: 0.02 },
              best_engine: { choice: "quest", confidence: 0.8 },
              sketch_complexity: { score: 0.3 }
            }
          })
        },
        interactions: {
          create: async () => ({ id: "int_unused", output_text: makeLevelJson() })
        }
      }),
      async () => {
        const sRes = await fetch(`${baseUrl}/api/level`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: "inappropriate test prompt", preferredMode: "auto" })
        });
        assert.equal(sRes.status, 200);
        const sData = await sRes.json();
        assert.equal(sData.source, "sample");
        assert.equal(sData.decision?.kidSafe, false);
        assert.ok(/kid-friendly/i.test(sData.note || ""), "Kid-safety fallback note must explain safety gate");
      }
    );

    // 4c. POST /api/adapt custom mode includes ArcadeSDK spec in system_instruction even without previousInteractionId
    let seenSysInstruction = "";
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        interactions: {
          create: async params => {
            seenSysInstruction = String(params.system_instruction || "");
            return {
              id: "int_adapt_custom",
              output_text: JSON.stringify({
                grid: SAMPLE_GRID,
                physics: { speed: 1, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
                hint: "Made the candy pipes wider!",
                difficultyChange: "easier",
                updatedCustomCode:
                  "function setup(sdk){ sdk.state = { score: 0 }; } function tick(dt, input, sdk){ sdk.clear('#fff'); }"
              })
            };
          }
        }
      }),
      async () => {
        const acRes = await fetch(`${baseUrl}/api/adapt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            grid: SAMPLE_GRID,
            gameMode: "custom",
            fallbackGenre: "platformer",
            customGame: {
              genreLabel: "Flappy Arcade",
              controlsHint: "Tap to flap",
              code: "function setup(sdk){ sdk.state={}; } function tick(dt,i,sdk){ sdk.clear('#fff'); }"
            },
            request: "make the pipes wider"
          })
        });
        assert.equal(acRes.status, 200);
        const acData = await acRes.json();
        assert.ok(seenSysInstruction.includes("ArcadeSDK"), "Custom adapt must include ArcadeSDK spec");
        assert.ok(acData.customGame?.code.includes("sdk.clear"));
      }
    );

    // 4d. Malformed JSON returns clean 400 JSON error (not HTML)
    const badJson = await fetch(`${baseUrl}/api/validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad json"
    });
    assert.equal(badJson.status, 400);
    const badJsonData = await badJson.json();
    assert.ok(badJsonData.error);

    // 4e. POST /api/adapt blocks unsafe free-text request via Decision 1 safety gate (returns unchanged grid)
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({
            answers: {
              is_kid_safe: { noul: 0.01, confidence: 0.99 }
            }
          })
        },
        interactions: {
          create: async () => ({
            id: "int_unused_adapt",
            output_text: JSON.stringify({
              grid: SAMPLE_GRID,
              physics: { speed: 1, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
              hint: "Unused",
              difficultyChange: "balanced"
            })
          })
        }
      }),
      async () => {
        const unsafeAdapt = await fetch(`${baseUrl}/api/adapt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            grid: SAMPLE_GRID,
            gameMode: "quest",
            request: "unsafe violent tweak request"
          })
        });
        assert.equal(unsafeAdapt.status, 200);
        const uaData = await unsafeAdapt.json();
        assert.equal(uaData.source, "safety-gate");
        assert.equal(uaData.decision?.kidSafe, false);
        assert.deepEqual(uaData.grid, SAMPLE_GRID);
        assert.ok(/kid-friendly/i.test(uaData.hint || ""));
      }
    );

    // 4f. POST /api/adapt salvages off-by-one row-width typo while preserving exact grid shape
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({ answers: { is_kid_safe: { noul: 0.99, confidence: 0.99 } } })
        },
        interactions: {
          create: async () => ({
            id: "int_salvage",
            output_text: JSON.stringify({
              grid: [
                "############",
                "#P..#..o..F", // 1 char short
                "#.#.#.###.###", // 1 char long
                "#..o..x....#",
                "###.###.##.#",
                "#..o.....x.#",
                "############"
              ],
              physics: { speed: 1.15, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
              hint: "Boosted speed and kept your maze intact!",
              difficultyChange: "easier"
            })
          })
        }
      }),
      async () => {
        const salRes = await fetch(`${baseUrl}/api/adapt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            grid: SAMPLE_GRID,
            gameMode: "quest",
            request: "make it slightly faster"
          })
        });
        assert.equal(salRes.status, 200);
        const salData = await salRes.json();
        assert.equal(salData.source, "gemini", "Off-by-one row glitch should be salvaged, not fallback");
        assert.equal(salData.grid.length, SAMPLE_GRID.length);
        assert.equal(salData.grid[0].length, SAMPLE_GRID[0].length);
      }
    );

    // 4g. POST /api/level suppresses heroBox/goalBox when photo is unusable even if text prompt builds a level
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({
            answers: {
              is_kid_safe: { noul: 0.99 },
              best_engine: { choice: "quest", confidence: 0.9 },
              sketch_complexity: { score: 0.2 },
              photo_quality: { choice: "dark", confidence: 0.94 }
            }
          })
        },
        interactions: {
          create: async () => ({ id: "int_dark_with_text", output_text: makeLevelJson() })
        }
      }),
      async () => {
        const darkRes = await fetch(`${baseUrl}/api/level`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageDataUrl: "data:image/png;base64,iVBORw0KGgo=",
            prompt: "Space maze adventure",
            preferredMode: "auto"
          })
        });
        assert.equal(darkRes.status, 200);
        const darkData = await darkRes.json();
        assert.equal(darkData.source, "gemini");
        assert.equal(darkData.heroBox, null, "Unusable dark photo must suppress heroBox");
        assert.equal(darkData.goalBox, null, "Unusable dark photo must suppress goalBox");
        assert.ok(darkData.twist && darkData.twist.length > 5, "/api/level must return twist");
        assert.match(darkData.palette?.bg || "", /^#[0-9A-F]{6}$/, "/api/level must return muted palette");
        assert.ok(/dark|light/i.test(darkData.note || ""), "Should still show friendly photoTip note");
      }
    );

    // 5. POST /api/tts empty text -> 400; valid text -> binary audio/wav, cache hit, JSON & backup failover
    __clearTtsCacheForTest();
    const tEmpty = await fetch(`${baseUrl}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "   " })
    });
    assert.equal(tEmpty.status, 400);

    const fakeWavBytes = Buffer.from("RIFF\x24\x00\x00\x00WAVEfakeaudio");
    let ttsCalls = 0;
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        interactions: {
          create: async params => {
            ttsCalls++;
            assert.equal(params.model, CONFIG.TTS_MODEL);
            assert.equal(params.response_format?.type, "audio");
            return {
              id: "int_tts_1",
              output_audio: { data: fakeWavBytes.toString("base64"), mime_type: "audio/wav" }
            };
          }
        }
      }),
      async () => {
        const tBin = await fetch(`${baseUrl}/api/tts`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: "Welcome to your hand-drawn adventure!" })
        });
        assert.equal(tBin.status, 200);
        assert.ok((tBin.headers.get("content-type") || "").includes("audio/wav"));
        const buf = Buffer.from(await tBin.arrayBuffer());
        assert.equal(buf.toString("utf8", 0, 4), "RIFF");
        assert.equal(ttsCalls, 1);

        // Identical request hits LRU cache without calling Gemini again
        const tCached = await fetch(`${baseUrl}/api/tts`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: "Welcome to your hand-drawn adventure!" })
        });
        assert.equal(tCached.status, 200);
        assert.equal(ttsCalls, 1, "Second identical TTS call must hit LRU cache");

        const tJson = await fetch(`${baseUrl}/api/tts`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: "Welcome!", format: "json" })
        });
        assert.equal(tJson.status, 200);
        const jData = await tJson.json();
        assert.equal(jData.source, "gemini");
        assert.equal(jData.model, CONFIG.TTS_MODEL);
        assert.equal(jData.mimeType, "audio/wav");
        assert.equal(jData.audioBase64, fakeWavBytes.toString("base64"));
      }
    );

    // 6. POST /api/tts backup key failover on 403
    __clearTtsCacheForTest();
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: "test-backup-key" },
      ({ keySlot }) => ({
        interactions: {
          create: async () => {
            if (keySlot === "primary") {
              const err = new Error("API_KEY_INVALID");
              err.status = 403;
              throw err;
            }
            return {
              id: "int_tts_backup",
              output_audio: { data: fakeWavBytes.toString("base64"), mime_type: "audio/wav" }
            };
          }
        }
      }),
      async () => {
        const tFailover = await fetch(`${baseUrl}/api/tts`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: "Failover narration test!", format: "json" })
        });
        assert.equal(tFailover.status, 200);
        const jf = await tFailover.json();
        assert.equal(jf.keySlot, "backup");
        assert.equal(getActiveKeySlot(), "backup");
      }
    );

    // 7. POST /api/adapt preserves Gemini physics/theme/palette on origGrid even when Gemini emits wrong grid shape
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({ answers: { is_kid_safe: { noul: 0.99, confidence: 0.99 } } })
        },
        interactions: {
          create: async () => ({
            id: "int_adapt_palette",
            output_text: JSON.stringify({
              grid: ["#####", "#P.F#", "#####"], // wrong shape
              physics: { speed: 1.3, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
              theme: "lantern",
              palette: { bg: "#1B1633", surface: "#2B244A", accent: "#FF00FF", ink: "#F5F0FA" },
              hint: "Spooky twilight colors and faster shoes enabled!",
              difficultyChange: "balanced"
            })
          })
        }
      }),
      async () => {
        const pRes = await fetch(`${baseUrl}/api/adapt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            grid: SAMPLE_GRID,
            gameMode: "quest",
            theme: "pastel",
            request: "make it spooky twilight and faster"
          })
        });
        assert.equal(pRes.status, 200);
        assert.equal(pRes.headers.get("cache-control"), "no-store");
        const pData = await pRes.json();
        assert.equal(pData.source, "gemini", "Useful non-grid adaptation should not drop to local-coach");
        assert.deepEqual(pData.grid, SAMPLE_GRID, "Original exact grid dimensions preserved");
        assert.equal(pData.theme, "lantern");
        assert.equal(pData.physics.speed, 1.3);
        assert.notEqual(pData.palette?.accent, "#FF00FF", "Neon accent in Coach palette must be muted");
      }
    );

    // 8. Cache-Control & JSON imageDataUrl > 10MB guard + Run 6 grid/routing/sandbox checks
    const samRes = await fetch(`${baseUrl}/api/samples`);
    assert.equal(samRes.status, 200);
    assert.ok((samRes.headers.get("cache-control") || "").includes("public"));

    const flappySample = SAMPLE_LEVELS.find(s => s.id === "flappy-dragon");
    assert.ok(flappySample?.customGame?.code);
    assert.equal(sanitizeAndValidateArcadeCode(flappySample.customGame.code).ok, true);
    assert.ok(flappySample.customGame.code.includes("sdk.sfx("));
    assert.ok(flappySample.customGame.code.includes("sdk.drawHero"));
    assert.ok(flappySample.customGame.code.includes("sdk.palette"));

    assert.equal(
      sanitizeAndValidateArcadeCode("function setup(sdk){ Function('return 1')(); } function tick(dt,i,sdk){}").ok,
      false
    );
    assert.equal(
      sanitizeAndValidateArcadeCode("function setup(sdk){ import('./x.js'); } function tick(dt,i,sdk){}").ok,
      false
    );
    assert.equal(
      sanitizeAndValidateArcadeCode("function setup(sdk){ top.postMessage('x','*'); } function tick(dt,i,sdk){}").ok,
      false
    );

    // Racer boxed finish alcove gets opened
    const boxedFinishRacer = [
      "#########",
      "#P......#",
      "#.....###",
      "#.....#F#",
      "#.......#",
      "#########"
    ];
    const rBoxF = validateGrid(boxedFinishRacer, { gameMode: "racer" });
    assert.equal(rBoxF.ok, true);
    assert.ok(rBoxF.fixes.some(f => /finish line/i.test(f)), "Boxed racer finish should be widened");

    // 25x25 edge P displacing an interior 'o' tile stays intact
    const maxEdgeP = Array.from({ length: 25 }, (_, y) =>
      Array.from({ length: 25 }, (_, x) => {
        if (y === 0 && x === 1) return "P";
        if (y === 1 && x === 1) return "o";
        if (y === 23 && x === 23) return "F";
        return ".";
      }).join("")
    );
    const rMaxEdge = validateGrid(maxEdgeP, { gameMode: "quest" });
    assert.equal(rMaxEdge.ok, true);
    assert.equal(rMaxEdge.grid[1][1], "P", "Edge P on 25x25 grid must displace non-critical interior tile");

    // Maze prompt with 'jumping' must NOT bypass Decision 1 via keywordMode
    let mazeDecisionCalled = false;
    let mazeTarget = "";
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => {
            mazeDecisionCalled = true;
            return {
              answers: {
                is_kid_safe: { noul: 0.99 },
                best_engine: { choice: "quest", confidence: 0.94 },
                sketch_complexity: { score: 0.2 }
              }
            };
          }
        },
        interactions: {
          create: async params => {
            mazeTarget = String(params.system_instruction || "");
            return { id: "int_jump_maze", output_text: makeLevelJson({ gameMode: "quest" }) };
          }
        }
      }),
      async () => {
        await generateLevelFromSketch({
          userPrompt: "a jumping frog in a maze",
          preferredMode: "auto"
        });
        assert.equal(mazeDecisionCalled, true);
        assert.ok(
          mazeTarget.includes('Target Game Engine: "quest"'),
          "Explicit maze prompt with 'jumping' must respect Decision 1 quest routing"
        );
      }
    );

    // Cricket batting prompt routes straight to custom
    let cricketTarget = "";
    let cricketSys = "";
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({
            answers: {
              is_kid_safe: { noul: 0.99 },
              best_engine: { choice: "custom", confidence: 0.97 },
              sketch_complexity: { score: 0.2 }
            }
          })
        },
        interactions: {
          create: async params => {
            cricketTarget = String(params.system_instruction || "");
            cricketSys = cricketTarget;
            return {
              id: "int_cricket",
              output_text: makeLevelJson({
                gameMode: "custom",
                fallbackGenre: "blaster",
                customGame: {
                  genreLabel: "Cricket Batting",
                  controlsHint: "Tap or Space to swing the bat!",
                  code: "function setup(sdk){ sdk.state={ runs: 0 }; } function tick(dt,i,sdk){ sdk.clear('#EDF2EC'); }"
                }
              })
            };
          }
        }
      }),
      async () => {
        const cRes = await generateLevelFromSketch({
          userPrompt: "cricket batting game where I hit sixes",
          preferredMode: "auto"
        });
        assert.ok(cricketTarget.includes('Target Game Engine: "custom"'));
        assert.ok(
          cricketSys.includes("do NOT call sdk.sketchEntities() for walls"),
          "Text-only custom prompt must explicitly forbid sdk.sketchEntities() maze walls"
        );
        assert.equal(cRes.data.gameMode, "custom");
      }
    );

    // 9. Run 7 checks: MIME stripping, codec-suffixed audioDataUrl, export stripping, alert/constructor blocking,
    //    2025-26 genre routing (bubble shooter -> custom, NOT blaster), sprite word rejection & genre-aware fallback
    assert.equal(sanitizeBaseMimeType("audio/webm;codecs=opus", "audio/webm"), "audio/webm");
    assert.equal(sanitizeBaseMimeType("IMAGE/PNG; charset=utf-8", "image/jpeg"), "image/png");
    assert.equal(sanitizeBaseMimeType("invalid", "audio/webm"), "audio/webm");

    assert.equal(inferFallbackMode("bubble shooter rainbow pop"), "custom", "bubble shooter must route to custom, not blaster");
    assert.equal(inferFallbackMode("cozy garden harvest game"), "custom");
    assert.equal(inferFallbackMode("snakes and ladders board game"), "custom");
    assert.equal(inferFallbackMode("archery target practice"), "custom");
    assert.equal(inferFallbackMode("F1 drift racing circuit"), "racer");

    const exportCode = sanitizeAndValidateArcadeCode(
      "export function setup(sdk){ sdk.state={ n: 1 }; }\nexport default function tick(dt,i,sdk){ sdk.clear('#fff'); }"
    );
    assert.equal(exportCode.ok, true, "Benign ESM export keywords should be stripped cleanly");
    assert.equal(/\bexport\b/.test(exportCode.code), false);

    assert.equal(
      sanitizeAndValidateArcadeCode("function setup(sdk){ alert('hi'); } function tick(dt,i,sdk){ sdk.clear('#fff'); }").ok,
      false,
      "Blocking alert() must be rejected"
    );
    assert.equal(
      sanitizeAndValidateArcadeCode("function setup(sdk){ ({}).constructor.constructor('return 1')(); } function tick(dt,i,sdk){ sdk.clear('#fff'); }").ok,
      false,
      "constructor() escape must be rejected"
    );

    assert.ok(flappySample.customGame.code.includes("sdk.drawBlock3D"), "Flappy sample should support 2.5D drawBlock3D");
    assert.ok(flappySample.customGame.code.includes("sdk.shadow"), "Flappy sample should support 2.5D shadow");

    // Codec-suffixed audioDataUrl on POST /api/voice parses cleanly and passes base mime_type to Gemini
    let seenVoiceMime = "";
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        interactions: {
          create: async params => {
            seenVoiceMime = params.input?.[0]?.mime_type || "";
            return { id: "int_voice_codec", output_text: "Make a cozy garden game" };
          }
        }
      }),
      async () => {
        const vRes = await fetch(`${baseUrl}/api/voice`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            audioDataUrl: "data:audio/webm;codecs=opus;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwH/////////"
          })
        });
        assert.equal(vRes.status, 200);
        const vData = await vRes.json();
        assert.equal(vData.source, "gemini");
        assert.equal(vData.text, "Make a cozy garden game");
        assert.equal(seenVoiceMime, "audio/webm", "Codec suffix must be stripped before calling Gemini");
      }
    );

    // Plain ASCII word heroEmoji gets replaced with safe emoji fallback, and genre-aware fallback picks racer on Gemini failure
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({
            answers: {
              is_kid_safe: { noul: 0.99 },
              best_engine: { choice: "quest", confidence: 0.95 },
              sketch_complexity: { score: 0.2 }
            }
          })
        },
        interactions: {
          create: async () => ({
            id: "int_ascii_emoji",
            output_text: makeLevelJson({ heroEmoji: "fox", coinEmoji: "🪙", foeEmoji: "monster", goalEmoji: "🏁" })
          })
        }
      }),
      async () => {
        const eRes = await fetch(`${baseUrl}/api/level`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: "a fun fox maze", preferredMode: "quest" })
        });
        assert.equal(eRes.status, 200);
        const eData = await eRes.json();
        assert.equal(eData.sprites.hero, "🦊", "Plain ASCII word heroEmoji must fall back to default emoji");
        assert.equal(eData.sprites.foe, "👾", "Plain ASCII word foeEmoji must fall back to default emoji");
        assert.equal(eData.sprites.coin, "🪙");
      }
    );

    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({
            answers: {
              is_kid_safe: { noul: 0.99 },
              best_engine: { choice: "racer", confidence: 0.95 },
              sketch_complexity: { score: 0.2 }
            }
          })
        },
        interactions: {
          create: async () => {
            throw new Error("Simulated transient outage");
          }
        }
      }),
      async () => {
        const fbRes = await fetch(`${baseUrl}/api/level`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: "F1 drift racing speedway", preferredMode: "auto" })
        });
        assert.equal(fbRes.status, 200);
        const fbData = await fbRes.json();
        assert.equal(fbData.source, "sample");
        assert.equal(fbData.gameMode, "racer", "Auto-mode fallback should match the player's requested genre");
      }
    );

    // Space-separated grid from Gemini in POST /api/adapt is salvaged cleanly
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({ answers: { is_kid_safe: { noul: 0.99, confidence: 0.99 } } })
        },
        interactions: {
          create: async () => ({
            id: "int_adapt_spaced",
            output_text: JSON.stringify({
              grid: SAMPLE_GRID.map(r => [...r].join(" ")),
              physics: { speed: 1.1, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
              hint: "Spaced grid salvaged cleanly!",
              difficultyChange: "easier"
            })
          })
        }
      }),
      async () => {
        const spRes = await fetch(`${baseUrl}/api/adapt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            grid: SAMPLE_GRID,
            gameMode: "quest",
            request: "make it a bit easier"
          })
        });
        assert.equal(spRes.status, 200);
        const spData = await spRes.json();
        assert.equal(spData.source, "gemini");
        assert.deepEqual(spData.grid, SAMPLE_GRID);
      }
    );

    // Unicode star/flag glyphs normalize cleanly in validateGrid
    const glyphGrid = validateGrid([
      "#######",
      "#P.⭐🏁#",
      "#..#..#",
      "#..★..#",
      "#######"
    ]);
    assert.equal(glyphGrid.ok, true);
    assert.equal(glyphGrid.stats.coins, 2);

    // 10. Run 8 checks: 3 new variety custom samples (fruit-catcher, manor-detective, sunstone-runner),
    //     vm smoke execution of all 4 custom samples, racer/rush remix coin placement, modeDefaults on /api/validate,
    //     custom fallback genre matching, and text-only prompt hygiene.
    for (const id of ["flappy-dragon", "fruit-catcher", "manor-detective", "sunstone-runner"]) {
      const sample = SAMPLE_LEVELS.find(s => s.id === id);
      assert.ok(sample && sample.customGame?.code, `Custom sample ${id} must exist with code`);
      const checked = sanitizeAndValidateArcadeCode(sample.customGame.code);
      assert.equal(checked.ok, true, `Custom sample ${id} code must pass validation: ${checked.reason}`);
      assert.ok(checked.code.includes("sdk.palette"), `${id} must use sdk.palette`);
      assert.ok(checked.code.includes("sdk.drawHero"), `${id} must use sdk.drawHero`);
      assert.ok(checked.code.includes("sdk.sfx("), `${id} must use sdk.sfx`);
      assert.ok(checked.code.includes("sdk.drawBlock3D"), `${id} must support 2.5D drawBlock3D`);
      assert.ok(checked.code.includes("sdk.shadow"), `${id} must support 2.5D shadow`);

      // Execute setup + 25 ticks inside an isolated mock ArcadeSDK sandbox
      const noop = () => {};
      const mockSdk = {
        width: 640,
        height: 420,
        ctx: {},
        sprites: sample.sprites,
        theme: sample.theme,
        palette: sample.palette,
        difficultyScale: 1,
        state: null,
        clear: noop,
        rect: noop,
        circle: noop,
        text: noop,
        drawBlock3D: noop,
        shadow: noop,
        drawHero: noop,
        drawSprite: noop,
        drawBar: noop,
        particles: noop,
        burst: noop,
        shake: noop,
        flash: noop,
        popup: noop,
        sfx: noop,
        hud: noop,
        hurt: noop,
        win: noop,
        lose: noop,
        clamp: (v, min, max) => Math.max(min, Math.min(max, v)),
        dist: (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1),
        overlap: (ax, ay, ar, bx, by, br) => Math.hypot(bx - ax, by - ay) < ar + br,
        hitRect: (ax, ay, aw, ah, bx, by, bw, bh) => ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by
      };
      const ctx = vm.createContext({ Math });
      vm.runInContext(checked.code, ctx);
      ctx.setup(mockSdk);
      const mockInput = {
        left: false,
        right: true,
        up: false,
        down: false,
        action: false,
        upJustPressed: true,
        actionJustPressed: true,
        pointer: { x: 320, y: 210, down: false, justPressed: false }
      };
      for (let f = 0; f < 25; f++) {
        ctx.tick(0.016, f === 0 ? mockInput : { ...mockInput, upJustPressed: false, actionJustPressed: false }, mockSdk);
      }
    }

    // Remixing a coinless maze across all 7 built-in modes validates cleanly & adds racer/rush pickups + modeDefaults
    const coinlessMaze = [
      "##########",
      "#P.......#",
      "#..####..#",
      "#........#",
      "#......F.#",
      "##########"
    ];
    for (const mode of CONFIG.BUILT_IN_ENGINES) {
      const vr = await fetch(`${baseUrl}/api/validate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grid: coinlessMaze, mode })
      });
      assert.equal(vr.status, 200);
      const vd = await vr.json();
      assert.equal(vd.verification.solvable, true, `Remix to ${mode} must be solvable`);
      assert.ok(vd.modeDefaults?.sprites?.hero, `Remix to ${mode} must include modeDefaults`);
      if (mode === "racer" || mode === "rush") {
        assert.ok(vd.stats.coins >= 2, `Remix to ${mode} should auto-place pickups on coinless grid`);
      }
    }
    assert.equal(MODE_REMIX_DEFAULTS.racer.physics.laps, 2);

    // Custom genre-aware fallback picks detective/fruit/runner sample on transient Gemini error
    for (const [prompt, expectedTitlePart] of [
      ["detective mystery hidden clues in a house", "Lantern Manor"],
      ["catch falling fruits in a basket", "Starfruit"],
      ["temple runner endless dash", "Sunstone"]
    ]) {
      await withEnvAndFactory(
        { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
        () => ({
          decisions: {
            create: async () => ({
              answers: {
                is_kid_safe: { noul: 0.99 },
                best_engine: { choice: "custom", confidence: 0.95 },
                sketch_complexity: { score: 0.2 }
              }
            })
          },
          interactions: {
            create: async () => {
              throw new Error("Simulated custom outage");
            }
          }
        }),
        async () => {
          const cfRes = await fetch(`${baseUrl}/api/level`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ prompt, preferredMode: "auto" })
          });
          assert.equal(cfRes.status, 200);
          const cfData = await cfRes.json();
          assert.equal(cfData.source, "sample");
          assert.equal(cfData.gameMode, "custom");
          assert.ok(
            cfData.title.includes(expectedTitlePart),
            `Expected fallback "${expectedTitlePart}" for "${prompt}", got "${cfData.title}"`
          );
        }
      );
    }

    // Text-only prompt hygiene & expanded non-maze keywords
    let seenTextOnlyPrompt = "";
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({
            answers: {
              is_kid_safe: { noul: 0.99 },
              best_engine: { choice: "custom", confidence: 0.96 },
              sketch_complexity: { score: 0.2 }
            }
          })
        },
        interactions: {
          create: async params => {
            seenTextOnlyPrompt = String(params.input?.[0]?.text || "");
            return {
              id: "int_text_only",
              output_text: makeLevelJson({
                gameMode: "custom",
                fallbackGenre: "quest",
                customGame: {
                  genreLabel: "Ping Pong",
                  controlsHint: "Arrows or drag paddle",
                  code: "function setup(sdk){ sdk.state={ y: 100 }; } function tick(dt,i,sdk){ sdk.clear('#fff'); }"
                }
              })
            };
          }
        }
      }),
      async () => {
        await generateLevelFromSketch({ userPrompt: "ping pong arcade match", preferredMode: "auto" });
        assert.equal(seenTextOnlyPrompt.includes("hand-drawn sketch"), false, "Text-only prompt must not claim a sketch was uploaded");
        assert.ok(seenTextOnlyPrompt.includes("brand-new, playable"));
      }
    );
    assert.equal(inferFallbackMode("hide and seek backyard game"), "custom");
    assert.equal(inferFallbackMode("connect 4 board game"), "custom");
    assert.equal(inferFallbackMode("skateboard trick park"), "custom");

    // 11. Run 9 checks: 3-frame isolated VM runtime smoke test, runtime self-healing on /api/level & /api/adapt,
    //     outer-brace JSON recovery, empty-grid custom game preservation, 2025-26 youth genre routing,
    //     platformer tall-wall hurdle solver, and manor-detective backdrop translucency.
    const badMethod = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={ x: 100 }; } function tick(dt, input, sdk){ sdk.clear('#fff'); sdk.drawRect(10,10,50,20,'#333'); }"
    );
    assert.equal(badMethod.ok, false, "Hallucinated sdk.drawRect must fail runtime smoke test");
    assert.match(badMethod.reason, /drawRect|not a function/i);

    const refErr = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={ x: 100 }; } function tick(dt, input, sdk){ sdk.clear('#fff'); sdk.rect(missingVar, 10, 20, 20, '#333'); }"
    );
    assert.equal(refErr.ok, false, "ReferenceError in tick() must fail runtime smoke test");
    assert.match(refErr.reason, /missingVar/i);

    const infLoop = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={}; } function tick(dt, input, sdk){ while(true){} }"
    );
    assert.equal(infLoop.ok, false, "Infinite loop must be caught by VM timeout");
    assert.match(infLoop.reason, /timed out/i);

    const frame0Lose = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={}; } function tick(dt, input, sdk){ sdk.clear('#fff'); sdk.lose('instant'); }"
    );
    assert.equal(frame0Lose.ok, false, "Frame-0 sdk.lose() must fail smoke test");
    assert.match(frame0Lose.reason, /frame 0/i);

    const frame0Hurt = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={}; } function tick(dt, input, sdk){ sdk.clear('#fff'); sdk.hurt(); }"
    );
    assert.equal(frame0Hurt.ok, false, "Frame-0 sdk.hurt() must fail smoke test");
    assert.match(frame0Hurt.reason, /frame 0/i);

    assert.equal(
      sanitizeAndValidateArcadeCode("function setup(sdk){ require('fs'); } function tick(dt,i,sdk){ sdk.clear('#fff'); }").ok,
      false
    );
    assert.equal(
      sanitizeAndValidateArcadeCode("function setup(sdk){ const a = {}; a.__proto__.x = 1; } function tick(dt,i,sdk){ sdk.clear('#fff'); }").ok,
      false
    );
    assert.equal(
      sanitizeAndValidateArcadeCode("function setup(sdk){ const x = process.env; } function tick(dt,i,sdk){ sdk.clear('#fff'); }").ok,
      false
    );

    // Valid custom code using raw Canvas2D ctx + sketchEntities + 2.5D helpers passes smoke test
    const richValid = sanitizeAndValidateArcadeCode(
      `function setup(sdk){
        const ent = sdk.sketchEntities();
        sdk.state = { x: ent.player.x, y: ent.player.y, walls: ent.walls, t: 0 };
        sdk.hud({ score: 0, total: 5, deaths: 0 });
      }
      function tick(dt, input, sdk){
        const s = sdk.state; s.t += dt;
        sdk.clear(sdk.palette.bg);
        const g = sdk.ctx.createLinearGradient(0, 0, 100, 100);
        g.addColorStop(0, '#fff'); g.addColorStop(1, '#eee');
        sdk.ctx.fillStyle = g;
        sdk.ctx.beginPath(); sdk.ctx.roundRect(10, 10, 40, 20, 4); sdk.ctx.fill();
        const w = sdk.ctx.measureText('Hi').width;
        if (w > 0) sdk.drawBlock3D(20, 30, 60, 20, sdk.palette.accent, 6);
        sdk.shadow(s.x, s.y + 14, 12);
        sdk.drawHero(s.x, s.y, 28, 0);
      }`
    );
    assert.equal(richValid.ok, true, `Valid raw-ctx custom game must pass smoke test: ${richValid.reason}`);
    assert.equal(richValid.smokeTested, true);
    assert.equal(smokeTestArcadeCode(richValid.code).ok, true);

    // Runtime TypeError in POST /api/level triggers previous_interaction_id self-healing + verification checks
    let runtimeHealAttempt = 0;
    let runtimeHealErrorSeen = false;
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({
            answers: {
              is_kid_safe: { noul: 0.99 },
              best_engine: { choice: "custom", confidence: 0.97 },
              sketch_complexity: { score: 0.2 }
            }
          })
        },
        interactions: {
          create: async params => {
            runtimeHealAttempt++;
            if (runtimeHealAttempt === 1) {
              // Also test outer-brace JSON preamble/postamble recovery on attempt 1
              return {
                id: "int_rt_broken_1",
                output_text:
                  "Here is your custom game!\n" +
                  makeLevelJson({
                    gameMode: "custom",
                    fallbackGenre: "blaster",
                    grid: [], // empty grid should also be salvaged when customGame is valid!
                    customGame: {
                      genreLabel: "Block Blast",
                      controlsHint: "Click or arrows to place blocks",
                      code: "function setup(sdk){ sdk.state={ n: 0 }; } function tick(dt, input, sdk){ sdk.clear('#fff'); sdk.drawRect(0, 0, 50, 20, '#333'); }"
                    }
                  }) +
                  "\nEnjoy!"
              };
            }
            runtimeHealErrorSeen =
              params.previous_interaction_id === "int_rt_broken_1" &&
              /drawRect|not a function/i.test(String(params.input || ""));
            return {
              id: "int_rt_fixed_2",
              output_text: makeLevelJson({
                gameMode: "custom",
                fallbackGenre: "blaster",
                grid: [], // intentionally empty to verify custom-game grid preservation
                customGame: {
                  genreLabel: "Block Blast",
                  controlsHint: "Click or arrows to place blocks",
                  code: "function setup(sdk){ sdk.state={ n: 0 }; } function tick(dt, input, sdk){ sdk.clear(sdk.palette.bg); sdk.drawBlock3D(10, 10, 50, 20, sdk.palette.accent, 5); }"
                }
              })
            };
          }
        }
      }),
      async () => {
        const rtRes = await fetch(`${baseUrl}/api/level`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: "block blast puzzle game", preferredMode: "auto" })
        });
        assert.equal(rtRes.status, 200);
        const rtData = await rtRes.json();
        assert.equal(runtimeHealAttempt, 2, "Runtime error must trigger self-healing retry");
        assert.equal(runtimeHealErrorSeen, true, "Retry must receive previous_interaction_id and exact runtime error");
        assert.equal(rtData.source, "gemini");
        assert.equal(rtData.gameMode, "custom", "Empty fallback grid must not discard valid customGame");
        assert.equal(rtData.decision?.selfHealed, true);
        assert.ok(
          rtData.verification?.checks?.some(c => /20-frame sandbox test/i.test(c)),
          "Verification checks must record 20-frame sandbox smoke test"
        );
        assert.ok(
          rtData.verification?.checks?.some(c => /Self-healed/i.test(c)),
          "Verification checks must record self-healing"
        );
      }
    );

    // Runtime ReferenceError in POST /api/adapt triggers self-healing retry & reports verification check
    let adaptHealAttempt = 0;
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({ answers: { is_kid_safe: { noul: 0.99, confidence: 0.99 } } })
        },
        interactions: {
          create: async params => {
            adaptHealAttempt++;
            if (adaptHealAttempt === 1) {
              return {
                id: "int_adapt_rt_1",
                output_text: JSON.stringify({
                  grid: SAMPLE_GRID,
                  physics: { speed: 1, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
                  hint: "Faster apples!",
                  difficultyChange: "harder",
                  updatedCustomCode:
                    "function setup(sdk){ sdk.state={}; } function tick(dt,i,sdk){ sdk.clear('#fff'); undefinedAppleSpeed(); }"
                })
              };
            }
            assert.equal(params.previous_interaction_id, "int_adapt_rt_1");
            assert.match(String(params.input || ""), /undefinedAppleSpeed/i);
            return {
              id: "int_adapt_rt_2",
              output_text: JSON.stringify({
                grid: SAMPLE_GRID,
                physics: { speed: 1.2, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
                hint: "Faster apples ready!",
                difficultyChange: "harder",
                updatedCustomCode:
                  "function setup(sdk){ sdk.state={ spd: 200 }; } function tick(dt,i,sdk){ sdk.clear(sdk.palette.bg); sdk.drawHero(100, 100, 28, 0); }"
              })
            };
          }
        }
      }),
      async () => {
        const arRes = await fetch(`${baseUrl}/api/adapt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            grid: SAMPLE_GRID,
            gameMode: "custom",
            fallbackGenre: "quest",
            theme: "moss",
            customGame: {
              genreLabel: "Fruit Catcher",
              controlsHint: "Arrows to move",
              code: "function setup(sdk){ sdk.state={}; } function tick(dt,i,sdk){ sdk.clear('#fff'); }"
            },
            request: "make the apples fall faster"
          })
        });
        assert.equal(arRes.status, 200);
        const arData = await arRes.json();
        assert.equal(adaptHealAttempt, 2);
        assert.equal(arData.decision?.selfHealed, true);
        assert.ok(arData.verification?.checks?.some(c => /20-frame sandbox test/i.test(c)));
        assert.ok(arData.customGame?.code.includes("spd: 200"));
      }
    );

    // 12. Run 10 checks: 4-frame VM smoke test (frame-0 win, NaN coordinates, blank-canvas no-draw),
    //     keyword disambiguation (bounce/catch inside platformer/racer), India/global kid genres,
    //     Space Blaster sealed-UFO unsealing, Chase sealed-chaser unsealing, and Coach sprite emoji swaps.
    const frame0Win = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={}; } function tick(dt, input, sdk){ sdk.clear('#fff'); sdk.win(3); }"
    );
    assert.equal(frame0Win.ok, false, "Frame-0 sdk.win() must fail 4-frame smoke test");
    assert.match(frame0Win.reason, /frame 0/i);

    const nanCoord = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={ x: 100, y: 100 }; } function tick(dt, input, sdk){ sdk.clear('#fff'); const d = 0 / 0; sdk.drawHero(d, 100, 28, 0); }"
    );
    assert.equal(nanCoord.ok, false, "NaN coordinate passed to sdk.drawHero must fail smoke test");
    assert.match(nanCoord.reason, /Non-finite coordinate/i);

    const blankCanvas = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={ n: 0 }; } function tick(dt, input, sdk){ sdk.state.n += dt; }"
    );
    assert.equal(blankCanvas.ok, false, "Zero-draw blank-canvas tick() must fail smoke test");
    assert.match(blankCanvas.reason, /No drawing calls/i);

    // Keyword disambiguation: bounce/catch inside platformer & racer must NOT hijack into custom
    assert.equal(inferFallbackMode("platformer where you jump and bounce on slimes"), "platformer");
    assert.equal(inferFallbackMode("race car track where you catch boost pads"), "racer");
    assert.equal(inferFallbackMode("catch falling stars in a basket"), "custom");
    assert.equal(inferFallbackMode("bouncing ball paddle game"), "custom");
    assert.equal(inferFallbackMode("floor is lava jump tower"), "platformer");
    assert.equal(inferFallbackMode("auto rickshaw speedway"), "racer");
    assert.equal(inferFallbackMode("kite flying patang festival"), "custom");
    assert.equal(inferFallbackMode("pani puri shop cooking"), "custom");
    assert.equal(inferFallbackMode("claw machine plushie grabber"), "custom");

    // Space Blaster: sealed UFO behind walls gets unsealed so F can unlock (zero soft-lock)
    const sealedBlaster = [
      "##########",
      "#P......F#",
      "#..####..#",
      "#..#x.#..#",
      "#..####..#",
      "#........#",
      "##########"
    ];
    const rBlasterSealed = validateGrid(sealedBlaster, { gameMode: "blaster" });
    assert.equal(rBlasterSealed.ok, true, "Sealed blaster level must validate ok");
    assert.ok(rBlasterSealed.verification.wallsOpened >= 1, "Sealed blaster UFO must have a wall opened");
    assert.ok(
      rBlasterSealed.verification.checks.some(c => /blaster target.*reachable/i.test(c)),
      "Blaster verification must record target reachability"
    );

    // Monster Tag (chase): sealed chaser pocket gets opened so chaser can participate
    const sealedChase = [
      "##########",
      "#P......F#",
      "#..####..#",
      "#..#x.#..#",
      "#..####..#",
      "#........#",
      "##########"
    ];
    const rChaseSealed = validateGrid(sealedChase, { gameMode: "chase" });
    assert.equal(rChaseSealed.ok, true);
    assert.ok(rChaseSealed.verification.wallsOpened >= 1, "Sealed chase foe should be freed");

    // Adversarial 2-story solid divider platformer converges cleanly
    const twoStoryPlatformer = [
      "##########",
      "#.......F#",
      "##########",
      "#........#",
      "##########",
      "#P.......#",
      "##########"
    ];
    const rTwoStory = validateGrid(twoStoryPlatformer, { gameMode: "platformer" });
    assert.equal(rTwoStory.ok, true);
    assert.equal(rTwoStory.verification.solvable, true);

    // Coach optional sprite emoji swap in POST /api/adapt (additive, sanitized against ASCII words)
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({ answers: { is_kid_safe: { noul: 0.99, confidence: 0.99 } } })
        },
        interactions: {
          create: async () => ({
            id: "int_adapt_sprites",
            output_text: JSON.stringify({
              grid: SAMPLE_GRID,
              physics: { speed: 1, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
              heroEmoji: "🦖",
              coinEmoji: "🍕",
              foeEmoji: "badword", // plain ASCII word must be rejected back to existing sprite
              hint: "Your hero is now a T-Rex hunting pizzas!",
              difficultyChange: "balanced"
            })
          })
        }
      }),
      async () => {
        const spRes = await fetch(`${baseUrl}/api/adapt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            grid: SAMPLE_GRID,
            gameMode: "quest",
            sprites: { hero: "🦊", coin: "🪙", foe: "👾", goal: "🏁" },
            request: "make my hero a dinosaur and turn coins into pizzas"
          })
        });
        assert.equal(spRes.status, 200);
        const spData = await spRes.json();
        assert.equal(spData.sprites?.hero, "🦖");
        assert.equal(spData.sprites?.coin, "🍕");
        assert.equal(spData.sprites?.foe, "👾", "Plain ASCII word foeEmoji must keep existing sprite");
        assert.equal(spData.sprites?.goal, "🏁");
      }
    );

    // 13. Critique-0254 fixes:
    //     (a) Maze same-row/col line-of-sight spawn-camping foe gets cleared (while walled foes stay)
    const spawnCampMaze = [
      "###########",
      "#P...x...F#",
      "#.##.####.#",
      "#..#......#",
      "#..x.....o#",
      "###########"
    ];
    const rSpawnCamp = validateGrid(spawnCampMaze, { gameMode: "quest" });
    assert.equal(rSpawnCamp.ok, true);
    assert.equal(rSpawnCamp.grid[1][5], ".", "Same-row unobstructed foe <=4 tiles from P must be cleared");
    assert.equal(rSpawnCamp.grid[4][3], "x", "Distant/walled foe must be preserved");

    //     (b) Platformer lava-basin solver: wide 6-tile 'x' lava basin gets a safe island ledge so F is reachable without stepping on 'x'
    const wideLavaObby = [
      "############",
      "#..........#",
      "#..........#",
      "#..........#",
      "#P..xxxxxxF#",
      "############"
    ];
    const rLavaObby = validateGrid(wideLavaObby, { gameMode: "platformer" });
    assert.equal(rLavaObby.ok, true, "Wide lava basin platformer must be repaired to solvable");
    assert.equal(rLavaObby.verification.solvable, true);

    //     (c) Decision 1 collapses to 5 distinct genres for photo-only uploads (no 4-way maze confidence splitting)
    //         and includes treasure/chase/rush when explicitly requested; heroBox prompt rejects plain letter 'P'.
    let photoCriteriaKeys = [];
    let treasureCriteriaKeys = [];
    let boxPromptText = "";
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async params => {
            const keys = Object.keys(params.questions?.best_engine?.criteria || {});
            if (photoCriteriaKeys.length === 0) photoCriteriaKeys = keys;
            else treasureCriteriaKeys = keys;
            return {
              answers: {
                is_kid_safe: { noul: 0.99 },
                best_engine: { choice: "quest", confidence: 0.96 },
                sketch_complexity: { score: 0.4 },
                photo_quality: { choice: "usable", confidence: 0.98 }
              }
            };
          }
        },
        interactions: {
          create: async params => {
            boxPromptText = String(params.system_instruction || "");
            return { id: "int_critique_1", output_text: makeLevelJson({ heroBox: [], goalBox: [] }) };
          }
        }
      }),
      async () => {
        await generateLevelFromSketch({
          imageBuffer: Buffer.from("fake-png"),
          imageMimeType: "image/png",
          preferredMode: "auto"
        });
        assert.deepEqual(
          photoCriteriaKeys.sort(),
          ["blaster", "custom", "platformer", "quest", "racer"],
          "Photo-only Decision 1 must expose 5 distinct genres to avoid 4-way maze probability splitting"
        );
        assert.ok(
          boxPromptText.includes("plain letter 'P'"),
          "heroBox guidance must exclude plain letter 'P' markers"
        );

        await generateLevelFromSketch({
          userPrompt: "locked treasure maze where I collect all keys",
          preferredMode: "auto"
        });
        assert.ok(
          treasureCriteriaKeys.includes("treasure") && treasureCriteriaKeys.includes("chase"),
          "Explicit maze-variant prompt must expose treasure/chase/rush criteria"
        );
      }
    );

    // 2025-26 youth genre keywords (India & global)
    assert.equal(inferFallbackMode("block blast puzzle"), "custom");
    assert.equal(inferFallbackMode("grow a garden cozy game"), "custom");
    assert.equal(inferFallbackMode("kabaddi raid sports game"), "custom");
    assert.equal(inferFallbackMode("cat cafe bakery game"), "custom");
    assert.equal(inferFallbackMode("ice cream shop game"), "custom");
    assert.equal(inferFallbackMode("stumble guys obstacle run"), "platformer");
    assert.equal(inferFallbackMode("hill climb mountain track"), "racer");
    assert.equal(inferFallbackMode("free fire cartoon water balloon"), "blaster");

    // Platformer tall-wall hurdle (4-tile wall between floor P and floor F with 1-tile top gap)
    const tallHurdle = [
      "###########",
      "#.........#",
      "#....#....#",
      "#....#....#",
      "#....#....#",
      "#P...#...F#",
      "###########"
    ];
    const rHurdle = validateGrid(tallHurdle, { gameMode: "platformer" });
    assert.equal(rHurdle.ok, true, "Platformer solver must make tall-wall hurdle jump-reachable");
    assert.equal(rHurdle.verification.solvable, true);

    // Manor detective sample supports translucent backdrop pass-through & every raw SAMPLE_LEVELS grid is rectangular
    const manorSample = SAMPLE_LEVELS.find(s => s.id === "manor-detective");
    assert.ok(manorSample?.customGame?.code.includes("sdk.backdrop"), "Manor detective should honor sdk.backdrop");
    for (const s of SAMPLE_LEVELS) {
      const w0 = s.grid[0].length;
      for (let i = 0; i < s.grid.length; i++) {
        assert.equal(s.grid[i].length, w0, `Sample ${s.id} row ${i} must be ${w0} chars wide`);
      }
    }

    // 14. Run 11 checks: 5-frame VM restart/backdrop/timer/NaN-particle guards, bounding-box aspect guard,
    //     photo+audio 5-genre routing, pizza-scooter racer vs pizza-delivery custom routing,
    //     Coach theme/sprites prompt context, platformer post-grounding spawn safety & smart fallback adaptation.
    const badTimer = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={}; setInterval(() => {}, 100); } function tick(dt,i,sdk){ sdk.clear('#fff'); }"
    );
    assert.equal(badTimer.ok, false, "setInterval() must be rejected in custom arcade code");
    assert.match(badTimer.reason, /dt timers/i);

    const badRaf = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={}; requestAnimationFrame(() => {}); } function tick(dt,i,sdk){ sdk.clear('#fff'); }"
    );
    assert.equal(badRaf.ok, false, "requestAnimationFrame() must be rejected in custom arcade code");

    const backdropCrash = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={ x: 100 }; } function tick(dt,i,sdk){ sdk.clear('#fff'); if (sdk.backdrop) sdk.backdrop.nonExistentMethod(); }"
    );
    assert.equal(backdropCrash.ok, false, "Crash when sdk.backdrop is loaded must fail 5-frame smoke test");
    assert.match(backdropCrash.reason, /restart frame 4|nonExistentMethod/i);

    const restartCrash = sanitizeAndValidateArcadeCode(
      "let booted = 0; function setup(sdk){ booted++; if (booted > 1) throw new Error('dirty restart'); sdk.state={}; } function tick(dt,i,sdk){ sdk.clear('#fff'); }"
    );
    assert.equal(restartCrash.ok, false, "Crash on Play-Again setup() re-entry must fail 5-frame smoke test");
    assert.match(restartCrash.reason, /restart|dirty restart/i);

    const nanParticle = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={}; } function tick(dt,i,sdk){ sdk.clear('#fff'); sdk.particles(NaN, 100, { color: '#fff' }); }"
    );
    assert.equal(nanParticle.ok, false, "NaN passed to sdk.particles() must fail 5-frame smoke test");
    assert.match(nanParticle.reason, /Non-finite coordinate/i);

    // Chat 5's new sdk.time & input.pointer.justReleased work cleanly inside the 5-frame VM mock SDK
    const usesSdkTime = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={ y: 200 }; } function tick(dt, input, sdk){ sdk.clear(sdk.palette.bg); const bob = Math.sin(sdk.time * 4) * 6; if (input.pointer.justReleased) sdk.sfx('jump'); sdk.drawHero(120, sdk.state.y + bob, 28, 0); }"
    );
    assert.equal(usesSdkTime.ok, true, `Custom game using sdk.time & pointer.justReleased must pass: ${usesSdkTime.reason}`);

    // Stretched wall-line / margin-line bounding box rejected by aspect-ratio guard
    assert.equal(sanitizeBoundingBox([100, 100, 120, 900]), null, "Stretched horizontal line box must be rejected");
    assert.equal(sanitizeBoundingBox([50, 200, 850, 225]), null, "Stretched vertical margin line box must be rejected");

    // Routing: explicit racing overrides pizza delivery while non-racing pizza delivery stays custom
    assert.equal(inferFallbackMode("pizza delivery scooter racing through busy city streets"), "racer");
    assert.equal(inferFallbackMode("city pizza delivery chase game"), "custom");
    assert.equal(inferFallbackMode("whack a mole garden game"), "custom");
    assert.equal(inferFallbackMode("frog road crossing traffic dodge"), "custom");

    // Photo + Audio upload keeps 5-genre criteria (no 4-way maze confidence split)
    let photoAudioCriteriaKeys = [];
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async params => {
            photoAudioCriteriaKeys = Object.keys(params.questions?.best_engine?.criteria || {});
            return {
              answers: {
                is_kid_safe: { noul: 0.99 },
                best_engine: { choice: "quest", confidence: 0.94 },
                sketch_complexity: { score: 0.4 },
                photo_quality: { choice: "usable", confidence: 0.97 }
              }
            };
          }
        },
        interactions: {
          create: async () => ({ id: "int_photo_audio", output_text: makeLevelJson({ heroBox: [], goalBox: [] }) })
        }
      }),
      async () => {
        await generateLevelFromSketch({
          imageBuffer: Buffer.from("fake-png"),
          imageMimeType: "image/png",
          audioBuffer: Buffer.from("fake-wav"),
          audioMimeType: "audio/wav",
          preferredMode: "auto"
        });
        assert.deepEqual(
          photoAudioCriteriaKeys.sort(),
          ["blaster", "custom", "platformer", "quest", "racer"],
          "Photo + Audio upload must keep 5 distinct genres to avoid 4-way maze confidence split"
        );
      }
    );

    // Coach prompt includes Current theme & Current sprites context
    let seenCoachPrompt = "";
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({ answers: { is_kid_safe: { noul: 0.99, confidence: 0.99 } } })
        },
        interactions: {
          create: async params => {
            seenCoachPrompt = String(params.input || "");
            return {
              id: "int_coach_ctx",
              output_text: JSON.stringify({
                grid: SAMPLE_GRID,
                physics: { speed: 1, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
                hint: "Kept your space theme!",
                difficultyChange: "balanced"
              })
            };
          }
        }
      }),
      async () => {
        await adaptLevelWithCoach({
          grid: SAMPLE_GRID,
          gameMode: "quest",
          theme: "space",
          sprites: { hero: "🦖", coin: "🍕", foe: "👾", goal: "🏁" },
          request: "add more coins"
        });
        assert.ok(seenCoachPrompt.includes("theme: space"), "Coach prompt must include current theme");
        assert.ok(seenCoachPrompt.includes("🦖"), "Coach prompt must include current sprites");
      }
    );

    // Platformer post-grounding spawn safety clears foes within manhattan <= 2 of grounded P
    const floatAboveSlime = [
      "##########",
      "#P.......#",
      "#........#",
      "#........#",
      "#..x....F#",
      "##########"
    ];
    const rGroundedSafe = validateGrid(floatAboveSlime, { gameMode: "platformer" });
    assert.equal(rGroundedSafe.ok, true);
    assert.equal(rGroundedSafe.grid[4][1], "P", "Floating P should land on floor at (1,4)");
    assert.equal(rGroundedSafe.grid[4][3], ".", "Foe 2 tiles from grounded P must be cleared");

    // Smart adaptGridFallback: platformer 'harder' places foes on standable tiles (not sky);
    // platformer 'add lava' places bottom-row lava; maze 'harder' keeps new foes outside P line-of-sight
    const skySample = SAMPLE_LEVELS.find(s => s.id === "sky-jumper");
    const harderPlat = adaptGridFallback(skySample.grid, "harder", "platformer", "");
    const origPlatFoes = skySample.grid.join("").split("x").length - 1;
    const nextPlatFoes = harderPlat.grid.join("").split("x").length - 1;
    assert.ok(nextPlatFoes >= origPlatFoes + 1, "Platformer harder fallback should add foes");
    for (let y = 1; y < harderPlat.grid.length - 1; y++) {
      for (let x = 1; x < harderPlat.grid[0].length - 1; x++) {
        if (harderPlat.grid[y][x] === "x" && skySample.grid[y][x] !== "x") {
          assert.equal(
            harderPlat.grid[y + 1][x],
            "#",
            `Newly added platformer foe at (${x},${y}) must stand on a '#' platform, not float in sky`
          );
        }
      }
    }
    const lavaPlat = adaptGridFallback(skySample.grid, "balanced", "platformer", "add lava floor");
    assert.ok(
      lavaPlat.grid[lavaPlat.grid.length - 2].includes("x"),
      "Platformer 'add lava' fallback should add floor lava tiles"
    );

    const harderMaze = adaptGridFallback(SAMPLE_GRID, "harder", "quest", "");
    const origMazeFoes = SAMPLE_GRID.join("").split("x").length - 1;
    const nextMazeFoes = harderMaze.grid.join("").split("x").length - 1;
    assert.ok(nextMazeFoes >= origMazeFoes + 1, "Maze harder fallback should add foes that survive spawn-safety");

    // 15. Run 12 checks: 20-frame (~0.9s) spawner pre-flight, negative arc/circle radius guard,
    //     sdk.hud NaN guard, explicitMode Decision Card alignment, mobile video/webm audio upload,
    //     Coach omitted-sprites ASCII rejection, TTS markdown stripping, and expanded kid routing.
    __resetRateLimitForTest();
    const lateSpawnerCrash = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={ spawnT: 0.55 }; } function tick(dt,i,sdk){ sdk.clear('#fff'); sdk.state.spawnT -= dt; if (sdk.state.spawnT <= 0) { missingSpawnerHelper(); } sdk.drawHero(100, 100, 28, 0); }"
    );
    assert.equal(lateSpawnerCrash.ok, false, "Latent 0.55s spawner crash must be caught by 20-frame VM pre-flight");
    assert.match(lateSpawnerCrash.reason, /missingSpawnerHelper/i);

    const negCircleRadius = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={ r: -4 }; } function tick(dt,i,sdk){ sdk.clear('#fff'); sdk.circle(100, 100, sdk.state.r, '#abc'); }"
    );
    assert.equal(negCircleRadius.ok, false, "Negative sdk.circle radius must be rejected");
    assert.match(negCircleRadius.reason, /Negative radius/i);

    const negCtxArc = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={}; } function tick(dt,i,sdk){ sdk.clear('#fff'); sdk.ctx.beginPath(); sdk.ctx.arc(100, 100, -3, 0, 6.28); sdk.ctx.fill(); }"
    );
    assert.equal(negCtxArc.ok, false, "Negative ctx.arc radius must throw RangeError in VM pre-flight");
    assert.match(negCtxArc.reason, /negative/i);

    const nanHud = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={ score: NaN }; sdk.hud({ score: sdk.state.score, total: 10, deaths: 0 }); } function tick(dt,i,sdk){ sdk.clear('#fff'); }"
    );
    assert.equal(nanHud.ok, false, "NaN passed to sdk.hud must be rejected");
    assert.match(nanHud.reason, /Non-finite HUD value/i);

    const nanAngle = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={}; } function tick(dt,i,sdk){ sdk.clear('#fff'); sdk.drawHero(100, 100, 28, 0 / 0); }"
    );
    assert.equal(nanAngle.ok, false, "NaN angle passed to sdk.drawHero must be rejected");
    assert.match(nanAngle.reason, /Non-finite coordinate/i);

    // Explicit mode selection aligns finalDecision.bestEngine while preserving routerBestEngine
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({
            answers: {
              is_kid_safe: { noul: 0.99 },
              best_engine: { choice: "quest", confidence: 0.97 },
              sketch_complexity: { score: 0.3 },
              photo_quality: { choice: "usable", confidence: 0.98 }
            }
          })
        },
        interactions: {
          create: async () => ({
            id: "int_remix_custom",
            output_text: makeLevelJson({
              gameMode: "custom",
              fallbackGenre: "quest",
              customGame: {
                genreLabel: "Custom Arcade",
                controlsHint: "Arrows to move",
                code: "function setup(sdk){ sdk.state={ x: 100 }; } function tick(dt,i,sdk){ sdk.clear('#fff'); sdk.drawHero(100, 100, 28, 0); }"
              }
            })
          })
        }
      }),
      async () => {
        const ovRes = await generateLevelFromSketch({
          imageBuffer: Buffer.from("fake-png"),
          imageMimeType: "image/png",
          preferredMode: "custom"
        });
        assert.equal(ovRes.decision.bestEngine, "custom", "Explicit preferredMode must align decision.bestEngine");
        assert.equal(ovRes.decision.routerBestEngine, "quest", "Original router suggestion should be preserved");
        assert.equal(ovRes.decision.modeOverride, true);
        assert.equal(ovRes.decision.confidence, 1.0);
      }
    );

    // Mobile video/webm audio upload normalizes to audio/webm cleanly on POST /api/voice
    let seenVideoWebmMime = "";
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        interactions: {
          create: async params => {
            seenVideoWebmMime = params.input?.[0]?.mime_type || "";
            return { id: "int_v_webm", output_text: "A jetpack dragon collecting stars" };
          }
        }
      }),
      async () => {
        const vRes = await fetch(`${baseUrl}/api/voice`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ audioDataUrl: "data:video/webm;codecs=opus;base64,GkXfo59ChoEB" })
        });
        assert.equal(vRes.status, 200);
        const vData = await vRes.json();
        assert.equal(seenVideoWebmMime, "audio/webm", "video/webm mobile audio must normalize to audio/webm");
        assert.match(vData.text, /jetpack dragon/i);
      }
    );

    // Coach with omitted sprites must NOT overwrite client sprites when LLM emits an ASCII word
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({ answers: { is_kid_safe: { noul: 0.99, confidence: 0.99 } } })
        },
        interactions: {
          create: async () => ({
            id: "int_adapt_no_sprites_ascii",
            output_text: JSON.stringify({
              grid: SAMPLE_GRID,
              physics: { speed: 1.1, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
              heroEmoji: "knight", // invalid ASCII word
              hint: "Boosted your speed!",
              difficultyChange: "easier"
            })
          })
        }
      }),
      async () => {
        const nsRes = await fetch(`${baseUrl}/api/adapt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            grid: SAMPLE_GRID,
            gameMode: "quest",
            request: "make me faster"
          })
        });
        assert.equal(nsRes.status, 200);
        const nsData = await nsRes.json();
        assert.equal(nsData.sprites, undefined, "Invalid ASCII sprite word with omitted sprites must not emit fake sprites");
      }
    );

    // Expanded 2025-26 youth genre keywords & catch-flies disambiguation
    assert.equal(inferFallbackMode("jumping frog catching flies"), "custom");
    assert.equal(inferFallbackMode("red light green light playground game"), "custom");
    assert.equal(inferFallbackMode("cooking pizza kitchen game"), "custom");
    assert.equal(inferFallbackMode("virtual pet dragon care"), "custom");
    assert.equal(inferFallbackMode("jetpack cloud flyer"), "custom");
    assert.equal(inferFallbackMode("dino jump desert runner"), "custom");
    assert.equal(inferFallbackMode("marble shooter rainbow"), "custom");

    // TTS strips markdown markers before sending to Gemini TTS
    __clearTtsCacheForTest();
    let seenTtsText = "";
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        interactions: {
          create: async params => {
            seenTtsText = params.input?.[0]?.content?.[0]?.text || "";
            return {
              id: "int_tts_md",
              output_audio: { data: fakeWavBytes.toString("base64"), mime_type: "audio/wav" }
            };
          }
        }
      }),
      async () => {
        const mdRes = await fetch(`${baseUrl}/api/tts`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: "**Hello** `hero`!\nReady to jump?" })
        });
        assert.equal(mdRes.status, 200);
        assert.equal(seenTtsText, "Hello hero! Ready to jump?");
      }
    );

    // 16. Run 13 checks: Chrome Canvas 2D gradient/roundRect/fillRect parity, runaway sdk.hurt() guard,
    //     keyword routing precedence ("dodge the..." inside racer/platformer/blaster, "pac man"),
    //     honest Coach custom-code revert hint, and platformer F-floor + wider-track fallback.
    const negRadialGrad = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={}; } function tick(dt,i,sdk){ sdk.clear('#fff'); sdk.ctx.createRadialGradient(50,50,-2,50,50,40); }"
    );
    assert.equal(negRadialGrad.ok, false, "Negative createRadialGradient radius must be rejected");
    assert.match(negRadialGrad.reason, /negative/i);

    const nanLinearGrad = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={}; } function tick(dt,i,sdk){ sdk.clear('#fff'); sdk.ctx.createLinearGradient(0, NaN, 100, 100); }"
    );
    assert.equal(nanLinearGrad.ok, false, "NaN createLinearGradient coordinate must be rejected");
    assert.match(nanLinearGrad.reason, /Non-finite/i);

    const badColorStop = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={}; } function tick(dt,i,sdk){ sdk.clear('#fff'); const g = sdk.ctx.createLinearGradient(0,0,100,100); g.addColorStop(1.25, '#fff'); }"
    );
    assert.equal(badColorStop.ok, false, "Out-of-range gradient addColorStop offset must be rejected");
    assert.match(badColorStop.reason, /addColorStop/i);

    const negRoundRect = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={}; } function tick(dt,i,sdk){ sdk.clear('#fff'); sdk.ctx.roundRect(10, 10, 40, 40, -5); }"
    );
    assert.equal(negRoundRect.ok, false, "Negative ctx.roundRect radius must be rejected");
    assert.match(negRoundRect.reason, /roundRect.*negative/i);

    const nanFillRect = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={}; } function tick(dt,i,sdk){ sdk.clear('#fff'); sdk.ctx.fillRect(NaN, 10, 20, 20); }"
    );
    assert.equal(nanFillRect.ok, false, "NaN passed to ctx.fillRect must be rejected");
    assert.match(nanFillRect.reason, /Non-finite/i);

    const runawayHurt = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={ t: 0 }; } function tick(dt,i,sdk){ sdk.clear('#fff'); sdk.state.t += dt; if (sdk.state.t > 0.01) sdk.hurt(); sdk.drawHero(100, 100, 28, 0); }"
    );
    assert.equal(runawayHurt.ok, false, "Runaway sdk.hurt() without invulnerability cooldown must be rejected");
    assert.match(runawayHurt.reason, /invulnerability cooldown/i);

    const fairHurt = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={ invuln: 0.2 }; } function tick(dt,i,sdk){ sdk.clear('#fff'); sdk.state.invuln -= dt; if (sdk.state.invuln <= 0) { sdk.hurt(); sdk.state.invuln = 1.0; } sdk.drawHero(100, 100, 28, 0); }"
    );
    assert.equal(fairHurt.ok, true, `Fair 1.0s-cooldown sdk.hurt() must pass VM pre-flight: ${fairHurt.reason}`);

    // Keyword routing precedence: generic "dodge the..." / "puzzle" never hijack explicit racer/platformer/blaster
    assert.equal(inferFallbackMode("car racing game where you dodge the oil slicks"), "racer");
    assert.equal(inferFallbackMode("platformer where you dodge the slimes and collect stars"), "platformer");
    assert.equal(inferFallbackMode("space blaster where you dodge the asteroids"), "blaster");
    assert.equal(inferFallbackMode("platformer where you catch falling stars"), "platformer");
    assert.equal(inferFallbackMode("pac man snack chomper"), "custom");
    assert.equal(inferFallbackMode("avoid falling meteors arcade game"), "custom");
    assert.equal(inferFallbackMode("jumping frog catching flies"), "custom");

    // Honest Coach custom-code revert: if updatedCustomCode fails both attempts, keep original code & return honest hint
    const origCustomObj = {
      genreLabel: "Flappy Arcade",
      controlsHint: "Tap to flap!",
      code: flappySample.customGame.code
    };
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({ answers: { is_kid_safe: { noul: 0.99, confidence: 0.99 } } })
        },
        interactions: {
          create: async () => ({
            id: "int_adapt_broken_custom",
            output_text: JSON.stringify({
              grid: flappySample.grid,
              physics: { speed: 1.2, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
              theme: "space",
              hint: "I rewrote the pipes into rainbow lasers!",
              difficultyChange: "harder",
              updatedCustomCode: "function setup(sdk){ eval('bad'); } function tick(dt,i,sdk){}"
            })
          })
        }
      }),
      async () => {
        const revRes = await fetch(`${baseUrl}/api/adapt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            grid: flappySample.grid,
            gameMode: "custom",
            fallbackGenre: "platformer",
            theme: "candy",
            customGame: origCustomObj,
            requestedMode: "harder",
            request: "turn pipes into rainbow lasers and space theme"
          })
        });
        assert.equal(revRes.status, 200);
        const revData = await revRes.json();
        assert.equal(revData.customGame.code, origCustomObj.code, "Original verified custom code must be preserved");
        assert.equal(revData.theme, "space");
        assert.doesNotMatch(revData.hint, /rainbow lasers/i, "Hint must not claim unapplied code edits landed");
        assert.match(revData.hint, /cranked up the speed.*space look/i);
        assert.ok(
          revData.verification.checks.some(c => /Preserved verified custom game code/i.test(c)),
          "Verification checks must record preserved custom code"
        );
      }
    );

    // adaptGridFallback: platformer F-floor protection & "wider track" request
    const tightFPlatformer = [
      "##########",
      "#.......F#",
      "#.......##",
      "#..####..#",
      "#P.......#",
      "##########"
    ];
    const widerPlat = adaptGridFallback(tightFPlatformer, "balanced", "platformer", "make it wider with fewer walls");
    assert.equal(widerPlat.grid[2][8], "#", "F's supporting '#' ledge must stay protected during wider/easier repairs");
    assert.match(widerPlat.hint, /breathing room/i);

    // 17. Critique 0338 & 0423 fixes: text-only auto < 0.75 Neon escalation, zero-gravity Decision 1 fidelity,
    //     no-sketch custom wall prohibition, and platformer short-climb (<8 steps) goal elevation.
    let lowConfTextModel = null;
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({
            answers: {
              is_kid_safe: { noul: 0.99 },
              best_engine: { choice: "blaster", confidence: 0.59 },
              sketch_complexity: { score: 0.4 }
            }
          })
        },
        interactions: {
          create: async params => {
            lowConfTextModel = params.model;
            return { id: "int_text_neon", output_text: makeLevelJson({ gameMode: "blaster" }) };
          }
        }
      }),
      async () => {
        const res = await generateLevelFromSketch({
          userPrompt: "water balloon blaster defending a treehouse from cheeky robot squirrels",
          preferredMode: "auto"
        });
        assert.equal(lowConfTextModel, CONFIG.ESCALATION_MODEL, "Text-only auto build with confidence < 0.75 must escalate to Neon");
        assert.equal(res.decision.escalated, true);
        assert.equal(res.data.gameMode, "blaster");
      }
    );

    // Zero-gravity paintball prompt honors Decision 1 "blaster" (never hijacked by "gravity" into platformer)
    let squidTarget = "";
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({
            answers: {
              is_kid_safe: { noul: 0.99 },
              best_engine: { choice: "blaster", confidence: 0.82 },
              sketch_complexity: { score: 0.4 }
            }
          })
        },
        interactions: {
          create: async params => {
            squidTarget = String(params.system_instruction || "");
            return { id: "int_squid", output_text: makeLevelJson({ gameMode: "platformer" }) }; // even if LLM drifted
          }
        }
      }),
      async () => {
        const res = await generateLevelFromSketch({
          userPrompt: "space squid splashing neon paintballs at grumpy asteroid robots in zero gravity",
          preferredMode: "auto"
        });
        assert.ok(squidTarget.includes('Target Game Engine: "blaster"'), "Must route to Decision 1 blaster, not platformer");
        assert.equal(res.data.gameMode, "blaster", "Non-custom gameMode must stay aligned with Decision 1 targetMode");
      }
    );
    assert.notEqual(
      inferFallbackMode("space squid splashing neon paintballs at grumpy asteroid robots in zero gravity"),
      "platformer",
      "'zero gravity' must not force platformer in local fallback"
    );

    // Platformer short-climb guard (< 8 steps on full-sized grid elevates F to a higher reachable ledge)
    const trivialPlatformer = [
      "##############",
      "#............#",
      "#.........####",
      "#......###...#",
      "#...###......#",
      "#P...F.......#",
      "##############"
    ];
    const rElevated = validateGrid(trivialPlatformer, { gameMode: "platformer" });
    assert.equal(rElevated.ok, true);
    assert.ok(
      rElevated.stats.shortestPathLen >= 8,
      `Trivial 4-step platformer must elevate Goal F to >= 8 steps (got ${rElevated.stats.shortestPathLen})`
    );
    assert.ok(
      rElevated.fixes.some(f => /higher ledge/i.test(f)),
      "Platformer goal elevation should be recorded in fixes"
    );

    // 18. Run 14 checks: no-sketch sdk.sketchEntities().walls runtime self-healing guard,
    //     ctx.drawImage/rotate/scale VM parity, early <=0.25s sdk.lose() guard,
    //     explicit-mode confidence alignment & customFallback honesty, preserveGoalPosition on /api/validate,
    //     engine-matched sprite fallbacks, and request-aware local Coach difficultyScale.
    const textOnlyWalls = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ const e = sdk.sketchEntities(); sdk.state={ w: e.walls }; } function tick(dt,i,sdk){ sdk.clear('#fff'); sdk.drawHero(100,100,28,0); }",
      { forbidSketchWalls: true }
    );
    assert.equal(textOnlyWalls.ok, false, "Text-only custom game reading sdk.sketchEntities().walls must be rejected");
    assert.match(textOnlyWalls.reason, /sketchEntities\(\)\.walls/i);

    const photoWalls = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ const e = sdk.sketchEntities(); sdk.state={ w: e.walls }; } function tick(dt,i,sdk){ sdk.clear('#fff'); sdk.drawHero(100,100,28,0); }",
      { forbidSketchWalls: false }
    );
    assert.equal(photoWalls.ok, true, "Photo-backed custom game reading sdk.sketchEntities().walls must stay allowed");

    const badDrawImageEmoji = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={}; } function tick(dt,i,sdk){ sdk.clear('#fff'); sdk.ctx.drawImage(sdk.sprites.hero, 100, 100); }"
    );
    assert.equal(badDrawImageEmoji.ok, false, "Passing emoji string to ctx.drawImage must throw TypeError in VM");
    assert.match(badDrawImageEmoji.reason, /drawImage/i);

    const goodDrawImageBackdrop = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={}; } function tick(dt,i,sdk){ sdk.clear('#fff'); if (sdk.backdrop) sdk.ctx.drawImage(sdk.backdrop, 0, 0, 640, 420); sdk.drawHero(100,100,28,0); }"
    );
    assert.equal(goodDrawImageBackdrop.ok, true, `Guarded ctx.drawImage(sdk.backdrop) must pass: ${goodDrawImageBackdrop.reason}`);

    const nanRotate = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={}; } function tick(dt,i,sdk){ sdk.clear('#fff'); sdk.ctx.rotate(0 / 0); sdk.drawHero(100,100,28,0); }"
    );
    assert.equal(nanRotate.ok, false, "NaN passed to ctx.rotate must be rejected");
    assert.match(nanRotate.reason, /Non-finite/i);

    const earlyLoseBug = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={ t: 0 }; } function tick(dt,i,sdk){ sdk.clear('#fff'); sdk.state.t += dt; if (sdk.state.t > 0.01) sdk.lose('instant'); }"
    );
    assert.equal(earlyLoseBug.ok, false, "sdk.lose() firing within 0.25s of start must be rejected");
    assert.match(earlyLoseBug.reason, /0\.25s/i);

    // Text-only custom game using sdk.sketchEntities().walls self-heals via previous_interaction_id in POST /api/level
    let wallHealAttempts = 0;
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({
            answers: {
              is_kid_safe: { noul: 0.99 },
              best_engine: { choice: "custom", confidence: 0.99 },
              sketch_complexity: { score: 0.2 }
            }
          })
        },
        interactions: {
          create: async params => {
            wallHealAttempts++;
            if (wallHealAttempts === 1) {
              return {
                id: "int_pizza_walls_1",
                output_text: makeLevelJson({
                  gameMode: "custom",
                  fallbackGenre: "racer",
                  customGame: {
                    genreLabel: "City Pizza Chase",
                    controlsHint: "Arrows to ride",
                    code: "function setup(sdk){ const e = sdk.sketchEntities(); sdk.state={ walls: e.walls }; } function tick(dt,i,sdk){ sdk.clear(sdk.palette.bg); sdk.drawHero(100,100,28,0); }"
                  }
                })
              };
            }
            assert.equal(params.previous_interaction_id, "int_pizza_walls_1");
            assert.match(String(params.input || ""), /sketchEntities\(\)\.walls/i);
            return {
              id: "int_pizza_open_2",
              output_text: makeLevelJson({
                gameMode: "custom",
                fallbackGenre: "racer",
                customGame: {
                  genreLabel: "City Pizza Chase",
                  controlsHint: "Arrows to ride",
                  code: "function setup(sdk){ sdk.state={ x: 120, y: 210 }; } function tick(dt,i,sdk){ sdk.clear(sdk.palette.bg); sdk.drawHero(sdk.state.x, sdk.state.y, 28, 0); }"
                }
              })
            };
          }
        }
      }),
      async () => {
        const pwRes = await fetch(`${baseUrl}/api/level`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: "mini GTA city pizza chase", preferredMode: "auto" })
        });
        assert.equal(pwRes.status, 200);
        const pwData = await pwRes.json();
        assert.equal(wallHealAttempts, 2, "Text-only sketchEntities().walls must self-heal automatically");
        assert.equal(pwData.decision?.selfHealed, true);
        assert.equal(pwData.gameMode, "custom");
        assert.equal(pwData.customGame.code.includes("sketchEntities"), false);
      }
    );

    // Explicit mode selection sets decision.confidence = 1.0 (preserving routerConfidence) & engine-matched fallback emojis
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({
            answers: {
              is_kid_safe: { noul: 0.99 },
              best_engine: { choice: "blaster", confidence: 0.59 },
              sketch_complexity: { score: 0.3 }
            }
          })
        },
        interactions: {
          create: async () => ({
            id: "int_explicit_blaster",
            output_text: makeLevelJson({
              gameMode: "blaster",
              heroEmoji: "spaceship", // invalid ASCII word should fall back to blaster default 🚀
              coinEmoji: "battery",   // invalid ASCII word should fall back to blaster default 🔋
              foeEmoji: "alien",      // invalid ASCII word should fall back to blaster default 🛸
              goalEmoji: "portal"     // invalid ASCII word should fall back to blaster default 🌀
            })
          })
        }
      }),
      async () => {
        const ebRes = await fetch(`${baseUrl}/api/level`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: "water balloon blaster", preferredMode: "blaster" })
        });
        assert.equal(ebRes.status, 200);
        const ebData = await ebRes.json();
        assert.equal(ebData.decision.bestEngine, "blaster");
        assert.equal(ebData.decision.confidence, 1.0, "Explicit mode pick must set decision.confidence to 1.0");
        assert.equal(ebData.decision.routerConfidence, 0.59);
        assert.equal(ebData.sprites.hero, "🚀", "Invalid ASCII heroEmoji on blaster must use blaster default sprite");
        assert.equal(ebData.sprites.foe, "🛸");
      }
    );

    // Custom double-failure fallback aligns finalDecision.bestEngine with fallbackGenre + customFallback: true
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({
            answers: {
              is_kid_safe: { noul: 0.99 },
              best_engine: { choice: "custom", confidence: 0.96 },
              sketch_complexity: { score: 0.2 }
            }
          })
        },
        interactions: {
          create: async () => ({
            id: "int_custom_bad",
            output_text: makeLevelJson({
              gameMode: "custom",
              fallbackGenre: "racer",
              customGame: {
                genreLabel: "Broken",
                controlsHint: "Arrows",
                code: "function setup(sdk){ eval('nope'); } function tick(dt,i,sdk){}"
              }
            })
          })
        }
      }),
      async () => {
        const cfRes = await generateLevelFromSketch({
          userPrompt: "broken custom test",
          preferredMode: "custom"
        });
        assert.equal(cfRes.data.gameMode, "racer");
        assert.equal(cfRes.decision.bestEngine, "racer", "Fallback engine must align decision.bestEngine");
        assert.equal(cfRes.decision.customFallback, true);
      }
    );

    // POST /api/validate preserves user-placed F in Screen 2 even on a short platformer climb
    const vKeepF = await fetch(`${baseUrl}/api/validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ grid: trivialPlatformer, mode: "platformer" })
    });
    assert.equal(vKeepF.status, 200);
    const vKeepFData = await vKeepF.json();
    assert.equal(vKeepFData.verification.solvable, true);
    assert.equal(vKeepFData.grid[5][5], "F", "POST /api/validate must preserve user-placed F in Screen 2");

    // Local Coach fallback scales difficultyScale accurately from free-text easier/harder requests
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({ answers: { is_kid_safe: { noul: 0.99, confidence: 0.99 } } })
        },
        interactions: {
          create: async () => {
            throw new Error("Simulated Coach outage");
          }
        }
      }),
      async () => {
        const eaRes = await fetch(`${baseUrl}/api/adapt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            grid: SAMPLE_GRID,
            gameMode: "quest",
            requestedMode: "auto",
            request: "please make it much easier and slower"
          })
        });
        assert.equal(eaRes.status, 200);
        const eaData = await eaRes.json();
        assert.equal(eaData.source, "fallback");
        assert.equal(eaData.difficultyChange, "easier");
        assert.equal(eaData.difficultyScale, 0.8);

        const haRes = await fetch(`${baseUrl}/api/adapt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            grid: SAMPLE_GRID,
            gameMode: "quest",
            requestedMode: "auto",
            request: "make it much harder with more foes"
          })
        });
        assert.equal(haRes.status, 200);
        const haData = await haRes.json();
        assert.equal(haData.source, "fallback");
        assert.equal(haData.difficultyChange, "harder");
        assert.equal(haData.difficultyScale, 1.22);
      }
    );

    // 19. Run 15 checks: arcade.js VM parity (read-only sdk.time/backdrop getters, sdk.dist(a,b) objects,
    //     swapped sdk.popup(text,x,y), Play-Again restart zero-draw guard), Coach open-arena forbidSketchWalls
    //     self-healing vs photo-backed allowance, shared inferDifficultyFromRequest, unchanged-theme palette
    //     preservation on POST /api/adapt, and custom fallbackGenre default sprites on POST /api/level.
    __resetRateLimitForTest();

    // 19a. Strict-mode write to read-only sdk.time getter fails VM (matches arcade.js)
    const writeReadOnlyTime = sanitizeAndValidateArcadeCode(
      `"use strict"; function setup(sdk){ sdk.time = 0; sdk.state={}; } function tick(dt,i,sdk){ sdk.clear('#fff'); }`
    );
    assert.equal(writeReadOnlyTime.ok, false, "Strict-mode write to read-only sdk.time must fail VM pre-flight");
    assert.match(writeReadOnlyTime.reason, /getter|time|Runtime error/i);

    // 19b. Object-form sdk.dist(a, b) and swapped sdk.popup(text, x, y) pass cleanly (matching arcade.js)
    const distAndPopupParity = sanitizeAndValidateArcadeCode(
      `function setup(sdk){ sdk.state={ a:{x:100,y:100}, b:{x:200,y:100}, label: sdk.sprites.coinLabel }; }
       function tick(dt,i,sdk){
         const d = sdk.dist(sdk.state.a, sdk.state.b);
         sdk.clear('#fff');
         sdk.drawHero(100 + d * 0.1, 100, 28, 0);
         sdk.popup("Combo " + sdk.state.label, 120, 90, "#fff");
       }`
    );
    assert.equal(
      distAndPopupParity.ok,
      true,
      `Object sdk.dist(a,b) and swapped sdk.popup(text,x,y) must pass: ${distAndPopupParity.reason}`
    );

    // 19c. Play-Again restart zero-draw bug (module-level ended flag never reset in setup) is caught
    const restartBlankBug = sanitizeAndValidateArcadeCode(
      `let ended = false;
       function setup(sdk){ sdk.state={ t: 0 }; }
       function tick(dt,i,sdk){
         if (ended) return;
         sdk.clear('#fff');
         sdk.drawHero(100, 100, 28, 0);
         sdk.state.t += dt;
         if (sdk.state.t > 0.3) ended = true;
       }`
    );
    assert.equal(restartBlankBug.ok, false, "Play-Again restart zero-draw bug must be caught by VM pre-flight");
    assert.match(restartBlankBug.reason, /restart/i);

    // 19d. Shared inferDifficultyFromRequest + Coach open-arena forbidSketchWalls self-healing
    assert.equal(inferDifficultyFromRequest("please slow down and make it easier"), "easier");
    assert.equal(inferDifficultyFromRequest("add lava traps and more monsters"), "harder");
    assert.equal(inferDifficultyFromRequest("switch to ocean theme"), null);

    let coachWallAttempts = 0;
    let coachPromptSeen = "";
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({ answers: { is_kid_safe: { noul: 0.99, confidence: 0.99 } } })
        },
        interactions: {
          create: async params => {
            coachWallAttempts++;
            if (coachWallAttempts === 1) {
              coachPromptSeen = String(params.input || "");
              return {
                id: "int_coach_walls_1",
                output_text: JSON.stringify({
                  grid: flappySample.grid,
                  physics: { speed: 0.85, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
                  hint: "Slowed down the pipes!",
                  difficultyChange: "easier",
                  updatedCustomCode:
                    "function setup(sdk){ const e = sdk.sketchEntities(); sdk.state={ walls: e.walls }; } function tick(dt,i,sdk){ sdk.clear('#fff'); sdk.drawHero(100,100,28,0); }"
                })
              };
            }
            assert.equal(params.previous_interaction_id, "int_coach_walls_1");
            assert.match(String(params.input || ""), /sketchEntities\(\)\.walls/i);
            return {
              id: "int_coach_open_2",
              output_text: JSON.stringify({
                grid: flappySample.grid,
                physics: { speed: 0.85, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
                hint: "Slowed down the candy pipes for a smoother flight!",
                difficultyChange: "easier",
                updatedCustomCode:
                  "function setup(sdk){ sdk.state={ y: 200 }; } function tick(dt,i,sdk){ sdk.clear(sdk.palette.bg); sdk.drawHero(120, sdk.state.y, 28, 0); }"
              })
            };
          }
        }
      }),
      async () => {
        const openCoachRes = await fetch(`${baseUrl}/api/adapt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            grid: flappySample.grid,
            gameMode: "custom",
            fallbackGenre: "platformer",
            theme: "candy",
            customGame: origCustomObj,
            requestedMode: "auto",
            request: "slow it down and make it easier"
          })
        });
        assert.equal(openCoachRes.status, 200);
        const ocData = await openCoachRes.json();
        assert.equal(coachWallAttempts, 2, "Coach adapting open custom game must self-heal if sketchEntities().walls sneaks in");
        assert.match(coachPromptSeen, /EASIER/i, "Free-text easier request must nudge Coach prompt target to EASIER");
        assert.equal(ocData.decision?.selfHealed, true);
        assert.equal(ocData.difficultyChange, "easier");
        assert.equal(ocData.difficultyScale, 0.8);
        assert.equal(ocData.customGame.code.includes("sketchEntities"), false);
      }
    );

    // 19e. Photo-backed custom game (already uses sketchEntities) keeps sketchEntities().walls allowed during Coach
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({ answers: { is_kid_safe: { noul: 0.99, confidence: 0.99 } } })
        },
        interactions: {
          create: async () => ({
            id: "int_coach_photo_ok",
            output_text: JSON.stringify({
              grid: SAMPLE_GRID,
              physics: { speed: 1.0, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
              theme: "terracotta", // echoed unchanged theme without palette
              hint: "Added extra sparkles around your drawn blocks!",
              difficultyChange: "balanced",
              updatedCustomCode:
                "function setup(sdk){ const e = sdk.sketchEntities(); sdk.state={ walls: e.walls }; } function tick(dt,i,sdk){ sdk.clear(sdk.palette.bg); sdk.drawHero(100,100,28,0); }"
            })
          })
        }
      }),
      async () => {
        const photoCoachRes = await fetch(`${baseUrl}/api/adapt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            grid: SAMPLE_GRID,
            gameMode: "custom",
            fallbackGenre: "quest",
            theme: "terracotta",
            customGame: {
              genreLabel: "Sketch Pinball",
              controlsHint: "Arrows to flip",
              code: "function setup(sdk){ const e = sdk.sketchEntities(); sdk.state={ w: e.walls }; } function tick(dt,i,sdk){ sdk.clear('#fff'); }"
            },
            request: "add extra sparkles"
          })
        });
        assert.equal(photoCoachRes.status, 200);
        const pcData = await photoCoachRes.json();
        assert.equal(pcData.source, "gemini");
        assert.ok(pcData.customGame.code.includes("sketchEntities"), "Photo-backed custom game must preserve sketchEntities()");
        assert.equal(
          pcData.palette,
          undefined,
          "Echoing unchanged theme without a new palette must NOT overwrite bespoke palette with theme default"
        );
      }
    );

    // 19f. Custom mode with invalid ASCII sprite words falls back to fallbackGenre defaults (e.g. racer 🏎️)
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({
            answers: {
              is_kid_safe: { noul: 0.99 },
              best_engine: { choice: "custom", confidence: 0.98 },
              sketch_complexity: { score: 0.2 }
            }
          })
        },
        interactions: {
          create: async () => ({
            id: "int_custom_fallback_sprites",
            output_text: makeLevelJson({
              gameMode: "custom",
              fallbackGenre: "racer",
              heroEmoji: "scooter",
              coinEmoji: "pizza",
              foeEmoji: "cone",
              goalEmoji: "flag",
              customGame: {
                genreLabel: "Scooter Dash",
                controlsHint: "Arrows",
                code: "function setup(sdk){ sdk.state={}; } function tick(dt,i,sdk){ sdk.clear('#fff'); sdk.drawHero(100,100,28,0); }"
              }
            })
          })
        }
      }),
      async () => {
        const csRes = await fetch(`${baseUrl}/api/level`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: "scooter pizza chase", preferredMode: "custom" })
        });
        assert.equal(csRes.status, 200);
        const csData = await csRes.json();
        assert.equal(csData.sprites.hero, "🏎️", "Custom mode ASCII sprite fallback should use fallbackGenre (racer) defaults");
      }
    );

    // 20. Run 16 checks: backup-key Kid-Safety backstop, missing customGame self-healing & aligned fallback,
    //     ctx.setLineDash & sdk.drawBar NaN ratio VM parity, all 4 built-in custom samples passing VM pre-flight,
    //     trimmed /api/adapt grid rows, and quantified "add 3 coins" / "add two coins" local Coach fallback.
    // 20a. isObviouslyUnsafePrompt blocks severe real-world violence while allowing playful cartoon/game prompts
    assert.equal(isObviouslyUnsafePrompt("a game where you stab people with knives and gore"), true);
    assert.equal(isObviouslyUnsafePrompt("murder simulator with blood and guts"), true);
    assert.equal(isObviouslyUnsafePrompt("water balloon blaster defending a treehouse"), false);
    assert.equal(isObviouslyUnsafePrompt("mini GTA pizza scooter chase in space"), false);
    assert.equal(isObviouslyUnsafePrompt("lava floor obby parkour with cartoon laser ghosts"), false);

    // 20b. Backup-key Kid-Safety backstop blocks unsafe /api/level & /api/adapt without calling Gemini
    let backupUnsafeGeminiCalls = 0;
    await withEnvAndFactory(
      { GEMINI_API_KEY: "", GEMINI_API_KEY_BACKUP: "test-backup-key" },
      () => ({
        interactions: {
          create: async () => {
            backupUnsafeGeminiCalls++;
            throw new Error("Should NOT invoke Gemini when backup-key Kid-Safety backstop blocks request");
          }
        }
      }),
      async () => {
        const bkUnsafeLvl = await fetch(`${baseUrl}/api/level`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: "a game where you stab people with knives and gore" })
        });
        assert.equal(bkUnsafeLvl.status, 200);
        const bkLvlData = await bkUnsafeLvl.json();
        assert.equal(bkLvlData.source, "sample");
        assert.equal(bkLvlData.decision?.kidSafe, false);
        assert.match(bkLvlData.note, /kid-friendly/i);

        const bkUnsafeAdapt = await fetch(`${baseUrl}/api/adapt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            grid: SAMPLE_GRID,
            gameMode: "quest",
            request: "murder simulator with blood and guts"
          })
        });
        assert.equal(bkUnsafeAdapt.status, 200);
        const bkAdaptData = await bkUnsafeAdapt.json();
        assert.equal(bkAdaptData.source, "safety-gate");
        assert.equal(bkAdaptData.decision?.kidSafe, false);
        assert.equal(backupUnsafeGeminiCalls, 0, "Backup-key Kid-Safety backstop must never call Gemini");
      }
    );

    // 20c. Missing customGame on isCustom self-heals on retry, and aligns bestEngine with fallbackGenre on double miss
    let missingCgAttempts = 0;
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({
            answers: {
              is_kid_safe: { noul: 0.99 },
              best_engine: { choice: "custom", confidence: 0.96 },
              sketch_complexity: { score: 0.2 }
            }
          })
        },
        interactions: {
          create: async () => {
            missingCgAttempts++;
            return {
              id: `int_missing_cg_${missingCgAttempts}`,
              output_text: makeLevelJson({
                gameMode: "custom",
                fallbackGenre: "racer",
                customGame: null
              })
            };
          }
        }
      }),
      async () => {
        const mcRes = await fetch(`${baseUrl}/api/level`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: "pinball wizard arcade" })
        });
        assert.equal(mcRes.status, 200);
        const mcData = await mcRes.json();
        assert.equal(missingCgAttempts, 2, "Missing customGame.code must trigger self-healing retry");
        assert.equal(mcData.gameMode, "racer", "Double missing customGame must fall back to fallbackGenre");
        assert.equal(mcData.decision.bestEngine, "racer", "decision.bestEngine must align with fallbackGenre");
        assert.equal(mcData.decision.customFallback, true);
      }
    );

    // 20d. ctx.setLineDash Chrome parity & sdk.drawBar NaN ratio guard
    const badDashScalar = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={}; } function tick(dt,i,sdk){ sdk.clear('#fff'); sdk.ctx.setLineDash(6); sdk.drawHero(100,100,28,0); }"
    );
    assert.equal(badDashScalar.ok, false, "Non-array ctx.setLineDash(6) must fail VM pre-flight");
    assert.match(badDashScalar.reason, /setLineDash/i);

    const badDashNeg = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={}; } function tick(dt,i,sdk){ sdk.clear('#fff'); sdk.ctx.setLineDash([4, -2]); sdk.drawHero(100,100,28,0); }"
    );
    assert.equal(badDashNeg.ok, false, "Negative ctx.setLineDash segment must fail VM pre-flight");
    assert.match(badDashNeg.reason, /setLineDash/i);

    const goodDash = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={}; } function tick(dt,i,sdk){ sdk.clear('#fff'); sdk.ctx.setLineDash([6, 4]); sdk.drawBar(20, 16, 120, 8, 0.5, '#5D8768'); sdk.drawHero(100,100,28,0); }"
    );
    assert.equal(goodDash.ok, true, `Valid ctx.setLineDash([6, 4]) and finite sdk.drawBar must pass: ${goodDash.reason}`);

    const nanBarRatio = sanitizeAndValidateArcadeCode(
      "function setup(sdk){ sdk.state={ score: 0, total: 0 }; } function tick(dt,i,sdk){ sdk.clear('#fff'); sdk.drawBar(20, 16, 120, 8, sdk.state.score / sdk.state.total, '#5D8768'); }"
    );
    assert.equal(nanBarRatio.ok, false, "NaN ratio (0/0) in sdk.drawBar must fail VM pre-flight");
    assert.match(nanBarRatio.reason, /Non-finite.*drawBar/i);

    // 20e. All 4 built-in custom samples pass 20-frame VM pre-flight with forbidSketchWalls: true
    for (const sample of SAMPLE_LEVELS.filter(s => s.gameMode === "custom")) {
      const check = sanitizeAndValidateArcadeCode(sample.customGame?.code, {
        grid: sample.grid,
        sprites: sample.sprites,
        theme: sample.theme,
        palette: sample.palette,
        forbidSketchWalls: true
      });
      assert.equal(
        check.ok,
        true,
        `Built-in custom sample "${sample.id}" must pass 20-frame VM pre-flight: ${check.reason}`
      );
    }

    // 20f. Whitespace-padded grid rows in POST /api/adapt & quantified "add 3 coins" in adaptGridFallback
    const paddedRows = SAMPLE_GRID.map(r => `  ${r}  `);
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({ answers: { is_kid_safe: { noul: 0.99 } } })
        },
        interactions: {
          create: async () => ({
            id: "int_padded_adapt",
            output_text: JSON.stringify({
              grid: paddedRows,
              physics: { speed: 1.0, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
              hint: "Kept your maze crisp and ready!",
              difficultyChange: "balanced"
            })
          })
        }
      }),
      async () => {
        const padRes = await fetch(`${baseUrl}/api/adapt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ grid: SAMPLE_GRID, gameMode: "quest", request: "keep it balanced" })
        });
        assert.equal(padRes.status, 200);
        const padData = await padRes.json();
        assert.equal(padData.source, "gemini");
        assert.equal(padData.grid.length, SAMPLE_GRID.length);
        assert.equal(padData.grid[0].length, SAMPLE_GRID[0].length);
      }
    );

    const beforeCoins = SAMPLE_GRID.join("").split("").filter(c => c === "o").length;
    const add3Coins = adaptGridFallback(SAMPLE_GRID, "balanced", "quest", "add 3 coins please");
    const afterCoins3 = add3Coins.grid.join("").split("").filter(c => c === "o").length;
    assert.ok(afterCoins3 >= beforeCoins + 3, `Expected "add 3 coins" to add >=3 coins (before=${beforeCoins}, after=${afterCoins3})`);
    const addTwoCoins = adaptGridFallback(SAMPLE_GRID, "balanced", "quest", "add two stars");
    const afterCoins2 = addTwoCoins.grid.join("").split("").filter(c => c === "o").length;
    assert.ok(afterCoins2 >= beforeCoins + 3, `Expected "add two stars" to add pickups (before=${beforeCoins}, after=${afterCoins2})`);

    // 21. Run 18 checks (Critique 6 #5 & #3 + Critique 4 #6):
    //     living hero emoji enforcement, typed platformer pacing guidance,
    //     and VM pre-flight guards for setup timeLeftSec:0 & active-play death-counter rollback.
    // 21a. sanitizeHeroEmoji remaps inanimate shields/weapons/flags while keeping characters & vehicles
    assert.equal(sanitizeHeroEmoji("🛡️", "🦊"), "🤺");
    assert.equal(sanitizeHeroEmoji("⚔️", "🦊"), "🤺");
    assert.equal(sanitizeHeroEmoji("🗡️", "🦊"), "🤺");
    assert.equal(sanitizeHeroEmoji("🏴‍☠️", "🐸"), "🦜");
    assert.equal(sanitizeHeroEmoji("🚩", "🐸"), "🐸");
    assert.equal(sanitizeHeroEmoji("🏁", "🏎️"), "🏎️");
    assert.equal(sanitizeHeroEmoji("🏳️", null), null);
    assert.equal(sanitizeHeroEmoji("🦖", "🦊"), "🦖");
    assert.equal(sanitizeHeroEmoji("🐧", "🦊"), "🐧");
    assert.equal(sanitizeHeroEmoji("🏎️", "🦊"), "🏎️");

    // 21b. POST /api/level & POST /api/adapt remap inanimate hero props/flags + platformer prompt pacing
    let seenPlatformerSys = "";
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({
            answers: {
              is_kid_safe: { noul: 0.99 },
              best_engine: { choice: "platformer", confidence: 0.98 },
              sketch_complexity: { score: 0.2 }
            }
          })
        },
        interactions: {
          create: async params => {
            seenPlatformerSys = String(params.system_instruction || "");
            return {
              id: "int_pirate_flag_hero",
              output_text: makeLevelJson({
                gameMode: "platformer",
                heroEmoji: "🏴‍☠️",
                coinEmoji: "🪙",
                foeEmoji: "🦀",
                goalEmoji: "🏝️"
              })
            };
          }
        }
      }),
      async () => {
        const pfRes = await fetch(`${baseUrl}/api/level`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: "pirate island platformer jumping across ship masts" })
        });
        assert.equal(pfRes.status, 200);
        const pfData = await pfRes.json();
        assert.equal(pfData.sprites.hero, "🦜", "Pirate flag hero must remap to living pirate parrot 🦜");
        assert.ok(seenPlatformerSys.includes("14-18"), "Text-only platformer prompt should guide 14-18 cols");
        assert.ok(
          seenPlatformerSys.includes("at least 4 distinct staggered"),
          "Text-only platformer prompt should guide 4+ staggered ledges"
        );
      }
    );

    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({ answers: { is_kid_safe: { noul: 0.99 } } })
        },
        interactions: {
          create: async () => ({
            id: "int_knight_shield_adapt",
            output_text: JSON.stringify({
              grid: SAMPLE_GRID,
              physics: { speed: 1.0, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
              heroEmoji: "🛡️",
              hint: "Sir Knight is ready for adventure!",
              difficultyChange: "balanced"
            })
          })
        }
      }),
      async () => {
        const knRes = await fetch(`${baseUrl}/api/adapt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            grid: SAMPLE_GRID,
            gameMode: "platformer",
            sprites: { hero: "🐸", coin: "⭐", foe: "👾", goal: "🚩" },
            request: "turn my hero into a knight"
          })
        });
        assert.equal(knRes.status, 200);
        const knData = await knRes.json();
        assert.equal(knData.sprites?.hero, "🤺", "Coach shield heroEmoji 🛡️ must remap to fencer/knight 🤺");
      }
    );

    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        decisions: {
          create: async () => ({ answers: { is_kid_safe: { noul: 0.99 } } })
        },
        interactions: {
          create: async () => ({
            id: "int_plain_flag_adapt",
            output_text: JSON.stringify({
              grid: SAMPLE_GRID,
              physics: { speed: 1.0, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
              heroEmoji: "🚩",
              hint: "Ready to go!",
              difficultyChange: "balanced"
            })
          })
        }
      }),
      async () => {
        const flRes = await fetch(`${baseUrl}/api/adapt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            grid: SAMPLE_GRID,
            gameMode: "platformer",
            sprites: { hero: "🐸", coin: "⭐", foe: "👾", goal: "🚩" },
            request: "keep it fun"
          })
        });
        assert.equal(flRes.status, 200);
        const flData = await flRes.json();
        assert.equal(flData.sprites, undefined, "Plain flag 🚩 heroEmoji on /api/adapt must be ignored, keeping existing hero");
      }
    );

    // 21c. VM pre-flight rejects setup() sdk.hud({ timeLeftSec: 0 }) while allowing omitted or positive countdown
    const zeroTimerBug = sanitizeAndValidateArcadeCode(
      `function setup(sdk){
        sdk.state = { x: 100 };
        sdk.hud({ score: 0, total: 10, deaths: 0, timeLeftSec: 0 });
      }
      function tick(dt, i, sdk){
        sdk.clear('#fff');
        sdk.drawHero(100, 100, 28, 0);
      }`
    );
    assert.equal(zeroTimerBug.ok, false, "setup() passing timeLeftSec: 0 must fail VM pre-flight");
    assert.match(zeroTimerBug.reason, /timeLeftSec: 0/i);

    const positiveTimerOk = sanitizeAndValidateArcadeCode(
      `function setup(sdk){
        sdk.state = { t: 45 };
        sdk.hud({ score: 0, total: 10, deaths: 0, timeLeftSec: 45 });
      }
      function tick(dt, i, sdk){
        sdk.state.t = Math.max(0, sdk.state.t - dt);
        sdk.hud({ score: 0, total: 10, deaths: 0, timeLeftSec: Math.ceil(sdk.state.t) });
        sdk.clear('#fff');
        sdk.drawHero(100, 100, 28, 0);
      }`
    );
    assert.equal(positiveTimerOk.ok, true, `Positive countdown timer must pass VM pre-flight: ${positiveTimerOk.reason}`);

    // 21d. VM pre-flight rejects silent death-counter rollback during active play
    const silentResetBug = sanitizeAndValidateArcadeCode(
      `function setup(sdk){
        sdk.state = { f: 0 };
        sdk.hud({ score: 0, total: 10, deaths: 0 });
      }
      function tick(dt, i, sdk){
        sdk.state.f++;
        if (sdk.state.f === 4) sdk.hud({ score: 2, total: 10, deaths: 1 });
        if (sdk.state.f === 8) sdk.hud({ score: 0, total: 10, deaths: 0 });
        sdk.clear('#fff');
        sdk.drawHero(100, 100, 28, 0);
      }`
    );
    assert.equal(silentResetBug.ok, false, "Deaths dropping backwards during active play must fail VM pre-flight");
    assert.match(silentResetBug.reason, /deaths.*dropped backwards|sdk\.lose/i);

    // 22. Wave 3 Showcase Completeness, Genre Fallback Routing & ArcadeSDK 2.0 Spec
    __resetRateLimitForTest();

    // 22a. All 14 SAMPLE_LEVELS & all 7 custom showcase worlds validate cleanly + 5-stage VM checks
    assert.equal(SAMPLE_LEVELS.length, 14, "SAMPLE_LEVELS must contain all 14 showcase worlds");
    const wave3CustomIds = [
      "flappy-dragon",
      "four-in-a-row-ai",
      "othello-tactics-ai",
      "crystal-brick-breaker",
      "fruit-catcher",
      "manor-detective",
      "sunstone-runner"
    ];
    for (const id of wave3CustomIds) {
      const sample = SAMPLE_LEVELS.find(s => s.id === id);
      assert.ok(sample && sample.gameMode === "custom" && sample.customGame?.code, `Custom sample ${id} must exist`);
      const check = sanitizeAndValidateArcadeCode(sample.customGame.code, {
        grid: sample.grid,
        sprites: sample.sprites,
        theme: sample.theme,
        palette: sample.palette,
        forbidSketchWalls: true
      });
      assert.equal(
        check.ok,
        true,
        `Wave 3 custom showcase "${id}" must pass VM pre-flight: ${check.reason}`
      );
    }

    const makeWave3StageMockSdk = (sample, stg, diffOverride = null) => {
      const noop = () => {};
      const baseScale = 1 + (stg - 1) * 0.12;
      let lastHud = null;
      const mockCtx = {
        save: noop,
        restore: noop,
        translate: noop,
        scale: noop,
        rotate: noop,
        beginPath: noop,
        closePath: noop,
        moveTo: noop,
        lineTo: noop,
        arc: noop,
        ellipse: noop,
        rect: noop,
        roundRect: noop,
        fill: noop,
        stroke: noop,
        fillRect: noop,
        strokeRect: noop,
        clearRect: noop,
        fillText: noop,
        setLineDash: noop,
        measureText: str => ({ width: String(str || "").length * 7 }),
        createLinearGradient: () => ({ addColorStop: noop }),
        createRadialGradient: () => ({ addColorStop: noop }),
        fillStyle: "#000",
        strokeStyle: "#000",
        lineWidth: 1,
        globalAlpha: 1
      };
      const sdk = {
        width: 640,
        height: 420,
        ctx: mockCtx,
        level: stg,
        totalLevels: 5,
        difficultyScale: diffOverride ?? baseScale,
        time: 0,
        backdrop: null,
        hasCustomHero: false,
        sprites: sample.sprites,
        theme: sample.theme,
        palette: sample.palette,
        state: null,
        clear: noop,
        rect: noop,
        circle: noop,
        line: noop,
        text: noop,
        drawBlock3D: noop,
        shadow: noop,
        drawHero: noop,
        drawSprite: noop,
        drawBar: noop,
        particles: noop,
        burst: noop,
        shake: noop,
        flash: noop,
        popup: noop,
        sfx: noop,
        hud: h => {
          lastHud = h;
        },
        hurt: noop,
        win: noop,
        lose: noop,
        clamp: (v, min, max) => Math.max(min, Math.min(max, v)),
        lerp: (a, b, t) => a + (b - a) * t,
        rand: (min = 0, max = 1) => (min + max) * 0.5,
        dist: (a, b, x2, y2) =>
          typeof a === "object" && a && b
            ? Math.hypot(b.x - a.x, b.y - a.y)
            : Math.hypot(x2 - a, y2 - b),
        overlap: (ax, ay, ar, bx, by, br) =>
          typeof ax === "object" && ax && ay
            ? Math.hypot(ay.x - ax.x, ay.y - ax.y) < (ax.r || 0) + (ay.r || 0)
            : Math.hypot(bx - ax, by - ay) < ar + br,
        hitRect: (ax, ay, aw, ah, bx, by, bw, bh) =>
          typeof ax === "object" && ax && ay
            ? ax.x < ay.x + ay.w && ax.x + ax.w > ay.x && ax.y < ay.y + ay.h && ax.y + ax.h > ay.y
            : ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by,
        circleRect: (cx, cy, cr, rx, ry, rw, rh) => {
          const cObj = typeof cx === "object" && cx !== null;
          const px = cObj ? cx.x : cx;
          const py = cObj ? cx.y : cy;
          const pr = cObj ? cx.r : cr;
          const rObj = cObj ? cy : null;
          const bx = rObj ? rObj.x : rx;
          const by = rObj ? rObj.y : ry;
          const bw = rObj ? rObj.w : rw;
          const bh = rObj ? rObj.h : rh;
          const nx = Math.max(bx, Math.min(px, bx + bw));
          const ny = Math.max(by, Math.min(py, by + bh));
          return Math.hypot(px - nx, py - ny) <= pr;
        }
      };
      return { sdk, getLastHud: () => lastHud };
    };

    const othelloSample = SAMPLE_LEVELS.find(s => s.id === "othello-tactics-ai");
    assert.ok(othelloSample, "othello-tactics-ai sample must exist");
    assert.ok(othelloSample.customGame.code.length < 20000, "othello-tactics-ai code must stay compact");
    assert.equal(
      /[\u2600-\u27BF\u{1F300}-\u{1FAFF}]/u.test(othelloSample.customGame.code),
      false,
      "othello-tactics-ai code must have zero raw emojis"
    );
    for (let stg = 1; stg <= 5; stg++) {
      const { sdk: othSdk, getLastHud } = makeWave3StageMockSdk(othelloSample, stg);
      const othVm = vm.createContext({ Math, Array, Set, Map, Number, String, Boolean, Object, isFinite });
      vm.runInContext(othelloSample.customGame.code, othVm);
      othVm.setup(othSdk);
      assert.equal(othSdk.state.stage, stg, `Othello stage ${stg} state.stage`);
      assert.equal(othSdk.state.aiLevel, stg, `Othello stage ${stg} baseline aiLevel`);
      assert.equal(getLastHud()?.score, 2);
      assert.equal(getLastHud()?.total, 36);
      for (let f = 0; f < 30; f++) {
        othVm.tick(
          0.016,
          {
            left: false,
            right: false,
            up: false,
            down: false,
            action: f === 2,
            leftJustPressed: false,
            rightJustPressed: false,
            upJustPressed: false,
            downJustPressed: false,
            actionJustPressed: f === 2,
            pointer: { x: 320, y: 210, down: false, justPressed: false, justReleased: false }
          },
          othSdk
        );
      }
    }

    const brickSample = SAMPLE_LEVELS.find(s => s.id === "crystal-brick-breaker");
    assert.ok(brickSample, "crystal-brick-breaker sample must exist");
    assert.ok(brickSample.customGame.code.length < 18000, "crystal-brick-breaker code must stay compact (< 18000 chars)");
    assert.equal(
      /[\u2600-\u27BF\u{1F300}-\u{1FAFF}]/u.test(brickSample.customGame.code),
      false,
      "crystal-brick-breaker code must have zero raw emojis"
    );
    for (let stg = 1; stg <= 5; stg++) {
      const { sdk: brkSdk, getLastHud } = makeWave3StageMockSdk(brickSample, stg);
      const brkVm = vm.createContext({ Math, Array, Set, Map, Number, String, Boolean, Object, isFinite });
      vm.runInContext(brickSample.customGame.code, brkVm);
      brkVm.setup(brkSdk);
      assert.equal(brkSdk.state.stg, stg, `Crystal Brick Breaker stage ${stg}`);
      const hasSilver = brkSdk.state.bricks.some(b => b.maxHp === 2);
      const hasGold = brkSdk.state.bricks.some(b => b.maxHp === 3);
      if (stg >= 3) assert.equal(hasSilver, true, `Stage ${stg} must include 2-HP silver bricks`);
      if (stg >= 4) assert.equal(hasGold, true, `Stage ${stg} must include 3-HP gold fortress bricks`);
      for (let f = 0; f < 30; f++) {
        brkVm.tick(
          0.016,
          {
            left: false,
            right: f > 5,
            up: false,
            down: false,
            action: f === 1,
            leftJustPressed: false,
            rightJustPressed: f === 6,
            upJustPressed: false,
            downJustPressed: false,
            actionJustPressed: f === 1,
            pointer: { x: 320, y: 380, down: false, justPressed: false, justReleased: false }
          },
          brkSdk
        );
      }
      const hud = getLastHud();
      assert.equal(hud?.hp, 3, `Stage ${stg} must report hp: 3`);
      assert.equal(hud?.maxHp, 3, `Stage ${stg} must report maxHp: 3`);
      assert.equal(hud?.total, brkSdk.state.bricks.length, `Stage ${stg} total must match brick count`);
    }

    // 22b. Direct pickSampleFallback + POST /api/level fallback genre routing under simulated Gemini outage
    assert.equal(pickSampleFallback("auto", "othello reversi flip tactics").title, othelloSample.title);
    assert.equal(
      pickSampleFallback("auto", "connect 4 four in a row board game").title,
      SAMPLE_LEVELS.find(s => s.id === "four-in-a-row-ai").title
    );
    assert.equal(pickSampleFallback("auto", "brick breaker breakout paddle").title, brickSample.title);

    for (const [prompt, expectedId, expectedTitlePart] of [
      ["othello reversi flip tactics board", "othello-tactics-ai", "Othello"],
      ["connect four in a row board game", "four-in-a-row-ai", "Four-in-a-Row"],
      ["brick breaker breakout laser paddle", "crystal-brick-breaker", "Crystal Brick Breaker"]
    ]) {
      __resetRateLimitForTest();
      await withEnvAndFactory(
        { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
        () => ({
          decisions: {
            create: async () => ({
              answers: {
                is_kid_safe: { noul: 0.99 },
                best_engine: { choice: "custom", confidence: 0.96 },
                sketch_complexity: { score: 0.2 }
              }
            })
          },
          interactions: {
            create: async () => {
              throw new Error("Simulated Wave 3 custom outage");
            }
          }
        }),
        async () => {
          const fbRes = await fetch(`${baseUrl}/api/level`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ prompt, preferredMode: "auto" })
          });
          assert.equal(fbRes.status, 200);
          const fbData = await fbRes.json();
          const expectedSample = SAMPLE_LEVELS.find(s => s.id === expectedId);
          assert.equal(fbData.source, "sample");
          assert.equal(fbData.gameMode, "custom");
          assert.ok(
            fbData.title.includes(expectedTitlePart),
            `Fallback for "${prompt}" should match "${expectedTitlePart}", got "${fbData.title}"`
          );
          assert.equal(fbData.title, expectedSample.title);
        }
      );
    }

    // 22c. ARCADE_SDK_SPEC Wave 3 prompt hygiene: 11 procedural sdk.sfx voices + coachMult Stage 1-5 scaling
    for (const voice of ["place", "flip", "dash", "stomp"]) {
      assert.ok(
        ARCADE_SDK_SPEC.includes(`"${voice}"`),
        `ARCADE_SDK_SPEC must document "${voice}" procedural sdk.sfx voice`
      );
    }
    assert.ok(
      ARCADE_SDK_SPEC.includes("coachMult"),
      "ARCADE_SDK_SPEC must document coachMult Stage 1-5 scaling normalization"
    );

    console.log("[PASS] HTTP endpoints: POST /api/validate, /api/level safety, /api/adapt & /api/tts");
  } finally {
    server.close();
  }
}

testGridVerificationAndPlatformer();
testBoundingBoxesAndErrorRedaction();
await testBackupKeyFailover();
await testDeadLabKeysOpaque400Failover();
await testEscalationParallelHealingBadPhotoAndBoxes();
await testHttpValidateAndAdaptEndpoints();
console.log("ALL CHAT 6 UNIT TESTS PASSED");
