import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";
import { chromium } from "playwright-core";
import { safeErrorMessage } from "../lib/gemini.js";

// Enforce AI Studio API key only (never Vertex AI) per AGENTS.md
delete process.env.GOOGLE_GENAI_USE_VERTEXAI;
delete process.env.GOOGLE_GENAI_USE_ENTERPRISE;
delete process.env.GOOGLE_CLOUD_PROJECT;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const REF_MASCOT = path.join(ROOT, "docs", "design", "mascot-laptop.png");
const OUT_DIR = path.join(ROOT, "public", "img", "heroes");

const HEROES = [
  {
    name: "cat-explorer",
    useRef: true,
    desc: "wearing cute pastel-purple aviator goggles perched on its forehead and a fluttering lavender explorer scarf with a tiny golden star pin, standing full-body in an upbeat walking adventure pose facing right, cheerful ':3' smile and rosy pink cheeks"
  },
  {
    name: "cat-jumper",
    useRef: true,
    desc: "wearing cute pastel-purple aviator goggles on its forehead and a fluttering lavender hero scarf, leaping joyfully mid-air in a bouncy platformer jump pose facing right with tiny rounded paws tucked happily, bright sparkling eyes and rosy cheeks"
  },
  {
    name: "cat-rocket",
    useRef: true,
    desc: "piloting an adorable chubby pastel white-and-pink storybook space rocket ship pointing straight UPWARD, with this exact cream-white kitty's smiling face peeking cheerfully through a round glass porthole window in the middle of the rocket and a cute cyan-and-pink starlight flame puff at the bottom nozzle"
  },
  {
    name: "cat-racer",
    useRef: true,
    desc: "driving a sleek miniature 2.5D pearl-white and pastel-lavender striped coupe racecar facing RIGHT (front headlights on the right, cute spoiler on the left), with this exact cream-white kitty wearing purple goggles peeking happily out of the open top"
  },
  {
    name: "candy-dragon",
    useRef: false,
    desc: "an adorable kawaii chubby pastel-rose and mint-cream baby winged storybook dragon facing right in mid-flap, glossy dark-purple (#361A6D) oval eyes with white starlight catchlights, rosy pink cheeks, tiny cheerful smile, soft rounded scales, and cute pastel wings"
  },
  {
    name: "lantern-detective",
    useRef: true,
    desc: "dressed as an adorable storybook mystery detective wearing a cozy pastel-lavender cape coat and cute sleuth cap, holding up a warm glowing golden miniature lantern while facing right, curious cheerful cat expression"
  }
];

function getClient() {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set in environment.");
  return new GoogleGenAI({ apiKey, apiVersion: "v1beta" });
}

function extractImage(interaction) {
  if (interaction?.output_image?.data) return interaction.output_image;
  for (const step of [...(interaction?.steps || [])].reverse()) {
    if (step?.type === "model_output" && Array.isArray(step.content)) {
      const found = [...step.content].reverse().find(c => c?.type === "image" && c.data);
      if (found) return found;
    }
  }
  return null;
}

function buildHeroPrompt(hero) {
  const head = hero.useRef
    ? [
        "Create a super cute kawaii 2.5D storybook game character sprite featuring the EXACT SAME cream-white kitty mascot from the reference image (round cream-white head/body, pink inner ears, rosy pink cheeks, dark-purple #361A6D oval eyes, ':3' cat mouth, thick smooth closed #361A6D outlines).",
        `Character & pose: Draw this kitty ${hero.desc}.`,
        "Do NOT include the laptop or desk from the reference image."
      ]
    : [
        `Create a super cute kawaii 2.5D storybook game character sprite of ${hero.desc}.`,
        "Style: soft cel-shaded pastel storybook illustration with thick smooth closed deep-purple (#361A6D) outlines around every exterior shape."
      ];

  return [
    ...head,
    "Sprite cutout composition rules (strict):",
    "- Single centered complete full-body game sprite with generous white margin on all 4 sides (never cropped at any edge).",
    "- 100% flat, uniform, pure solid #FFFFFF white exterior background from corner to corner — NO floor shadow, NO ground oval, NO gradient, NO checkerboard, NO border box, NO background props.",
    "- Every outer edge of the character/vehicle MUST have a continuous closed thick #361A6D dark-purple outline so exterior white flood-fill keeps all interior cream-white fur, highlights, and eyes 100% opaque.",
    "- Strictly NO text, NO letters, NO numbers, NO watermarks."
  ].join("\n");
}

async function generateRawHero(ai, refBase64, hero) {
  const models = ["gemini-3.1-flash-lite-image", "gemini-nano-banana-2.1"];
  let lastErr = null;
  for (const model of models) {
    const t0 = Date.now();
    console.log(`[make-heroes] Generating ${hero.name} with ${model}...`);
    try {
      const input = hero.useRef && refBase64
        ? [
            { type: "image", mime_type: "image/png", data: refBase64 },
            { type: "text", text: buildHeroPrompt(hero) }
          ]
        : buildHeroPrompt(hero);
      const interaction = await ai.interactions.create({
        model,
        input,
        response_format: {
          type: "image",
          mime_type: "image/jpeg",
          aspect_ratio: "1:1",
          image_size: model === "gemini-3.1-flash-lite-image" ? "512" : "1K"
        },
        store: false
      });
      const img = extractImage(interaction);
      if (!img?.data) throw new Error(`No image returned by ${model}`);
      console.log(`[make-heroes] Generated ${hero.name} (${model}) in ${Date.now() - t0}ms`);
      return `data:${img.mime_type || "image/jpeg"};base64,${img.data}`;
    } catch (err) {
      lastErr = err;
      console.warn(`[make-heroes] Attempt ${hero.name} (${model}) failed: ${safeErrorMessage(err)}`);
    }
  }
  throw lastErr || new Error(`Failed to generate ${hero.name}`);
}

