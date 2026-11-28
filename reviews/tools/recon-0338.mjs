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
  while (stat.size > 195 * 1024 && quality > 38) {
    quality -= 10;
    await page.screenshot({ path: filePath, type: "jpeg", quality, fullPage });
    stat = fs.statSync(filePath);
  }
  return { name, kb: Math.round(stat.size / 102.4) / 10 };
}

async function withSinglePage(browser, viewport, fn) {
  const ctx = await browser.newContext(viewport);
  const page = await ctx.newPage();
  const consoleErrors = [];
  const netEvents = [];
  page.on("console", m => {
    if (m.type() === "error" || m.type() === "warning") {
      consoleErrors.push(`[${m.type()}] ${m.text()}`);
    }
  });
  page.on("pageerror", e => consoleErrors.push(`[pageerror] ${e.message}`));
  page.on("response", res => {
    const u = res.url();
    if (res.status() >= 400 || u.includes("/api/") || u.includes("/media/") || u.includes("scene3d") || u.includes("three")) {
      netEvents.push({ status: res.status(), method: res.request().method(), url: new URL(u).pathname });
    }
  });
  try {
    return await fn(page, consoleErrors, netEvents);
  } finally {
    await page.close().catch(() => {});
    await ctx.close().catch(() => {});
  }
}

