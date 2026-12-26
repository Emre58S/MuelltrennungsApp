// Datei: tools/path-build.js — baut aus den vier Quellbildern (tools/path-src/neu/weltN.jpg, 756 × 1344,
// Welt 1 bis 4) die Pfad-Bilder (assets/pfad/weltN.jpg). Die Schilder und Steine bleiben, wie sie im
// Bild sind. Nur die Nähte werden angepasst: Der Weg ist unten in jedem Bild breit (nah) und oben
// schmal (fern). Der untere Teil der oberen Welt wird waagerecht so verzogen, dass der Weg bis zur
// Naht auf Lage und Breite des Wegs der unteren Welt zuläuft; die letzten Zeilen werden überblendet.
// Aufruf: node tools/path-build.js   (die Zahlen müssen zu game/path-layout.ts passen)
/* eslint-disable no-undef */
const Jimp = require("jimp-compact");
const path = require("path");
const fs = require("fs");

const SRC = path.join(__dirname, "path-src", "neu");
const OUT = path.join(__dirname, "..", "assets", "pfad");
const W = 756;
const H = 1344;
const FADE = 0;
// Überlappung an der Naht (Zeilen): darin läuft die Schnittlinie
const OV = 110; // Zeilen der unteren Welt, die in die Überblendung eingehen
// Weg am Anfang (oben) der unteren Welt: Mitte, Breite
const ENDS = { 1: [350, 100], 2: [352, 95], 3: [412, 70] };
// Weg am unteren Rand jeder Welt (Mitte, Breite) und am Beginn der Verziehzone (unter der Start-Tonne)
const BOT_C = 378;
const BOT_W = 155;
const ZONE = [1210, 388, 150];

const lerp = (a, b, t) => a + (b - a) * t;

// Die fünf Steine (Mitte, Halbachsen) – wie in tools/path-stones.js. Sie liegen als eigene Bilder
// über dem Pfad und heben sich beim Drüberfahren; darum fehlen sie im Hintergrund (Boden dort gefüllt).
const ELL = [[392, 1120, 113, 72], [215, 820, 100, 60], [495, 600, 97, 57], [235, 357, 86, 47], [430, 193, 80, 40]];

/** Stein aus dem Hintergrund nehmen: Boden aus den Randfarben (waagrecht und senkrecht gewichtet) füllen. */
function removeStones(img) {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cl = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const avgH = (x0, x1, y) => {
    let r = 0, g = 0, b = 0, n = 0;
    for (let x = x0; x <= x1; x++) {
      const c = Jimp.intToRGBA(img.getPixelColor(Math.max(0, Math.min(W - 1, x)), y));
      r += c.r; g += c.g; b += c.b; n++;
    }
    return [r / n, g / n, b / n];
  };
  const avgV = (x, y0, y1) => {
    let r = 0, g = 0, b = 0, n = 0;
    for (let y = y0; y <= y1; y++) {
      const c = Jimp.intToRGBA(img.getPixelColor(x, Math.max(0, Math.min(H - 1, y))));
      r += c.r; g += c.g; b += c.b; n++;
    }
    return [r / n, g / n, b / n];
  };
  for (const [cx, cy, rx0, ry0] of ELL) {
    const rx = rx0 + 5;
    const ry = ry0 + 5;
    const rows = new Map();
    for (let y = cy - ry; y <= cy + ry; y++) {
      const t = (y - cy) / ry;
      const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - t * t)));
      if (hw < 2) continue;
      rows.set(y, [hw, avgH(cx - hw - 10, cx - hw - 3, y), avgH(cx + hw + 3, cx + hw + 10, y)]);
    }
    const cols = new Map();
    for (let x = cx - rx; x <= cx + rx; x++) {
      const t = (x - cx) / rx;
      const hh = Math.round(ry * Math.sqrt(Math.max(0, 1 - t * t)));
      if (hh < 2) continue;
      cols.set(x, [hh, avgV(x, cy - hh - 10, cy - hh - 3), avgV(x, cy + hh + 3, cy + hh + 10)]);
    }
    // Randfarben glätten, damit keine Streifen entstehen
    const smooth = (m, idx, K) => {
      const keys = [...m.keys()].sort((p, q) => p - q);
      const out = new Map();
      keys.forEach((k, i) => {
        const acc = [0, 0, 0];
        let n = 0;
        for (let j = Math.max(0, i - K); j <= Math.min(keys.length - 1, i + K); j++) {
          const c = m.get(keys[j])[idx];
          acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]; n++;
        }
        out.set(k, acc.map((v) => v / n));
      });
      return (k) => out.get(k);
    };
    const sL = smooth(rows, 1, 14), sR = smooth(rows, 2, 14), sT = smooth(cols, 1, 14), sB = smooth(cols, 2, 14);
    for (const [y, [hw]] of rows) {
      const L = sL(y), R = sR(y);
      for (let x = cx - hw; x <= cx + hw; x++) {
        const c = cols.get(x);
        if (!c) continue;
        const hh = c[0];
        const T = sT(x), B = sB(x);
        const u = (x - (cx - hw)) / Math.max(1, 2 * hw);
        const v = (y - (cy - hh)) / Math.max(1, 2 * hh);
        const wh = 0.02 / Math.pow(Math.min(u, 1 - u) * 2 * hw + 2, 2);
        const wv = 1 / Math.pow(Math.min(v, 1 - v) * 2 * hh + 2, 2);
        const n = (rnd() - 0.5) * 7;
        const px = [0, 1, 2].map((i) => (lerp(L[i], R[i], u) * wh + lerp(T[i], B[i], v) * wv) / (wh + wv) + n);
        img.setPixelColor(Jimp.rgbaToInt(cl(px[0]), cl(px[1]), cl(px[2]), 255), x, y);
      }
    }
  }
}