async function cutoutAndShrink(page, rawDataUrl, maxDim = 224) {
  return await page.evaluate(
    async ({ src, maxDim }) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const w = img.naturalWidth;
      const h = img.naturalHeight;

      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0);

      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;

      const isBgColor = idx => {
        const r = d[idx];
        const g = d[idx + 1];
        const b = d[idx + 2];
        const a = d[idx + 3];
        if (a < 10) return true;
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        return minC >= 238 && maxC - minC <= 16;
      };

      const visited = new Uint8Array(w * h);
      const bgMask = new Uint8Array(w * h);
      const queue = new Int32Array(w * h);
      let head = 0;
      let tail = 0;

      const pushIfBg = (x, y) => {
        const pos = y * w + x;
        if (visited[pos]) return;
        if (isBgColor(pos * 4)) {
          visited[pos] = 1;
          bgMask[pos] = 1;
          queue[tail++] = pos;
        }
      };

      for (let x = 0; x < w; x++) {
        pushIfBg(x, 0);
        pushIfBg(x, h - 1);
      }
      for (let y = 0; y < h; y++) {
        pushIfBg(0, y);
        pushIfBg(w - 1, y);
      }

      while (head < tail) {
        const pos = queue[head++];
        const x = pos % w;
        const y = (pos - x) / w;
        if (x > 0) pushIfBg(x - 1, y);
        if (x + 1 < w) pushIfBg(x + 1, y);
        if (y > 0) pushIfBg(x, y - 1);
        if (y + 1 < h) pushIfBg(x, y + 1);
      }

      for (let pos = 0; pos < w * h; pos++) {
        if (bgMask[pos]) d[pos * 4 + 3] = 0;
      }

      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const pos = y * w + x;
          if (bgMask[pos]) continue;
          const touchesBg =
            bgMask[pos - 1] || bgMask[pos + 1] || bgMask[pos - w] || bgMask[pos + w];
          if (!touchesBg) continue;
          const idx = pos * 4;
          const r = d[idx];
          const g = d[idx + 1];
          const b = d[idx + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          const sat = Math.max(r, g, b) - Math.min(r, g, b);
          if (lum > 188 && sat < 38) {
            const factor = Math.max(0, Math.min(1, (240 - lum) / 68));
            d[idx + 3] = Math.round(d[idx + 3] * factor);
          }
        }
      }

      ctx.putImageData(imgData, 0, 0);

      let minX = w, minY = h, maxX = 0, maxY = 0;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (d[(y * w + x) * 4 + 3] > 20) {
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        }
      }

      if (maxX <= minX || maxY <= minY) {
        minX = 0; minY = 0; maxX = w - 1; maxY = h - 1;
      }

      const pad = 8;
      const sx = Math.max(0, minX - pad);
      const sy = Math.max(0, minY - pad);
      const sw = Math.min(w - sx, maxX - minX + 1 + pad * 2);
      const sh = Math.min(h - sy, maxY - minY + 1 + pad * 2);

      const scale = Math.min(1, maxDim / Math.max(sw, sh));
      const ow = Math.max(64, Math.round(sw * scale));
      const oh = Math.max(64, Math.round(sh * scale));

      const out = document.createElement("canvas");
      out.width = ow;
      out.height = oh;
      const octx = out.getContext("2d");
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = "high";
      octx.drawImage(c, sx, sy, sw, sh, 0, 0, ow, oh);
      return {
        dataUrl: out.toDataURL("image/png"),
        width: ow,
        height: oh
      };
    },
    { src: rawDataUrl, maxDim }
  );
}

async function main() {
  const force = process.argv.includes("--force");
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const refBase64 = fs.existsSync(REF_MASCOT) ? fs.readFileSync(REF_MASCOT).toString("base64") : null;
  const ai = getClient();

  const pending = HEROES.filter(h => force || !fs.existsSync(path.join(OUT_DIR, `${h.name}.png`)));
  if (pending.length === 0) {
    console.log("[make-heroes] All 6 hero sprites already exist.");
    return;
  }

  const rawResults = await Promise.all(
    pending.map(async hero => ({
      hero,
      rawDataUrl: await generateRawHero(ai, refBase64, hero)
    }))
  );

  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage();
    for (const { hero, rawDataUrl } of rawResults) {
      const processed = await cutoutAndShrink(page, rawDataUrl, 224);
      const outPath = path.join(OUT_DIR, `${hero.name}.png`);
      const buf = Buffer.from(processed.dataUrl.split(",")[1], "base64");
      fs.writeFileSync(outPath, buf);
      console.log(
        `[make-heroes] Saved public/img/heroes/${hero.name}.png (${(buf.length / 1024).toFixed(1)} KB, ${processed.width}x${processed.height})`
      );
    }
  } finally {
    await browser.close();
  }
}

main().catch(err => {
  console.error(`[make-heroes] Failed: ${safeErrorMessage(err)}`);
  process.exit(1);
});
