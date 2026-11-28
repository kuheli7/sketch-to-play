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

// Strictly 1 context + 1 page open at any moment, always closed in finally (03:00 tight-memory rule).
async function withSinglePage(browser, viewportCfg, fn) {
  const ctx = await browser.newContext(viewportCfg);
  const page = await ctx.newPage();
  const consoleErrors = [];
  const consoleWarnings = [];
  const apiLog = [];

  page.on("console", m => {
    if (m.type() === "error") consoleErrors.push(m.text());
    else if (m.type() === "warning") consoleWarnings.push(m.text());
  });
  page.on("pageerror", e => consoleErrors.push(`pageerror: ${e.message}`));
  page.on("response", async res => {
    const u = res.url();
    let pathname = u;
    try {
      pathname = new URL(u).pathname;
    } catch {}
    if (
      res.status() >= 400 ||
      pathname.startsWith("/api/") ||
      pathname.startsWith("/media/") ||
      pathname.includes("scene3d") ||
      pathname.includes("three")
    ) {
      let summary = null;
      if (
        pathname === "/api/level" ||
        pathname === "/api/adapt" ||
        pathname === "/api/validate" ||
        pathname === "/api/art" ||
        pathname === "/api/media/status" ||
        pathname.startsWith("/api/trailer")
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
            sprites: json.sprites || null,
            source: json.source,
            model: json.model,
            buildMs: json.buildMs,
            decision: json.decision || null,
            verification: json.verification || null,
            fixes: json.fixes || null,
            changed: json.changed,
            heroBox: json.heroBox || null,
            goalBox: json.goalBox || null,
            customGenre: json.customGame?.genreLabel || null,
            customControls: json.customGame?.controlsHint || null,
            customCodeLen: json.customGame?.code?.length || 0,
            customCodeSnippet: json.customGame?.code ? json.customGame.code.slice(0, 320) : null,
            hint: json.hint || null,
            difficultyChange: json.difficultyChange || null,
            hasImageDataUrl: !!json.imageDataUrl,
            artModel: json.imageDataUrl ? json.model : undefined,
            artMs: json.ms || undefined,
            mediaStatus: json.art !== undefined ? json : undefined,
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
    return await fn(page, consoleErrors, apiLog, consoleWarnings);
  } finally {
    await page.close().catch(() => {});
    await ctx.close().catch(() => {});
  }
}

async function inspectHome(page) {
  return page.evaluate(() => {
    const vis = el => {
      if (!el) return false;
      const st = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return st.display !== "none" && st.visibility !== "hidden" && !el.hidden && Number(st.opacity) > 0.01 && r.width > 0 && r.height > 0;
    };
    const scripts = [...document.querySelectorAll("script[src]")].map(s => s.getAttribute("src"));
    const heroVid = document.querySelector("#heroVideo, video");
    const cards = [...document.querySelectorAll('[data-testid="sample-card"]')].map(c => {
      const img = c.querySelector("img");
      const svg = c.querySelector("svg");
      const r = c.getBoundingClientRect();
      return {
        text: c.innerText.trim().replace(/\s+/g, " "),
        visible: vis(c),
        hasImg: !!img,
        imgSrc: img?.getAttribute("src") || null,
        imgNaturalW: img?.naturalWidth || 0,
        hasSvg: !!svg,
        rect: vis(c) ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null
      };
    });
    const imgs = [...document.querySelectorAll("img")]
      .filter(vis)
      .map(i => ({
        src: i.getAttribute("src"),
        alt: i.getAttribute("alt"),
        w: Math.round(i.getBoundingClientRect().width),
        h: Math.round(i.getBoundingClientRect().height),
        naturalW: i.naturalWidth
      }));
    return {
      viewport: { w: window.innerWidth, h: window.innerHeight },
      scripts,
      hasSketchMedia: !!window.SketchMedia,
      sketchMediaAvailable: window.SketchMedia?.available || null,
      hasSketchScene3D: !!window.SketchScene3D,
      heroVideo: heroVid
        ? {
            visible: vis(heroVid),
            src: heroVid.currentSrc || heroVid.getAttribute("src") || null,
            poster: heroVid.getAttribute("poster") || null,
            paused: heroVid.paused,
            readyState: heroVid.readyState,
            rect: vis(heroVid) ? heroVid.getBoundingClientRect() : null
          }
        : null,
      visibleSampleCards: cards.filter(c => c.visible),
      allSampleCardsCount: cards.length,
      visibleImgs: imgs,
      dailyChallengeText:
        document.querySelector("#dailyChallengeCard, .daily-challenge, [id*='challenge' i]")?.innerText?.trim()?.replace(/\s+/g, " ") || null,
      stickerText:
        document.querySelector("#stickerBar, .sticker-bar, [id*='sticker' i]")?.innerText?.trim()?.replace(/\s+/g, " ") || null,
      trustPillText:
        document.querySelector("#trustPill, .trust-pill, [id*='parent' i], [id*='trust' i]")?.innerText?.trim()?.replace(/\s+/g, " ") || null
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
      const el = typeof sel === "string" ? document.querySelector(sel) : sel;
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
      heroBadgeTag: document.querySelector("#heroCutoutBadge")?.tagName || null,
      heroBadgeText: txt("#heroCutoutBadge"),
      selectedMode: document.querySelector("#editModeSelect")?.value || null,
      stampBoardVisible: vis(document.querySelector("#stampBoard")),
      stampBoardRect: rectOf("#stampBoard"),
      sketchPreviewVisible: vis(document.querySelector("#sketchPreviewCard, #sketchImgWrap, #sketchPreview")),
      playBtnRect: rectOf('[data-testid="play-level"]'),
      remixButtons: [...document.querySelectorAll("#screen2 .remix-chip, #screen2 [data-remix-mode], #remixBar button, #remixChips button")]
        .filter(vis)
        .map(b => ({ text: b.innerText.trim(), mode: b.dataset?.remixMode || b.dataset?.mode || null }))
    };
  });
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
      fullscreenElementId: document.fullscreenElement ? document.fullscreenElement.id || document.fullscreenElement.tagName : null,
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
        extra: txt("#hudExtra"),
        actionBtnText: txt('[data-testid="action-btn"]')
      },
      toolbarButtons: [...document.querySelectorAll(".play-toolbar button, .stage-tools button, .circle-tool-btn")]
        .filter(vis)
        .map(b => ({ id: b.id, text: b.innerText.trim(), zIndex: getComputedStyle(b).zIndex, rect: rectOf(b) })),
      toolbarZIndex: document.querySelector(".play-toolbar") ? getComputedStyle(document.querySelector(".play-toolbar")).zIndex : null,
      dpadRect: rectOf("#dpad, .dpad, .touch-pad, .controls-row"),
      actionBtnRect: rectOf('[data-testid="action-btn"]'),
      coachDrawerVisible: vis(document.querySelector("#coachCard, .coach-card, #coachPanel")),
      winSheetVisible: vis(document.querySelector("#winSheet")),
      winSheetZIndex: document.querySelector("#winSheet") ? getComputedStyle(document.querySelector("#winSheet")).zIndex : null,
      winSheetButtons: [...document.querySelectorAll("#winSheet button")]
        .filter(vis)
        .map(b => ({ id: b.id, text: b.innerText.trim(), rect: rectOf(b) })),
      qrModalVisible: vis(document.querySelector("#qrModal")),
      qrModalRect: rectOf("#qrModal"),
      backdropImgSrc: document.querySelector("#stageBackdropImg")?.getAttribute("src")?.slice(0, 64) || null,
      scene3dChildren: document.querySelector("#stageScene3d")?.children?.length || 0
    };
  });
}