function sample(src, x, r) {
  const x0 = Math.max(0, Math.min(W - 2, Math.floor(x)));
  const f = Math.max(0, Math.min(1, x - x0));
  const a = Jimp.intToRGBA(src.getPixelColor(x0, r));
  const b = Jimp.intToRGBA(src.getPixelColor(x0 + 1, r));
  return [lerp(a.r, b.r, f), lerp(a.g, b.g, f), lerp(a.b, b.b, f)];
}

function warpSeam(img, below, [endC, endW]) {
  const [z0, c0, w0] = ZONE;
  const src = img.clone();
  const M = 70;
  for (let r = z0; r < H; r++) {
    const u = (r - z0) / (H - z0);
    const e = u * u * (3 - 2 * u);
    const cs = lerp(c0, BOT_C, u);
    const ws = lerp(w0, BOT_W, u);
    const co = lerp(cs, endC, e);
    const wo = lerp(ws, endW, e);
    const out = [0, Math.max(4, co - wo / 2 - M), co - wo / 2, co + wo / 2, Math.min(W - 5, co + wo / 2 + M), W - 1];
    const inn = [0, Math.max(4, cs - ws / 2 - M), cs - ws / 2, cs + ws / 2, Math.min(W - 5, cs + ws / 2 + M), W - 1];
    const lower = r >= H - FADE ? r - (H - FADE) : -1;
    let k = 0;
    for (let x = 0; x < W; x++) {
      while (k < 4 && x > out[k + 1]) k++;
      const t = (x - out[k]) / Math.max(1, out[k + 1] - out[k]);
      let [R, G, B] = sample(src, lerp(inn[k], inn[k + 1], Math.max(0, Math.min(1, t))), r);
      if (lower >= 0) {
        // wellige Kante statt gerader Linie: Wald/Wiese gehen ineinander über
        const wob = Math.sin(x * 0.021) * 0.18 + Math.sin(x * 0.047 + 1.3) * 0.12 + Math.sin(x * 0.11 + 4) * 0.05;
        const p = Math.max(0, Math.min(1, (lower + 1) / (FADE + 1) + wob));
        const a = p * p * (3 - 2 * p);
        const b = Jimp.intToRGBA(below.getPixelColor(x, lower));
        R = lerp(R, b.r, a);
        G = lerp(G, b.g, a);
        B = lerp(B, b.b, a);
      }
      img.setPixelColor(Jimp.rgbaToInt(Math.round(R), Math.round(G), Math.round(B), 255), x, r);
    }
  }
}