async function main() {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const recon = { timestamp: new Date().toISOString(), phone: null, desktop: null };

  try {
    // 1. Phone 390x844 Recon: Home, Create, SketchPad, Sample -> Stage/Review
    recon.phone = await withSinglePage(
      browser,
      { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
      async (page, consoleErrors, netEvents) => {
        const shots = [];
        const t0 = Date.now();
        await page.goto(LIVE_URL, { waitUntil: "networkidle", timeout: 30000 });
        const loadMs = Date.now() - t0;
        await page.waitForTimeout(500);

        shots.push(await saveShot(page, "c2-01-home-phone.jpg"));
        shots.push(await saveShot(page, "c2-01-home-phone-full.jpg", true));

        const homeState = await page.evaluate(() => {
          const scripts = [...document.querySelectorAll("script[src]")].map(s => s.getAttribute("src"));
          const heroVid = document.querySelector("video");
          const cards = [...document.querySelectorAll('[data-testid="sample-card"]')].map(c => ({
            text: c.innerText.trim().replace(/\s+/g, " "),
            visible: c.offsetHeight > 0
          }));
          const mascotImgs = [...document.querySelectorAll("img")].map(i => ({
            src: i.getAttribute("src"),
            alt: i.getAttribute("alt"),
            w: Math.round(i.getBoundingClientRect().width),
            h: Math.round(i.getBoundingClientRect().height),
            complete: i.complete,
            naturalW: i.naturalWidth
          }));
          return {
            scripts,
            hasSketchMedia: !!window.SketchMedia,
            sketchMediaAvailable: window.SketchMedia?.available || null,
            hasSketchScene3D: !!window.SketchScene3D,
            hasHeroVideoEl: !!heroVid,
            heroVideoInfo: heroVid
              ? {
                  src: heroVid.currentSrc || heroVid.getAttribute("src"),
                  paused: heroVid.paused,
                  readyState: heroVid.readyState,
                  rect: heroVid.getBoundingClientRect()
                }
              : null,
            visibleCardsCount: cards.filter(c => c.visible).length,
            cards,
            mascotImgs
          };
        });

        // Click View All if present
        const moreBtn = page.locator('[data-testid="more-modes"]');
        if (await moreBtn.isVisible().catch(() => false)) {
          await moreBtn.click();
          await page.waitForTimeout(350);
          shots.push(await saveShot(page, "c2-02-templates-all-phone.jpg", true));
        }

        // Go back to Home if needed, then click Create a Game
        const backHome = page.locator("#templatesBackBtn, #backToHomeBtn").first();
        if (await backHome.isVisible().catch(() => false)) {
          await backHome.click();
          await page.waitForTimeout(250);
        }

        await page.click("#openCreateBtn");
        await page.waitForTimeout(350);
        shots.push(await saveShot(page, "c2-03-create-phone.jpg", true));

        const createState = await page.evaluate(() => {
          const chips = [...document.querySelectorAll("#screenCreate button, #screenCreate .chip, #screenCreate .idea-chip")].map(b => ({
            id: b.id || null,
            cls: b.className,
            text: b.innerText.trim().replace(/\s+/g, " "),
            rect: (() => {
              const r = b.getBoundingClientRect();
              return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
            })()
          }));
          const modeOpts = [...document.querySelectorAll("#createModeSelect option, [data-mode]")].map(el => ({
            tag: el.tagName,
            val: el.value || el.dataset?.mode,
            text: el.innerText.trim()
          }));
          return { chips, modeOpts, screenText: document.querySelector("#screenCreate")?.innerText?.trim() };
        });

        // Open SketchPad
        const drawBtn = page.locator("#drawSketchBtn, [data-testid='draw-btn']").first();
        let sketchpadState = null;
        if (await drawBtn.isVisible().catch(() => false)) {
          await drawBtn.click();
          await page.waitForTimeout(400);
          shots.push(await saveShot(page, "c2-04-sketchpad-phone.jpg"));
          sketchpadState = await page.evaluate(() => {
            const modal = document.querySelector(".sketchpad-overlay, #sketchpadOverlay, [role='dialog']") || document.body;
            const btns = [...modal.querySelectorAll("button")]
              .filter(b => b.offsetHeight > 0)
              .map(b => {
                const st = getComputedStyle(b);
                return {
                  text: b.innerText.trim().replace(/\s+/g, " "),
                  bg: st.backgroundColor,
                  color: st.color,
                  border: st.borderColor
                };
              });
            return { btns };
          });
          // Cancel SketchPad
          const cancelBtn = page.locator("button:has-text('Cancel'), button[aria-label*='Close'], .sketchpad-close").first();
          if (await cancelBtn.isVisible().catch(() => false)) {
            await cancelBtn.click();
          } else {
            await page.keyboard.press("Escape");
          }
          await page.waitForTimeout(300);
        }

        // Go back Home and click a sample card (e.g. Drift Racer or first non-maze card) to see Stage / Screen 2 flow!
        await page.goto(LIVE_URL, { waitUntil: "domcontentloaded", timeout: 25000 });
        await page.waitForSelector('[data-testid="sample-card"]', { timeout: 15000 });
        await page.waitForTimeout(300);

        // Click sample card 1 (Drift Racer usually index 1)
        const sampleCards = page.locator('[data-testid="sample-card"]');
        const sampleCount = await sampleCards.count();
        const targetIdx = sampleCount > 1 ? 1 : 0;
        await sampleCards.nth(targetIdx).click();
        await page.waitForTimeout(800);
        shots.push(await saveShot(page, "c2-05-sample-click-phone.jpg"));

        const afterSampleClick = await page.evaluate(() => {
          const vis = el => {
            if (!el) return false;
            const st = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return st.display !== "none" && st.visibility !== "hidden" && !el.hidden && r.width > 0 && r.height > 0;
          };
          const rectOf = el => {
            if (!el || !vis(el)) return null;
            const r = el.getBoundingClientRect();
            return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom) };
          };
          const activeScreens = [...document.querySelectorAll(".screen.active")].map(s => s.id);
          const stageCandidates = [...document.querySelectorAll("[id*='stage' i], [class*='stage' i]")].map(el => ({
            tag: el.tagName,
            id: el.id,
            cls: el.className,
            visible: vis(el),
            rect: rectOf(el),
            text: el.innerText?.slice(0, 200)?.replace(/\s+/g, " ")
          }));
          const visibleButtons = [...document.querySelectorAll("button")]
            .filter(vis)
            .map(b => ({
              id: b.id,
              testid: b.getAttribute("data-testid"),
              aria: b.getAttribute("aria-label"),
              text: b.innerText.trim().replace(/\s+/g, " "),
              rect: rectOf(b)
            }));
          return {
            bodyClass: document.body.className,
            bodyDataset: { ...document.body.dataset },
            activeScreens,
            stageCandidates,
            visibleButtons,
            canvasRect: rectOf(document.querySelector("#playCanvas")),
            dpadRect: rectOf(document.querySelector(".dpad, #touchControls, .touch-controls, .stage-touch"))
          };
        });

        // Press Space or tap start overlay if present
        await page.keyboard.press("Space");
        await page.waitForTimeout(800);
        shots.push(await saveShot(page, "c2-06-sample-playing-phone.jpg"));

        const duringPlayPhone = await page.evaluate(() => {
          const vis = el => {
            if (!el) return false;
            const st = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return st.display !== "none" && st.visibility !== "hidden" && !el.hidden && r.width > 0 && r.height > 0;
          };
          const rectOf = el => {
            if (!el || !vis(el)) return null;
            const r = el.getBoundingClientRect();
            return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom) };
          };
          return {
            bodyClass: document.body.className,
            canvasRect: rectOf(document.querySelector("#playCanvas")),
            hudCoins: document.querySelector("#hudCoins")?.innerText?.trim(),
            hudTime: document.querySelector("#hudTime")?.innerText?.trim(),
            visibleButtons: [...document.querySelectorAll("button")]
              .filter(vis)
              .map(b => ({
                id: b.id,
                testid: b.getAttribute("data-testid"),
                aria: b.getAttribute("aria-label"),
                text: b.innerText.trim().replace(/\s+/g, " "),
                rect: rectOf(b)
              }))
          };
        });

        return { loadMs, homeState, createState, sketchpadState, afterSampleClick, duringPlayPhone, consoleErrors, netEvents, shots };
      }
    );

    // 2. Desktop 1280x800 Recon: Home, Custom Flappy sample, Blaster sample, Stage Exit -> Review screen
    recon.desktop = await withSinglePage(
      browser,
      { viewport: { width: 1280, height: 800 } },
      async (page, consoleErrors, netEvents) => {
        const shots = [];
        await page.goto(LIVE_URL, { waitUntil: "networkidle", timeout: 30000 });
        await page.waitForTimeout(400);
        shots.push(await saveShot(page, "c2-07-home-desktop.jpg"));
        shots.push(await saveShot(page, "c2-07-home-desktop-full.jpg", true));

        // Open Flappy / Custom sample card (find card mentioning Flappy or Arcade)
        const cards = page.locator('[data-testid="sample-card"]');
        const count = await cards.count();
        let flappyIdx = 3;
        for (let i = 0; i < count; i++) {
          const t = await cards.nth(i).innerText();
          if (/flappy|arcade|dragon/i.test(t)) {
            flappyIdx = i;
            break;
          }
        }
        await cards.nth(flappyIdx).click();
        await page.waitForTimeout(800);
        shots.push(await saveShot(page, "c2-08-flappy-start-desktop.jpg"));

        const flappyStartState = await page.evaluate(() => {
          const vis = el => {
            if (!el) return false;
            const st = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return st.display !== "none" && st.visibility !== "hidden" && !el.hidden && r.width > 0 && r.height > 0;
          };
          const rectOf = el => {
            if (!el || !vis(el)) return null;
            const r = el.getBoundingClientRect();
            return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom) };
          };
          const iframe = document.querySelector("iframe");
          return {
            bodyClass: document.body.className,
            iframeRect: rectOf(iframe),
            hudTimeInitial: document.querySelector("#hudTime")?.innerText?.trim(),
            stageOverlayVisible: vis(document.querySelector("#stageStartOverlay, .stage-start-overlay, [data-testid='stage-start']")),
            visibleButtons: [...document.querySelectorAll("button")]
              .filter(vis)
              .map(b => ({ id: b.id, text: b.innerText.trim(), aria: b.getAttribute("aria-label"), rect: rectOf(b) }))
          };
        });

        // Wait 2s on start screen before pressing anything to verify custom game stays frozen!
        await page.waitForTimeout(2000);
        const flappyAfter2sIdle = await page.evaluate(() => ({
          hudTime: document.querySelector("#hudTime")?.innerText?.trim(),
          hudDeaths: document.querySelector("#hudDeaths")?.innerText?.trim()
        }));

        // Start Flappy
        await page.keyboard.press("Space");
        await page.waitForTimeout(800);
        await page.keyboard.press("Space");
        await page.waitForTimeout(600);
        shots.push(await saveShot(page, "c2-09-flappy-playing-desktop.jpg"));

        // Try opening Coach drawer in stage if there is a stage coach button, then Exit stage with Escape
        const stageCoachBtn = page.locator("#stageCoachBtn, [data-testid='stage-coach'], button[aria-label*='Coach' i]").first();
        let stageCoachInfo = null;
        if (await stageCoachBtn.isVisible().catch(() => false)) {
          await stageCoachBtn.click();
          await page.waitForTimeout(400);
          shots.push(await saveShot(page, "c2-10-stage-coach-desktop.jpg"));
          stageCoachInfo = await page.evaluate(() => ({
            bodyClass: document.body.className,
            drawerText: document.querySelector("#stageCoachDrawer, .stage-coach-drawer, #coachPanel")?.innerText?.slice(0, 300)?.replace(/\s+/g, " ")
          }));
          await page.keyboard.press("Escape");
          await page.waitForTimeout(350);
        }

        // Exit stage completely (press Escape or click stage exit button)
        const stageExitBtn = page.locator("#stageExitBtn, [data-testid='stage-exit'], button[aria-label*='Exit' i]").first();
        if (await stageExitBtn.isVisible().catch(() => false)) {
          await stageExitBtn.click();
          await page.waitForTimeout(400);
        } else {
          await page.keyboard.press("Escape");
          await page.waitForTimeout(400);
        }
        shots.push(await saveShot(page, "c2-11-after-stage-exit-desktop.jpg"));

        const afterStageExit = await page.evaluate(() => ({
          bodyClass: document.body.className,
          activeScreens: [...document.querySelectorAll(".screen.active")].map(s => s.id)
        }));

        // Click Edit / Review (nav2 or editTilesBtn) to inspect Screen 2 on Round 3!
        const editBtn = page.locator("#editTilesBtn, #nav2").first();
        if (await editBtn.isVisible().catch(() => false)) {
          await editBtn.click();
          await page.waitForTimeout(400);
          shots.push(await saveShot(page, "c2-12-flappy-screen2-desktop.jpg"));
        }

        const screen2Info = await page.evaluate(() => ({
          activeScreens: [...document.querySelectorAll(".screen.active")].map(s => s.id),
          screen2Text: document.querySelector("#screen2")?.innerText?.slice(0, 600)?.replace(/\s+/g, " "),
          remixChips: [...document.querySelectorAll("#screen2 button, #screen2 .remix-chip")].map(b => ({
            id: b.id,
            text: b.innerText.trim().replace(/\s+/g, " ")
          }))
        }));

        return { flappyStartState, flappyAfter2sIdle, stageCoachInfo, afterStageExit, screen2Info, consoleErrors, netEvents, shots };
      }
    );
  } finally {
    await browser.close().catch(() => {});
  }

  fs.writeFileSync(path.resolve("reviews/tools/recon-0338-summary.json"), JSON.stringify(recon, null, 2));
  console.log("Recon 0338 complete! Summary written to reviews/tools/recon-0338-summary.json");
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
