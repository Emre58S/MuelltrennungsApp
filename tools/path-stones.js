// Datei: tools/path-stones.js — schneidet die Steine aus den Pfad-Quellbildern (tools/path-src/neu/weltN.jpg)
// als Bilder mit weichem Rand aus (assets/pfad/stones/wN-S.png). So kann ein Stein beim Drüberfahren
// selbst angehoben werden. Schreibt außerdem components/pfad/stone-images.ts.
// Aufruf: node tools/path-stones.js
/* eslint-disable no-undef */
const Jimp = require("jimp-compact");
const path = require("path");
const fs = require("fs");

const SRC = path.join(__dirname, "path-src", "neu");
const OUT = path.join(__dirname, "..", "assets", "pfad", "stones");
// Die Steine sind in allen vier Bildern gleich gebaut (nur die Farbe der Umgebung ändert sich):
// Mitte und Halbachsen je Stein (unten nach oben), von Hand am Bild gemessen.
const ELL = [[392, 1120, 113, 72], [215, 820, 100, 60], [495, 600, 97, 57], [235, 357, 86, 47], [430, 193, 80, 40]];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const boxes = {};
  for (let w = 1; w <= 4; w++) {
    const img = await Jimp.read(path.join(SRC, `welt${w}.jpg`));
    boxes[w] = [];
    for (let s = 0; s < 5; s++) {
      const [cx, cy, rx, ry] = ELL[s];
      const bx = cx - rx - 6, by = cy - ry - 6, bw = (rx + 6) * 2, bh = (ry + 6) * 2;
      const sprite = new Jimp(bw, bh, 0x00000000);
      for (let j = 0; j < bh; j++) {
        for (let i = 0; i < bw; i++) {
          const d = Math.sqrt(((i - bw / 2) / rx) ** 2 + ((j - bh / 2) / ry) ** 2);
          const a = Math.max(0, Math.min(1, (1.02 - d) / 0.06));
          if (a <= 0) continue;
          const c = Jimp.intToRGBA(img.getPixelColor(bx + i, by + j));
          sprite.setPixelColor(Jimp.rgbaToInt(c.r, c.g, c.b, Math.round(a * 255)), i, j);
        }
      }
      await sprite.writeAsync(path.join(OUT, `w${w}-${s + 1}.png`));
      boxes[w].push([bx, by, bw, bh]);
    }
  }
  const lines = [];
  lines.push("// Datei: components/pfad/stone-images.ts — erzeugt von tools/path-stones.js (nicht von Hand ändern)");
  lines.push("");
  lines.push("/** Ausgeschnittene Steine je Welt (unten nach oben) mit Lage im Quellbild: [x, y, Breite, Höhe]. */");
  lines.push("export const STONES: Record<number, { image: number; box: readonly [number, number, number, number] }[]> = {");
  for (let w = 1; w <= 4; w++) {
    lines.push(`  ${w}: [`);
    for (let s = 0; s < 5; s++) lines.push(`    { image: require("@/assets/pfad/stones/w${w}-${s + 1}.png"), box: [${boxes[w][s].join(", ")}] },`);
    lines.push("  ],");
  }
  lines.push("};");
  lines.push("");
  fs.writeFileSync(path.join(__dirname, "..", "components", "pfad", "stone-images.ts"), lines.join("\n"));
  console.log(JSON.stringify(boxes));
})();
