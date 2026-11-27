import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const LIVE_URL = "https://sketch-to-play-232627067329.asia-south1.run.app";
const OUT_DIR = path.resolve("reviews/shots");
fs.mkdirSync(OUT_DIR, { recursive: true });

async function saveShot(page, name, fullPage = false) {
  const filePath = path.join(OUT_DIR, name);
  let quality = fullPage ? 72 : 80;
  await page.screenshot({ path: filePath, type: "jpeg", quality, fullPage });
  let stat = fs.statSync(filePath);
  while (stat.size > 195 * 1024 && quality > 40) {
    quality -= 12;
    await page.screenshot({ path: filePath, type: "jpeg", quality, fullPage });
    stat = fs.statSync(filePath);
  }
  return { name, kb: Math.round(stat.size / 102.4) / 10 };
}

async function playFor20Seconds(page, modeHint) {
  const start = Date.now();
  const hudSnapshots = [];
  let step = 0;
  while (Date.now() - start < 20000) {
    step++;
    // Mix keyboard inputs suitable for platformer, racer, blaster, arcade, and maze
    if (modeHint === "platformer") {
      await page.keyboard.down("ArrowRight");
      await page.keyboard.press("Space");
      await page.waitForTimeout(450);
      await page.keyboard.press("ArrowUp");
      await page.waitForTimeout(350);
      await page.keyboard.up("ArrowRight");
      await page.keyboard.down("ArrowLeft");
      await page.keyboard.press("Space");
      await page.waitForTimeout(300);
      await page.keyboard.up("ArrowLeft");
    } else if (modeHint === "racer") {
      await page.keyboard.down("ArrowUp");
      await page.waitForTimeout(500);
      await page.keyboard.down("ArrowRight");
      await page.waitForTimeout(350);
      await page.keyboard.up("ArrowRight");
      await page.keyboard.press("Space");
      await page.waitForTimeout(350);
      await page.keyboard.down("ArrowLeft");
      await page.waitForTimeout(300);
      await page.keyboard.up("ArrowLeft");
      await page.keyboard.up("ArrowUp");
    } else {
      // Custom arcade / blaster / maze
      await page.keyboard.down("ArrowRight");
      await page.keyboard.press("Space");
      await page.waitForTimeout(400);
      await page.keyboard.up("ArrowRight");
      await page.keyboard.down("ArrowLeft");
      await page.keyboard.press("Space");
      await page.waitForTimeout(400);
      await page.keyboard.up("ArrowLeft");
      await page.keyboard.press("ArrowUp");
      await page.waitForTimeout(250);
      await page.keyboard.press("ArrowDown");
      await page.waitForTimeout(250);
    }

    if (step % 4 === 0) {
      const snap = await page.evaluate(() => {
        const txt = sel => document.querySelector(sel)?.innerText?.trim() || null;
        const winVisible = (() => {
          const el = document.querySelector("#winSheet");
          if (!el) return false;
          const st = getComputedStyle(el);
          return st.display !== "none" && st.visibility !== "hidden" && !el.hidden && el.offsetHeight > 0;
        })();
        return {
          coins: txt("#hudCoins"),
          deaths: txt("#hudDeaths"),
          time: txt("#hudTime"),
          extra: txt("#hudExtra"),
          winVisible,
          winTitle: txt("#winTitle")
        };
      });
      hudSnapshots.push({ elapsedSec: Math.round((Date.now() - start) / 1000), ...snap });
    }
  }
  return hudSnapshots;
}

async function inspectReviewScreen(page) {
  return page.evaluate(() => {
    const vis = el => {
      if (!el) return false;
      const st = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return st.display !== "none" && st.visibility !== "hidden" && r.width > 0 && r.height > 0;
    };
    const rectOf = sel => {
      const el = document.querySelector(sel);
      if (!el || !vis(el)) return null;
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom) };
    };
    const txt = sel => document.querySelector(sel)?.innerText?.trim().replace(/\s+/g, " ") || null;
    return {
      viewportH: window.innerHeight,
      title: txt("#reviewTitle") || txt("h1, h2"),
      decisionCardText: txt("#decisionCard"),
      solverBadge: txt("#solverBadge"),
      selectedMode: document.querySelector("#editModeSelect")?.value || null,
      stampBoardVisible: vis(document.querySelector("#stampBoard")),
      stampBoardRect: rectOf("#stampBoard"),
      playBtnRect: rectOf('[data-testid="play-level"]'),
      hasStageOverlay: !!document.querySelector("#gameStage, .game-stage, [data-testid='game-stage']")
    };
  });
}

