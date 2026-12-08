// Zerlegt den Startschirm-Entwurf (assets/start/entwurf.png) in Hintergrund und einzelne Knöpfe,
// damit sich die Knöpfe bewegen können. Aufruf: node tools/start-sprites.mjs
// Maße in Pixeln eines 357 × 773 großen Entwurfs; ein größerer Export (2x, 3x) geht ohne Änderung.
import { readFileSync, writeFileSync } from "node:fs";
import { PNG } from "pngjs";

const src = PNG.sync.read(readFileSync("assets/start/entwurf.png"));
const k = src.width / 357;
const { width: W, height: H } = src;

// Figma exportiert den Frame mit durchsichtigen runden Ecken (sie wären sonst schwarz):
// jede Zeile mit der nächsten deckenden Farbe auffüllen
for (let y = 0; y < H; y++) {
  const at = (x) => (y * W + x) * 4;
  let left = 0;
  while (left < W && src.data[at(left) + 3] < 255) left++;
  let right = W - 1;
  while (right > left && src.data[at(right) + 3] < 255) right--;
  if (left === W) continue;
  for (let x = 0; x < left; x++) src.data.copy(src.data, at(x), at(left), at(left) + 4);
  for (let x = right + 1; x < W; x++) src.data.copy(src.data, at(x), at(right), at(right) + 4);
}

// name, x, y, Breite, Höhe, Eckenradius links, Eckenradius rechts
const PARTS = [
  ["spieler", 14, 47, 193, 70, 34, 30],
  ["sterne", 197, 53, 90, 46, 20, 20],
  ["zahnrad", 294, 50, 53, 58, 16, 16],
  ["pfad", 15, 383, 306, 85, 22, 40],
  ["online", 15, 477, 306, 88, 22, 40],
  ["regal", 15, 572, 306, 85, 22, 40],
  ["mission", 124, 670, 223, 89, 20, 20],
];

/** Deckung (0 … 1) eines Punkts in der abgerundeten Fläche, grow = rundum größer */
function cover(x, y, [, px, py, w, h, rl, rr], grow = 0) {
  const x0 = (px - grow) * k;
  const y0 = (py - grow) * k;
  const x1 = (px + w + grow) * k;
  const y1 = (py + h + grow) * k;
  const r = ((x < (x0 + x1) / 2 ? rl : rr) + grow) * k;
  const dx = Math.max(x0 + r - x, x - (x1 - r), 0);
  const dy = Math.max(y0 + r - y, y - (y1 - r), 0);
  const inside = Math.min(x - x0, x1 - x, y - y0, y1 - y);
  const d = dx > 0 && dy > 0 ? r - Math.hypot(dx, dy) : inside;
  return Math.min(Math.max(d + 0.5, 0), 1);
}

for (const part of PARTS) {
  const [name, px, py, w, h] = part;
  const out = new PNG({ width: Math.round(w * k), height: Math.round(h * k) });
  for (let y = 0; y < out.height; y++) {
    for (let x = 0; x < out.width; x++) {
      const sx = Math.round(px * k) + x;
      const sy = Math.round(py * k) + y;
      const i = (y * out.width + x) * 4;
      src.data.copy(out.data, i, (sy * W + sx) * 4, (sy * W + sx) * 4 + 3);
      out.data[i + 3] = Math.round(255 * cover(sx + 0.5, sy + 0.5, part));
    }
  }
  writeFileSync(`assets/start/${name}.png`, PNG.sync.write(out));
}

// Hintergrund: die Stellen unter den Knöpfen aus der Umgebung weich auffüllen
const hole = new Uint8Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (PARTS.some((p) => cover(x + 0.5, y + 0.5, p, 4) > 0)) hole[y * W + x] = 1;

const value = new Float32Array(W * H * 3);
for (let i = 0; i < W * H; i++) for (let c = 0; c < 3; c++) value[i * 3 + c] = src.data[i * 4 + c];
// Startwert: zwischen dem Rand oben und unten bzw. links und rechts mitteln
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    if (!hole[y * W + x]) continue;
    let weight = 0;
    const sum = [0, 0, 0];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      for (let n = 1; ; n++) {
        const nx = x + dx * n;
        const ny = y + dy * n;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) break;
        if (hole[ny * W + nx]) continue;
        const wn = 1 / (n * n);
        weight += wn;
        for (let c = 0; c < 3; c++) sum[c] += src.data[(ny * W + nx) * 4 + c] * wn;
        break;
      }
    }
    for (let c = 0; c < 3; c++) value[(y * W + x) * 3 + c] = sum[c] / (weight || 1);
  }
}
for (let round = 0; round < 120; round++) {
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (!hole[i]) continue;
      for (let c = 0; c < 3; c++) {
        value[i * 3 + c] = (value[(i - 1) * 3 + c] + value[(i + 1) * 3 + c] + value[(i - W) * 3 + c] + value[(i + W) * 3 + c]) / 4;
      }
    }
  }
}
const back = new PNG({ width: W, height: H });
for (let i = 0; i < W * H; i++) {
  for (let c = 0; c < 3; c++) back.data[i * 4 + c] = Math.round(value[i * 3 + c]);
  back.data[i * 4 + 3] = 255;
}
writeFileSync("assets/start/hintergrund.png", PNG.sync.write(back));
console.log("Hintergrund und", PARTS.length, "Teile aus", W, "×", H);
