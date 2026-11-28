import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const LIVE_URL = "https://sketch-to-play-232627067329.asia-south1.run.app";
const OUT_DIR = path.resolve("reviews/shots");
fs.mkdirSync(OUT_DIR, { recursive: true });

async function saveShot(page, name, fullPage = false) {
  const filePath = path.join(OUT_DIR, name);
  let quality = fullPage ? 68 : 80;
  await page.screenshot({ path: filePath, type: "jpeg", quality, fullPage });
  let stat = fs.statSync(filePath);
  while (stat.size > 195 * 1024 && quality > 30) {
    quality -= 10;
    await page.screenshot({ path: filePath, type: "jpeg", quality, fullPage });
    stat = fs.statSync(filePath);
  }
  return { name, kb: Math.round(stat.size / 102.4) / 10 };
}

// Obey 03:00 tight-memory rule: strictly 1 browser context + 1 page open at any moment, always closed in finally.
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
            hasSprites: postData.includes('"sprites"'),
            hasRequest: postData.includes('"request"'),
            hasPrevId: postData.includes('"previousInteractionId"')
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
            physics: json.physics || null,
            modeDefaults: json.modeDefaults || null,
            source: json.source,
            model: json.model,
            buildMs: json.buildMs,
            interactionIdPresent: Boolean(json.interactionId),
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
            customUsesHudTime: json.customGame?.code ? json.customGame.code.includes("timeLeftSec") : false,
            customCodeSnippet: json.customGame?.code ? json.customGame.code.slice(0, 480) : null,
            hint: json.hint || null,
            difficultyChange: json.difficultyChange || null,
            hasImageDataUrl: !!json.imageDataUrl,
            artDataLen: json.imageDataUrl ? json.imageDataUrl.length : 0,
            artModel: json.imageDataUrl !== undefined ? json.model : undefined,
            artMs: json.ms || undefined,
            mediaStatus: json.art !== undefined ? json : undefined,
            note: json.note || null,
            error: json.error || null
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
      return {
        id: c.dataset?.sampleId || null,
        cat: c.dataset?.category || null,
        text: c.innerText.trim().replace(/\s+/g, " "),
        visible: vis(c),
        hasImg: !!img,
        imgVis: vis(img),
        imgLoading: img?.getAttribute("loading") || null,
        imgSrc: img?.getAttribute("src") || null,
        imgNaturalW: img?.naturalWidth || 0,
        hasSvg: !!svg,
        svgVis: vis(svg)
      };
    });
    const imgs = [...document.querySelectorAll("img")]
      .filter(vis)
      .map(i => ({
        id: i.id || null,
        src: i.getAttribute("src"),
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
            paused: heroVid.paused,
            currentTime: Math.round((heroVid.currentTime || 0) * 100) / 100,
            readyState: heroVid.readyState,
            videoWidth: heroVid.videoWidth || 0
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
    const underlayEl = document.querySelector("#sketchUnderlay, .sketch-underlay, #stampUnderlayImg");
    return {
      viewport: { w: window.innerWidth, h: window.innerHeight },
      decisionText: txt("#decisionCard"),
      solverBadge: txt("#solverBadge"),
      heroBadgeVisible: vis(document.querySelector("#heroCutoutBadge")),
      heroBadgeText: txt("#heroCutoutBadge"),
      selectedMode: document.querySelector("#editModeSelect")?.value || null,
      stampBoardVisible: vis(document.querySelector("#stampBoard")),
      stampBoardRect: rectOf("#stampBoard"),
      customBannerVisible: vis(document.querySelector("#customModeBanner")),
      customBannerRect: rectOf("#customModeBanner"),
      customBannerText: txt("#customModeBanner"),
      sketchPreviewVisible: vis(document.querySelector("#sketchPreviewCard")),
      underlayBarVisible: vis(document.querySelector("#underlayBar")),
      underlayInputVal: document.querySelector("#underlayBar input[type='range'], #underlayOpacity")?.value || null,
      underlayElFound: !!underlayEl,
      underlayElOpacity: underlayEl ? getComputedStyle(underlayEl).opacity : null,
      editorFooterRect: rectOf("#screen2 .editor-footer"),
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

async function inspectStageAndScreen3(page) {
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

    let canvasTopPixel = null;
    let canvasCornerPixel = null;
    try {
      const c = document.querySelector("#playCanvas");
      if (c && c.width > 10 && c.height > 10) {
        const ctx2d = c.getContext("2d");
        if (ctx2d) {
          const pxTop = ctx2d.getImageData(Math.floor(c.width * 0.5), Math.floor(c.height * 0.08), 1, 1).data;
          canvasTopPixel = { r: pxTop[0], g: pxTop[1], b: pxTop[2], a: pxTop[3] };
          const pxCorner = ctx2d.getImageData(4, 4, 1, 1).data;
          canvasCornerPixel = { r: pxCorner[0], g: pxCorner[1], b: pxCorner[2], a: pxCorner[3] };
        }
      }
    } catch {}

    return {
      viewport: { w: window.innerWidth, h: window.innerHeight },
      scrollY: Math.round(window.scrollY),
      bodyClass: document.body.className,
      screen3Class: document.querySelector("#screen3")?.className || null,
      isStageMode: document.querySelector("#screen3")?.classList.contains("stage-mode") || false,
      topbarRect: rectOf(".topbar"),
      stageBgVar: document.querySelector("#screen3")?.style.getPropertyValue("--stage-bg") || null,
      stageAccentVar: document.querySelector("#screen3")?.style.getPropertyValue("--stage-accent") || null,
      fullscreenElementId: document.fullscreenElement ? document.fullscreenElement.id || document.fullscreenElement.tagName : null,
      activeScreens: [...document.querySelectorAll(".screen.active")].map(s => s.id),
      startOverlayVisible: vis(document.querySelector("#stageStartOverlay")),
      startTitle: txt("#stageStartTitle"),
      startMode: txt("#stageStartMode"),
      startStory: txt("#stageStartStory"),
      startTwist: txt("#stageStartTwist"),
      startMascotSrc: document.querySelector("#stageStartMascotImg")?.getAttribute("src") || null,
      listenBtnRect: rectOf("#stageListenBtn"),
      canvasRect: rectOf("#playCanvas"),
      canvasTopPixel,
      canvasCornerPixel,
      iframeRect: rectOf(iframe),
      hudBarRect: rectOf(".hud-bar, #hudBar, .play-hud"),
      hudValues: {
        coins: txt("#hudCoins"),
        deaths: txt("#hudDeaths"),
        time: txt("#hudTime"),
        extra: txt("#hudExtra"),
        actionBtnText: txt('[data-testid="action-btn"]')
      },
      toolbarButtons: [...document.querySelectorAll("#screen3 .play-toolbar button, #screen3 .stage-tools button, #screen3 .play-actions button")]
        .filter(vis)
        .map(b => ({ id: b.id, text: b.innerText.trim(), zIndex: getComputedStyle(b).zIndex, rect: rectOf(b) })),
      toolbarZIndex: document.querySelector(".play-toolbar") ? getComputedStyle(document.querySelector(".play-toolbar")).zIndex : null,
      dpadRect: rectOf("#dpad, .dpad, .touch-pad, .controls-row, .dpad-card"),
      actionBtnRect: rectOf('[data-testid="action-btn"]'),
      coachCardVisible: vis(document.querySelector("#coachCard")),
      coachCardRect: rectOf("#coachCard"),
      coachNoteText: txt("#coachNote"),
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
      toastVisible: vis(document.querySelector("#toast")),
      toastText: txt("#toast"),
      backdropClass: backdropEl?.className || null,
      backdropImgVisible: vis(backdropImg),
      backdropImgOpacity: backdropImg ? getComputedStyle(backdropImg).opacity : null,
      backdropImgSrcHead: backdropImg?.getAttribute("src")?.slice(0, 56) || null,
      scene3dChildren: scene3dEl?.children?.length || 0,
      scene3dCanvasRect: rectOf(scene3dCanvas)
    };
  });
}

async function holdDomButton(page, dirName, holdMs, alsoTapAction = false) {
  await page.evaluate(
    async ({ dirName, holdMs, alsoTapAction }) => {
      const matchBtn = name => {
        for (const b of document.querySelectorAll("button")) {
          const st = getComputedStyle(b);
          const r = b.getBoundingClientRect();
          if (st.display === "none" || st.visibility === "hidden" || r.width <= 0) continue;
          const label = b.dataset?.dir || b.getAttribute("aria-label") || b.id || b.innerText.trim();
          if (name === "action" && b.getAttribute("data-testid") === "action-btn") return b;
          if (name === "right" && /right|→|▶/i.test(label)) return b;
          if (name === "left" && /left|←|◀/i.test(label)) return b;
          if (name === "up" && /up|↑|▲/i.test(label)) return b;
          if (name === "down" && /down|↓|▼/i.test(label)) return b;
        }
        return null;
      };
      const btn = matchBtn(dirName);
      const actBtn = alsoTapAction ? matchBtn("action") : null;
      if (!btn) return false;
      const r = btn.getBoundingClientRect();
      btn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, pointerId: 1 }));
      await new Promise(res => setTimeout(res, Math.floor(holdMs * 0.35)));
      if (actBtn) {
        const ar = actBtn.getBoundingClientRect();
        actBtn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: ar.x + ar.width / 2, clientY: ar.y + ar.height / 2, pointerId: 2 }));
        await new Promise(res => setTimeout(res, 180));
        actBtn.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, clientX: ar.x + ar.width / 2, clientY: ar.y + ar.height / 2, pointerId: 2 }));
      }
      await new Promise(res => setTimeout(res, Math.ceil(holdMs * 0.65)));
      btn.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, pointerId: 1 }));
      return true;
    },
    { dirName, holdMs, alsoTapAction }
  );
}

