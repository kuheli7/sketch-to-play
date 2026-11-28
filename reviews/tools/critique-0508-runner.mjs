import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const LIVE_URL = "https://sketch-to-play-232627067329.asia-south1.run.app";
const OUT_DIR = path.resolve("reviews/shots");
fs.mkdirSync(OUT_DIR, { recursive: true });

async function saveShot(page, name, fullPage = false) {
  const filePath = path.join(OUT_DIR, name);
  let quality = fullPage ? 70 : 80;
  await page.screenshot({ path: filePath, type: "jpeg", quality, fullPage });
  let stat = fs.statSync(filePath);
  while (stat.size > 195 * 1024 && quality > 34) {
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
      pathname.includes("three") ||
      pathname.includes("mascot-") ||
      pathname.includes("sample-")
    ) {
      let summary = null;
      let reqBodySnippet = null;
      try {
        const postData = res.request().postData();
        if (postData && pathname.startsWith("/api/")) {
          reqBodySnippet = {
            len: postData.length,
            hasSketchDataUrl: postData.includes("sketchDataUrl"),
            hasTheme: postData.includes('"theme"'),
            hasSprites: postData.includes('"sprites"')
          };
        }
      } catch {}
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
            modeDefaults: json.modeDefaults || null,
            source: json.source,
            model: json.model,
            buildMs: json.buildMs,
            decision: json.decision || null,
            verification: json.verification || null,
            fixes: json.fixes || null,
            changed: json.changed,
            heroBox: json.heroBox || null,
            goalBox: json.goalBox || null,
            gridDims: Array.isArray(json.grid) ? `${json.grid.length}x${json.grid[0]?.length || 0}` : null,
            gridRows: Array.isArray(json.grid) ? json.grid : undefined,
            customGenre: json.customGame?.genreLabel || null,
            customControls: json.customGame?.controlsHint || null,
            customCodeLen: json.customGame?.code?.length || 0,
            customUsesSketchEnt: json.customGame?.code ? json.customGame.code.includes("sketchEntities") : false,
            customUsesBackdrop: json.customGame?.code ? json.customGame.code.includes("backdrop") : false,
            customCodeSnippet: json.customGame?.code ? json.customGame.code.slice(0, 360) : null,
            hint: json.hint || null,
            difficultyChange: json.difficultyChange || null,
            hasImageDataUrl: !!json.imageDataUrl,
            artDataLen: json.imageDataUrl ? json.imageDataUrl.length : 0,
            artModel: json.imageDataUrl !== undefined ? json.model : undefined,
            artMs: json.ms || undefined,
            mediaStatus: json.art !== undefined ? json : undefined,
            note: json.note || null
          };
        } catch {}
      } else if (pathname === "/api/tts") {
        summary = { contentType: res.headers()["content-type"] || null };
      } else if (pathname === "/api/samples") {
        try {
          const json = await res.json();
          summary = {
            count: json.samples?.length || 0,
            ids: (json.samples || []).map(s => ({ id: s.id, mode: s.gameMode, title: s.title }))
          };
        } catch {}
      }
      apiLog.push({ status: res.status(), method: res.request().method(), url: pathname, reqBodySnippet, summary });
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
        id: c.dataset?.sampleId || null,
        text: c.innerText.trim().replace(/\s+/g, " "),
        visible: vis(c),
        hasImg: !!img,
        imgVis: vis(img),
        imgSrc: img?.getAttribute("src") || null,
        imgNaturalW: img?.naturalWidth || 0,
        hasSvg: !!svg,
        svgVis: vis(svg),
        rect: vis(c) ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null
      };
    });
    const imgs = [...document.querySelectorAll("img")]
      .filter(vis)
      .map(i => ({
        id: i.id || null,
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
      sketchMediaMascots: window.SketchMedia?.mascots || null,
      sketchMediaMascotPoses: window.SketchMedia?.mascotPoses || null,
      hasSketchScene3D: !!window.SketchScene3D,
      heroVideo: heroVid
        ? {
            visible: vis(heroVid),
            src: heroVid.currentSrc || heroVid.getAttribute("src") || null,
            poster: heroVid.getAttribute("poster") || null,
            paused: heroVid.paused,
            currentTime: Math.round((heroVid.currentTime || 0) * 100) / 100,
            readyState: heroVid.readyState,
            videoWidth: heroVid.videoWidth || 0,
            rect: vis(heroVid)
              ? {
                  x: Math.round(heroVid.getBoundingClientRect().x),
                  y: Math.round(heroVid.getBoundingClientRect().y),
                  w: Math.round(heroVid.getBoundingClientRect().width),
                  h: Math.round(heroVid.getBoundingClientRect().height)
                }
              : null
          }
        : null,
      visibleSampleCards: cards.filter(c => c.visible),
      allSampleCards: cards,
      visibleImgs: imgs,
      dailyChallengeText: document.querySelector('[data-testid="daily-challenge"]')?.innerText?.trim()?.replace(/\s+/g, " ") || null,
      stickerBtnText: document.querySelector('[data-testid="sticker-album-btn"]')?.innerText?.trim()?.replace(/\s+/g, " ") || null,
      trustPillText: document.querySelector('[data-testid="trust-pill"]')?.innerText?.trim()?.replace(/\s+/g, " ") || null
    };
  });
}

