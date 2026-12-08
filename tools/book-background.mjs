// Gewinnt den Hintergrund des Sammelbuchs aus dem Figma-Export (3x, 1170 × 2532):
// Die Stellen unter den Bedienelementen werden weich aus der Umgebung gefüllt (die App
// zeichnet dort ihre eigenen Teile) und das Bild auf 2x verkleinert.
// Aufruf: node tools/book-background.mjs "<Export.png>"
import { readFileSync, writeFileSync } from "node:fs";
import { PNG } from "pngjs";

const src = PNG.sync.read(readFileSync(process.argv[2]));
const OUT_W = 780;
const OUT_H = 1688;

/** Verkleinern (Flächenmittel); durchsichtige Ecken bleiben als Loch markiert. */
const value = new Float32Array(OUT_W * OUT_H * 3);
const hole = new Uint8Array(OUT_W * OUT_H);
const k = src.width / OUT_W;
for (let y = 0; y < OUT_H; y++) {
  for (let x = 0; x < OUT_W; x++) {
    const sum = [0, 0, 0];
    let n = 0;
    for (let sy = Math.floor(y * k); sy < Math.min(Math.ceil((y + 1) * k), src.height); sy++) {
      for (let sx = Math.floor(x * k); sx < Math.ceil((x + 1) * k); sx++) {
        const i = (sy * src.width + sx) * 4;
        if (src.data[i + 3] < 255) continue;
        for (let c = 0; c < 3; c++) sum[c] += src.data[i + c];
        n++;
      }
    }
    const i = y * OUT_W + x;
    if (!n) hole[i] = 1;
    else for (let c = 0; c < 3; c++) value[i * 3 + c] = sum[c] / n;
  }
}

// Bedienelemente im Entwurf (390 × 844): x, y, Breite, Höhe
const BOXES = [
  [14, 54, 58, 64], // Zurück
  [86, 56, 188, 56], // Titel
  [277, 58, 98, 52], // Sterne
  [83, 126, 224, 58], // Fortschritt
  [0, 194, 384, 336], // Buch
  [110, 545, 170, 62], // Seiten
  [19, 626, 353, 126], // Wissen
];
for (const [bx, by, w, h] of BOXES)
  for (let y = by * 2; y < (by + h) * 2; y++) for (let x = bx * 2; x < (bx + w) * 2; x++) hole[y * OUT_W + x] = 1;

// Startwert: zwischen den nächsten freien Punkten oben, unten, links, rechts
const filled = value.slice();
for (let y = 0; y < OUT_H; y++) {
  for (let x = 0; x < OUT_W; x++) {
    if (!hole[y * OUT_W + x]) continue;
    let weight = 0;
    const sum = [0, 0, 0];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      for (let n = 1; ; n++) {
        const nx = x + dx * n;
        const ny = y + dy * n;
        if (nx < 0 || ny < 0 || nx >= OUT_W || ny >= OUT_H) break;
        if (hole[ny * OUT_W + nx]) continue;
        const wn = 1 / (n * n);
        weight += wn;
        for (let c = 0; c < 3; c++) sum[c] += value[(ny * OUT_W + nx) * 3 + c] * wn;
        break;
      }
    }
    for (let c = 0; c < 3; c++) filled[(y * OUT_W + x) * 3 + c] = sum[c] / (weight || 1);
  }
}
for (let round = 0; round < 120; round++) {
  for (let y = 1; y < OUT_H - 1; y++) {
    for (let x = 1; x < OUT_W - 1; x++) {
      const i = y * OUT_W + x;
      if (!hole[i]) continue;
      for (let c = 0; c < 3; c++)
        filled[i * 3 + c] = (filled[(i - 1) * 3 + c] + filled[(i + 1) * 3 + c] + filled[(i - OUT_W) * 3 + c] + filled[(i + OUT_W) * 3 + c]) / 4;
    }
  }
}

const out = new PNG({ width: OUT_W, height: OUT_H });
for (let i = 0; i < OUT_W * OUT_H; i++) {
  for (let c = 0; c < 3; c++) out.data[i * 4 + c] = Math.round(filled[i * 3 + c]);
  out.data[i * 4 + 3] = 255;
}
writeFileSync("assets/book/hintergrund.png", PNG.sync.write(out, { colorType: 2 }));
console.log("assets/book/hintergrund.png", OUT_W, "×", OUT_H);
