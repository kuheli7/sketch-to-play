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
  while (stat.size > 195 * 1024 && quality > 36) {
    quality -= 10;
    await page.screenshot({ path: filePath, type: "jpeg", quality, fullPage });
    stat = fs.statSync(filePath);
  }
  return { name, kb: Math.round(stat.size / 102.4) / 10 };
}

async function withSinglePage(browser, viewportCfg, fn) {
  const ctx = await browser.newContext(viewportCfg);
  const page = await ctx.newPage();
  const consoleErrors = [];
  const apiLog = [];

  page.on("console", m => {
    if (m.type() === "error") consoleErrors.push(m.text());
  });
  page.on("pageerror", e => consoleErrors.push(`pageerror: ${e.message}`));
  page.on("response", async res => {
    const u = res.url();
    const pathname = new URL(u).pathname;
    if (res.status() >= 400 || pathname.startsWith("/api/") || pathname.startsWith("/media/")) {
      let summary = null;
      if (
        pathname === "/api/level" ||
        pathname === "/api/adapt" ||
        pathname === "/api/validate" ||
        pathname === "/api/art" ||
        pathname === "/api/media/status"
      ) {
        try {
          const json = await res.json();
          summary = {
            title: json.title,
            gameMode: json.gameMode,
            fallbackGenre: json.fallbackGenre,
            theme: json.theme,
            twist: json.twist || null,
            palette: json.palette || null,
            source: json.source,
            model: json.model,
            buildMs: json.buildMs,
            decision: json.decision || null,
            verification: json.verification || null,
            changed: json.changed,
            heroBox: json.heroBox || null,
            goalBox: json.goalBox || null,
            customGenre: json.customGame?.genreLabel || null,
            customControls: json.customGame?.controlsHint || null,
            customCodeLen: json.customGame?.code?.length || 0,
            hint: json.hint || null,
            difficultyChange: json.difficultyChange || null,
            hasImageDataUrl: !!json.imageDataUrl,
            note: json.note || null
          };
        } catch {}
      } else if (pathname === "/api/tts") {
        summary = { contentType: res.headers()["content-type"] || null };
      }
      apiLog.push({ status: res.status(), method: res.request().method(), url: pathname, summary });
    }
  });

  try {
    return await fn(page, consoleErrors, apiLog);
  } finally {
    await page.close().catch(() => {});
    await ctx.close().catch(() => {});
  }
}

async function inspectStageLayout(page) {
  return page.evaluate(() => {
    const vis = el => {
      if (!el) return false;
      const st = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return st.display !== "none" && st.visibility !== "hidden" && !el.hidden && Number(st.opacity) > 0.01 && r.width > 0 && r.height > 0;
    };
    const rectOf = selOrEl => {
      const el = typeof selOrEl === "string" ? document.querySelector(selOrEl) : selOrEl;
      if (!el || !vis(el)) return null;
      const r = el.getBoundingClientRect();
      return {
        x: Math.round(r.x),
        y: Math.round(r.y),
        w: Math.round(r.width),
        h: Math.round(r.height),
        right: Math.round(r.right),
        bottom: Math.round(r.bottom)
      };
    };
    const txt = sel => document.querySelector(sel)?.innerText?.trim().replace(/\s+/g, " ") || null;
    const iframe = document.querySelector("iframe");
    return {
      viewport: { w: window.innerWidth, h: window.innerHeight },
      bodyClass: document.body.className,
      fullscreenActive: !!document.fullscreenElement,
      activeScreens: [...document.querySelectorAll(".screen.active")].map(s => s.id),
      startOverlayVisible: vis(document.querySelector("#stageStartOverlay")),
      startTitle: txt("#stageStartTitle"),
      startMode: txt("#stageStartMode"),
      startStory: txt("#stageStartStory"),
      startTwist: txt("#stageStartTwist"),
      listenBtnRect: rectOf("#stageListenBtn"),
      canvasRect: rectOf("#playCanvas"),
      iframeRect: rectOf(iframe),
      hudBarRect: rectOf(".hud-bar, #hudBar, .play-hud"),
      hudValues: {
        coins: txt("#hudCoins"),
        deaths: txt("#hudDeaths"),
        time: txt("#hudTime"),
        extra: txt("#hudExtra")
      },
      toolbarButtons: [...document.querySelectorAll(".play-toolbar button, .stage-tools button, .circle-tool-btn")]
        .filter(vis)
        .map(b => ({ id: b.id, text: b.innerText.trim(), rect: rectOf(b) })),
      dpadRect: rectOf("#dpad, .dpad, .touch-pad, .controls-row"),
      actionBtnRect: rectOf('[data-testid="action-btn"]'),
      coachDrawerVisible: vis(document.querySelector("#coachCard, .coach-card, #coachPanel")),
      coachRect: rectOf("#coachCard, .coach-card, #coachPanel"),
      winSheetVisible: vis(document.querySelector("#winSheet")),
      winSheetRect: rectOf("#winSheet"),
      winSheetButtons: [...document.querySelectorAll("#winSheet button")]
        .filter(vis)
        .map(b => ({ id: b.id, text: b.innerText.trim(), rect: rectOf(b) })),
      backdropImgSrc: document.querySelector("#stageBackdropImg")?.getAttribute("src") || null,
      scene3dChildren: document.querySelector("#stageScene3d")?.children?.length || 0
    };
  });
}

