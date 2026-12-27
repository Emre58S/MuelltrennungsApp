// Schreibt game/path-layout.ts und die Bildliste in components/pfad/path-map.tsx aus der info.txt von tools/karte.ps1.
// Aufruf: node tools/karte-layout.js <ausgabe>/info.txt
// Jeder Stein ist ein Level (Nutzer, 13.12.): Welt N bekommt die Steine ihres Bildes, Welt 6 dazu den Endgegner
// auf der Burg. Die Zahlen müssen zu WORLD_STATIONS in game/campaign.ts passen (Test path-layout).
const fs = require("fs");
const info = fs.readFileSync(process.argv[2], "utf8").split(/\r?\n/);
const OW = 756; // Einheiten in info.txt (Bildbreite 1008 px = 756 Einheiten)
const k = 1000 / OW; // → Karten-Einheiten (1000 breit)
const stones = [], worlds = {};
let boss = null, parts = [];
for (const l of info) {
  const q = l.trim().split(" ");
  if (q[0] === "stone" || q[0] === "stone+") stones.push({ w: +q[1], x: +q[2], y: +q[3] });
  if (q[0] === "world") worlds[+q[1]] = +q[2];
  if (q[0] === "boss") boss = [+q[1], +q[2]];
  if (q[0] === "parts") parts = q.slice(1).map(Number);
}
// Wegreihenfolge: info.txt listet je Welt die Steine von unten nach oben; Welt 1 zuerst
const path = [1, 2, 3, 4, 5, 6].flatMap((w) => stones.filter((s) => s.w === w));
const counts = [1, 2, 3, 4, 5, 6].map((w) => stones.filter((s) => s.w === w).length);
console.log(`Steine je Welt: ${counts.join(", ")} (+ Boss) – so in WORLD_STATIONS eintragen`);
const levels = path;
let at = 0;
counts.forEach((n, wi) => {
  const ls = levels.slice(at, at + n); at += n;
  console.log(`Welt ${wi + 1}: Level auf Bild von Welt ${ls.map((s) => s.w).join(",")}`);
});
const gaps = path.slice(1).map((s, i) => Math.hypot(s.x - path[i].x, s.y - path[i].y)).sort((a, b) => a - b);
console.log(`${path.length} Steine, Abstand Median ${gaps[gaps.length >> 1].toFixed(0)}, min ${gaps[0].toFixed(0)}, max ${gaps[gaps.length - 1].toFixed(0)}`);
const out = levels.map((s) => [s.x * k, s.y * k]);
out.push([boss[0] * k, boss[1] * k]);
const lines = [];
const fmt = out.map(([x, y]) => `[${Math.round(x)}, ${Math.round(y)}]`);
for (let i = 0; i < fmt.length; i += 6) lines.push("  " + fmt.slice(i, i + 6).join(", ") + ",");
const tileH = parts.map((v) => Math.round((v * 1000) / 1008));
const total = tileH.reduce((a, b) => a + b, 0);
// Obergrenze einer Welt (fürs Schild beim Scrollen): mitten zwischen ihrem letzten und dem ersten Level der nächsten Welt
const firstOf = (w) => counts.slice(0, w - 1).reduce((a, b) => a + b, 0);
const wt = [0, 1, 2, 3, 4, 5, 6].map((w) => {
  if (w === 0 || w === 6) return 0;
  const last = levels[firstOf(w + 1) - 1], next = levels[firstOf(w + 1)];
  return Math.round(((last.y + next.y) / 2) * k);
});
let s = fs.readFileSync("game/path-layout.ts", "utf8").split("\r\n").join("\n");
const sub = (re, t) => { if (!re.test(s)) throw new Error(String(re)); s = s.replace(re, () => t); };
sub(/\/\/ Die Karte ist[\s\S]*?\/\/ Nach außen/, "// Die Karte ist ein Streifen aus sechs Welt-Bildern (Welt 6 oben), gebaut mit tools/karte.ps1: alle Welten im\n// Maßstab von Welt 6 (gleiche Steingröße, gleicher Abstand), jeder Stein ein Level, Weg an den Nähten\n// gleich breit. Zerteilt in assets/pfad/karte-N.jpg (1008 breit).\n// Nach außen");
sub(/export const TILE_HEIGHTS[^\n]*/, `export const TILE_HEIGHTS: readonly number[] = [${tileH.join(", ")}];`);
sub(/export const PATH_HEIGHT = [^\n]*/, `export const PATH_HEIGHT = ${total};`);
sub(/export const WORLD_TOPS[^\n]*/, `export const WORLD_TOPS: readonly number[] = [${wt.join(", ")}];`);
sub(/  \[\n[\s\S]*?  \] as const/, "  [\n" + lines.join("\n") + "\n  ] as const");
fs.writeFileSync("game/path-layout.ts", s);
let m = fs.readFileSync("components/pfad/path-map.tsx", "utf8").split("\r\n").join("\n");
const re = /const TILES: number\[\] = \[[\s\S]*?\];/;
if (!re.test(m)) throw new Error("TILES");
m = m.replace(re, "const TILES: number[] = [\n" + parts.map((_, i) => `  require("@/assets/pfad/karte-${i + 1}.jpg"),`).join("\n") + "\n];");
fs.writeFileSync("components/pfad/path-map.tsx", m);
console.log(`Level: ${out.length}, Höhe ${total}, ${parts.length} Bildteile`);