async function tapTouchControls(page) {
  // Exercise on-screen D-pad & Action button on mobile to verify real touch playability!
  const btns = await page.evaluate(() => {
    const vis = el => {
      if (!el) return false;
      const st = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return st.display !== "none" && st.visibility !== "hidden" && !el.hidden && r.width > 0 && r.height > 0;
    };
    const out = {};
    for (const b of document.querySelectorAll("button")) {
      if (!vis(b)) continue;
      const dir = b.dataset?.dir || b.getAttribute("aria-label") || b.id || b.innerText.trim();
      const r = b.getBoundingClientRect();
      if (/right|→|▶/i.test(dir)) out.right = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      if (/left|←|◀/i.test(dir)) out.left = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      if (/up|↑|▲/i.test(dir)) out.up = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      if (/down|↓|▼/i.test(dir)) out.down = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      if (b.getAttribute("data-testid") === "action-btn") out.action = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }
    return out;
  });
  return btns;
}

async function playGame20s(page, mode, useTouch = false) {
  const start = Date.now();
  const timeline = [];
  let iter = 0;
  const touchBtns = useTouch ? await tapTouchControls(page) : {};

  while (Date.now() - start < 20000) {
    iter++;
    if (useTouch && touchBtns.right && iter <= 3) {
      // First ~3s on phone: test ONLY on-screen touch buttons to see if HUD/player responds!
      for (const key of ["right", "up", "action", "left", "down"]) {
        const pt = touchBtns[key];
        if (pt) {
          await page.touchscreen.tap(pt.x, pt.y).catch(async () => {
            await page.mouse.click(pt.x, pt.y).catch(() => {});
          });
          await page.waitForTimeout(180);
        }
      }
    } else if (mode === "platformer") {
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
      await page.waitForTimeout(500);
      await page.keyboard.down("ArrowRight");
      await page.waitForTimeout(320);
      await page.keyboard.up("ArrowRight");
      await page.keyboard.press("Space");
      await page.waitForTimeout(380);
      await page.keyboard.down("ArrowLeft");
      await page.waitForTimeout(260);
      await page.keyboard.up("ArrowLeft");
      await page.keyboard.up("ArrowUp");
    } else if (mode === "blaster") {
      await page.keyboard.down("ArrowRight");
      await page.keyboard.press("Space");
      await page.waitForTimeout(220);
      // Also test pointer click-to-aim on #playCanvas!
      const cRect = await page.evaluate(() => {
        const c = document.querySelector("#playCanvas");
        if (!c) return null;
        const r = c.getBoundingClientRect();
        return r.width > 0 ? { x: r.x + r.width * 0.65, y: r.y + r.height * 0.3 } : null;
      });
      if (cRect) await page.mouse.click(cRect.x, cRect.y).catch(() => {});
      await page.waitForTimeout(220);
      await page.keyboard.up("ArrowRight");
      await page.keyboard.down("ArrowUp");
      await page.keyboard.press("Space");
      await page.waitForTimeout(240);
      await page.keyboard.up("ArrowUp");
      await page.keyboard.down("ArrowLeft");
      await page.keyboard.press("Space");
      await page.waitForTimeout(240);
      await page.keyboard.up("ArrowLeft");
    } else {
      // Maze or Custom Arcade
      await page.keyboard.down("ArrowRight");
      await page.keyboard.press("Space");
      await page.waitForTimeout(300);
      await page.keyboard.up("ArrowRight");
      await page.keyboard.down("ArrowUp");
      await page.keyboard.press("Space");
      await page.waitForTimeout(260);
      await page.keyboard.up("ArrowUp");
      await page.keyboard.down("ArrowLeft");
      await page.keyboard.press("Space");
      await page.waitForTimeout(300);
      await page.keyboard.up("ArrowLeft");
      await page.keyboard.down("ArrowDown");
      await page.waitForTimeout(260);
      await page.keyboard.up("ArrowDown");
      const target = await page.evaluate(() => {
        const el = document.querySelector("iframe") || document.querySelector("#playCanvas");
        if (!el) return null;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return null;
        return { x: r.x + r.width * (0.3 + Math.random() * 0.4), y: r.y + r.height * (0.25 + Math.random() * 0.4) };
      });
      if (target) {
        if (useTouch) {
          await page.touchscreen.tap(target.x, target.y).catch(() => {});
        } else {
          await page.mouse.move(target.x, target.y);
          await page.mouse.click(target.x, target.y).catch(() => {});
        }
      }
    }

    if (iter === 3 || iter % 4 === 0) {
      const snap = await page.evaluate(() => {
        const txt = s => document.querySelector(s)?.innerText?.trim() || null;
        const winEl = document.querySelector("#winSheet");
        const winVis = winEl ? getComputedStyle(winEl).display !== "none" && !winEl.hidden && winEl.offsetHeight > 0 : false;
        return {
          coins: txt("#hudCoins"),
          deaths: txt("#hudDeaths"),
          time: txt("#hudTime"),
          extra: txt("#hudExtra"),
          actionBtn: txt('[data-testid="action-btn"]'),
          winVis,
          winTitle: txt("#winTitle")
        };
      });
      timeline.push({ iter, tSec: Math.round((Date.now() - start) / 1000), ...snap });
    }
  }
  return { touchBtnsFound: Object.keys(touchBtns), timeline };
}