async function inspectScreen2(page) {
  return page.evaluate(() => {
    const vis = el => {
      if (!el) return false;
      const st = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return st.display !== "none" && st.visibility !== "hidden" && !el.hidden && r.width > 0 && r.height > 0;
    };
    const rectOf = sel => {
      const el = document.querySelector(sel);
      if (!el || !vis(el)) return null;
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom) };
    };
    const txt = sel => document.querySelector(sel)?.innerText?.trim().replace(/\s+/g, " ") || null;
    return {
      viewport: { w: window.innerWidth, h: window.innerHeight },
      decisionText: txt("#decisionCard"),
      solverBadge: txt("#solverBadge"),
      heroBadgeVisible: vis(document.querySelector("#heroCutoutBadge")),
      heroBadgeText: txt("#heroCutoutBadge"),
      selectedMode: document.querySelector("#editModeSelect")?.value || null,
      stampBoardVisible: vis(document.querySelector("#stampBoard")),
      stampBoardRect: rectOf("#stampBoard"),
      playBtnRect: rectOf('[data-testid="play-level"]'),
      remixButtons: [...document.querySelectorAll("#screen2 .remix-chip, #screen2 [data-remix-mode], #remixBar button")]
        .filter(vis)
        .map(b => ({ text: b.innerText.trim(), mode: b.dataset?.remixMode || b.dataset?.mode || null }))
    };
  });
}