async function inspectScreen2(page) {
  return page.evaluate(() => {
    const vis = el => {
      if (!el) return false;
      const st = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return st.display !== "none" && st.visibility !== "hidden" && !el.hidden && Number(st.opacity) > 0.01 && r.width > 0 && r.height > 0;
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
      customBannerVisible: vis(document.querySelector("#customModeBanner")),
      customBannerText: txt("#customModeBanner"),
      sketchPreviewVisible: vis(document.querySelector("#sketchPreviewCard")),
      underlayVisible: vis(document.querySelector("#underlayBar")),
      playBtnRect: rectOf('[data-testid="play-level"]'),
      toastVisible: vis(document.querySelector("#toast")),
      toastRect: rectOf("#toast"),
      toastText: txt("#toast"),
      remixButtons: [...document.querySelectorAll("#remixChips button, [data-testid='remix-chips'] button")]
        .filter(vis)
        .map(b => ({
          text: b.innerText.trim(),
          mode: b.dataset?.remixMode || b.dataset?.mode || null,
          active: b.classList.contains("active") || b.getAttribute("aria-pressed") === "true"
        }))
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
    const iframe = document.querySelector("iframe.arcade-frame, iframe");
    const backdropEl = document.querySelector("#stageBackdrop");
    const backdropImg = document.querySelector("#stageBackdropImg");
    const scene3dEl = document.querySelector("#stageScene3d");
    const scene3dCanvas = scene3dEl?.querySelector("canvas");
    return {
      viewport: { w: window.innerWidth, h: window.innerHeight },
      bodyClass: document.body.className,
      screen3Class: document.querySelector("#screen3")?.className || null,
      stageBgVar: document.querySelector("#screen3")?.style.getPropertyValue("--stage-bg") || null,
      stageAccentVar: document.querySelector("#screen3")?.style.getPropertyValue("--stage-accent") || null,
      fullscreenElementId: document.fullscreenElement ? document.fullscreenElement.id || document.fullscreenElement.tagName : null,
      activeScreens: [...document.querySelectorAll(".screen.active")].map(s => s.id),
      startOverlayVisible: vis(document.querySelector("#stageStartOverlay")),
      startTitle: txt("#stageStartTitle"),
      startMode: txt("#stageStartMode"),
      startStory: txt("#stageStartStory"),
      startTwist: txt("#stageStartTwist"),
      startControls: txt("#stageStartControls"),
      startMascotSrc: document.querySelector("#stageStartMascotImg")?.getAttribute("src") || null,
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
      dpadRect: rectOf("#dpad, .dpad, .touch-pad, .controls-row, .dpad-card"),
      actionBtnRect: rectOf('[data-testid="action-btn"]'),
      coachDrawerVisible: vis(document.querySelector("#coachCard")),
      coachMascotSrc: document.querySelector("#coachMascotImg")?.getAttribute("src") || null,
      winSheetVisible: vis(document.querySelector("#winSheet")),
      winSheetClass: document.querySelector("#winSheet")?.className || null,
      winSheetZIndex: document.querySelector("#winSheet") ? getComputedStyle(document.querySelector("#winSheet")).zIndex : null,
      winMascotSrc: document.querySelector("#winMascotImg")?.getAttribute("src") || null,
      winTitle: txt("#winTitle"),
      winSub: txt("#winSub"),
      winSheetButtons: [...document.querySelectorAll("#winSheet button")]
        .filter(vis)
        .map(b => ({ id: b.id, text: b.innerText.trim(), rect: rectOf(b) })),
      qrModalVisible: vis(document.querySelector("#qrModal")),
      qrModalRect: rectOf("#qrModal"),
      backdropClass: backdropEl?.className || null,
      backdropImgVisible: vis(backdropImg),
      backdropImgOpacity: backdropImg ? getComputedStyle(backdropImg).opacity : null,
      backdropImgSrcHead: backdropImg?.getAttribute("src")?.slice(0, 48) || null,
      scene3dChildren: scene3dEl?.children?.length || 0,
      scene3dCanvasRect: rectOf(scene3dCanvas)
    };
  });
}

async function tapTouchControls(page) {
  return page.evaluate(() => {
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
}

async function playGame20s(page, mode, useTouch = false) {
  const start = Date.now();
  const timeline = [];
  let iter = 0;
  const touchBtns = useTouch ? await tapTouchControls(page) : {};

  while (Date.now() - start < 20000) {
    iter++;
    // Stop sending random inputs if win/loss sheet popped up so we can inspect it cleanly!
    const earlyWin = await page.evaluate(() => {
      const w = document.querySelector("#winSheet");
      return w ? w.classList.contains("show") && w.offsetHeight > 0 : false;
    });
    if (earlyWin) {
      const snap = await page.evaluate(() => {
        const txt = s => document.querySelector(s)?.innerText?.trim() || null;
        return {
          coins: txt("#hudCoins"),
          deaths: txt("#hudDeaths"),
          time: txt("#hudTime"),
          extra: txt("#hudExtra"),
          winVis: true,
          winTitle: txt("#winTitle"),
          winSub: txt("#winSub")
        };
      });
      timeline.push({ iter, tSec: Math.round((Date.now() - start) / 1000), ...snap });
      break;
    }

    if (useTouch && touchBtns.right && iter <= 3) {
      for (const key of ["right", "up", "action", "left", "down"]) {
        const pt = touchBtns[key];
        if (pt) {
          await page.touchscreen.tap(pt.x, pt.y).catch(async () => {
            await page.mouse.click(pt.x, pt.y).catch(() => {});
          });
          await page.waitForTimeout(160);
        }
      }
    } else if (mode === "platformer") {
      await page.keyboard.down("ArrowRight");
      await page.keyboard.down("Space");
      await page.waitForTimeout(360);
      await page.keyboard.up("Space");
      await page.waitForTimeout(260);
      await page.keyboard.down("Space");
      await page.waitForTimeout(300);
      await page.keyboard.up("Space");
      await page.keyboard.up("ArrowRight");
      await page.keyboard.down("ArrowLeft");
      await page.keyboard.press("ArrowUp");
      await page.waitForTimeout(240);
      await page.keyboard.up("ArrowLeft");
    } else if (mode === "racer") {
      await page.keyboard.down("ArrowUp");
      await page.waitForTimeout(480);
      await page.keyboard.down("ArrowRight");
      await page.waitForTimeout(300);
      await page.keyboard.up("ArrowRight");
      await page.keyboard.press("Space");
      await page.waitForTimeout(360);
      await page.keyboard.down("ArrowLeft");
      await page.waitForTimeout(250);
      await page.keyboard.up("ArrowLeft");
      await page.keyboard.up("ArrowUp");
    } else if (mode === "blaster") {
      await page.keyboard.down("ArrowRight");
      await page.keyboard.press("Space");
      await page.waitForTimeout(220);
      const cRect = await page.evaluate(() => {
        const c = document.querySelector("#playCanvas");
        if (!c) return null;
        const r = c.getBoundingClientRect();
        return r.width > 0 ? { x: r.x + r.width * 0.65, y: r.y + r.height * 0.35 } : null;
      });
      if (cRect) await page.mouse.click(cRect.x, cRect.y).catch(() => {});
      await page.waitForTimeout(220);
      await page.keyboard.up("ArrowRight");
      await page.keyboard.down("ArrowUp");
      await page.keyboard.press("Space");
      await page.waitForTimeout(220);
      await page.keyboard.up("ArrowUp");
      await page.keyboard.down("ArrowLeft");
      await page.keyboard.press("Space");
      await page.waitForTimeout(220);
      await page.keyboard.up("ArrowLeft");
    } else {
      await page.keyboard.down("ArrowRight");
      await page.keyboard.press("Space");
      await page.waitForTimeout(280);
      await page.keyboard.up("ArrowRight");
      await page.keyboard.down("ArrowUp");
      await page.keyboard.press("Space");
      await page.waitForTimeout(240);
      await page.keyboard.up("ArrowUp");
      await page.keyboard.down("ArrowLeft");
      await page.keyboard.press("Space");
      await page.waitForTimeout(280);
      await page.keyboard.up("ArrowLeft");
      await page.keyboard.down("ArrowDown");
      await page.waitForTimeout(220);
      await page.keyboard.up("ArrowDown");
      const target = await page.evaluate(() => {
        const el = document.querySelector("iframe.arcade-frame, iframe") || document.querySelector("#playCanvas");
        if (!el) return null;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return null;
        return { x: r.x + r.width * (0.25 + Math.random() * 0.5), y: r.y + r.height * (0.25 + Math.random() * 0.5) };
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

    if (iter === 2 || iter % 4 === 0) {
      const snap = await page.evaluate(() => {
        const txt = s => document.querySelector(s)?.innerText?.trim() || null;
        const winEl = document.querySelector("#winSheet");
        const winVis = winEl ? winEl.classList.contains("show") && winEl.offsetHeight > 0 : false;
        return {
          coins: txt("#hudCoins"),
          deaths: txt("#hudDeaths"),
          time: txt("#hudTime"),
          extra: txt("#hudExtra"),
          actionBtn: txt('[data-testid="action-btn"]'),
          backdropHas3d: !!document.querySelector("#stageBackdrop.has-3d"),
          backdropImgVis: (() => {
            const img = document.querySelector("#stageBackdropImg");
            return img ? Number(getComputedStyle(img).opacity) > 0.1 : false;
          })(),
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
  // 1. Phone 390x844: Round 4 Home (hero.mp4, stickers, trust modal, View All 11 templates, Daily Challenge -> SketchPad stencils) + Starfruit Orchard Catch 20s
  summary.zeroBuildPhone = await withSinglePage(
    browser,
    { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    async (page, consoleErrors, apiLog, consoleWarnings) => {
      const shots = [];
      const t0 = Date.now();
      await page.goto(LIVE_URL, { waitUntil: "networkidle", timeout: 30000 });
      const homeLoadMs = Date.now() - t0;
      await page.waitForTimeout(1200); // allow hero.mp4 to advance frames

      const homeInfo = await inspectHome(page);
      shots.push(await saveShot(page, "c4-01-home-phone.jpg"));
      shots.push(await saveShot(page, "c4-01-home-phone-full.jpg", true));

      // Check Sticker Album modal & Trust modal on phone
      let stickerModalInfo = null;
      const stickerBtn = page.locator('[data-testid="sticker-album-btn"]');
      if (await stickerBtn.isVisible().catch(() => false)) {
        await stickerBtn.click();
        await page.waitForTimeout(300);
        shots.push(await saveShot(page, "c4-02-stickers-modal-phone.jpg"));
        stickerModalInfo = await page.evaluate(() => ({
          text: document.querySelector("#stickersModal")?.innerText?.trim()?.replace(/\s+/g, " ") || null
        }));
        await page.keyboard.press("Escape");
        await page.waitForTimeout(250);
      }

      let trustModalInfo = null;
      const trustBtn = page.locator('[data-testid="trust-pill"]');
      if (await trustBtn.isVisible().catch(() => false)) {
        await trustBtn.scrollIntoViewIfNeeded().catch(() => {});
        await trustBtn.click();
        await page.waitForTimeout(300);
        shots.push(await saveShot(page, "c4-03-trust-modal-phone.jpg"));
        trustModalInfo = await page.evaluate(() => ({
          text: document.querySelector("#trustModal")?.innerText?.trim()?.replace(/\s+/g, " ") || null,
          mascotSrc: document.querySelector("#trustModal img")?.getAttribute("src") || null
        }));
        await page.keyboard.press("Escape");
        await page.waitForTimeout(250);
      }

      // Expand View All -> inspect ALL 11 sample cards (including fruit-catcher, manor-detective, sunstone-runner!)
      const moreBtn = page.locator('[data-testid="more-modes"]');
      let allTemplatesCards = null;
      if (await moreBtn.isVisible().catch(() => false)) {
        await moreBtn.click();
        await page.waitForTimeout(500);
        shots.push(await saveShot(page, "c4-04-templates-all11-phone.jpg", true));
        allTemplatesCards = await page.evaluate(() =>
          [...document.querySelectorAll('[data-testid="sample-card"]')].map(c => {
            const img = c.querySelector("img");
            const svg = c.querySelector("svg");
            return {
              id: c.dataset?.sampleId || null,
              text: c.innerText.trim().replace(/\s+/g, " "),
              hasImg: !!img,
              imgSrc: img?.getAttribute("src") || null,
              imgNaturalW: img?.naturalWidth || 0,
              imgHidden: img ? img.hidden || getComputedStyle(img).display === "none" : true,
              hasSvg: !!svg,
              svgVisible: svg ? getComputedStyle(svg).display !== "none" && svg.getBoundingClientRect().width > 0 : false
            };
          })
        );
      }

      // Check Create screen & Daily Challenge -> SketchPad Guide stencils
      await page.goto(LIVE_URL, { waitUntil: "domcontentloaded", timeout: 25000 });
      await page.waitForSelector("#openCreateBtn", { timeout: 15000 });
      const dailyBtn = page.locator('[data-testid="daily-challenge"]');
      let dailySketchPadInfo = null;
      if (await dailyBtn.isVisible().catch(() => false)) {
        await dailyBtn.click();
        await page.waitForTimeout(450);
        // Cycle Guide stencil button inside SketchPad!
        const guideBtn = page.locator("button:has-text('Guide')").first();
        if (await guideBtn.isVisible().catch(() => false)) {
          await guideBtn.click();
          await page.waitForTimeout(200);
          await guideBtn.click();
          await page.waitForTimeout(200);
        }
        shots.push(await saveShot(page, "c4-05-daily-sketchpad-stencil-phone.jpg"));
        dailySketchPadInfo = await page.evaluate(() => ({
          ideaInputVal: document.querySelector("#ideaInput")?.value || null,
          guideBtnText: [...document.querySelectorAll("button")].find(b => /Guide/i.test(b.innerText))?.innerText?.trim() || null,
          noticeText: document.querySelector(".sp-notice")?.innerText?.trim() || null
        }));
        const cancelBtn = page.locator("button:has-text('Cancel'), button[aria-label*='Close']").first();
        if (await cancelBtn.isVisible().catch(() => false)) await cancelBtn.click();
        else await page.keyboard.press("Escape");
        await page.waitForTimeout(300);
      }

      // Screenshot reordered Create screen on 390x844 phone
      await page.click("#openCreateBtn").catch(() => {});
      await page.waitForTimeout(300);
      shots.push(await saveShot(page, "c4-06-create-multimodal-phone.jpg", true));
      const createInfo = await page.evaluate(() => ({
        stepHeadings: [...document.querySelectorAll("#screenCreate h2, #screenCreate h3, #screenCreate .step-label, #screenCreate .card-kicker")].map(el =>
          el.innerText.trim()
        ),
        ideaY: Math.round(document.querySelector("#ideaInput")?.getBoundingClientRect()?.y || 0),
        drawY: Math.round(document.querySelector("#drawHereBtn, #drawSketchBtn")?.getBoundingClientRect()?.y || 0),
        mascotImgs: [...document.querySelectorAll("#screenCreate img")].map(i => i.getAttribute("src"))
      }));

      // Open brand-new custom sample: Starfruit Orchard Catch (fruit-catcher) via View All on Phone & play 20s!
      await page.goto(LIVE_URL, { waitUntil: "domcontentloaded", timeout: 25000 });
      await page.waitForSelector('[data-testid="more-modes"]', { timeout: 15000 });
      await page.click('[data-testid="more-modes"]');
      await page.waitForTimeout(400);
      const cards = page.locator('[data-testid="sample-card"]');
      const cnt = await cards.count();
      let fruitIdx = 0;
      for (let i = 0; i < cnt; i++) {
        const t = await cards.nth(i).innerText();
        if (/starfruit|fruit|orchard/i.test(t)) {
          fruitIdx = i;
          break;
        }
      }
      await cards.nth(fruitIdx).click();
      await page.waitForTimeout(450);
      const fruitScreen2 = await inspectScreen2(page);
      shots.push(await saveShot(page, "c4-07-fruit-screen2-phone.jpg"));

      await page.click('[data-testid="play-level"]');
      await page.waitForTimeout(700);
      const fruitStageStart = await inspectStageLayout(page);
      shots.push(await saveShot(page, "c4-08-fruit-stage-start-phone.jpg"));

      if (fruitStageStart.startOverlayVisible) {
        await page.click("#stageStartOverlay").catch(() => {});
        await page.waitForTimeout(300);
      }
      const fruitPlay = await playGame20s(page, "custom", true);
      const fruitAfter20s = await inspectStageLayout(page);
      shots.push(await saveShot(page, "c4-09-fruit-stage-play-phone.jpg"));

      return {
        homeLoadMs,
        homeInfo,
        stickerModalInfo,
        trustModalInfo,
        allTemplatesCards,
        dailySketchPadInfo,
        createInfo,
        fruitScreen2,
        fruitStageStart,
        fruitPlay,
        fruitAfter20s,
        consoleErrors,
        consoleWarnings,
        apiLog,
        shots
      };
    }
  );

  // 2. Desktop 1280x800: Home (hero.mp4 + View All 11 templates) + Lantern Manor Clues (manor-detective) 20s Stage with /api/art & SketchScene3D!
  summary.zeroBuildDesktop = await withSinglePage(
    browser,
    { viewport: { width: 1280, height: 800 } },
    async (page, consoleErrors, apiLog, consoleWarnings) => {
      const shots = [];
      await page.goto(LIVE_URL, { waitUntil: "networkidle", timeout: 30000 });
      await page.waitForTimeout(1200);
      const homeDesktop = await inspectHome(page);
      shots.push(await saveShot(page, "c4-10-home-desktop.jpg"));

      // Expand View All on desktop too so we see desktop 11-card grid!
      if (await page.locator('[data-testid="more-modes"]').isVisible().catch(() => false)) {
        await page.click('[data-testid="more-modes"]');
        await page.waitForTimeout(450);
        shots.push(await saveShot(page, "c4-11-templates-all11-desktop.jpg", true));
      }

      // Open Lantern Manor Clues (manor-detective) -> Screen 2 -> Stage Start -> wait for /api/art -> play 20s!
      const cards = page.locator('[data-testid="sample-card"]');
      const cnt = await cards.count();
      let manorIdx = 0;
      for (let i = 0; i < cnt; i++) {
        const t = await cards.nth(i).innerText();
        if (/manor|detective|lantern/i.test(t)) {
          manorIdx = i;
          break;
        }
      }
      await cards.nth(manorIdx).click();
      await page.waitForTimeout(450);
      const manorScreen2 = await inspectScreen2(page);
      shots.push(await saveShot(page, "c4-12-manor-screen2-desktop.jpg"));

      await page.click('[data-testid="play-level"]');
      // Wait up to 9s while on Stage Start to observe /api/art + SketchScene3D mounting live!
      await page.waitForResponse(r => r.url().includes("/api/art"), { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(900);
      const manorStageStart = await inspectStageLayout(page);
      shots.push(await saveShot(page, "c4-13-manor-stage-start-3d-desktop.jpg"));

      if (manorStageStart.startOverlayVisible) {
        await page.click("#stageStartOverlay").catch(() => {});
        await page.waitForTimeout(300);
      }
      const manorPlay = await playGame20s(page, "custom", false);
      const manorAfter20s = await inspectStageLayout(page);
      shots.push(await saveShot(page, "c4-14-manor-stage-play-desktop.jpg"));

      // Exit Stage
      await page.click("#stageExitBtn").catch(() => page.keyboard.press("Escape"));
      await page.waitForTimeout(350);
      const manorAfterExit = await inspectStageLayout(page);

      return {
        homeDesktop,
        manorScreen2,
        manorStageStart,
        manorPlay,
        manorAfter20s,
        manorAfterExit,
        consoleErrors,
        consoleWarnings,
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
        await page.waitForTimeout(500);

        out.screen2 = await inspectScreen2(page);
        shots.push(await saveShot(page, `${cfg.prefix}-review.jpg`));
        shots.push(await saveShot(page, `${cfg.prefix}-review-full.jpg`, true));

        // Optional: test #heroCutoutBadge toggle + #remixChips on photo build!
        if (cfg.testRemixAndHeroToggle) {
          const heroBtn = page.locator("#heroCutoutBadge");
          if (await heroBtn.isVisible().catch(() => false)) {
            await heroBtn.click().catch(() => {});
            await page.waitForTimeout(250);
            out.afterHeroToggleOff = await inspectScreen2(page);
            shots.push(await saveShot(page, `${cfg.prefix}-hero-off.jpg`));
          }

          // Click "🍄 Platformer" remix chip, inspect sprites/toast/playBtn overlap, then click "🏎️ Race track", then back to original
          const origMode = out.screen2.selectedMode;
          const platChip = page.locator('#remixChips button:has-text("Platformer"), [data-testid="remix-chips"] button:has-text("Platformer")').first();
          if (await platChip.isVisible().catch(() => false)) {
            await platChip.click();
            await page.waitForTimeout(700);
            out.afterPlatformerRemix = await inspectScreen2(page);
            shots.push(await saveShot(page, `${cfg.prefix}-remix-platformer.jpg`));
          }
          const racerChip = page.locator('#remixChips button:has-text("Race"), [data-testid="remix-chips"] button:has-text("Race")').first();
          if (await racerChip.isVisible().catch(() => false)) {
            await racerChip.click();
            await page.waitForTimeout(700);
            out.afterRacerRemix = await inspectScreen2(page);
            shots.push(await saveShot(page, `${cfg.prefix}-remix-racer.jpg`));
          }
          // Restore original mode if desired, OR keep remixed? Let's restore original mode via chip so we play what Gemini picked, unless cfg.keepRemixMode!
          if (!cfg.keepRemixMode && origMode) {
            await page.selectOption("#editModeSelect", origMode).catch(() => {});
            await page.waitForTimeout(600);
          }
        }

        // Click Play Game -> enters Full-Screen Game Stage!
        await page.click('[data-testid="play-level"]');
        // Wait up to 8s for /api/art painted backdrop so we measure its latency & visual result on Stage Start!
        await page.waitForResponse(r => r.url().includes("/api/art"), { timeout: 12000 }).catch(() => {});
        await page.waitForTimeout(800);
        out.stageStart = await inspectStageLayout(page);
        shots.push(await saveShot(page, `${cfg.prefix}-stage-start.jpg`));

        if (cfg.testListen && (await page.locator("#stageListenBtn").isVisible().catch(() => false))) {
          const tListen = Date.now();
          await page.click("#stageListenBtn");
          await page.waitForResponse(r => r.url().includes("/api/tts"), { timeout: 20000 }).catch(() => {});
          await page.waitForTimeout(400);
          out.listenElapsedMs = Date.now() - tListen;
        }

        // Start game!
        if (out.stageStart.startOverlayVisible) {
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

        if (out.stageAfter20s.winSheetVisible) {
          shots.push(await saveShot(page, `${cfg.prefix}-winsheet.jpg`));
          // Test dismissing #winSheet via the new #winCloseBtn ('✕') if present!
          const winClose = page.locator("#winCloseBtn");
          if (await winClose.isVisible().catch(() => false)) {
            await winClose.click({ timeout: 3000 }).catch(() => {});
            await page.waitForTimeout(300);
            out.afterWinCloseBtn = await inspectStageLayout(page);
          }
        }

        // Test Stage Coach Drawer & /api/adapt
        if (cfg.coachRequest) {
          const coachToggle = page.locator("#stageCoachToggleBtn");
          if (await coachToggle.isVisible().catch(() => false)) {
            await coachToggle.click({ timeout: 5000 }).catch(() => {});
            await page.waitForTimeout(350);
            out.coachDrawerState = await inspectStageLayout(page);
            shots.push(await saveShot(page, `${cfg.prefix}-coach-drawer.jpg`));
          }
          const reqInput = page.locator("#coachRequestInput");
          if (await reqInput.isVisible().catch(() => false)) {
            const tCoach = Date.now();
            await reqInput.fill(cfg.coachRequest);
            await page.click("#coachRequestBtn", { timeout: 5000 }).catch(() => {});
            await page.waitForResponse(r => r.url().includes("/api/adapt"), { timeout: 60000 }).catch(() => {});
            await page.waitForTimeout(900);
            out.coachWallMs = Date.now() - tCoach;
            if (await page.locator("#stageStartOverlay").isVisible().catch(() => false)) {
              shots.push(await saveShot(page, `${cfg.prefix}-after-coach-start.jpg`));
              await page.click("#stageStartOverlay").catch(() => {});
              await page.waitForTimeout(450);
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
      await page.waitForResponse(r => r.url().includes("/api/art"), { timeout: 12000 }).catch(() => {});
      await page.waitForTimeout(900);
      const shot = await saveShot(page, "c4-30-shared-link-open-phone.jpg");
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
    console.log("[Step 1/6] Zero-build Phone & Desktop checks on Round 4 live Cloud Run...");
    await runZeroBuildChecks(browser, summary);

    console.log("[Step 2/6] Live Build 1 (Phone 390x844 — Photo upload samples/3-simple-box-sketch.png + Hero toggle + Remix chips + 20s play + Coach)...");
    summary.builds.push(
      await runLiveBuild(browser, {
        id: "b1-photo-box-sketch-phone",
        prefix: "c4-15-b1-photo-phone",
        width: 390,
        height: 844,
        isMobile: true,
        hasTouch: true,
        file: "samples/3-simple-box-sketch.png",
        testRemixAndHeroToggle: true,
        keepRemixMode: true, // Play it as the remixed Racer/Platformer to test real sketch-to-remix gameplay!
        coachRequest: "switch to a volcanic lava theme and make my hero a dragon"
      })
    );

    console.log("[Step 3/6] Live Build 2 (Phone 390x844 — Gully Cricket custom sports game + 20s touch play + Coach + Share)...");
    const b2 = await runLiveBuild(browser, {
      id: "b2-gully-cricket-phone",
      prefix: "c4-16-b2-cricket-phone",
      width: 390,
      height: 844,
      isMobile: true,
      hasTouch: true,
      prompt: "gully cricket super sixes batting against tricky spin bowlers",
      coachRequest: "make it a night stadium under floodlights and add a golden sixer ball",
      testShare: true
    });
    summary.builds.push(b2);

    console.log("[Step 4/6] Live Build 3 (Desktop 1280x800 — Pirate Island Platformer + Listen TTS + 20s play + Coach sprite/palette swap)...");
    summary.builds.push(
      await runLiveBuild(browser, {
        id: "b3-pirate-platformer-desktop",
        prefix: "c4-17-b3-pirate-desktop",
        width: 1280,
        height: 800,
        prompt: "pirate island platformer jumping across ship masts and stomping crab bots",
        testListen: true,
        coachRequest: "turn the world into icy snow and make my hero a penguin"
      })
    );

    console.log("[Step 5/6] Live Build 4 (Desktop 1280x800 — Auto Rickshaw Drift Racer + 20s play + Coach + Stage Share QR)...");
    const b4 = await runLiveBuild(browser, {
      id: "b4-autorickshaw-racer-desktop",
      prefix: "c4-18-b4-racer-desktop",
      width: 1280,
      height: 800,
      prompt: "auto rickshaw night drift race through bazaar turns with turbo boost pads",
      coachRequest: "make my rickshaw faster and add 2 extra boost pads",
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
  fs.writeFileSync(path.resolve("reviews/tools/critique-0508-summary.json"), JSON.stringify(summary, null, 2));
  console.log("Critique 0508 live run finished! Summary saved to reviews/tools/critique-0508-summary.json");
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