async function runZeroBuildChecks(browser, summary) {
  // 1. Phone 390x844: Home, View All, Create, SketchPad, /print.html, Platformer sample 20s, Custom Flappy touch check
  summary.zeroBuildPhone = await withSinglePage(
    browser,
    { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    async (page, consoleErrors, apiLog, consoleWarnings) => {
      const shots = [];
      const t0 = Date.now();
      await page.goto(LIVE_URL, { waitUntil: "networkidle", timeout: 30000 });
      const homeLoadMs = Date.now() - t0;
      await page.waitForTimeout(500);

      const homeInfo = await inspectHome(page);
      shots.push(await saveShot(page, "c3-01-home-phone.jpg"));
      shots.push(await saveShot(page, "c3-01-home-phone-full.jpg", true));

      // Expand View All if present
      const moreBtn = page.locator('[data-testid="more-modes"]');
      let allTemplatesInfo = null;
      if (await moreBtn.isVisible().catch(() => false)) {
        await moreBtn.click();
        await page.waitForTimeout(350);
        shots.push(await saveShot(page, "c3-02-templates-phone.jpg", true));
        allTemplatesInfo = await page.evaluate(() =>
          [...document.querySelectorAll('[data-testid="sample-card"]')].map(c => c.innerText.trim().replace(/\s+/g, " "))
        );
        const backBtn = page.locator("#templatesBackBtn, #backToHomeBtn, #nav1").first();
        if (await backBtn.isVisible().catch(() => false)) {
          await backBtn.click().catch(() => {});
          await page.waitForTimeout(250);
        }
      }

      // Check Create screen & SketchPad
      await page.goto(LIVE_URL, { waitUntil: "domcontentloaded", timeout: 25000 });
      await page.waitForSelector("#openCreateBtn", { timeout: 15000 });
      await page.click("#openCreateBtn");
      await page.waitForTimeout(350);
      shots.push(await saveShot(page, "c3-03-create-phone.jpg", true));
      const createInfo = await page.evaluate(() => ({
        text: document.querySelector("#screenCreate")?.innerText?.trim()?.replace(/\s+/g, " "),
        placeholder: document.querySelector("#ideaInput")?.getAttribute("placeholder") || null,
        orDividerVisible: (() => {
          const el = document.querySelector(".or-divider");
          return el ? getComputedStyle(el).display !== "none" && el.offsetHeight > 0 : false;
        })(),
        ideaRectY: Math.round(document.querySelector("#ideaInput")?.getBoundingClientRect()?.y || 0),
        drawBtnRectY: Math.round(document.querySelector("#drawSketchBtn, [data-testid='draw-btn']")?.getBoundingClientRect()?.y || 0)
      }));

      // Open SketchPad and draw 2 strokes + inspect buttons + Cancel (0 builds!)
      const drawBtn = page.locator("#drawSketchBtn, [data-testid='draw-btn']").first();
      let sketchpadInfo = null;
      if (await drawBtn.isVisible().catch(() => false)) {
        await drawBtn.click();
        await page.waitForTimeout(400);
        const padCanvas = page.locator(".sketchpad-overlay canvas, #sketchpadOverlay canvas, canvas").last();
        const box = await padCanvas.boundingBox().catch(() => null);
        if (box) {
          await page.mouse.move(box.x + 60, box.y + 80);
          await page.mouse.down();
          await page.mouse.move(box.x + 220, box.y + 80, { steps: 6 });
          await page.mouse.move(box.x + 220, box.y + 180, { steps: 6 });
          await page.mouse.up();
        }
        await page.waitForTimeout(250);
        shots.push(await saveShot(page, "c3-04-sketchpad-phone.jpg"));
        sketchpadInfo = await page.evaluate(() => {
          const btns = [...document.querySelectorAll("button")]
            .filter(b => b.offsetHeight > 0 && b.getBoundingClientRect().y < 844)
            .map(b => ({
              text: b.innerText.trim().replace(/\s+/g, " "),
              bg: getComputedStyle(b).backgroundColor,
              color: getComputedStyle(b).color
            }));
          return { btns };
        });
        const cancelBtn = page.locator("button:has-text('Cancel'), button[aria-label*='Close']").first();
        if (await cancelBtn.isVisible().catch(() => false)) await cancelBtn.click();
        else await page.keyboard.press("Escape");
        await page.waitForTimeout(300);
      }

      // Check /print.html!
      await page.goto(`${LIVE_URL}/print.html`, { waitUntil: "domcontentloaded", timeout: 20000 });
      await page.waitForTimeout(350);
      shots.push(await saveShot(page, "c3-05-print-sheet-phone.jpg"));
      const printInfo = await page.evaluate(() => ({
        title: document.title,
        textHead: document.body.innerText.trim().replace(/\s+/g, " ").slice(0, 260),
        overflowX: document.documentElement.scrollWidth > window.innerWidth
      }));

      // Open Platformer sample (Sky Jumper) on Phone & play 20s!
      await page.goto(LIVE_URL, { waitUntil: "domcontentloaded", timeout: 25000 });
      await page.waitForSelector('[data-testid="sample-card"]', { timeout: 15000 });
      await page.waitForTimeout(300);
      const cards = page.locator('[data-testid="sample-card"]');
      const cnt = await cards.count();
      let platIdx = 2;
      for (let i = 0; i < cnt; i++) {
        const t = await cards.nth(i).innerText();
        if (/platform|jumper|sky/i.test(t)) {
          platIdx = i;
          break;
        }
      }
      await cards.nth(platIdx).click();
      await page.waitForTimeout(400);
      const platScreen2 = await inspectScreen2(page);
      shots.push(await saveShot(page, "c3-06-platformer-screen2-phone.jpg"));

      if (await page.locator('[data-testid="play-level"]').isVisible().catch(() => false)) {
        await page.click('[data-testid="play-level"]');
        await page.waitForTimeout(500);
      }
      const platStageStart = await inspectStageLayout(page);
      shots.push(await saveShot(page, "c3-07-platformer-stage-start-phone.jpg"));

      if (platStageStart.startOverlayVisible) {
        await page.click("#stageStartOverlay").catch(() => {});
      } else {
        await page.keyboard.press("Space");
      }
      await page.waitForTimeout(400);
      const platPlay = await playGame20s(page, "platformer", true);
      const platAfter20s = await inspectStageLayout(page);
      shots.push(await saveShot(page, "c3-08-platformer-stage-play-phone.jpg"));

      // Also check Flappy Candy Dragon on Phone specifically testing ONLY touch D-pad/Action button forwarding!
      await page.goto(LIVE_URL, { waitUntil: "domcontentloaded", timeout: 25000 });
      await page.waitForSelector('[data-testid="sample-card"]', { timeout: 15000 });
      const cards2 = page.locator('[data-testid="sample-card"]');
      const cnt2 = await cards2.count();
      let flappyIdx = 3;
      for (let i = 0; i < cnt2; i++) {
        const t = await cards2.nth(i).innerText();
        if (/flappy|dragon|arcade/i.test(t)) {
          flappyIdx = i;
          break;
        }
      }
      await cards2.nth(flappyIdx).click();
      await page.waitForTimeout(400);
      if (await page.locator('[data-testid="play-level"]').isVisible().catch(() => false)) {
        await page.click('[data-testid="play-level"]');
        await page.waitForTimeout(500);
      }
      if (await page.locator("#stageStartOverlay").isVisible().catch(() => false)) {
        await page.click("#stageStartOverlay").catch(() => {});
        await page.waitForTimeout(300);
      }
      // Tap ONLY the on-screen Action button 6 times over 2.4s to test if touch Action button flaps the dragon!
      const touchMap = await tapTouchControls(page);
      const flappyTouchSnaps = [];
      for (let k = 0; k < 6; k++) {
        if (touchMap.action) {
          await page.mouse.click(touchMap.action.x, touchMap.action.y).catch(() => {});
        }
        await page.waitForTimeout(380);
        const s = await page.evaluate(() => ({
          coins: document.querySelector("#hudCoins")?.innerText?.trim(),
          deaths: document.querySelector("#hudDeaths")?.innerText?.trim(),
          time: document.querySelector("#hudTime")?.innerText?.trim(),
          winVis: (() => {
            const w = document.querySelector("#winSheet");
            return w ? getComputedStyle(w).display !== "none" && !w.hidden && w.offsetHeight > 0 : false;
          })()
        }));
        flappyTouchSnaps.push(s);
      }
      const flappyPhoneLayout = await inspectStageLayout(page);
      shots.push(await saveShot(page, "c3-09-flappy-touch-phone.jpg"));

      return {
        homeLoadMs,
        homeInfo,
        allTemplatesInfo,
        createInfo,
        sketchpadInfo,
        printInfo,
        platScreen2,
        platStageStart,
        platPlay,
        platAfter20s,
        flappyTouchTest: { touchMap, flappyTouchSnaps, flappyPhoneLayout },
        consoleErrors,
        consoleWarnings,
        apiLog,
        shots
      };
    }
  );

  // 2. Desktop 1280x800: Home + Drift Racer 20s Stage play
  summary.zeroBuildDesktop = await withSinglePage(
    browser,
    { viewport: { width: 1280, height: 800 } },
    async (page, consoleErrors, apiLog) => {
      const shots = [];
      await page.goto(LIVE_URL, { waitUntil: "networkidle", timeout: 30000 });
      await page.waitForTimeout(400);
      const homeDesktop = await inspectHome(page);
      shots.push(await saveShot(page, "c3-10-home-desktop.jpg"));

      // Open Drift Racer sample -> Play 20s on Desktop
      const cards = page.locator('[data-testid="sample-card"]');
      const cnt = await cards.count();
      let racerIdx = 1;
      for (let i = 0; i < cnt; i++) {
        const t = await cards.nth(i).innerText();
        if (/drift|racer|turbo/i.test(t)) {
          racerIdx = i;
          break;
        }
      }
      await cards.nth(racerIdx).click();
      await page.waitForTimeout(400);
      if (await page.locator('[data-testid="play-level"]').isVisible().catch(() => false)) {
        await page.click('[data-testid="play-level"]');
        await page.waitForTimeout(500);
      }
      if (await page.locator("#stageStartOverlay").isVisible().catch(() => false)) {
        await page.click("#stageStartOverlay").catch(() => {});
        await page.waitForTimeout(250);
      }
      const racerPlay = await playGame20s(page, "racer", false);
      const racerAfter20s = await inspectStageLayout(page);
      shots.push(await saveShot(page, "c3-11-racer-20s-desktop.jpg"));

      return { homeDesktop, racerPlay, racerAfter20s, consoleErrors, apiLog, shots };
    }
  );
}

async function runLiveBuild(browser, cfg) {
  return withSinglePage(
    browser,
    { viewport: { width: cfg.width, height: cfg.height }, isMobile: !!cfg.isMobile, hasTouch: !!cfg.hasTouch },
    async (page, consoleErrors, apiLog, consoleWarnings) => {
      const shots = [];
      const out = {
        id: cfg.id,
        viewport: `${cfg.width}x${cfg.height}`,
        input: cfg.file || cfg.prompt,
        shots,
        consoleErrors,
        consoleWarnings,
        apiLog
      };

      try {
        await page.goto(LIVE_URL, { waitUntil: "domcontentloaded", timeout: 25000 });
        await page.waitForSelector("#openCreateBtn", { timeout: 15000 });
        await page.click("#openCreateBtn");
        await page.waitForTimeout(300);

        const t0 = Date.now();
        if (cfg.file) {
          if (cfg.alsoPrompt) {
            await page.fill("#ideaInput", cfg.alsoPrompt).catch(() => {});
          }
          await page.locator('[data-testid="upload-input"]').setInputFiles(path.resolve(cfg.file));
        } else {
          await page.fill("#ideaInput", cfg.prompt);
          await page.click("#ideaOnlyBtn");
        }

        await page.waitForTimeout(1200);
        shots.push(await saveShot(page, `${cfg.prefix}-generating.jpg`));

        await page.locator('[data-testid="play-level"]').waitFor({ state: "visible", timeout: 90000 });
        out.wallBuildMs = Date.now() - t0;
        await page.waitForTimeout(450);

        out.screen2 = await inspectScreen2(page);
        shots.push(await saveShot(page, `${cfg.prefix}-review.jpg`));
        shots.push(await saveShot(page, `${cfg.prefix}-review-full.jpg`, true));

        // Optional: test Screen 2 Tap-to-Fix editor (P/F protection + stamping coin + mode switch /api/validate)!
        if (cfg.testScreen2Editor && out.screen2.stampBoardVisible) {
          out.editorTest = await page.evaluate(async () => {
            const board = document.querySelector("#stampBoard");
            const dockBtns = [...document.querySelectorAll("#stampDock button, .stamp-btn")];
            const cells = board ? [...board.querySelectorAll("button, .stamp-cell, [data-row]")] : [];
            const beforeTexts = cells.map(c => c.textContent.trim());
            const pIdx = beforeTexts.findIndex(t => /P|🙂|🧭|🏎️|🚀|🐸/i.test(t) || cHasP(cells, beforeTexts));
            function cHasP() {
              return false;
            }
            return {
              dockButtons: dockBtns.map(b => ({
                text: b.innerText.trim(),
                sym: b.dataset?.sym || b.dataset?.tile || null
              })),
              cellCount: cells.length,
              sampleCellAttrs: cells.slice(0, 5).map(c => ({
                cls: c.className,
                sym: c.dataset?.sym || c.dataset?.tile || null,
                r: c.dataset?.r || c.dataset?.row || null,
                c: c.dataset?.c || c.dataset?.col || null,
                txt: c.innerText.trim()
              }))
            };
          });

          // Select Wall tool ('#') and click on every cell that looks like P or F, then select Coin ('o') and click an empty floor cell
          const wallTool = page.locator('#stampDock [data-sym="#"], #stampDock [data-tile="#"], #stampDock button:has-text("Wall")').first();
          if (await wallTool.isVisible().catch(() => false)) {
            await wallTool.click().catch(() => {});
            await page.waitForTimeout(150);
            // Try clicking P cell if identifiable
            const pCell = page.locator('#stampBoard [data-sym="P"], #stampBoard .cell-P, #stampBoard button:has-text("P")').first();
            if (await pCell.isVisible().catch(() => false)) {
              await pCell.click().catch(() => {});
              await page.waitForTimeout(200);
            }
          }
          const coinTool = page.locator('#stampDock [data-sym="o"], #stampDock [data-tile="o"], #stampDock button:has-text("Coin")').first();
          if (await coinTool.isVisible().catch(() => false)) {
            await coinTool.click().catch(() => {});
            await page.waitForTimeout(150);
            const floorCell = page.locator('#stampBoard [data-sym="."], #stampBoard .cell-floor').nth(3);
            if (await floorCell.isVisible().catch(() => false)) {
              await floorCell.click().catch(() => {});
              await page.waitForTimeout(300);
            }
          }

          // Test mode switch on #editModeSelect -> racer, then back to original mode to trigger /api/validate!
          const origMode = out.screen2.selectedMode;
          if (origMode && (await page.locator("#editModeSelect").isVisible().catch(() => false))) {
            await page.selectOption("#editModeSelect", "racer").catch(() => {});
            await page.waitForTimeout(700);
            out.screen2AsRacer = await inspectScreen2(page);
            shots.push(await saveShot(page, `${cfg.prefix}-review-racer-remix.jpg`));
            await page.selectOption("#editModeSelect", origMode).catch(() => {});
            await page.waitForTimeout(700);
          }
        }

        // Click Play Game -> enters Full-Screen Game Stage!
        await page.click('[data-testid="play-level"]');
        await page.waitForTimeout(600);
        out.stageStart = await inspectStageLayout(page);
        shots.push(await saveShot(page, `${cfg.prefix}-stage-start.jpg`));

        // Optional: test Listen TTS button
        if (cfg.testListen && (await page.locator("#stageListenBtn").isVisible().catch(() => false))) {
          const tListen = Date.now();
          await page.click("#stageListenBtn");
          await page.waitForResponse(r => r.url().includes("/api/tts"), { timeout: 20000 }).catch(() => {});
          await page.waitForTimeout(400);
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
        await page.waitForTimeout(450);
        out.stageActive = await inspectStageLayout(page);
        shots.push(await saveShot(page, `${cfg.prefix}-play-active.jpg`));

        const mode = apiLog.find(r => r.url === "/api/level")?.summary?.gameMode || "custom";
        out.playResult = await playGame20s(page, mode, !!cfg.isMobile);
        out.stageAfter20s = await inspectStageLayout(page);
        shots.push(await saveShot(page, `${cfg.prefix}-play-after20s.jpg`));

        // Test Stage Coach Drawer & /api/adapt
        if (cfg.coachRequest) {
          if (out.stageAfter20s.winSheetVisible) {
            shots.push(await saveShot(page, `${cfg.prefix}-winsheet.jpg`));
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
            await page.waitForTimeout(700);
            out.coachWallMs = Date.now() - tCoach;
            // Dismiss start overlay if Coach re-opened it so we can screenshot the adapted world!
            if (await page.locator("#stageStartOverlay").isVisible().catch(() => false)) {
              shots.push(await saveShot(page, `${cfg.prefix}-after-coach-start.jpg`));
              await page.click("#stageStartOverlay").catch(() => {});
              await page.waitForTimeout(400);
            }
            out.afterCoach = await inspectStageLayout(page);
            shots.push(await saveShot(page, `${cfg.prefix}-after-coach.jpg`));
          }
          if (await page.locator("#coachDrawerScrim").isVisible().catch(() => false)) {
            const closeBtn = page.locator("#coachDrawerCloseBtn, .coach-drawer-close").first();
            if (await closeBtn.isVisible().catch(() => false)) await closeBtn.click({ timeout: 4000 }).catch(() => {});
            else await page.keyboard.press("Escape").catch(() => {});
            await page.waitForTimeout(300);
          }
        }

        // Test Share QR inside Stage!
        if (cfg.testShare) {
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
            out.shareModal = await page.evaluate(() => {
              const qr = document.querySelector("#qrModal");
              const r = qr ? qr.getBoundingClientRect() : null;
              return {
                hash: window.location.hash,
                hashPrefix: window.location.hash.slice(0, 12),
                hashLen: window.location.hash.length,
                fullscreenEl: document.fullscreenElement ? document.fullscreenElement.id || document.fullscreenElement.tagName : null,
                qrInsideFullscreenEl: document.fullscreenElement && qr ? document.fullscreenElement.contains(qr) : true,
                modalText: qr?.innerText?.trim().replace(/\s+/g, " ") || null,
                hasQrSvg: !!document.querySelector("#qrModal svg, #qrModal img, #qrModal canvas"),
                rect: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null
              };
            });
            shots.push(await saveShot(page, `${cfg.prefix}-share-qr.jpg`));
            const qrClose = page.locator("#qrCloseBtn, #qrModal button").first();
            if (await qrClose.isVisible().catch(() => false)) await qrClose.click({ timeout: 4000 }).catch(() => {});
            else await page.keyboard.press("Escape").catch(() => {});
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
      const shot = await saveShot(page, "c3-25-shared-link-open-phone.jpg");
      const state = await inspectStageLayout(page);
      return { shot, state, consoleErrors, apiLog };
    }
  );
}

async function main() {
  const summary = {
    startedAt: new Date().toISOString(),
    zeroBuildPhone: null,
    zeroBuildDesktop: null,
    builds: [],
    sharedLinkCheck: null
  };
  const browser = await chromium.launch({ channel: "chrome", headless: true });

  try {
    console.log("[Step 1/6] Zero-build Phone & Desktop checks (Home, SketchPad, print.html, Platformer 20s, Flappy touch, Racer 20s)...");
    await runZeroBuildChecks(browser, summary);

    console.log("[Step 2/6] Live Build 1 (Phone 390x844 — Photo upload samples/1-grid-maze.png + Screen 2 editor/remix + 20s play + Coach)...");
    summary.builds.push(
      await runLiveBuild(browser, {
        id: "b1-photo-grid-maze-phone",
        prefix: "c3-12-b1-photo-phone",
        width: 390,
        height: 844,
        isMobile: true,
        hasTouch: true,
        file: "samples/1-grid-maze.png",
        testScreen2Editor: true,
        coachRequest: "turn the walls into crystal ice and add 3 extra coins"
      })
    );

    console.log("[Step 3/6] Live Build 2 (Phone 390x844 — Typed sports custom game + touch controls + Share QR)...");
    const b2 = await runLiveBuild(browser, {
      id: "b2-soccer-shootout-phone",
      prefix: "c3-13-b2-soccer-phone",
      width: 390,
      height: 844,
      isMobile: true,
      hasTouch: true,
      prompt: "street soccer penalty shootout against a diving robot goalie",
      coachRequest: "make the robot goalie faster and add a golden bonus ball",
      testShare: true
    });
    summary.builds.push(b2);

    console.log("[Step 4/6] Live Build 3 (Desktop 1280x800 — Famous-game 'mini GTA' kid-safe adaptation + Listen TTS + 20s play)...");
    summary.builds.push(
      await runLiveBuild(browser, {
        id: "b3-mini-gta-pizza-desktop",
        prefix: "c3-14-b3-pizza-desktop",
        width: 1280,
        height: 800,
        prompt: "mini GTA city chase delivering hot pizzas while dodging traffic cones",
        testListen: true,
        coachRequest: "add turbo boost pads and wider corners"
      })
    );

    console.log("[Step 5/6] Live Build 4 (Desktop 1280x800 — Water-balloon blaster defense + 20s play + Coach + Share)...");
    const b4 = await runLiveBuild(browser, {
      id: "b4-water-balloon-blaster-desktop",
      prefix: "c3-15-b4-blaster-desktop",
      width: 1280,
      height: 800,
      prompt: "water balloon blaster defending a treehouse from cheeky robot squirrels",
      coachRequest: "give me rapid fire water balloons and extra splash shields",
      testShare: true
    });
    summary.builds.push(b4);

    const shareHash = b2.shareModal?.hash || b4.shareModal?.hash;
    if (shareHash) {
      console.log("[Step 6/6] Verifying QR shared link open on Phone 390x844...");
      summary.sharedLinkCheck = await testSharedLinkOpen(browser, shareHash);
    }
  } finally {
    await browser.close().catch(() => {});
  }

  summary.finishedAt = new Date().toISOString();
  fs.writeFileSync(path.resolve("reviews/tools/critique-0423-summary.json"), JSON.stringify(summary, null, 2));
  console.log("Critique 0423 live run finished! Summary saved to reviews/tools/critique-0423-summary.json");
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