async function playGame20s(page, mode) {
  const start = Date.now();
  const timeline = [];
  let iter = 0;
  while (Date.now() - start < 20000) {
    iter++;
    if (mode === "platformer") {
      await page.keyboard.down("ArrowRight");
      await page.keyboard.press("Space");
      await page.waitForTimeout(420);
      await page.keyboard.press("ArrowUp");
      await page.waitForTimeout(320);
      await page.keyboard.up("ArrowRight");
      await page.keyboard.down("ArrowLeft");
      await page.keyboard.press("Space");
      await page.waitForTimeout(260);
      await page.keyboard.up("ArrowLeft");
    } else if (mode === "racer") {
      await page.keyboard.down("ArrowUp");
      await page.waitForTimeout(450);
      await page.keyboard.down("ArrowRight");
      await page.waitForTimeout(300);
      await page.keyboard.up("ArrowRight");
      await page.keyboard.press("Space");
      await page.waitForTimeout(350);
      await page.keyboard.down("ArrowLeft");
      await page.waitForTimeout(280);
      await page.keyboard.up("ArrowLeft");
      await page.keyboard.up("ArrowUp");
    } else if (mode === "blaster") {
      await page.keyboard.down("ArrowRight");
      await page.keyboard.press("Space");
      await page.waitForTimeout(250);
      await page.keyboard.press("Space");
      await page.waitForTimeout(250);
      await page.keyboard.up("ArrowRight");
      await page.keyboard.down("ArrowUp");
      await page.keyboard.press("Space");
      await page.waitForTimeout(250);
      await page.keyboard.up("ArrowUp");
      await page.keyboard.down("ArrowLeft");
      await page.keyboard.press("Space");
      await page.waitForTimeout(250);
      await page.keyboard.up("ArrowLeft");
    } else {
      // Custom arcade (detective / catcher / runner) or maze: mix arrows, Space, and canvas/iframe clicks!
      await page.keyboard.down("ArrowRight");
      await page.keyboard.press("Space");
      await page.waitForTimeout(320);
      await page.keyboard.up("ArrowRight");
      await page.keyboard.down("ArrowUp");
      await page.waitForTimeout(260);
      await page.keyboard.up("ArrowUp");
      await page.keyboard.down("ArrowLeft");
      await page.keyboard.press("Space");
      await page.waitForTimeout(320);
      await page.keyboard.up("ArrowLeft");
      await page.keyboard.down("ArrowDown");
      await page.waitForTimeout(260);
      await page.keyboard.up("ArrowDown");
      // Also click inside the iframe/canvas in case custom game uses pointer/flashlight clicks
      const target = await page.evaluate(() => {
        const el = document.querySelector("iframe") || document.querySelector("#playCanvas");
        if (!el) return null;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return null;
        return { x: r.x + r.width * (0.25 + Math.random() * 0.5), y: r.y + r.height * (0.25 + Math.random() * 0.5) };
      });
      if (target) {
        await page.mouse.move(target.x, target.y);
        await page.mouse.click(target.x, target.y).catch(() => {});
      }
    }

    if (iter % 4 === 0) {
      const snap = await page.evaluate(() => {
        const txt = s => document.querySelector(s)?.innerText?.trim() || null;
        const winEl = document.querySelector("#winSheet");
        const winVis = winEl ? getComputedStyle(winEl).display !== "none" && !winEl.hidden && winEl.offsetHeight > 0 : false;
        return {
          coins: txt("#hudCoins"),
          deaths: txt("#hudDeaths"),
          time: txt("#hudTime"),
          extra: txt("#hudExtra"),
          winVis,
          winTitle: txt("#winTitle")
        };
      });
      timeline.push({ tSec: Math.round((Date.now() - start) / 1000), ...snap });
    }
  }
  return timeline;
}

