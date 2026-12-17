// Datei: game/path-layout.ts — Lage der Level auf der Gipfel-Karte
//
// Die Karte ist ein Streifen aus sechs Welt-Bildern (Welt 6 oben), gebaut mit tools/karte.ps1: alle Welten im
// Maßstab von Welt 6 (gleiche Steingröße, gleicher Abstand), jeder Stein ein Level, Weg an den Nähten
// gleich breit. Zerteilt in assets/pfad/karte-N.jpg (1008 breit).
// Nach außen gelten Karten-Einheiten: Breite PATH_WIDTH = Bildschirmbreite.
//
// Statt Steinen stehen Holzschilder am Weg (Nutzer, 13.12.; Steine aus den Bildern genommen mit
// tools/pfad-schilder.ps1): ROUTE ist der Verlauf des Wegs (die früheren Steine), darauf stehen die Level in
// exakt gleichem Abstand (entlang des Wegs gemessen), dazu der Boss auf der Plattform am Schloss.

import { WORLD_STATIONS } from "@/game/campaign";

export const PATH_WIDTH = 1000;
/** Höhe je Bildteil von oben nach unten, in Karten-Einheiten. */
export const TILE_HEIGHTS: readonly number[] = [1333, 1333, 1333, 1333, 1333, 1333, 1333, 1333];
export const PATH_HEIGHT = 10664;
/** Standort eines Levels: Fußpunkt des Schilds (Mitte der Grasinsel) und Breite des Schilds, in Karten-Einheiten. */
export type Stone = { x: number; y: number; w: number };

/** Breite eines Schilds (Bild assets/pfad/schild.png, 360 × 418). */
export const SIGN_W = 86;

/** Verlauf des Wegs von unten (Level 1) nach oben, dazu als letzter Punkt die Plattform am Schloss (Boss). */
const ROUTE: readonly (readonly [number, number])[] = [
  [530, 10549], [630, 10445], [519, 10377], [405, 10315], [493, 10234], [619, 10178],
  [724, 10122], [710, 10046], [597, 9993], [457, 9905], [301, 9835], [257, 9720],
  [401, 9610], [578, 9548], [726, 9475], [750, 9383], [637, 9306], [479, 9252],
  [311, 9197], [221, 9112], [291, 9016], [359, 8949], [429, 8825], [542, 8732],
  [651, 8630], [632, 8484], [503, 8388], [397, 8261], [469, 8116], [569, 8013],
  [685, 7953], [692, 7828], [600, 7717], [480, 7636], [348, 7567], [301, 7429],
  [406, 7342], [571, 7249], [489, 7082], [349, 6958], [440, 6829], [561, 6728],
  [701, 6674], [718, 6556], [617, 6451], [480, 6369], [324, 6306], [282, 6180],
  [423, 6108], [613, 6028], [625, 5912], [493, 5844], [408, 5776], [341, 5630],
  [535, 5588], [682, 5498], [690, 5386], [582, 5321], [432, 5237], [438, 5134],
  [617, 5052], [697, 4954], [601, 4849], [452, 4776], [290, 4720], [242, 4598],
  [397, 4520], [609, 4438], [620, 4326], [471, 4265], [377, 4204], [306, 4063],
  [524, 4017], [683, 3923], [692, 3807], [569, 3743], [391, 3665], [400, 3558],
  [587, 3473], [746, 3375], [766, 3246], [615, 3157], [428, 3125], [287, 3068],
  [260, 2976], [345, 2916], [519, 2856], [584, 2768], [600, 2697], [564, 2622],
  [435, 2554], [280, 2455], [331, 2336], [522, 2255], [690, 2160], [732, 2027],
  [595, 1934], [405, 1896], [278, 1842], [267, 1739], [391, 1643], [523, 1558],
  [660, 1506], [716, 1391], [644, 1308], [436, 1275], [270, 1225], [236, 1116],
  [367, 1034], [520, 984], [654, 933], [698, 839], [569, 770], [414, 728],
  [360, 644], [508, 553],
];

/** n Punkte in gleichem Abstand entlang des Linienzugs (erster und letzter Punkt bleiben). */
function evenly(line: readonly (readonly [number, number])[], n: number): [number, number][] {
  const seg = line.slice(1).map((p, i) => Math.hypot(p[0] - line[i][0], p[1] - line[i][1]));
  const total = seg.reduce((a, b) => a + b, 0);
  const out: [number, number][] = [];
  let i = 0;
  let before = 0;
  for (let k = 0; k < n; k++) {
    const at = (total * k) / (n - 1);
    while (i < seg.length - 1 && before + seg[i] < at) before += seg[i++];
    const t = seg[i] > 0 ? Math.min(1, (at - before) / seg[i]) : 0;
    out.push([line[i][0] + (line[i + 1][0] - line[i][0]) * t, line[i][1] + (line[i + 1][1] - line[i][1]) * t]);
  }
  return out;
}

const LEVELS = WORLD_STATIONS.reduce((a, b) => a + b, 0) - 1;
const PATH_END = ROUTE.length - 1;

/** Ein Schild je Level, Level 1 (ganz unten) bis zum Boss (Plattform am Schloss): x, y in Karten-Einheiten. */
export const STONES: readonly Stone[] = [...evenly(ROUTE.slice(0, PATH_END), LEVELS), ROUTE[PATH_END]].map(([x, y]) => ({
  x: Math.round(x),
  y: Math.round(y),
  w: SIGN_W,
}));

/** Oberkante der Welt N (Index = Weltnummer): mitten zwischen ihrem letzten und dem ersten Level der nächsten Welt. */
export const WORLD_TOPS: readonly number[] = (() => {
  const tops = [0];
  let at = 0;
  WORLD_STATIONS.forEach((n, i) => {
    at += n;
    tops.push(i === WORLD_STATIONS.length - 1 ? 0 : Math.round((STONES[at - 1].y + STONES[at].y) / 2));
  });
  return tops;
})();