async function playGame20s(page, mode, useTouch = false) {
  const start = Date.now();
  const timeline = [];
  let iter = 0;

  while (Date.now() - start < 20000) {
    iter++;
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

    if (useTouch && iter <= 5) {
      if (mode === "platformer") {
        await holdDomButton(page, "right", 560, true);
        await holdDomButton(page, "right", 480, true);
        await holdDomButton(page, "left", 240, false);
      } else {
        await holdDomButton(page, "right", 400, true);
        await holdDomButton(page, "left", 400, false);
        await holdDomButton(page, "up", 240, true);
      }
      const target = await page.evaluate(() => {
        const el = document.querySelector("iframe.arcade-frame, iframe") || document.querySelector("#playCanvas");
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return r.width > 0 ? { x: r.x + r.width * (0.2 + Math.random() * 0.6), y: r.y + r.height * 0.65 } : null;
      });
      if (target) await page.touchscreen.tap(target.x, target.y).catch(() => {});
    } else if (mode === "platformer") {
      await page.keyboard.down("ArrowRight");
      await page.keyboard.down("Space");
      await page.waitForTimeout(380);
      await page.keyboard.up("Space");
      await page.waitForTimeout(220);
      await page.keyboard.down("Space");
      await page.waitForTimeout(300);
      await page.keyboard.up("Space");
      await page.keyboard.up("ArrowRight");
      await page.keyboard.down("ArrowLeft");
      await page.waitForTimeout(180);
      await page.keyboard.up("ArrowLeft");
    } else if (mode === "racer") {
      await page.keyboard.down("ArrowUp");
      await page.waitForTimeout(520);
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
      await page.waitForTimeout(200);
      const pts = await page.evaluate(() => {
        const c = document.querySelector("#playCanvas");
        if (!c) return [];
        const r = c.getBoundingClientRect();
        if (r.width <= 0) return [];
        return [
          { x: r.x + r.width * 0.72, y: r.y + r.height * 0.28 },
          { x: r.x + r.width * 0.32, y: r.y + r.height * 0.25 },
          { x: r.x + r.width * 0.55, y: r.y + r.height * 0.68 }
        ];
      });
      for (const p of pts) {
        await page.mouse.click(p.x, p.y).catch(() => {});
        await page.waitForTimeout(140);
      }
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
      await page.waitForTimeout(340);
      await page.keyboard.up("ArrowRight");
      await page.keyboard.down("ArrowLeft");
      await page.keyboard.press("Space");
      await page.waitForTimeout(340);
      await page.keyboard.up("ArrowLeft");
      await page.keyboard.down("ArrowUp");
      await page.waitForTimeout(200);
      await page.keyboard.up("ArrowUp");
      const target = await page.evaluate(() => {
        const el = document.querySelector("iframe.arcade-frame, iframe") || document.querySelector("#playCanvas");
        if (!el) return null;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return null;
        return { x: r.x + r.width * (0.2 + Math.random() * 0.6), y: r.y + r.height * (0.35 + Math.random() * 0.4) };
      });
      if (target) {
        if (useTouch) await page.touchscreen.tap(target.x, target.y).catch(() => {});
        else {
          await page.mouse.move(target.x, target.y);
          await page.mouse.click(target.x, target.y).catch(() => {});
        }
      }
    }

    if (iter === 2 || iter % 3 === 0) {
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
          winVis,
          winTitle: txt("#winTitle")
        };
      });
      timeline.push({ iter, tSec: Math.round((Date.now() - start) / 1000), ...snap });
    }
  }
  return { timeline };
}

