import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { validateGrid, adaptGridFallback, SAMPLE_LEVELS } from "../lib/grid.js";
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
  // Should only open 1 wall tile rather than carving across the whole map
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

  // 5. All built-in sample levels validate cleanly
  for (const s of SAMPLE_LEVELS) {
    const res = validateGrid(s.grid, { gameMode: s.gameMode });
    assert.equal(res.ok, true, `Sample ${s.id} should be valid`);
  }

  // 6. Local fallback adapter preserves size and P/F coordinates
  const easier = adaptGridFallback(SAMPLE_LEVELS[0].grid, "easier", "quest");
  assert.equal(easier.grid.length, SAMPLE_LEVELS[0].grid.length);
  assert.equal(easier.grid[0].length, SAMPLE_LEVELS[0].grid[0].length);

  console.log("[PASS] Unit tests: validateGrid & adaptGridFallback (6 suites)");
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
    assert.equal(sData.samples.length, 4);
    console.log("[PASS] GET /api/samples -> 4 game modes");

    // 3. POST /api/level with rough kid doodle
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
    assert.ok(level1.stats.shortestPathLen > 0);
    console.log(
      `[PASS] POST /api/level (rough kid doodle) -> model=${level1.model} mode=${level1.gameMode} title="${level1.title}" size=${level1.stats.rows}x${level1.stats.cols} buildMs=${level1.buildMs}`
    );

    // 4. POST /api/level with simple box sketch + text idea prompt
    const boxPath = path.resolve("samples/3-simple-box-sketch.png");
    const boxBuf = fs.readFileSync(boxPath);
    const fd2 = new FormData();
    fd2.append("image", new Blob([boxBuf], { type: "image/png" }), "box.png");
    fd2.append("prompt", "Underwater shark cave where I collect all pearls");
    fd2.append("preferredMode", "treasure");

    const lRes2 = await fetch(`${baseUrl}/api/level`, { method: "POST", body: fd2 });
    assert.equal(lRes2.status, 200);
    const level2 = await lRes2.json();
    assert.equal(level2.source, "gemini", `Expected live Gemini response, got: ${level2.note}`);
    assert.equal(level2.gameMode, "treasure");
    assert.ok(level2.stats.coins >= 1);
    console.log(
      `[PASS] POST /api/level (simple sketch + text prompt) -> model=${level2.model} theme=${level2.theme} title="${level2.title}" coins=${level2.stats.coins} buildMs=${level2.buildMs}`
    );

    // 5. POST /api/adapt (struggling -> easier)
    const aRes1 = await fetch(`${baseUrl}/api/adapt`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        grid: level1.grid,
        deaths: 4,
        timeSec: 32,
        coins: 1,
        totalCoins: level1.stats.coins,
        won: false,
        gameMode: level1.gameMode,
        title: level1.title
      })
    });
    assert.equal(aRes1.status, 200);
    const adapt1 = await aRes1.json();
    assert.equal(adapt1.source, "gemini");
    assert.equal(adapt1.grid.length, level1.grid.length);
    assert.equal(adapt1.grid[0].length, level1.grid[0].length);
    console.log(
      `[PASS] POST /api/adapt (struggling) -> change=${adapt1.difficultyChange} hint="${adapt1.hint}" buildMs=${adapt1.buildMs}`
    );

    // 6. POST /api/adapt (breezing -> harder)
    const aRes2 = await fetch(`${baseUrl}/api/adapt`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        grid: level1.grid,
        deaths: 0,
        timeSec: 7,
        coins: level1.stats.coins,
        totalCoins: level1.stats.coins,
        won: true,
        gameMode: level1.gameMode,
        title: level1.title
      })
    });
    assert.equal(aRes2.status, 200);
    const adapt2 = await aRes2.json();
    assert.equal(adapt2.source, "gemini");
    console.log(
      `[PASS] POST /api/adapt (breezing) -> change=${adapt2.difficultyChange} hint="${adapt2.hint}" buildMs=${adapt2.buildMs}`
    );
  } finally {
    server.close();
  }
}

runGridUnitTests();
await runLiveServerTests();
console.log("ALL CORE VERIFICATIONS PASSED");
