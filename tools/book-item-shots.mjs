// Freigestellte Gegenstandsbilder fürs Sammelbuch: Jedes 3D-Modell wird einmal vor
// Schwarz und einmal vor Weiß fotografiert (/vorschau?i=N&cut=1); aus dem Unterschied
// ergibt sich die Deckung jedes Punkts – so bleiben auch weiche Kanten sauber.
// Voraussetzung: `npx expo start --web --port 8095` läuft, Chrome ist installiert, Node ≥ 22.
// Aufruf: node tools/book-item-shots.mjs [Port] [von] [bis]
// Ergebnis: assets/book/items/NN.png (quadratisch, eng um den Gegenstand) und constants/book-images.ts
import { Buffer } from "node:buffer";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { PNG } from "pngjs";

const PORT_APP = process.argv[2] ?? "8095";
const START = Number(process.argv[3] ?? 0);
const END = Number(process.argv[4] ?? 1e9);
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const SIZE = 128; // CSS-Pixel je Aufnahme; Pixeldichte 3 → 384 px
const WORKERS = 4;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nn = (n) => String(n).padStart(2, "0");
const file = (n) => `assets/book/items/${nn(n)}.png`;

const src = readFileSync("constants/items.ts", "utf8");
const names = [...src.matchAll(/^\s*name:\s*"((?:[^"\\]|\\.)*)"/gm)].map((m) => JSON.parse(`"${m[1]}"`));
mkdirSync("assets/book/items", { recursive: true });

/** Linke Hälfte (vor Schwarz) und rechte (vor Weiß) zu einem Bild mit Deckung verrechnen. */
function cutOut(shot) {
  const half = shot.width / 2;
  const out = new PNG({ width: half, height: shot.height });
  for (let y = 0; y < shot.height; y++) {
    for (let x = 0; x < half; x++) {
      const b = (y * shot.width + x) * 4;
      const w = (y * shot.width + x + half) * 4;
      const i = (y * half + x) * 4;
      let diff = 0;
      for (let c = 0; c < 3; c++) diff += shot.data[w + c] - shot.data[b + c];
      const alpha = Math.min(Math.max(1 - diff / 3 / 255, 0), 1);
      for (let c = 0; c < 3; c++) out.data[i + c] = alpha > 0.02 ? Math.min(255, Math.round(shot.data[b + c] / alpha)) : 0;
      out.data[i + 3] = alpha > 0.02 ? Math.round(alpha * 255) : 0;
    }
  }
  return out;
}

/** Leeren Rand abschneiden: quadratisch um den Gegenstand, mit etwas Luft. */
function trim(img) {
  let [x0, y0, x1, y1] = [img.width, img.height, 0, 0];
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++)
      if (img.data[(y * img.width + x) * 4 + 3] > 20) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  const size = Math.round(Math.max(x1 - x0, y1 - y0) * 1.06) + 2;
  const out = new PNG({ width: size, height: size });
  out.data.fill(0);
  const dx = Math.round((x0 + x1 - size) / 2);
  const dy = Math.round((y0 + y1 - size) / 2);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const sx = x + dx;
      const sy = y + dy;
      if (sx < 0 || sy < 0 || sx >= img.width || sy >= img.height) continue;
      const from = (sy * img.width + sx) * 4;
      img.data.copy(out.data, (y * size + x) * 4, from, from + 4);
    }
  return out;
}

/** Ein Gegenstand mit eigenem Browser; true, wenn das Bild gespeichert wurde. */
async function shoot(n, port) {
  const chrome = spawn(
    CHROME,
    [
      "--headless=new",
      "--no-sandbox",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--ignore-gpu-blocklist",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${process.env.TEMP}/book-shots-profile-${port}`,
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  try {
    let targets = null;
    for (let i = 0; i < 40 && !targets; i++) {
      targets = await fetch(`http://127.0.0.1:${port}/json`)
        .then((r) => r.json())
        .catch(() => null);
      if (!targets) await sleep(500);
    }
    const page = targets?.find((t) => t.type === "page");
    if (!page) return false;
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((res, rej) => {
      ws.onopen = res;
      ws.onerror = rej;
    });
    let id = 0;
    const pending = new Map();
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      pending.get(d.id)?.(d);
      pending.delete(d.id);
    };
    const send = (method, params = {}) =>
      Promise.race([
        new Promise((res) => {
          pending.set(++id, res);
          ws.send(JSON.stringify({ id, method, params }));
        }),
        sleep(20000).then(() => null),
      ]);
    await send("Emulation.setDeviceMetricsOverride", { width: SIZE * 2, height: SIZE + 100, deviceScaleFactor: 3, mobile: true });
    await send("Page.navigate", { url: `http://localhost:${PORT_APP}/vorschau?i=${n}&cut=1` });
    let ready = false;
    for (let t = 0; t < 90 && !ready; t++) {
      const r = await send("Runtime.evaluate", { expression: "document.body ? document.body.innerText : ''", returnByValue: true });
      ready = !!r?.result?.result?.value?.includes("vorschau bereit");
      if (!ready) await sleep(1000);
    }
    if (!ready) return false;
    await sleep(3000); // Modell und Licht fertig zeichnen
    const shot = await send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: SIZE * 2, height: SIZE, scale: 1 } });
    if (!shot?.result?.data) return false;
    const out = cutOut(PNG.sync.read(Buffer.from(shot.result.data, "base64")));
    // Leeres Bild = noch nicht gezeichnet → neuer Versuch
    if (!out.data.some((v, i) => i % 4 === 3 && v > 200)) return false;
    writeFileSync(file(n), PNG.sync.write(trim(out)));
    ws.close();
    return true;
  } catch (e) {
    console.log("Fehler", n, String(e).slice(0, 80));
    return false;
  } finally {
    chrome.kill();
  }
}

let next = START;
await Promise.all(
  Array.from({ length: WORKERS }, async (_, worker) => {
    while (next < Math.min(names.length, END)) {
      const n = next++;
      let ok = false;
      for (let attempt = 0; !ok && attempt < 3; attempt++) ok = await shoot(n, 9400 + worker * 10 + attempt);
      if (!ok) console.log("FEHLT", n, names[n]);
    }
  }),
);

const lines = names.map((name, n) => (existsSync(file(n)) ? `  ${JSON.stringify(name)}: require("../assets/book/items/${nn(n)}.png"),` : null)).filter(Boolean);
writeFileSync(
  "constants/book-images.ts",
  `// Datei: constants/book-images.ts — erzeugt von tools/book-item-shots.mjs\n// Freigestellte Bilder der Gegenstände fürs Sammelbuch (ohne Hintergrund).\n\nexport const BOOK_IMAGES: Record<string, number> = {\n${lines.join("\n")}\n};\n`,
);
console.log("constants/book-images.ts:", lines.length, "von", names.length);
