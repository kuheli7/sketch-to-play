import assert from "node:assert/strict";
import http from "node:http";
import { CONFIG } from "../config.js";
import { validateGrid, checkPlatformerReachability, SAMPLE_LEVELS } from "./grid.js";
import {
  generateLevelFromSketch,
  adaptLevelWithCoach,
  transcribeIdeaAudio,
  sanitizeBoundingBox,
  isKeyAuthError,
  safeErrorMessage,
  getActiveKeySlot,
  __setClientFactoryForTest,
  __resetKeySlotForTest
} from "./gemini.js";
import { app } from "../server.js";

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
    theme: "pastel",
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
  const prevBackup = process.env.GEMINI_API_KEY_BACKUP;
  __resetKeySlotForTest();
  __setClientFactoryForTest(factory);
  if ("GEMINI_API_KEY" in envPatch) {
    if (envPatch.GEMINI_API_KEY === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = envPatch.GEMINI_API_KEY;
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

  // 4. All built-in sample levels validate with verification.solvable = true
  for (const s of SAMPLE_LEVELS) {
    const mode = s.gameMode === "custom" ? s.fallbackGenre || "quest" : s.gameMode;
    const res = validateGrid(s.grid, { gameMode: mode });
    assert.equal(res.ok, true, `Sample ${s.id} ok`);
    assert.equal(res.verification.solvable, true, `Sample ${s.id} solvable`);
    assert.ok(res.verification.pathLength > 0);
  }

  console.log("[PASS] Grid verification & platformer reachability solver");
}

function testBoundingBoxesAndErrorRedaction() {
  assert.deepEqual(sanitizeBoundingBox([10, 20, 200, 300]), [10, 20, 200, 300]);
  assert.equal(sanitizeBoundingBox([]), null);
  assert.equal(sanitizeBoundingBox([500, 500, 400, 600]), null); // inverted
  assert.equal(sanitizeBoundingBox([10, 10, 15, 15]), null); // too tiny
  assert.equal(sanitizeBoundingBox([0, 0, 1000, 1000]), null); // whole page

  assert.equal(isKeyAuthError({ status: 401, message: "Unauthorized" }), true);
  assert.equal(isKeyAuthError({ status: 403, message: "PERMISSION_DENIED" }), true);
  assert.equal(isKeyAuthError(new Error("API_KEY_INVALID: key disabled")), true);
  assert.equal(isKeyAuthError({ status: 429, message: "Rate limit" }), false);
  assert.equal(isKeyAuthError({ status: 503, message: "Unavailable" }), false);

  const redacted = safeErrorMessage(new Error("Bad key AIzaSyFakeExampleSecret1234567890"));
  assert.ok(!redacted.includes("AIzaSyFakeExampleSecret"), "Key pattern must be redacted");
  assert.ok(redacted.includes("[REDACTED]"));

  console.log("[PASS] Bounding box validation & key auth/redaction helpers");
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
  let genStart = 0;
  await withEnvAndFactory(
    { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
    () => ({
      decisions: {
        create: async () => {
          decisionStart = Date.now();
          await new Promise(r => setTimeout(r, 60));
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
          await new Promise(r => setTimeout(r, 60));
          return { id: "int_par_1", output_text: makeLevelJson({ gameMode: "racer" }) };
        }
      }
    }),
    async () => {
      const t0 = Date.now();
      await generateLevelFromSketch({
        imageBuffer: Buffer.from("fake-png"),
        imageMimeType: "image/png",
        preferredMode: "racer"
      });
      const elapsed = Date.now() - t0;
      assert.ok(Math.abs(genStart - decisionStart) < 40, "Decision and generation must start in parallel");
      assert.ok(elapsed < 115, `Parallel call should finish faster than sequential (${elapsed}ms)`);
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

  console.log("[PASS] Escalation, parallel routing, kid-safety, bad photos, self-healing & adapt request");
}

async function testHttpValidateAndAdaptEndpoints() {
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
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
        assert.equal(aData.verification.solvable, true);
        assert.equal(aData.decision.keySlot, "primary");
        assert.equal(aData.decision.modelUsed, CONFIG.PRIMARY_MODEL);
        assert.equal(aData.physics.speed, 1.4);
      }
    );

    // 5. POST /api/tts empty text -> 400; valid text -> binary audio/wav & JSON modes
    const tEmpty = await fetch(`${baseUrl}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "   " })
    });
    assert.equal(tEmpty.status, 400);

    const fakeWavBytes = Buffer.from("RIFF\x24\x00\x00\x00WAVEfakeaudio");
    await withEnvAndFactory(
      { GEMINI_API_KEY: "test-primary-key", GEMINI_API_KEY_BACKUP: undefined },
      () => ({
        interactions: {
          create: async params => {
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

    console.log("[PASS] HTTP endpoints: POST /api/validate, POST /api/adapt & POST /api/tts");
  } finally {
    server.close();
  }
}

testGridVerificationAndPlatformer();
testBoundingBoxesAndErrorRedaction();
await testBackupKeyFailover();
await testEscalationParallelHealingBadPhotoAndBoxes();
await testHttpValidateAndAdaptEndpoints();
console.log("ALL CHAT 6 UNIT TESTS PASSED");
