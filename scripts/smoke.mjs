import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function parseArgs(argv) {
  let port = Number(process.env.npm_config_port) || 8090;
  let live = process.env.npm_config_live === "true";
  let outDir = path.join(ROOT, "test-results");
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--live") {
      live = true;
    } else if (arg === "--port" && argv[i + 1]) {
      port = Number(argv[++i]) || port;
    } else if (arg.startsWith("--port=")) {
      port = Number(arg.split("=")[1]) || port;
    } else if (arg === "--out" && argv[i + 1]) {
      outDir = path.resolve(ROOT, argv[++i]);
    } else if (/^\d{4,5}$/.test(arg)) {
      port = Number(arg);
    }
  }
  return { port, live, outDir };
}

function slugify(str) {
  return String(str || "item")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "item";
}

async function waitForServer(baseUrl, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/healthz`);
      if (res.ok) return;
    } catch {
      // Server still booting
    }
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error(`Server at ${baseUrl} did not respond to /healthz within ${timeoutMs}ms`);
}

async function holdKey(page, key, ms) {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
}

async function exercisePlayControls(page) {
  await page.waitForTimeout(250);
  await holdKey(page, "ArrowRight", 450);
  await holdKey(page, "ArrowUp", 350);
  await holdKey(page, "Space", 350);
  await holdKey(page, "ArrowDown", 350);
  await holdKey(page, "ArrowLeft", 400);
  await holdKey(page, "Space", 250);
  await page.waitForTimeout(200);
}

async function expandMoreModesIfPresent(page) {
  const moreBtn = page.locator('[data-testid="more-modes"]');
  if ((await moreBtn.count()) > 0) {
    const first = moreBtn.first();
    if (await first.isVisible().catch(() => false)) {
      await first.click();
      await page.waitForTimeout(200);
    }
  }
}

async function runViewportSuite(browser, baseUrl, viewport, outDir, errors, { runLive }) {
  const sizeName = viewport.name;
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height }
  });
  const page = await context.newPage();

  const attachErrorListeners = label => {
    page.removeAllListeners("console");
    page.removeAllListeners("pageerror");
    page.on("console", msg => {
      if (msg.type() === "error") {
        const loc = msg.location()?.url ? ` (${msg.location().url})` : "";
        errors.push(`[${sizeName}:${label}] console.error: ${msg.text()}${loc}`);
      }
    });
    page.on("pageerror", err => {
      errors.push(`[${sizeName}:${label}] pageerror: ${err.message}`);
    });
  };

  try {
    // 1. Landing page
    attachErrorListeners("landing");
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 20000 });
    await page.waitForSelector('[data-testid="sample-card"]', { timeout: 15000 });
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(outDir, `${sizeName}-landing.png`), fullPage: true });

    await expandMoreModesIfPresent(page);
    const sampleCards = page.locator('[data-testid="sample-card"]');
    const sampleCount = await sampleCards.count();
    if (sampleCount === 0) {
      errors.push(`[${sizeName}:landing] No [data-testid="sample-card"] elements found`);
      return;
    }

    const sampleMeta = [];
    for (let i = 0; i < sampleCount; i++) {
      const card = sampleCards.nth(i);
      const id = (await card.getAttribute("data-sample-id")) || `sample-${i + 1}`;
      const mode = (await card.getAttribute("data-sample-mode")) || "";
      sampleMeta.push({
        index: i,
        slug: slugify(id || mode || `sample-${i + 1}`)
      });
    }

    console.log(`[smoke:${sizeName}] Found ${sampleCount} sample cards`);

    // 2. Visit Screen 2 and Play screen for every sample card
    for (const item of sampleMeta) {
      attachErrorListeners(`sample-${item.slug}`);
      await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 20000 });
      await page.waitForSelector('[data-testid="sample-card"]', { timeout: 15000 });
      await expandMoreModesIfPresent(page);

      const card = page.locator('[data-testid="sample-card"]').nth(item.index);
      await card.scrollIntoViewIfNeeded();
      await card.click();

      const playBtn = page.locator('[data-testid="play-level"]');
      await playBtn.waitFor({ state: "visible", timeout: 10000 });
      await page.waitForTimeout(250);
      await page.screenshot({
        path: path.join(outDir, `${sizeName}-${item.slug}-screen2.png`),
        fullPage: true
      });

      await playBtn.click();
      const actionBtn = page.locator('[data-testid="action-btn"]');
      await actionBtn.waitFor({ state: "visible", timeout: 10000 });
      await exercisePlayControls(page);
      await page.screenshot({
        path: path.join(outDir, `${sizeName}-${item.slug}-play.png`),
        fullPage: true
      });
      console.log(`[smoke:${sizeName}] Verified sample: ${item.slug}`);
    }

    // 3. Check print.html on desktop
    if (sizeName === "desktop") {
      attachErrorListeners("print");
      await page.goto(`${baseUrl}/print.html`, { waitUntil: "domcontentloaded", timeout: 15000 });
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(outDir, `${sizeName}-print.png`), fullPage: true });
      console.log(`[smoke:${sizeName}] Verified print.html`);
    }

    // 4. Optional --live upload test
    if (runLive) {
      attachErrorListeners("live-upload");
      const sketchPath = path.join(ROOT, "samples", "2-kid-rough-doodle.png");
      if (!fs.existsSync(sketchPath)) {
        errors.push(`[${sizeName}:live-upload] Missing sample sketch: ${sketchPath}`);
      } else {
        await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 20000 });
        await page.waitForSelector('[data-testid="upload-input"]', { state: "attached", timeout: 15000 });
        console.log(`[smoke:${sizeName}] Uploading samples/2-kid-rough-doodle.png through live flow...`);
        await page.locator('[data-testid="upload-input"]').setInputFiles(sketchPath);

        const playBtn = page.locator('[data-testid="play-level"]');
        await playBtn.waitFor({ state: "visible", timeout: 60000 });
        await page.waitForTimeout(350);
        await page.screenshot({
          path: path.join(outDir, `${sizeName}-live-screen2.png`),
          fullPage: true
        });

        await playBtn.click();
        await page.locator('[data-testid="action-btn"]').waitFor({ state: "visible", timeout: 10000 });
        await exercisePlayControls(page);
        await page.screenshot({
          path: path.join(outDir, `${sizeName}-live-play.png`),
          fullPage: true
        });
        console.log(`[smoke:${sizeName}] Verified live upload flow`);
      }
    }
  } finally {
    await context.close();
  }
}

async function main() {
  const { port, live, outDir } = parseArgs(process.argv.slice(2));
  const baseUrl = `http://127.0.0.1:${port}`;
  fs.mkdirSync(outDir, { recursive: true });

  console.log(`[smoke] Starting server on port ${port} (live=${live})...`);
  const serverProc = spawn(process.execPath, [path.join(ROOT, "server.js")], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"]
  });

  serverProc.stderr.on("data", chunk => {
    const text = String(chunk || "").trim();
    if (text) console.error(`[server] ${text}`);
  });

  const errors = [];
  let browser = null;

  try {
    await waitForServer(baseUrl);
    console.log(`[smoke] Server ready at ${baseUrl}`);

    browser = await chromium.launch({ channel: "chrome", headless: true });

    const viewports = [
      { name: "desktop", width: 1280, height: 800 },
      { name: "phone", width: 390, height: 844 }
    ];

    for (const vp of viewports) {
      await runViewportSuite(browser, baseUrl, vp, outDir, errors, {
        runLive: live && vp.name === "desktop"
      });
    }
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    if (!serverProc.killed) {
      serverProc.kill();
    }
  }

  console.log("\n=== SMOKE TEST SUMMARY ===");
  console.log(`Screenshots saved to: ${outDir}`);
  console.log(`Errors: ${errors.length}`);
  if (errors.length > 0) {
    for (const e of errors) console.error(`  - ${e}`);
    process.exitCode = 1;
  } else {
    console.log("ALL SMOKE CHECKS PASSED");
  }
}

main().catch(err => {
  console.error("[smoke] Fatal error:", err);
  process.exit(1);
});