/** Fehlergrenze (wie beim „Image Quilting“): durch die Überlappung von oberem Bildende und unterem
 *  Bildanfang läuft von links nach rechts die Linie mit dem kleinsten Unterschied – dort, wo beide
 *  ähnlich und glatt sind (Weg auf Weg, Gras auf Gras). Darüber gilt das obere, darunter das untere
 *  Bild; nichts wird verwischt, Gegenstände werden höchstens an einer ruhigen Stelle abgeschlossen. */
function quilt(upper, lower) {
  const px = (img, x, y) => {
    const c = Jimp.intToRGBA(img.getPixelColor(x, y));
    return [c.r, c.g, c.b];
  };
  const lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  const cost = Array.from({ length: OV }, () => new Float32Array(W));
  for (let y = 0; y < OV; y++) {
    for (let x = 1; x < W - 1; x++) {
      const u = px(upper, x, H - OV + y);
      const l = px(lower, x, y);
      const diff = Math.abs(u[0] - l[0]) + Math.abs(u[1] - l[1]) + Math.abs(u[2] - l[2]);
      // Kanten (Gegenstände) in beiden Bildern vermeiden
      const gu = Math.abs(lum(px(upper, x + 1, H - OV + y)) - lum(px(upper, x - 1, H - OV + y)));
      const gl = Math.abs(lum(px(lower, x + 1, y)) - lum(px(lower, x - 1, y)));
      // Rand der Überlappung meiden, damit die Linie nicht am Rand klebt
      const edge = y < 6 || y > OV - 7 ? 60 : 0;
      cost[y][x] = diff + (gu + gl) * 1.5 + edge;
    }
  }
  const acc = Array.from({ length: OV }, () => new Float32Array(W));
  const from = Array.from({ length: OV }, () => new Int8Array(W));
  for (let y = 0; y < OV; y++) acc[y][0] = cost[y][0];
  for (let x = 1; x < W; x++) {
    for (let y = 0; y < OV; y++) {
      let best = Infinity;
      let bd = 0;
      for (let d = -1; d <= 1; d++) {
        const yy = y + d;
        if (yy < 0 || yy >= OV) continue;
        if (acc[yy][x - 1] < best) { best = acc[yy][x - 1]; bd = d; }
      }
      acc[y][x] = cost[y][x] + best;
      from[y][x] = bd;
    }
  }
  let y = 0;
  for (let k = 1; k < OV; k++) if (acc[k][W - 1] < acc[y][W - 1]) y = k;
  const cut = new Int16Array(W);
  for (let x = W - 1; x >= 0; x--) {
    cut[x] = y;
    y += from[y][x];
  }
  // Das Ergebnis liegt in den letzten OV Zeilen des oberen Bilds
  for (let yy = 0; yy < OV; yy++) {
    for (let x = 0; x < W; x++) {
      const d = yy - cut[x];
      const a = d < -1 ? 0 : d > 1 ? 1 : (d + 1.5) / 3; // 1 Pixel weicher Übergang gegen Treppen
      if (a <= 0) continue;
      const u = px(upper, x, H - OV + yy);
      const l = px(lower, x, yy);
      upper.setPixelColor(
        Jimp.rgbaToInt(Math.round(lerp(u[0], l[0], a)), Math.round(lerp(u[1], l[1], a)), Math.round(lerp(u[2], l[2], a)), 255),
        x,
        H - OV + yy,
      );
    }
  }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const imgs = {};
  for (let n = 1; n <= 4; n++) {
    imgs[n] = await Jimp.read(path.join(SRC, `welt${n}.jpg`));
    removeStones(imgs[n]);
  }
  // Welt 4 oben, Welt 1 unten
  for (let n = 1; n <= 4; n++) {
    const img = imgs[n].clone();
    if (n > 1) {
      warpSeam(img, imgs[n - 1], ENDS[n - 1]);
      quilt(img, imgs[n - 1]);
    }
    const top = n === 4 ? 0 : OV;
    img.crop(0, top, W, H - top);
    img.quality(84);
    await img.writeAsync(path.join(OUT, `welt${n}.jpg`));
  }
  console.log("fertig");
})();