async function runZeroBuildDeadButtonChecks(browser, report) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(LIVE_URL, { waitUntil: "domcontentloaded", timeout: 25000 });
  await page.waitForSelector("#openCreateBtn", { timeout: 15000 });
  await page.waitForTimeout(350);

  // Check what clicking nav2 (2. Review) and nav3 (3. Play) does on fresh load before any game exists!
  const beforeScreen = await page.evaluate(() => [...document.querySelectorAll(".screen.active")].map(s => s.id));
  await page.click("#nav2");
  await page.waitForTimeout(350);
  const afterNav2 = await page.evaluate(() => ({
    activeScreens: [...document.querySelectorAll(".screen.active")].map(s => s.id),
    toast: document.querySelector("#toast")?.innerText?.trim() || "",
    nav2Disabled: document.querySelector("#nav2")?.disabled || false
  }));
  await saveShot(page, "08-fresh-nav2-click-phone.jpg");

  await page.click("#nav3");
  await page.waitForTimeout(350);
  const afterNav3 = await page.evaluate(() => ({
    activeScreens: [...document.querySelectorAll(".screen.active")].map(s => s.id),
    toast: document.querySelector("#toast")?.innerText?.trim() || "",
    nav3Disabled: document.querySelector("#nav3")?.disabled || false
  }));

  // Reload and check the 3 step tiles on Home: Sketch, Generate, Play
  await page.goto(LIVE_URL, { waitUntil: "domcontentloaded", timeout: 25000 });
  await page.waitForSelector("#tileGenerateBtn", { timeout: 15000 });
  await page.click("#tileGenerateBtn");
  await page.waitForTimeout(300);
  const afterTileGenerate = await page.evaluate(() => ({
    activeScreens: [...document.querySelectorAll(".screen.active")].map(s => s.id),
    scrollY: Math.round(window.scrollY)
  }));

  report.zeroBuildChecks = { beforeScreen, afterNav2, afterNav3, afterTileGenerate };
  await ctx.close();
}