async function runZeroBuildChecks(browser, summary) {
  // 1. Phone 390x844: Home + View All filter tabs (Arcade vs Maze) + SketchPad drawing & stencil + Sunstone Jump Runner 20s + Non-Stage Screen 3 check
  summary.zeroBuildPhone = await withSinglePage(
    browser,
    { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    async (page, consoleErrors, apiLog, consoleWarnings) => {
      const shots = [];
      const t0 = Date.now();
      await page.goto(LIVE_URL, { waitUntil: "networkidle", timeout: 35000 });
      const homeLoadMs = Date.now() - t0;
      await page.waitForTimeout(1000);
      const homeInfo = await inspectHome(page);
      shots.push(await saveShot(page, "c6-01-home-phone.jpg"));

      // Expand View All and test category filter pills ("Arcade" vs "Maze")!
      await page.click('[data-testid="more-modes"]').catch(() => {});
      await page.waitForTimeout(450);
      shots.push(await saveShot(page, "c6-02-templates-all11-phone.jpg", true));

      // Click "Arcade" filter pill, inspect visible cards, then click "Maze" filter pill, then "All"
      const filterResults = {};
      for (const fName of ["Arcade", "Maze", "All"]) {
        const fBtn = page.locator(`#templateFilters button:has-text("${fName}"), .filter-pill:has-text("${fName}")`).first();
        if (await fBtn.isVisible().catch(() => false)) {
          await fBtn.click().catch(() => {});
          await page.waitForTimeout(250);
          filterResults[fName] = await page.evaluate(() =>
            [...document.querySelectorAll('[data-testid="sample-card"]')]
              .filter(c => getComputedStyle(c).display !== "none" && !c.hidden && c.offsetHeight > 0)
              .map(c => ({ id: c.dataset?.sampleId, cat: c.dataset?.category, text: c.innerText.trim().replace(/\s+/g, " ") }))
          );
          if (fName === "Maze") shots.push(await saveShot(page, "c6-03-templates-maze-filter-phone.jpg", true));
        }
      }

      // Open Create -> SketchPad -> draw strokes + test Box tool + Guide stencil, then Cancel (0 Gemini calls)
      await page.click("#openCreateBtn").catch(() => {});
      await page.waitForTimeout(300);
      shots.push(await saveShot(page, "c6-04-create-phone.jpg", true));

      const drawBtn = page.locator("#drawHereBtn, #drawSketchBtn").first();
      let sketchPadCheck = null;
      if (await drawBtn.isVisible().catch(() => false)) {
        await drawBtn.click();
        await page.waitForTimeout(400);
        const spCanvas = page.locator("canvas").last();
        const box = await spCanvas.boundingBox().catch(() => null);
        if (box) {
          await page.mouse.move(box.x + box.width * 0.18, box.y + box.height * 0.72);
          await page.mouse.down();
          await page.mouse.move(box.x + box.width * 0.82, box.y + box.height * 0.72, { steps: 8 });
          await page.mouse.up();
        }
        const guideBtn = page.locator("button:has-text('Guide')").first();
        if (await guideBtn.isVisible().catch(() => false)) {
          await guideBtn.click();
          await page.waitForTimeout(200);
        }
        shots.push(await saveShot(page, "c6-05-sketchpad-phone.jpg"));
        sketchPadCheck = await page.evaluate(() => ({
          guideText: [...document.querySelectorAll("button")].find(b => /Guide/i.test(b.innerText))?.innerText?.trim() || null,
          mascotImgs: [...document.querySelectorAll("img")].filter(i => i.offsetHeight > 0).map(i => i.getAttribute("src"))
        }));
        const cancelBtn = page.locator("button[aria-label*='Cancel'], button:has-text('Cancel')").first();
        if (await cancelBtn.isVisible().catch(() => false)) await cancelBtn.click();
        else await page.keyboard.press("Escape");
        await page.waitForTimeout(300);
      }

      // Open Sunstone Jump Runner (sunstone-runner) on 390x844 Phone -> Screen 2 -> Stage Start -> 20s Play -> Exit Stage -> Non-Stage Screen 3!
      await page.goto(LIVE_URL, { waitUntil: "domcontentloaded", timeout: 25000 });
      await page.waitForSelector('[data-testid="more-modes"]', { timeout: 15000 });
      await page.click('[data-testid="more-modes"]');
      await page.waitForTimeout(350);
      const sunCard = page.locator('[data-testid="sample-card"][data-sample-id="sunstone-runner"]').first();
      await sunCard.click();
      await page.waitForTimeout(400);
      const sunScreen2 = await inspectScreen2(page);
      shots.push(await saveShot(page, "c6-06-sunstone-screen2-phone.jpg"));

      await page.click('[data-testid="play-level"]');
      await page.waitForResponse(r => r.url().includes("/api/art"), { timeout: 12000 }).catch(() => {});
      await page.waitForTimeout(700);
      const sunStageStart = await inspectStageAndScreen3(page);
      shots.push(await saveShot(page, "c6-07-sunstone-stage-start-phone.jpg"));

      if (sunStageStart.startOverlayVisible) {
        await page.click("#stageStartOverlay").catch(() => {});
        await page.waitForTimeout(300);
      }
      const sunPlay = await playGame20s(page, "custom", true);
      const sunAfter20s = await inspectStageAndScreen3(page);
      shots.push(await saveShot(page, "c6-08-sunstone-play-phone.jpg"));

      await page.click("#stageExitBtn").catch(() => page.keyboard.press("Escape"));
      await page.waitForTimeout(450);
      const sunNonStage = await inspectStageAndScreen3(page);
      shots.push(await saveShot(page, "c6-09-sunstone-nonstage-phone.jpg"));

      return {
        homeLoadMs,
        homeInfo,
        filterResults,
        sketchPadCheck,
        sunScreen2,
        sunStageStart,
        sunPlay,
        sunAfter20s,
        sunNonStage,
        consoleErrors,
        consoleWarnings,
        apiLog,
        shots
      };
    }
  );

  // 2. Desktop 1280x800: Home + View All + Cloud Hop Ledges (sky-jumper platformer) Screen 2 + Stage Start + 20s Play + R-key retry + Exit
  summary.zeroBuildDesktop = await withSinglePage(
    browser,
    { viewport: { width: 1280, height: 800 } },
    async (page, consoleErrors, apiLog, consoleWarnings) => {
      const shots = [];
      await page.goto(LIVE_URL, { waitUntil: "networkidle", timeout: 35000 });
      await page.waitForTimeout(1000);
      const homeDesktop = await inspectHome(page);
      shots.push(await saveShot(page, "c6-10-home-desktop.jpg"));

      if (await page.locator('[data-testid="more-modes"]').isVisible().catch(() => false)) {
        await page.click('[data-testid="more-modes"]');
        await page.waitForTimeout(400);
        shots.push(await saveShot(page, "c6-11-templates-all11-desktop.jpg", true));
      }

      const skyCard = page.locator('[data-testid="sample-card"][data-sample-id="sky-jumper"]').first();
      await skyCard.click();
      await page.waitForTimeout(450);
      const skyScreen2 = await inspectScreen2(page);
      shots.push(await saveShot(page, "c6-12-skyjumper-screen2-desktop.jpg"));

      await page.locator('[data-testid="play-level"]').scrollIntoViewIfNeeded().catch(() => {});
      await page.click('[data-testid="play-level"]');
      await page.waitForResponse(r => r.url().includes("/api/art"), { timeout: 14000 }).catch(() => {});
      await page.waitForTimeout(800);
      const skyStageStart = await inspectStageAndScreen3(page);
      shots.push(await saveShot(page, "c6-13-skyjumper-start-desktop.jpg"));

      if (skyStageStart.startOverlayVisible) {
        await page.click("#stageStartOverlay").catch(() => {});
        await page.waitForTimeout(300);
      }
      const skyPlay = await playGame20s(page, "platformer", false);
      const skyAfter20s = await inspectStageAndScreen3(page);
      shots.push(await saveShot(page, "c6-14-skyjumper-play-desktop.jpg"));

      // Test R-key instant retry on desktop!
      await page.keyboard.press("r");
      await page.waitForTimeout(350);
      const skyAfterRetry = await inspectStageAndScreen3(page);

      // Exit Stage via Escape
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
      const skyNonStage = await inspectStageAndScreen3(page);
      shots.push(await saveShot(page, "c6-15-skyjumper-nonstage-desktop.jpg"));

      return {
        homeDesktop,
        skyScreen2,
        skyStageStart,
        skyPlay,
        skyAfter20s,
        skyAfterRetry,
        skyNonStage,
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
        input: cfg.file ? `${cfg.file} + ${cfg.alsoPrompt || ""}` : cfg.prompt,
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
            await page.fill("#ideaInput", cfg.alsoPrompt);
            await page.waitForTimeout(150);
          }
          await page.locator('[data-testid="upload-input"]').setInputFiles(path.resolve(cfg.file));
          await page.waitForTimeout(500);
          const autoStarted = await page.evaluate(() => {
            const gen = document.querySelector("#screenGenerating, #loadingOverlay");
            return gen ? gen.classList.contains("active") || gen.offsetHeight > 0 : false;
          });
          out.uploadAutoStartedBuild = autoStarted;
          if (!autoStarted) {
            const buildBtn = page.locator("#ideaOnlyBtn, #generateBtn, button:has-text('Generate')").first();
            if (await buildBtn.isVisible().catch(() => false)) await buildBtn.click();
          }
        } else {
          await page.fill("#ideaInput", cfg.prompt);
          await page.click("#ideaOnlyBtn");
        }

        await page.waitForTimeout(1000);
        shots.push(await saveShot(page, `${cfg.prefix}-generating.jpg`));

        await page.locator('[data-testid="play-level"]').waitFor({ state: "visible", timeout: 90000 });
        out.wallBuildMs = Date.now() - t0;
        await page.waitForTimeout(500);

        out.screen2 = await inspectScreen2(page);
        shots.push(await saveShot(page, `${cfg.prefix}-review.jpg`));
        shots.push(await saveShot(page, `${cfg.prefix}-review-full.jpg`, true));

        // Optional: test Photo Trace Underlay Slider + Tap-to-Fix on Screen 2 (DEMO.md Beat 2!)
        if (cfg.testUnderlayAndTapFix) {
          const slider = page.locator("#underlayBar input[type='range'], #underlayOpacity").first();
          if (await slider.isVisible().catch(() => false)) {
            await slider.evaluate(el => {
              el.value = "65";
              el.dispatchEvent(new Event("input", { bubbles: true }));
              el.dispatchEvent(new Event("change", { bubbles: true }));
            });
            await page.waitForTimeout(300);
          }
          const coinTool = page.locator('#stampDock [data-tile="o"], button:has-text("Coin")').first();
          if (await coinTool.isVisible().catch(() => false)) {
            await coinTool.click().catch(() => {});
            await page.waitForTimeout(150);
          }
          const floorCell = page.locator('#stampBoard [data-ch="."], #stampBoard button').nth(18);
          if (await floorCell.isVisible().catch(() => false)) {
            await floorCell.click().catch(() => {});
            await page.waitForTimeout(250);
          }
          out.afterUnderlayAndTap = await inspectScreen2(page);
          shots.push(await saveShot(page, `${cfg.prefix}-underlay-tapfix.jpg`));
        }

        // Click Play Game -> enters Full-Screen Stage
        await page.locator('[data-testid="play-level"]').scrollIntoViewIfNeeded().catch(() => {});
        await page.click('[data-testid="play-level"]');
        await page.waitForResponse(r => r.url().includes("/api/art"), { timeout: 14000 }).catch(() => {});
        await page.waitForTimeout(800);
        out.stageStart = await inspectStageAndScreen3(page);
        shots.push(await saveShot(page, `${cfg.prefix}-stage-start.jpg`));

        if (cfg.testListen && (await page.locator("#stageListenBtn").isVisible().catch(() => false))) {
          const tListen = Date.now();
          await page.click("#stageListenBtn");
          await page.waitForResponse(r => r.url().includes("/api/tts"), { timeout: 20000 }).catch(() => {});
          await page.waitForTimeout(400);
          out.listenElapsedMs = Date.now() - tListen;
        }

        // Dismiss Start Overlay & play 20s
        if (out.stageStart.startOverlayVisible) {
          await page.click("#stageStartOverlay").catch(() => {});
          await page.waitForTimeout(250);
        }
        await page.keyboard.press("Space");
        await page.waitForTimeout(450);
        out.stageActive = await inspectStageAndScreen3(page);
        shots.push(await saveShot(page, `${cfg.prefix}-play-active.jpg`));

        const mode = apiLog.find(r => r.url === "/api/level")?.summary?.gameMode || "custom";
        out.playResult = await playGame20s(page, mode, !!cfg.isMobile);
        out.stageAfter20s = await inspectStageAndScreen3(page);
        shots.push(await saveShot(page, `${cfg.prefix}-play-after20s.jpg`));

        if (out.stageAfter20s.winSheetVisible) {
          shots.push(await saveShot(page, `${cfg.prefix}-winsheet.jpg`));
          const winClose = page.locator("#winCloseBtn");
          if (await winClose.isVisible().catch(() => false)) {
            await winClose.click({ timeout: 3000 }).catch(() => {});
            await page.waitForTimeout(300);
          }
        }

        // Test Stage Coach Drawer & /api/adapt
        if (cfg.coachRequest) {
          const coachToggle = page.locator("#stageCoachToggleBtn");
          if (await coachToggle.isVisible().catch(() => false)) {
            await coachToggle.click({ timeout: 5000 }).catch(() => {});
            await page.waitForTimeout(350);
            out.coachDrawerState = await inspectStageAndScreen3(page);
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
              await page.click("#stageStartOverlay").catch(() => {});
              await page.waitForTimeout(450);
            }
            out.afterCoach = await inspectStageAndScreen3(page);
            shots.push(await saveShot(page, `${cfg.prefix}-after-coach.jpg`));
          }
          if (await page.locator("#coachDrawerScrim").isVisible().catch(() => false)) {
            const closeBtn = page.locator("#coachDrawerCloseBtn, .coach-drawer-close").first();
            if (await closeBtn.isVisible().catch(() => false)) await closeBtn.click({ timeout: 4000 }).catch(() => {});
            else await page.keyboard.press("Escape").catch(() => {});
            await page.waitForTimeout(300);
          }
        }

        // Test Share QR inside Stage AND extract actual share link!
        if (cfg.testShare) {
          const shareBtn = page.locator("#shareBtn");
          if (await shareBtn.isVisible().catch(() => false)) {
            await shareBtn.click({ timeout: 5000 }).catch(() => {});
            await page.waitForTimeout(800);
            out.shareModal = await page.evaluate(() => {
              const qr = document.querySelector("#qrModal");
              const linkInput = document.querySelector("#qrUrl, #shareUrlInput, #qrModal input");
              const r = qr ? qr.getBoundingClientRect() : null;
              return {
                hash: window.location.hash,
                shareInputVal: linkInput?.value || null,
                fullscreenEl: document.fullscreenElement ? document.fullscreenElement.id || document.fullscreenElement.tagName : null,
                qrInsideFullscreenEl: document.fullscreenElement && qr ? document.fullscreenElement.contains(qr) : true,
                qrOpenClass: qr?.className || null,
                modalText: qr?.innerText?.trim().replace(/\s+/g, " ") || null,
                hasQrSvg: !!document.querySelector("#qrModal svg, #qrModal img, #qrModal canvas"),
                rect: r ? { x: Math.round(r.x), y: Math.round(r.width > 0 ? r.y : 0), w: Math.round(r.width), h: Math.round(r.height) } : null
              };
            });
            shots.push(await saveShot(page, `${cfg.prefix}-share-qr.jpg`));
            const qrClose = page.locator("#qrCloseBtn, #qrModal button[aria-label*='Close'], #qrModal .modal-close").first();
            if (await qrClose.isVisible().catch(() => false)) await qrClose.click({ timeout: 3000 }).catch(() => {});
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
          await page.waitForTimeout(450);
        } else {
          await page.keyboard.press("Escape").catch(() => {});
          await page.waitForTimeout(450);
        }
        out.afterStageExit = await inspectStageAndScreen3(page);
        shots.push(await saveShot(page, `${cfg.prefix}-after-exit.jpg`));

        // Also grab non-stage share link if fullscreen Stage hid #qrModal
        if (cfg.testShare && !out.shareModal?.shareInputVal) {
          if (out.afterStageExit.qrModalVisible) {
            out.poppedQrAfterExit = await page.evaluate(() => {
              const linkInput = document.querySelector("#qrUrl, #shareUrlInput, #qrModal input");
              return {
                shareInputVal: linkInput?.value || null,
                modalText: document.querySelector("#qrModal")?.innerText?.trim().replace(/\s+/g, " ") || null,
                hasQrSvg: !!document.querySelector("#qrModal svg")
              };
            });
            await page.keyboard.press("Escape").catch(() => {});
            await page.waitForTimeout(250);
          } else {
            const nonStageShare = page.locator("#shareBtn");
            if (await nonStageShare.isVisible().catch(() => false)) {
              await nonStageShare.click().catch(() => {});
              await page.waitForTimeout(700);
              out.nonStageShareModal = await page.evaluate(() => {
                const linkInput = document.querySelector("#qrUrl, #shareUrlInput, #qrModal input");
                return {
                  shareInputVal: linkInput?.value || null,
                  modalText: document.querySelector("#qrModal")?.innerText?.trim().replace(/\s+/g, " ") || null,
                  hasQrSvg: !!document.querySelector("#qrModal svg")
                };
              });
              shots.push(await saveShot(page, `${cfg.prefix}-nonstage-share-qr.jpg`));
            }
          }
        }
      } catch (err) {
        out.fatalError = err.message;
      }

      return out;
    }
  );
}

