import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import vm from "node:vm";
import { validateGrid, adaptGridFallback, SAMPLE_LEVELS } from "../lib/grid.js";
import { sanitizeAndValidateArcadeCode } from "../lib/gemini.js";
import { app } from "../server.js";

function runGridUnitTests() {
  // 1. Normalization + rectangular padding + border addition
  const r1 = validateGrid(["p..o", ".#f", ".x."]);
  assert.equal(r1.ok, true);
  assert.ok(r1.grid.length >= 5 && r1.grid[0].length >= 5);
  assert.equal(r1.grid.join("").split("P").length - 1, 1);
  assert.equal(r1.grid.join("").split("F").length - 1, 1);

  // 2. 0-1 BFS minimal wall opening when F is completely walled off
  const walled = [
    "########",
    "#P.#..F#",
    "#..#...#",
    "#..#...#",
    "########"
  ];
  const r2 = validateGrid(walled);
  assert.equal(r2.ok, true);
  assert.ok(r2.stats.shortestPathLen > 0);
  const wallCountBefore = walled.join("").split("#").length - 1;
  const wallCountAfter = r2.grid.join("").split("#").length - 1;
  assert.equal(wallCountBefore - wallCountAfter, 1);

  // 3. Treasure mode ensures coins exist and are reachable
  const noCoins = [
    "#######",
    "#P#..F#",
    "#.#...#",
    "#.....#",
    "#######"
  ];
  const r3 = validateGrid(noCoins, { gameMode: "treasure" });
  assert.equal(r3.ok, true);
  assert.ok(r3.stats.coins >= 1);

  // 4. Spawn safety removes foe right next to P
  const spawnDanger = [
    "#######",
    "#Px..F#",
    "#.....#",
    "#.....#",
    "#######"
  ];
  const r4 = validateGrid(spawnDanger);
  assert.equal(r4.ok, true);
  assert.equal(r4.grid[1][2], ".");

  // 5. Genre-specific checks: racer, platformer, blaster
  const boxedStart = [
    "#######",
    "#P#..F#",
    "###...#",
    "#.....#",
    "#######"
  ];
  const rRacer = validateGrid(boxedStart, { gameMode: "racer" });
  assert.equal(rRacer.ok, true);

  const rPlat = validateGrid(
    [
      "#######",
      "#.....#",
      "#.#..F#",
      "#P#...#",
      "#######"
    ],
    { gameMode: "platformer" }
  );
  assert.equal(rPlat.ok, true);
  assert.equal(rPlat.grid[2][1], ".");

  const rBlaster = validateGrid(
    [
      "#######",
      "#P...F#",
      "#.....#",
      "#.....#",
      "#######"
    ],
    { gameMode: "blaster" }
  );
  assert.equal(rBlaster.ok, true);
  assert.ok(rBlaster.stats.enemies >= 1);

  // 6. All sample levels validate & custom sample code compiles cleanly
  assert.ok(SAMPLE_LEVELS.length >= 7);
  for (const s of SAMPLE_LEVELS) {
    const res = validateGrid(s.grid, {
      gameMode: s.gameMode === "custom" ? s.fallbackGenre || "quest" : s.gameMode
    });
    assert.equal(res.ok, true, `Sample ${s.id} should be valid`);
    if (s.customGame?.code) {
      const syntax = sanitizeAndValidateArcadeCode(s.customGame.code);
      assert.equal(syntax.ok, true, `Sample ${s.id} customGame syntax should compile`);
      new vm.Script(syntax.code);
    }
  }

  // 7. Local fallback adapter preserves size and P/F coordinates
  const easier = adaptGridFallback(SAMPLE_LEVELS[0].grid, "easier", "racer");
  assert.equal(easier.grid.length, SAMPLE_LEVELS[0].grid.length);
  assert.equal(easier.grid[0].length, SAMPLE_LEVELS[0].grid[0].length);

  console.log("[PASS] Unit tests: validateGrid (all genres), sample ArcadeSDK syntax & adaptGridFallback");
}

