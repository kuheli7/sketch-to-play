import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgb) {
  const stride = width * 3 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter none
    rgb.copy(raw, y * stride + 1, y * width * 3, (y + 1) * width * 3);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0))
  ]);
}

function makeCanvas(w, h, bg = [252, 250, 245]) {
  const buf = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    buf[i * 3] = bg[0];
    buf[i * 3 + 1] = bg[1];
    buf[i * 3 + 2] = bg[2];
  }
  const setPx = (x, y, col) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= w || iy >= h) return;
    const p = (iy * w + ix) * 3;
    buf[p] = col[0];
    buf[p + 1] = col[1];
    buf[p + 2] = col[2];
  };
  const rect = (x0, y0, rw, rh, col) => {
    for (let y = y0; y < y0 + rh; y++) {
      for (let x = x0; x < x0 + rw; x++) setPx(x, y, col);
    }
  };
  const disk = (cx, cy, r, col) => {
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        if (x * x + y * y <= r * r) setPx(cx + x, cy + y, col);
      }
    }
  };
  const ring = (cx, cy, r, thick, col) => {
    for (let y = -r - thick; y <= r + thick; y++) {
      for (let x = -r - thick; x <= r + thick; x++) {
        const d = Math.hypot(x, y);
        if (d >= r - thick / 2 && d <= r + thick / 2) setPx(cx + x, cy + y, col);
      }
    }
  };
  const line = (x0, y0, x1, y1, r, col, wobble = 0) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1) * 2;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const jx = wobble ? Math.sin(t * 17) * wobble : 0;
      const jy = wobble ? Math.cos(t * 13) * wobble : 0;
      disk(x0 + (x1 - x0) * t + jx, y0 + (y1 - y0) * t + jy, r, col);
    }
  };
  const drawLetterP = (cx, cy, s, col) => {
    line(cx - s * 0.4, cy - s * 0.7, cx - s * 0.4, cy + s * 0.7, 2.5, col);
    line(cx - s * 0.4, cy - s * 0.7, cx + s * 0.35, cy - s * 0.7, 2.5, col);
    line(cx + s * 0.35, cy - s * 0.7, cx + s * 0.35, cy, 2.5, col);
    line(cx - s * 0.4, cy, cx + s * 0.35, cy, 2.5, col);
  };
  const drawLetterF = (cx, cy, s, col) => {
    line(cx - s * 0.4, cy - s * 0.7, cx - s * 0.4, cy + s * 0.7, 2.5, col);
    line(cx - s * 0.4, cy - s * 0.7, cx + s * 0.4, cy - s * 0.7, 2.5, col);
    line(cx - s * 0.4, cy - s * 0.05, cx + s * 0.25, cy - s * 0.05, 2.5, col);
  };
  const drawX = (cx, cy, s, col) => {
    line(cx - s, cy - s, cx + s, cy + s, 2.8, col);
    line(cx + s, cy - s, cx - s, cy + s, 2.8, col);
  };
  return { buf, rect, disk, ring, line, drawLetterP, drawLetterF, drawX };
}

const outDir = path.resolve("samples");
fs.mkdirSync(outDir, { recursive: true });

// 1. Grid paper maze
{
  const w = 480;
  const h = 320;
  const c = makeCanvas(w, h, [252, 251, 247]);
  const grid = [
    "############",
    "#P..#..o..F#",
    "#.#.#.###.##",
    "#..o..x....#",
    "###.###.##.#",
    "#..o.....x.#",
    "############"
  ];
  const cell = 34;
  const ox = 36;
  const oy = 40;
  // Light blue graph lines
  for (let x = ox; x <= ox + 12 * cell; x += cell) c.line(x, oy, x, oy + 7 * cell, 0.7, [205, 220, 240]);
  for (let y = oy; y <= oy + 7 * cell; y += cell) c.line(ox, y, ox + 12 * cell, y, 0.7, [205, 220, 240]);
  grid.forEach((row, ry) => {
    [...row].forEach((ch, rx) => {
      const cx = ox + rx * cell + cell / 2;
      const cy = oy + ry * cell + cell / 2;
      if (ch === "#") c.rect(ox + rx * cell + 3, oy + ry * cell + 3, cell - 6, cell - 6, [45, 58, 88]);
      if (ch === "o") c.ring(cx, cy, 9, 3, [215, 148, 30]);
      if (ch === "x") c.drawX(cx, cy, 8, [209, 73, 91]);
      if (ch === "P") c.drawLetterP(cx, cy, 13, [40, 135, 120]);
      if (ch === "F") c.drawLetterF(cx, cy, 13, [55, 135, 85]);
    });
  });
  fs.writeFileSync(path.join(outDir, "1-grid-maze.png"), encodePng(w, h, c.buf));
}

// 2. Rough kid notebook doodle (wobbly marker lines, ruled notebook paper)
{
  const w = 480;
  const h = 320;
  const c = makeCanvas(w, h, [253, 250, 240]);
  for (let y = 40; y < h; y += 36) c.line(0, y, w, y, 0.7, [210, 224, 242]);
  c.line(42, 0, 42, h, 1, [242, 185, 192]);
  const ink = [38, 52, 84];
  // Outer hand-drawn box
  c.line(62, 34, 424, 38, 6, ink, 2.2);
  c.line(424, 38, 420, 282, 6, ink, 2.2);
  c.line(420, 282, 64, 278, 6, ink, 2.2);
  c.line(64, 278, 62, 34, 6, ink, 2.2);
  // Two rough interior walls
  c.line(165, 38, 162, 175, 6.5, ink, 2.5);
  c.line(295, 276, 300, 125, 6.5, ink, 2.5);
  // Start P, coins, X foe, Finish F
  c.drawLetterP(112, 92, 15, [42, 140, 165]);
  c.ring(228, 86, 11, 3.5, [220, 155, 35]);
  c.ring(228, 226, 11, 3.5, [220, 155, 35]);
  c.ring(362, 90, 11, 3.5, [220, 155, 35]);
  c.drawX(232, 160, 10, [210, 65, 85]);
  c.drawLetterF(370, 226, 15, [55, 145, 92]);
  fs.writeFileSync(path.join(outDir, "2-kid-rough-doodle.png"), encodePng(w, h, c.buf));
}

// 3. Ultra-simple kid sketch (just a few boxes + smiley + flag) to combine with text idea
{
  const w = 480;
  const h = 320;
  const c = makeCanvas(w, h, [255, 254, 250]);
  const ink = [40, 40, 48];
  c.line(50, 40, 430, 40, 5, ink, 1.5);
  c.line(430, 40, 430, 280, 5, ink, 1.5);
  c.line(430, 280, 50, 280, 5, ink, 1.5);
  c.line(50, 280, 50, 40, 5, ink, 1.5);
  c.rect(170, 110, 48, 110, ink);
  c.rect(280, 44, 48, 130, ink);
  c.drawLetterP(105, 95, 14, [40, 150, 180]);
  c.ring(230, 250, 10, 3, [225, 165, 40]);
  c.ring(375, 85, 10, 3, [225, 165, 40]);
  c.drawX(245, 95, 9, [215, 65, 85]);
  c.drawLetterF(380, 235, 14, [55, 150, 95]);
  fs.writeFileSync(path.join(outDir, "3-simple-box-sketch.png"), encodePng(w, h, c.buf));
}

console.log("Generated test sketches in samples/");