async function testSharedLinkRoundTrip(browser, shareUrlOrHash) {
  if (!shareUrlOrHash) return null;
  const targetUrl = shareUrlOrHash.startsWith("http") ? shareUrlOrHash : `${LIVE_URL}/${shareUrlOrHash}`;
  return withSinglePage(
    browser,
    { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    async (page, consoleErrors, apiLog, consoleWarnings) => {
      const shots = [];
      await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 25000 });
      await page.waitForResponse(r => r.url().includes("/api/art"), { timeout: 12000 }).catch(() => {});
      await page.waitForTimeout(900);
      const onOpen = await inspectStageAndScreen3(page);
      shots.push(await saveShot(page, "c6-50-shared-link-open-phone.jpg"));

      if (onOpen.startOverlayVisible) {
        await page.click("#stageStartOverlay").catch(() => {});
        await page.waitForTimeout(300);
      }
      await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(1200);
      const afterPlay = await inspectStageAndScreen3(page);
      shots.push(await saveShot(page, "c6-51-shared-link-play-phone.jpg"));

      await page.click("#stageExitBtn").catch(() => page.keyboard.press("Escape"));
      await page.waitForTimeout(400);
      const editBtn = page.locator("#editTilesBtn").first();
      let afterEditClick = null;
      if (await editBtn.isVisible().catch(() => false)) {
        await editBtn.click().catch(() => {});
        await page.waitForTimeout(450);
        afterEditClick = await inspectScreen2(page);
        shots.push(await saveShot(page, "c6-52-shared-link-edit-phone.jpg"));
      }
      return { targetUrlLen: targetUrl.length, onOpen, afterPlay, afterEditClick, consoleErrors, consoleWarnings, apiLog, shots };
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
    console.log("[Step 1/6] Zero-build Phone & Desktop checks...");
    await runZeroBuildChecks(browser, summary);

    console.log("[Step 2/6] Live Build 1 (Desktop 1280x800 — Photo samples/2-kid-rough-doodle.png + Space Blaster idea + Underlay + Tap-to-Fix + Listen + 20s + Coach + Share)...");
    const b1 = await runLiveBuild(browser, {
      id: "b1-photo-plus-blaster-desktop",
      prefix: "c6-16-b1-photoblaster-desktop",
      width: 1280,
      height: 800,
      file: "samples/2-kid-rough-doodle.png",
      alsoPrompt: "space asteroid blaster defending cosmic crystals from alien ufos",
      testUnderlayAndTapFix: true,
      testListen: true,
      coachRequest: "turn the asteroids into icy comets and give me rapid fire lasers",
      testShare: true
    });
    summary.builds.push(b1);

    console.log("[Step 3/6] Live Build 2 (Phone 390x844 — Neon Brick Breaker custom paddle game + mobile touch + Coach + Share)...");
    const b2 = await runLiveBuild(browser, {
      id: "b2-neon-brickbreaker-phone",
      prefix: "c6-25-b2-brickbreaker-phone",
      width: 390,
      height: 844,
      isMobile: true,
      hasTouch: true,
      prompt: "neon brick breaker bouncing a comet ball off a hover paddle to smash rainbow crystal blocks",
      coachRequest: "make my hover paddle wider and add slow-motion star drops",
      testShare: true
    });
    summary.builds.push(b2);

    console.log("[Step 4/6] Live Build 3 (Phone 390x844 — Volcano Lava Obby Platformer + mobile D-pad & Jump + Coach knight swap)...");
    const b3 = await runLiveBuild(browser, {
      id: "b3-lava-obby-phone",
      prefix: "c6-34-b3-lavaobby-phone",
      width: 390,
      height: 844,
      isMobile: true,
      hasTouch: true,
      prompt: "volcano floor is lava obby parkour jumping across floating stone islands to rescue a baby dragon",
      coachRequest: "make the islands wider and turn my hero into a knight"
    });
    summary.builds.push(b3);

    console.log("[Step 5/6] Live Build 4 (Desktop 1280x800 — Candy Go-Kart Drift Racer + 20s play + Coach snow swap + Share)...");
    const b4 = await runLiveBuild(browser, {
      id: "b4-candy-gokart-racer-desktop",
      prefix: "c6-42-b4-gokart-desktop",
      width: 1280,
      height: 800,
      prompt: "go-kart candy island drift race with turbo boost pads and sticky caramel puddles",
      coachRequest: "switch to an icy snow track and make my racer a snowmobile",
      testShare: true
    });
    summary.builds.push(b4);

    const shareTarget =
      b2.shareModal?.shareInputVal ||
      b2.poppedQrAfterExit?.shareInputVal ||
      b2.nonStageShareModal?.shareInputVal ||
      b1.shareModal?.shareInputVal ||
      b1.poppedQrAfterExit?.shareInputVal ||
      b1.nonStageShareModal?.shareInputVal;
    if (shareTarget) {
      console.log("[Step 6/6] Verifying #lvlz= Shared Link open + play + Edit remix on 390x844 Phone...");
      summary.sharedLinkCheck = await testSharedLinkRoundTrip(browser, shareTarget);
    }
  } finally {
    await browser.close().catch(() => {});
  }

  summary.finishedAt = new Date().toISOString();
  fs.writeFileSync(path.resolve("reviews/tools/critique-0638-summary.json"), JSON.stringify(summary, null, 2));
  console.log("Critique 0638 live run finished! Summary saved to reviews/tools/critique-0638-summary.json");
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