async function runLiveServerTests() {
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. /healthz
    const hRes = await fetch(`${baseUrl}/healthz`);
    assert.equal(hRes.status, 200);
    assert.equal(await hRes.text(), "ok");
    console.log("[PASS] GET /healthz -> ok");

    // 2. /api/samples
    const sRes = await fetch(`${baseUrl}/api/samples`);
    assert.equal(sRes.status, 200);
    const sData = await sRes.json();
    assert.ok(sData.samples.length >= 6);
    console.log(`[PASS] GET /api/samples -> ${sData.samples.length} multi-genre samples`);

    // 3. POST /api/level with rough kid doodle (auto mode + Decision 1)
    const roughPath = path.resolve("samples/2-kid-rough-doodle.png");
    const roughBuf = fs.readFileSync(roughPath);
    const fd1 = new FormData();
    fd1.append("image", new Blob([roughBuf], { type: "image/png" }), "doodle.png");
    fd1.append("preferredMode", "auto");

    const lRes1 = await fetch(`${baseUrl}/api/level`, { method: "POST", body: fd1 });
    assert.equal(lRes1.status, 200);
    const level1 = await lRes1.json();
    assert.equal(level1.source, "gemini", `Expected live Gemini response, got: ${level1.note}`);
    assert.ok(Array.isArray(level1.grid) && level1.grid.length >= 5);
    assert.ok(level1.decision, "Expected decision routing metadata");
    console.log(
      `[PASS] POST /api/level (rough doodle, auto) -> decision=${level1.decision.source}:${level1.decision.bestEngine}(${level1.decision.confidence}) model=${level1.model} mode=${level1.gameMode} buildMs=${level1.buildMs}`
    );

    // 4. POST /api/level with Racing prompt (auto mode -> racer)
    const boxPath = path.resolve("samples/3-simple-box-sketch.png");
    const boxBuf = fs.readFileSync(boxPath);
    const fd2 = new FormData();
    fd2.append("image", new Blob([boxBuf], { type: "image/png" }), "track.png");
    fd2.append("prompt", "F1 drift racing track with turbo boost pads and oil slicks");
    fd2.append("preferredMode", "auto");

    const lRes2 = await fetch(`${baseUrl}/api/level`, { method: "POST", body: fd2 });
    assert.equal(lRes2.status, 200);
    const level2 = await lRes2.json();
    assert.equal(level2.source, "gemini", `Expected live Gemini response, got: ${level2.note}`);
    assert.equal(level2.gameMode, "racer", `Expected racer mode, got: ${level2.gameMode}`);
    assert.ok(level2.physics && typeof level2.physics.speed === "number");
    console.log(
      `[PASS] POST /api/level (Drift Racer auto-routed) -> model=${level2.model} theme=${level2.theme} laps=${level2.physics.laps} title="${level2.title}" buildMs=${level2.buildMs}`
    );

    // 5. POST /api/level with Custom Any-Game prompt (Brick Breaker -> gemini-4-neon + valid JS)
    const fd3 = new FormData();
    fd3.append("image", new Blob([boxBuf], { type: "image/png" }), "brick.png");
    fd3.append("prompt", "Brick Breaker paddle bouncing a ball to smash colorful blocks");
    fd3.append("preferredMode", "custom");

    const lRes3 = await fetch(`${baseUrl}/api/level`, { method: "POST", body: fd3 });
    assert.equal(lRes3.status, 200);
    const level3 = await lRes3.json();
    assert.equal(level3.source, "gemini", `Expected live Gemini response, got: ${level3.note}`);
    if (level3.gameMode === "custom") {
      assert.ok(level3.customGame?.code, "Expected customGame.code in custom mode");
      new vm.Script(level3.customGame.code);
      console.log(
        `[PASS] POST /api/level (Custom Any-Game) -> model=${level3.model} genre="${level3.customGame.genreLabel}" codeChars=${level3.customGame.code.length} buildMs=${level3.buildMs}`
      );
    } else {
      console.log(
        `[PASS] POST /api/level (Custom Any-Game graceful fallback) -> model=${level3.model} mode=${level3.gameMode} buildMs=${level3.buildMs}`
      );
    }

    // 6. POST /api/adapt with stateful previousInteractionId
    const aRes1 = await fetch(`${baseUrl}/api/adapt`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        grid: level2.grid,
        deaths: 4,
        timeSec: 32,
        coins: 1,
        totalCoins: level2.stats.coins,
        won: false,
        gameMode: level2.gameMode,
        title: level2.title,
        previousInteractionId: level2.interactionId || null,
        physics: level2.physics
      })
    });
    assert.equal(aRes1.status, 200);
    const adapt1 = await aRes1.json();
    assert.equal(adapt1.source, "gemini");
    assert.equal(adapt1.grid.length, level2.grid.length);
    assert.equal(adapt1.grid[0].length, level2.grid[0].length);
    console.log(
      `[PASS] POST /api/adapt (stateful Coach on racer) -> change=${adapt1.difficultyChange} hint="${adapt1.hint}" buildMs=${adapt1.buildMs}`
    );
  } finally {
    server.close();
  }
}

runGridUnitTests();
await runLiveServerTests();
console.log("ALL HYBRID ANY-GAME VERIFICATIONS PASSED");