async function runZeroBuildStageAndSamplesCheck(browser, results) {
  // Check Drift Racer & Space Blaster & Flappy on Stage (0 live Gemini /api/level builds!)
  results.sampleStagePhone = await withSinglePage(
    browser,
    { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    async (page, consoleErrors, apiLog) => {
      const shots = [];
      await page.goto(LIVE_URL, { waitUntil: "domcontentloaded", timeout: 25000 });
      await page.waitForSelector('[data-testid="sample-card"]', { timeout: 15000 });
      await page.waitForTimeout(300);

      // Click Drift Racer sample (index 1) -> lands on Screen 2 -> click Play Game to open Stage!
      await page.locator('[data-testid="sample-card"]').nth(1).click();
      await page.waitForTimeout(400);
      await page.click('[data-testid="play-level"]');
      await page.waitForTimeout(500);

      const stageStartLayout = await inspectStageLayout(page);
      shots.push(await saveShot(page, "c2-13-racer-stage-start-phone.jpg"));

      // Dismiss start overlay by tapping it
      if (stageStartLayout.startOverlayVisible) {
        await page.click("#stageStartOverlay");
      } else {
        await page.keyboard.press("Space");
      }
      await page.waitForTimeout(800);
      await page.keyboard.down("ArrowUp");
      await page.waitForTimeout(900);
      await page.keyboard.up("ArrowUp");
      const stagePlayingLayout = await inspectStageLayout(page);
      shots.push(await saveShot(page, "c2-14-racer-stage-play-phone.jpg"));

      // Open Stage Coach Drawer on phone
      if (await page.locator("#stageCoachToggleBtn").isVisible().catch(() => false)) {
        await page.click("#stageCoachToggleBtn", { timeout: 5000 }).catch(() => {});
        await page.waitForTimeout(400);
        shots.push(await saveShot(page, "c2-15-racer-stage-coach-phone.jpg"));
      }
      const stageCoachLayout = await inspectStageLayout(page);

      // Dismiss Coach Drawer if open (scrim intercepts top-right buttons while drawer is open)
      const coachClose = page.locator("#coachDrawerCloseBtn, .coach-drawer-close").first();
      if (await coachClose.isVisible().catch(() => false)) {
        await coachClose.click({ timeout: 4000 }).catch(() => {});
      } else {
        await page.keyboard.press("Escape").catch(() => {});
      }
      await page.waitForTimeout(350);

      // Exit Stage via #stageExitBtn
      if (await page.locator("#stageExitBtn").isVisible().catch(() => false)) {
        await page.click("#stageExitBtn", { timeout: 5000 }).catch(async () => {
          await page.keyboard.press("Escape").catch(() => {});
        });
        await page.waitForTimeout(400);
      }
      const afterExitLayout = await inspectStageLayout(page);
      shots.push(await saveShot(page, "c2-16-racer-after-stage-exit-phone.jpg"));

      return { stageStartLayout, stagePlayingLayout, stageCoachLayout, afterExitLayout, consoleErrors, apiLog, shots };
    }
  );

  // Desktop Sample Check: Space Blaster + Flappy Arcade Stage + Screen 2 mode switch (/api/validate)
  results.sampleStageDesktop = await withSinglePage(
    browser,
    { viewport: { width: 1280, height: 800 } },
    async (page, consoleErrors, apiLog) => {
      const shots = [];
      await page.goto(LIVE_URL, { waitUntil: "domcontentloaded", timeout: 25000 });
      await page.waitForSelector('[data-testid="more-modes"]', { timeout: 15000 });
      await page.click('[data-testid="more-modes"]');
      await page.waitForTimeout(300);

      // Click Space Blaster sample (index 4)
      await page.locator('[data-testid="sample-card"]').nth(4).click();
      await page.waitForTimeout(400);
      await page.click('[data-testid="play-level"]');
      await page.waitForTimeout(500);
      const blasterStageStart = await inspectStageLayout(page);
      shots.push(await saveShot(page, "c2-17-blaster-stage-start-desktop.jpg"));

      // Dismiss start overlay
      await page.keyboard.press("Space");
      await page.waitForTimeout(900);
      await page.keyboard.press("Space");
      await page.waitForTimeout(500);
      const blasterStagePlay = await inspectStageLayout(page);
      shots.push(await saveShot(page, "c2-18-blaster-stage-play-desktop.jpg"));

      // Exit Stage -> check normal Play screen -> go Home -> open Flappy Arcade in Stage!
      await page.click("#stageExitBtn");
      await page.waitForTimeout(350);
      await page.click("#nav1");
      await page.waitForTimeout(300);
      await page.locator('[data-testid="sample-card"]').nth(3).click();
      await page.waitForTimeout(350);
      await page.click('[data-testid="play-level"]');
      await page.waitForTimeout(500);

      const flappyStageAt500ms = await inspectStageLayout(page);
      shots.push(await saveShot(page, "c2-19-flappy-stage-start-desktop.jpg"));
      // Wait 2.2s on Stage Start screen without touching anything! Does custom Flappy stay frozen?
      await page.waitForTimeout(2200);
      const flappyStageAfterIdle = await inspectStageLayout(page);

      // Start Flappy & flap a few times
      await page.keyboard.press("Space");
      await page.waitForTimeout(500);
      await page.keyboard.press("Space");
      await page.waitForTimeout(600);
      const flappyStagePlay = await inspectStageLayout(page);
      shots.push(await saveShot(page, "c2-20-flappy-stage-play-desktop.jpg"));

      return {
        blasterStageStart,
        blasterStagePlay,
        flappyStageAt500ms,
        flappyStageAfterIdle,
        flappyStagePlay,
        consoleErrors,
        apiLog,
        shots
      };
    }
  );
}

async function runLiveBuild(browser, cfg) {
  return withSinglePage(
    browser,
    { viewport: { width: cfg.width, height: cfg.height }, isMobile: !!cfg.isMobile, hasTouch: !!cfg.hasTouch },
    async (page, consoleErrors, apiLog) => {
      const shots = [];
      const out = { id: cfg.id, viewport: `${cfg.width}x${cfg.height}`, input: cfg.file || cfg.prompt, shots, consoleErrors, apiLog };

      try {
        await page.goto(LIVE_URL, { waitUntil: "domcontentloaded", timeout: 25000 });
        await page.waitForSelector("#openCreateBtn", { timeout: 15000 });
        await page.click("#openCreateBtn");
        await page.waitForTimeout(300);

        const t0 = Date.now();
        if (cfg.file) {
          await page.locator('[data-testid="upload-input"]').setInputFiles(path.resolve(cfg.file));
        } else {
          await page.fill("#ideaInput", cfg.prompt);
          await page.click("#ideaOnlyBtn");
        }

        await page.waitForTimeout(1200);
        shots.push(await saveShot(page, `${cfg.prefix}-generating.jpg`));

        await page.locator('[data-testid="play-level"]').waitFor({ state: "visible", timeout: 90000 });
        out.wallBuildMs = Date.now() - t0;
        await page.waitForTimeout(400);

        out.screen2 = await inspectScreen2(page);
        shots.push(await saveShot(page, `${cfg.prefix}-review.jpg`));
        shots.push(await saveShot(page, `${cfg.prefix}-review-full.jpg`, true));

        // Click Play Game -> enters Full-Screen Game Stage!
        await page.click('[data-testid="play-level"]');
        await page.waitForTimeout(500);
        out.stageStart = await inspectStageLayout(page);
        shots.push(await saveShot(page, `${cfg.prefix}-stage-start.jpg`));

        // Optional: test Listen TTS button on stage start if requested
        if (cfg.testListen && (await page.locator("#stageListenBtn").isVisible().catch(() => false))) {
          const tListen = Date.now();
          await page.click("#stageListenBtn");
          await page.waitForResponse(r => r.url().includes("/api/tts"), { timeout: 20000 }).catch(() => {});
          await page.waitForTimeout(500);
          out.listenElapsedMs = Date.now() - tListen;
        }

        // Wait 2.0s idle on Start Screen to verify game stays paused
        await page.waitForTimeout(2000);
        out.stageAfter2sIdle = await page.evaluate(() => ({
          startOverlayStillVisible: (() => {
            const el = document.querySelector("#stageStartOverlay");
            return el ? getComputedStyle(el).display !== "none" && !el.hidden && el.offsetHeight > 0 : false;
          })(),
          hudTime: document.querySelector("#hudTime")?.innerText?.trim() || null,
          hudDeaths: document.querySelector("#hudDeaths")?.innerText?.trim() || null
        }));

        // Start game!
        if (out.stageAfter2sIdle.startOverlayStillVisible) {
          await page.click("#stageStartOverlay").catch(() => {});
          await page.waitForTimeout(250);
        }
        await page.keyboard.press("Space");
        await page.waitForTimeout(400);
        out.stageActive = await inspectStageLayout(page);
        shots.push(await saveShot(page, `${cfg.prefix}-play-active.jpg`));

        const mode = apiLog.find(r => r.url === "/api/level")?.summary?.gameMode || "custom";
        out.playTimeline = await playGame20s(page, mode);
        out.stageAfter20s = await inspectStageLayout(page);
        shots.push(await saveShot(page, `${cfg.prefix}-play-after20s.jpg`));

        // Test Stage Coach Drawer & /api/adapt
        if (cfg.coachRequest) {
          // If winSheet is open, note whether stageCoachToggleBtn or shareBtn is reachable, then close or use Coach
          if (out.stageAfter20s.winSheetVisible) {
            shots.push(await saveShot(page, `${cfg.prefix}-winsheet.jpg`));
            // Try clicking #winExitBtn or #winRestartBtn if needed to access Coach drawer
            const keepBtn = page.locator("#winKeepPlayingBtn, #winRestartBtn").first();
            if (await keepBtn.isVisible().catch(() => false)) {
              await keepBtn.click().catch(() => {});
              await page.waitForTimeout(300);
            }
          }
          const coachToggle = page.locator("#stageCoachToggleBtn");
          if (await coachToggle.isVisible().catch(() => false)) {
            await coachToggle.click({ timeout: 5000 }).catch(() => {});
            await page.waitForTimeout(350);
            shots.push(await saveShot(page, `${cfg.prefix}-coach-drawer.jpg`));
          }
          const reqInput = page.locator("#coachRequestInput");
          if (await reqInput.isVisible().catch(() => false)) {
            const tCoach = Date.now();
            await reqInput.fill(cfg.coachRequest);
            await page.click("#coachRequestBtn", { timeout: 5000 }).catch(() => {});
            await page.waitForResponse(r => r.url().includes("/api/adapt"), { timeout: 60000 }).catch(() => {});
            await page.waitForTimeout(600);
            out.coachWallMs = Date.now() - tCoach;
            out.afterCoach = await inspectStageLayout(page);
            shots.push(await saveShot(page, `${cfg.prefix}-after-coach.jpg`));
          }
          // Ensure Coach drawer is closed before Share / Exit
          if (await page.locator("#coachDrawerScrim").isVisible().catch(() => false)) {
            const closeBtn = page.locator("#coachDrawerCloseBtn, .coach-drawer-close").first();
            if (await closeBtn.isVisible().catch(() => false)) {
              await closeBtn.click({ timeout: 4000 }).catch(() => {});
            } else {
              await page.keyboard.press("Escape").catch(() => {});
            }
            await page.waitForTimeout(300);
          }
        }

        // Test Share QR inside Stage!
        if (cfg.testShare) {
          // Dismiss winSheet if open so Share is clickable
          if (await page.locator("#winSheet").isVisible().catch(() => false)) {
            const wClose = page.locator("#winKeepPlayingBtn, #winRestartBtn").first();
            if (await wClose.isVisible().catch(() => false)) {
              await wClose.click({ timeout: 4000 }).catch(() => {});
              await page.waitForTimeout(250);
            }
          }
          const shareBtn = page.locator("#shareBtn");
          if (await shareBtn.isVisible().catch(() => false)) {
            await shareBtn.click({ timeout: 5000 }).catch(() => {});
            await page.waitForTimeout(700);
            out.shareModal = await page.evaluate(() => ({
              hash: window.location.hash,
              hashPrefix: window.location.hash.slice(0, 12),
              hashLen: window.location.hash.length,
              modalText: document.querySelector("#qrModal")?.innerText?.trim().replace(/\s+/g, " ") || null,
              hasQrSvg: !!document.querySelector("#qrModal svg, #qrModal img, #qrModal canvas")
            }));
            shots.push(await saveShot(page, `${cfg.prefix}-share-qr.jpg`));
            const qrClose = page.locator("#qrCloseBtn, #qrModal button").first();
            if (await qrClose.isVisible().catch(() => false)) {
              await qrClose.click({ timeout: 4000 }).catch(() => {});
            } else {
              await page.keyboard.press("Escape").catch(() => {});
            }
            await page.waitForTimeout(300);
          }
        }

        // Exit Stage!
        const exitBtn = page.locator("#stageExitBtn");
        if (await exitBtn.isVisible().catch(() => false)) {
          await exitBtn.click({ timeout: 5000 }).catch(async () => {
            await page.keyboard.press("Escape").catch(() => {});
          });
          await page.waitForTimeout(400);
        } else {
          await page.keyboard.press("Escape").catch(() => {});
          await page.waitForTimeout(400);
        }
        out.afterStageExit = await inspectStageLayout(page);
        shots.push(await saveShot(page, `${cfg.prefix}-after-exit.jpg`));
      } catch (err) {
        out.fatalError = err.message;
      }

      return out;
    }
  );
}

async function testSharedLinkOpen(browser, shareHash) {
  if (!shareHash || shareHash.length < 8) return null;
  return withSinglePage(
    browser,
    { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    async (page, consoleErrors, apiLog) => {
      await page.goto(`${LIVE_URL}/${shareHash}`, { waitUntil: "domcontentloaded", timeout: 25000 });
      await page.waitForTimeout(1200);
      const shot = await saveShot(page, "c2-25-shared-link-open-phone.jpg");
      const state = await inspectStageLayout(page);
      const hasCustomIframe = await page.evaluate(() => {
        const ifr = document.querySelector("iframe");
        if (!ifr) return false;
        const r = ifr.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
      return { shot, state, hasCustomIframe, consoleErrors, apiLog };
    }
  );
}

async function main() {
  const summary = { startedAt: new Date().toISOString(), sampleStagePhone: null, sampleStageDesktop: null, builds: [], sharedLinkCheck: null };
  const browser = await chromium.launch({ channel: "chrome", headless: true });

  try {
    console.log("[Step 1/6] Zero-build Full-Screen Game Stage checks on Phone & Desktop...");
    await runZeroBuildStageAndSamplesCheck(browser, summary);

    console.log("[Step 2/6] Live Build 1 (Phone 390x844 — Photo upload samples/2-kid-rough-doodle.png)...");
    summary.builds.push(
      await runLiveBuild(browser, {
        id: "b1-photo-rough-doodle-phone",
        prefix: "c2-21-b1-photo-phone",
        width: 390,
        height: 844,
        isMobile: true,
        hasTouch: true,
        file: "samples/2-kid-rough-doodle.png",
        coachRequest: "add glowing firefly coins and make me faster"
      })
    );

    console.log("[Step 3/6] Live Build 2 (Phone 390x844 — Typed famous-genre endless runner idea)...");
    summary.builds.push(
      await runLiveBuild(browser, {
        id: "b2-temple-runner-phone",
        prefix: "c2-22-b2-runner-phone",
        width: 390,
        height: 844,
        isMobile: true,
        hasTouch: true,
        prompt: "temple runner sprinting across crumbling jungle bridges and jumping over lava traps",
        coachRequest: "add double jump pads and extra golden idols"
      })
    );

    console.log("[Step 4/6] Live Build 3 (Desktop 1280x800 — Typed kid-safe cartoon blaster idea + TTS Listen)...");
    summary.builds.push(
      await runLiveBuild(browser, {
        id: "b3-water-blaster-desktop",
        prefix: "c2-23-b3-blaster-desktop",
        width: 1280,
        height: 800,
        prompt: "space squid splashing neon paintballs at grumpy asteroid robots in zero gravity",
        testListen: true,
        coachRequest: "give me faster paintball blasters and an extra shield"
      })
    );

    console.log("[Step 5/6] Live Build 4 (Desktop 1280x800 — Typed detective flashlight custom game + QR Share)...");
    const b4 = await runLiveBuild(browser, {
      id: "b4-detective-desktop",
      prefix: "c2-24-b4-detective-desktop",
      width: 1280,
      height: 800,
      prompt: "detective game where I sweep a flashlight in a cozy attic to find hidden clues before midnight",
      coachRequest: "make my flashlight beam wider and add a friendly ghost clue",
      testShare: true
    });
    summary.builds.push(b4);

    if (b4.shareModal?.hash) {
      console.log("[Step 6/6] Verifying QR shared link open on Phone 390x844...");
      summary.sharedLinkCheck = await testSharedLinkOpen(browser, b4.shareModal.hash);
    }
  } finally {
    await browser.close().catch(() => {});
  }

  summary.finishedAt = new Date().toISOString();
  fs.writeFileSync(path.resolve("reviews/tools/critique-0338-summary.json"), JSON.stringify(summary, null, 2));
  console.log("Critique 0338 live run finished! Summary saved to reviews/tools/critique-0338-summary.json");
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