async function runSingleBuild(browser, cfg, report) {
  const ctx = await browser.newContext({
    viewport: { width: cfg.width, height: cfg.height },
    isMobile: cfg.isMobile || false,
    hasTouch: cfg.hasTouch || false
  });
  const page = await ctx.newPage();
  const consoleErrors = [];
  const apiResponses = [];

  page.on("console", m => {
    if (m.type() === "error") consoleErrors.push(m.text());
  });
  page.on("pageerror", e => consoleErrors.push(`pageerror: ${e.message}`));
  page.on("response", async res => {
    const u = res.url();
    if (u.includes("/api/level") || u.includes("/api/adapt") || u.includes("/api/validate") || u.includes("/api/art")) {
      let json = null;
      try {
        json = await res.json();
      } catch {}
      // Strip customGame.code or grid bulk to keep log clean, never log headers/keys
      const safeSummary = json
        ? {
            title: json.title,
            gameMode: json.gameMode,
            theme: json.theme,
            hasTwist: !!json.twist,
            twist: json.twist || null,
            hasPalette: !!json.palette,
            source: json.source,
            model: json.model,
            buildMs: json.buildMs,
            decision: json.decision,
            verification: json.verification,
            heroBox: json.heroBox || null,
            goalBox: json.goalBox || null,
            customGenre: json.customGame?.genreLabel || null,
            customControls: json.customGame?.controlsHint || null,
            customCodeLen: json.customGame?.code?.length || 0,
            hint: json.hint || null,
            difficultyChange: json.difficultyChange || null
          }
        : null;
      apiResponses.push({ url: new URL(u).pathname, status: res.status(), summary: safeSummary });
    }
  });

  const entry = {
    id: cfg.id,
    viewport: `${cfg.width}x${cfg.height}`,
    kind: cfg.kind,
    input: cfg.prompt || cfg.file,
    shots: [],
    consoleErrors,
    apiResponses
  };

  try {
    await page.goto(LIVE_URL, { waitUntil: "domcontentloaded", timeout: 25000 });
    await page.waitForSelector("#openCreateBtn", { timeout: 15000 });
    await page.click("#openCreateBtn");
    await page.waitForTimeout(300);

    const tBuildStart = Date.now();
    if (cfg.file) {
      await page.locator('[data-testid="upload-input"]').setInputFiles(path.resolve(cfg.file));
    } else {
      await page.fill("#ideaInput", cfg.prompt);
      await page.click("#ideaOnlyBtn");
    }

    // Capture Generating screen mid-flight
    await page.waitForTimeout(1200);
    entry.shots.push(await saveShot(page, `${cfg.prefix}-generating.jpg`));

    // Wait for Review screen Play button
    await page.locator('[data-testid="play-level"]').waitFor({ state: "visible", timeout: 90000 });
    entry.wallBuildMs = Date.now() - tBuildStart;
    await page.waitForTimeout(400);

    entry.reviewInfo = await inspectReviewScreen(page);
    entry.shots.push(await saveShot(page, `${cfg.prefix}-review.jpg`));
    entry.shots.push(await saveShot(page, `${cfg.prefix}-review-full.jpg`, true));

    // Launch Play
    await page.click('[data-testid="play-level"]');
    await page.waitForTimeout(500);

    // Check if there is a start screen or if game immediately starts ticking!
    entry.playInitialState = await page.evaluate(() => {
      const vis = el => {
        if (!el) return false;
        const st = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return st.display !== "none" && st.visibility !== "hidden" && r.width > 0 && r.height > 0;
      };
      const canvas = document.querySelector("#playCanvas");
      const iframe = document.querySelector("iframe");
      const activeVisual = iframe && vis(iframe) ? iframe : canvas;
      const r = activeVisual ? activeVisual.getBoundingClientRect() : null;
      return {
        hasStartOverlay: !!document.querySelector(".start-overlay, #startOverlay, #stageStart"),
        isFullScreenStage: document.body.classList.contains("is-stage") || !!document.querySelector("#gameStage"),
        hudTimeAt500ms: document.querySelector("#hudTime")?.innerText?.trim() || null,
        boardRect: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null,
        viewport: { w: window.innerWidth, h: window.innerHeight }
      };
    });
    entry.shots.push(await saveShot(page, `${cfg.prefix}-play-start.jpg`));

    // Wait 2.2s without touching anything to see if timer/deaths advance before first input!
    await page.waitForTimeout(2200);
    entry.afterIdle2s = await page.evaluate(() => ({
      hudTime: document.querySelector("#hudTime")?.innerText?.trim() || null,
      hudDeaths: document.querySelector("#hudDeaths")?.innerText?.trim() || null
    }));

    const actualMode = entry.apiResponses.find(r => r.url === "/api/level")?.summary?.gameMode || "custom";

    // Play for 20 seconds!
    entry.hudTimeline = await playFor20Seconds(page, actualMode);
    entry.shots.push(await saveShot(page, `${cfg.prefix}-play-after20s.jpg`));

    // Test Fullscreen button on desktop if visible
    const fullBtn = page.locator("#fullscreenBtn");
    if (await fullBtn.isVisible().catch(() => false)) {
      await fullBtn.click().catch(() => {});
      await page.waitForTimeout(400);
      entry.afterFullscreenClick = await page.evaluate(() => ({
        fullscreenElement: !!document.fullscreenElement,
        bodyClasses: document.body.className
      }));
      entry.shots.push(await saveShot(page, `${cfg.prefix}-fullscreen.jpg`));
      await page.keyboard.press("Escape").catch(() => {});
      await page.waitForTimeout(300);
    }

    // Test Coach!
    if (cfg.coachRequest) {
      const coachStart = Date.now();
      // Dismiss winSheet if open so we can also test Coach panel cleanly
      const winClose = page.locator("#winKeepPlayingBtn, #winRestartBtn").first();
      if (await winClose.isVisible().catch(() => false)) {
        await winClose.click().catch(() => {});
        await page.waitForTimeout(250);
      }
      await page.locator("#coachRequestInput").scrollIntoViewIfNeeded();
      await page.fill("#coachRequestInput", cfg.coachRequest);
      await page.click("#coachRequestBtn");
      // Wait for /api/adapt response
      await page.waitForResponse(r => r.url().includes("/api/adapt"), { timeout: 60000 }).catch(() => {});
      await page.waitForTimeout(600);
      entry.coachWallMs = Date.now() - coachStart;
      entry.coachHintAfter = await page.evaluate(() => document.querySelector("#coachHint, .coach-hint")?.innerText?.trim() || null);
      entry.shots.push(await saveShot(page, `${cfg.prefix}-after-coach.jpg`));
    }

    // Test Share modal on one build
    if (cfg.testShare) {
      await page.locator("#shareBtn").scrollIntoViewIfNeeded();
      await page.click("#shareBtn");
      await page.waitForTimeout(400);
      entry.shareInfo = await page.evaluate(() => ({
        modalText: document.querySelector("#qrModal")?.innerText?.trim().replace(/\s+/g, " ") || null,
        hasSvg: !!document.querySelector("#qrModal svg"),
        hashLen: window.location.hash.length,
        hashPrefix: window.location.hash.slice(0, 12)
      }));
      entry.shots.push(await saveShot(page, `${cfg.prefix}-share-qr.jpg`));
      await page.keyboard.press("Escape");
      await page.waitForTimeout(250);
    }

    // Test Exit / Back button
    await page.click("#backBtn");
    await page.waitForTimeout(350);
    entry.afterExitScreen = await page.evaluate(() => [...document.querySelectorAll(".screen.active")].map(s => s.id));
  } catch (err) {
    entry.fatalError = err.message;
  } finally {
    await ctx.close();
  }

  report.builds.push(entry);
}

