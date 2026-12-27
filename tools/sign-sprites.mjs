/* global Buffer */
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
const OUT = "C:/Users/phili/Projekte/MuelltrennungsApp/assets/pfad";
mkdirSync(OUT, { recursive: true });
const PORT = 9778;
const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", "--no-sandbox", `--remote-debugging-port=${PORT}`, `--user-data-dir=${process.env.TEMP}/spr-${Date.now()}`, "about:blank"]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 50 && !target; i++) { await sleep(200); target = await fetch(`http://localhost:${PORT}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === "page")).catch(() => null); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const waiting = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m.result); };
const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const code = `(() => {
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function planks(c, cx, cy, w, h, n, pal, rot) {
  c.save(); c.translate(cx, cy); c.rotate(rot);
  const ph = h / n;
  // Dicke (rechts und unten dunkler)
  for (let i = 0; i < n; i++) { rr(c, -w / 2 + 3, -h / 2 + i * ph + 4, w, ph - 1, 5); c.fillStyle = pal.edge; c.fill(); }
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i === 1 ? 2 : i === 2 ? -1 : 0), y = -h / 2 + i * ph;
    rr(c, x, y, w, ph - 2, 5); const g = c.createLinearGradient(0, y, 0, y + ph); g.addColorStop(0, pal.tops[i]); g.addColorStop(1, pal.bots[i]); c.fillStyle = g; c.fill();
    c.save(); rr(c, x, y, w, ph - 2, 5); c.clip();
    for (let k = 0; k < 9; k++) { const yy = y + 4 + rnd() * (ph - 10); const len = 30 + rnd() * w * 0.6; const xx = x + rnd() * (w - len); c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx + len, yy + (rnd() - 0.5) * 3); c.strokeStyle = 'rgba(' + pal.grain + ',' + (0.10 + rnd() * 0.12) + ')'; c.lineWidth = 1 + rnd() * 1.5; c.stroke(); }
    c.fillStyle = 'rgba(255,225,170,.35)'; c.fillRect(x, y, w, 2.5);
    c.restore();
    rr(c, x, y, w, ph - 2, 5); c.strokeStyle = pal.line; c.lineWidth = 2; c.stroke();
  }
  c.restore();
}
function sign(pal) {
  const cv = document.createElement('canvas'); cv.width = 208; cv.height = 236; const c = cv.getContext('2d');
  c.beginPath(); c.ellipse(108, 228, 30, 6, 0, 0, 7); c.fillStyle = 'rgba(0,0,0,.22)'; c.fill();
  // Pfosten (hinter dem Brett, ragt oben ein Stück heraus)
  const pg = c.createLinearGradient(92, 0, 122, 0); pg.addColorStop(0, pal.postHi); pg.addColorStop(1, pal.postLo);
  rr(c, 92, 10, 28, 218, 3); c.fillStyle = pg; c.fill(); c.strokeStyle = pal.line; c.lineWidth = 2.5; c.stroke();
  c.fillStyle = 'rgba(255,225,170,.4)'; c.fillRect(92, 10, 28, 3);
  planks(c, 104, 84, 180, 120, 3, pal, -0.085);
  return cv.toDataURL('image/png');
}
function plaque() {
  const cv = document.createElement('canvas'); cv.width = 760; cv.height = 250; const c = cv.getContext('2d');
  for (const rx of [150, 610]) { c.strokeStyle = '#5A3A1C'; c.lineWidth = 10; c.beginPath(); c.moveTo(rx, 0); c.lineTo(rx, 70); c.stroke(); c.strokeStyle = '#D2AE70'; c.lineWidth = 6; c.beginPath(); c.moveTo(rx, 0); c.lineTo(rx, 70); c.stroke(); c.strokeStyle = 'rgba(90,58,28,.8)'; c.lineWidth = 2; for (let y = 6; y < 66; y += 9) { c.beginPath(); c.moveTo(rx - 3, y); c.lineTo(rx + 3, y + 5); c.stroke(); } }
  rr(c, 8, 52, 744, 184, 26); c.fillStyle = '#4A2D14'; c.fill();
  rr(c, 8, 52, 744, 176, 26); const g = c.createLinearGradient(0, 52, 0, 228); g.addColorStop(0, '#B07842'); g.addColorStop(0.5, '#9C6A38'); g.addColorStop(1, '#8A5A2E'); c.fillStyle = g; c.fill();
  c.save(); rr(c, 8, 52, 744, 176, 26); c.clip();
  for (let i = 0; i < 40; i++) { const yy = 60 + rnd() * 160; const len = 80 + rnd() * 420; const xx = 10 + rnd() * (740 - len); c.beginPath(); c.moveTo(xx, yy); for (let k = 1; k <= 10; k++) c.lineTo(xx + len * k / 10, yy + Math.sin(k + i) * 1.6); c.strokeStyle = 'rgba(70,38,14,' + (0.08 + rnd() * 0.12) + ')'; c.lineWidth = 1 + rnd() * 2; c.stroke(); }
  c.restore();
  rr(c, 18, 62, 724, 156, 18); c.strokeStyle = 'rgba(255,225,170,.35)'; c.lineWidth = 3; c.stroke();
  rr(c, 8, 52, 744, 176, 26); c.strokeStyle = '#5A3A1C'; c.lineWidth = 7; c.stroke();
  return cv.toDataURL('image/png');
}
const wood1 = { tops: ['#B97A48', '#B07242', '#B67846'], bots: ['#A6693A', '#9C6034', '#A2663A'], edge: '#5E3519', line: '#6A3F20', grain: '70,38,14', postHi: '#8A5630', postLo: '#6E4222' };
const gold = { tops: ['#EFC55A', '#E8BB4C', '#ECC054'], bots: ['#D9A83A', '#D0A02E', '#D6A636'], edge: '#7A5410', line: '#865D12', grain: '120,80,10', postHi: '#8A5630', postLo: '#6E4222' };
const grey = { tops: ['#A59A8E', '#9D9286', '#A39889'], bots: ['#8F8478', '#877C70', '#8D8276'], edge: '#4A423B', line: '#544B43', grain: '50,42,36', postHi: '#74695F', postLo: '#5C534B' };
return JSON.stringify({ wood: sign(wood1), gold: sign(gold), grey: sign(grey), plaque: plaque(wood1) });
})()`;
const res = await send("Runtime.evaluate", { expression: code, returnByValue: true });
const o = JSON.parse(res.result.value);
for (const [k, v] of Object.entries(o)) writeFileSync(`${OUT}/sign-${k}.png`, Buffer.from(v.split(",")[1], "base64"));
console.log("ok");
ws.close(); chrome.kill(); process.exit(0);
