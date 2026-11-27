import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SRC_DIR = path.join(ROOT, "test-results");
const OUT_DIR = path.join(ROOT, "docs", "images");

fs.mkdirSync(OUT_DIR, { recursive: true });

function toDataUrl(filePath) {
  const buf = fs.readFileSync(filePath);
  return `data:image/png;base64,${buf.toString("base64")}`;
}

const SINGLE_EXPORTS = [
  { src: path.join(SRC_DIR, "desktop-landing.png"), out: "home-desktop.webp", maxW: 960, quality: 0.86 },
  { src: path.join(SRC_DIR, "phone-landing.png"), out: "home-phone.webp", maxW: 390, quality: 0.86 },
  { src: path.join(SRC_DIR, "desktop-live-screen2.png"), out: "review-live.webp", maxW: 960, quality: 0.86 },
  { src: path.join(SRC_DIR, "desktop-turbo-drift-play.png"), out: "mode-racer.webp", maxW: 760, quality: 0.86 },
  { src: path.join(SRC_DIR, "desktop-sky-jumper-play.png"), out: "mode-platformer.webp", maxW: 760, quality: 0.86 },
  { src: path.join(SRC_DIR, "desktop-star-blaster-play.png"), out: "mode-blaster.webp", maxW: 760, quality: 0.86 },
  { src: path.join(SRC_DIR, "desktop-flappy-dragon-play.png"), out: "mode-custom.webp", maxW: 760, quality: 0.86 },
  { src: path.join(SRC_DIR, "desktop-sunlit-courtyard-play.png"), out: "mode-maze.webp", maxW: 760, quality: 0.86 },
  { src: path.join(SRC_DIR, "phone-turbo-drift-play.png"), out: "mode-phone.webp", maxW: 390, quality: 0.86 }
];

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage();

  for (const item of SINGLE_EXPORTS) {
    if (!fs.existsSync(item.src)) {
      console.warn(`[readme-images] Missing source, skipping: ${item.src}`);
      continue;
    }
    const dataUrl = toDataUrl(item.src);
    const outDataUrl = await page.evaluate(async ({ url, maxW, quality }) => {
      const img = new Image();
      img.src = url;
      await img.decode();
      const scale = Math.min(1, maxW / img.naturalWidth);
      const w = Math.round(img.naturalWidth * scale);
      const h = Math.round(img.naturalHeight * scale);
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);
      return c.toDataURL("image/webp", quality);
    }, { url: dataUrl, maxW: item.maxW, quality: item.quality });

    const outPath = path.join(OUT_DIR, item.out);
    const buf = Buffer.from(outDataUrl.split(",")[1], "base64");
    fs.writeFileSync(outPath, buf);
    console.log(`[readme-images] ${item.out}: ${(buf.length / 1024).toFixed(1)} KB`);
  }

  // Hero 3-panel triptych: Sketch -> Gemini's View -> Playable Game
  const sketchPath = path.join(ROOT, "samples", "2-kid-rough-doodle.png");
  const reviewPath = path.join(SRC_DIR, "desktop-live-screen2.png");
  const playPath = path.join(SRC_DIR, "desktop-live-play.png");

  if (fs.existsSync(sketchPath) && fs.existsSync(reviewPath) && fs.existsSync(playPath)) {
    const heroDataUrl = await page.evaluate(async ({ sUrl, rUrl, pUrl }) => {
      const load = async (u) => {
        const im = new Image();
        im.src = u;
        await im.decode();
        return im;
      };
      const [sImg, rImg, pImg] = await Promise.all([load(sUrl), load(rUrl), load(pUrl)]);
      const W = 1280;
      const H = 370;
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      const ctx = c.getContext("2d");

      // Soft lavender studio background
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, "#F3EDFF");
      grad.addColorStop(0.5, "#F9F4FF");
      grad.addColorStop(1, "#FCEFF7");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      const roundRect = (x, y, w, h, r) => {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
      };

      const panels = [
        { img: sImg, title: "1. Hand-Drawn Sketch", sub: "Paper photo or built-in SketchPad", x: 24, w: 368 },
        { img: rImg, title: "2. Gemini 4 Vision + Solver", sub: "Decision 1 · Verified Grid · Tap-to-Fix", x: 456, w: 368 },
        { img: pImg, title: "3. Playable Game in Seconds", sub: "Your Doodle Hero · Sound · AI Coach", x: 888, w: 368 }
      ];

      for (const p of panels) {
        ctx.save();
        ctx.shadowColor = "rgba(74, 48, 128, 0.14)";
        ctx.shadowBlur = 18;
        ctx.shadowOffsetY = 6;
        roundRect(p.x, 22, p.w, 326, 20);
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.restore();

        // Image area
        const ix = p.x + 12;
        const iy = 34;
        const iw = p.w - 24;
        const ih = 232;
        ctx.save();
        roundRect(ix, iy, iw, ih, 12);
        ctx.clip();
        ctx.fillStyle = "#FAF8FF";
        ctx.fillRect(ix, iy, iw, ih);
        const arImg = p.img.naturalWidth / p.img.naturalHeight;
        const arBox = iw / ih;
        let dw = iw, dh = ih, dx = ix, dy = iy;
        if (p === panels[0]) {
          // contain for paper sketch
          if (arImg > arBox) { dh = iw / arImg; dy = iy + (ih - dh) / 2; }
          else { dw = ih * arImg; dx = ix + (iw - dw) / 2; }
        } else {
          // cover for app screenshots
          if (arImg > arBox) { dw = ih * arImg; dx = ix + (iw - dw) / 2; }
          else { dh = iw / arImg; dy = iy + (ih - dh) / 2; }
        }
        ctx.drawImage(p.img, dx, dy, dw, dh);
        ctx.restore();

        // Subtle border around image
        ctx.save();
        roundRect(ix, iy, iw, ih, 12);
        ctx.strokeStyle = "rgba(107, 54, 214, 0.14)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();

        // Labels
        ctx.fillStyle = "#2D1E54";
        ctx.font = "700 18px 'Segoe UI', system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(p.title, p.x + p.w / 2, 296);

        ctx.fillStyle = "#6B5E8C";
        ctx.font = "500 13px 'Segoe UI', system-ui, sans-serif";
        ctx.fillText(p.sub, p.x + p.w / 2, 320);
      }

      // Purple arrows between panels
      for (const ax of [424, 856]) {
        ctx.save();
        ctx.fillStyle = "#6B36D6";
        ctx.beginPath();
        ctx.arc(ax, 152, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "700 20px 'Segoe UI', system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("→", ax, 153);
        ctx.restore();
      }

      return c.toDataURL("image/webp", 0.88);
    }, { sUrl: toDataUrl(sketchPath), rUrl: toDataUrl(reviewPath), pUrl: toDataUrl(playPath) });

    const heroOut = path.join(OUT_DIR, "hero-flow.webp");
    const heroBuf = Buffer.from(heroDataUrl.split(",")[1], "base64");
    fs.writeFileSync(heroOut, heroBuf);
    console.log(`[readme-images] hero-flow.webp: ${(heroBuf.length / 1024).toFixed(1)} KB`);
  }
} finally {
  await browser.close();
}