async function main() {
  const report = { startedAt: new Date().toISOString(), zeroBuildChecks: null, builds: [] };
  const browser = await chromium.launch({ channel: "chrome", headless: true });

  try {
    console.log("[1/5] Zero-build dead-button & navigation checks...");
    await runZeroBuildDeadButtonChecks(browser, report);

    console.log("[2/5] Build 1 (Phone 390x844 - Photo build from samples/3-simple-box-sketch.png)...");
    await runSingleBuild(
      browser,
      {
        id: "build1-photo-phone",
        prefix: "10-b1-photo-phone",
        width: 390,
        height: 844,
        isMobile: true,
        hasTouch: true,
        kind: "photo",
        file: "samples/3-simple-box-sketch.png",
        coachRequest: "make me faster and add more coins"
      },
      report
    );

    console.log("[3/5] Build 2 (Phone 390x844 - Typed obby/platformer idea)...");
    await runSingleBuild(
      browser,
      {
        id: "build2-obby-phone",
        prefix: "11-b2-obby-phone",
        width: 390,
        height: 844,
        isMobile: true,
        hasTouch: true,
        kind: "idea-obby",
        prompt: "lava floor obby parkour where I jump across moving clouds to rescue a puppy",
        testShare: true
      },
      report
    );

    console.log("[4/5] Build 3 (Desktop 1280x800 - Typed custom catcher game)...");
    await runSingleBuild(
      browser,
      {
        id: "build3-catcher-desktop",
        prefix: "12-b3-catcher-desktop",
        width: 1280,
        height: 800,
        kind: "idea-catcher",
        prompt: "hungry frog catching falling boba pearls while dodging spicy chilies",
        coachRequest: "make the frog bigger and add golden boba worth bonus points",
        testShare: true
      },
      report
    );

    console.log("[5/5] Build 4 (Desktop 1280x800 - Typed scooter racer idea)...");
    await runSingleBuild(
      browser,
      {
        id: "build4-scooter-desktop",
        prefix: "13-b4-scooter-desktop",
        width: 1280,
        height: 800,
        kind: "idea-racer",
        prompt: "pizza delivery scooter racing through busy city streets",
        coachRequest: "add extra turbo boosts on the straightaways"
      },
      report
    );
  } finally {
    await browser.close();
  }

  report.finishedAt = new Date().toISOString();
  fs.writeFileSync(path.resolve("reviews/tools/last-run-summary.json"), JSON.stringify(report, null, 2));
  console.log("DONE! Summary written to reviews/tools/last-run-summary.json");
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
