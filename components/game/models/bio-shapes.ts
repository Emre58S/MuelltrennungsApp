// Datei: components/game/models/bio-shapes.ts
// Eigene Formen für Biomüll-Modelle (nach Fotos). Jede Geometrie wird einmal
// gebaut und geteilt. Farbfelder (Flecken, Streifen, Anschnitt) sind Teile
// derselben Fläche („part“) – so schwebt und flackert nichts.

import * as THREE from "three";

const cache = new Map<string, THREE.BufferGeometry>();

function memo(key: string, build: () => number[]) {
  let geometry = cache.get(key);
  if (!geometry) {
    geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(build(), 3));
    geometry.computeVertexNormals();
    cache.set(key, geometry);
  }
  return geometry;
}

/** Zufallswert 0 … 1, der nur von der Zahl abhängt */
const rand = (n: number) => {
  const s = Math.sin(n * 91.7 + 4.3) * 43758.5453;
  return s - Math.floor(s);
};

const dir = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();

/** Rundkörper: jede Richtung bekommt einen Punkt; nur Dreiecke des Teils `part` */
function blob(
  part: number,
  point: (v: THREE.Vector3) => THREE.Vector3,
  classify: (v: THREE.Vector3) => number,
) {
  const source = new THREE.IcosahedronGeometry(1, 19);
  const p = source.attributes.position;
  const middle = new THREE.Vector3();
  const pos: number[] = [];
  for (let i = 0; i < p.count; i += 3) {
    const corners = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, i + k).normalize());
    middle.copy(corners[0]).add(corners[1]).add(corners[2]).normalize();
    if (classify(middle) !== part) continue;
    for (const c of corners) {
      const q = point(c);
      pos.push(q.x, q.y, q.z);
    }
  }
  source.dispose();
  return pos;
}

/** Apfel mit Biss vorn oben. Teile: 0 gelb-orange Schale, 1 rot, 2 Fruchtfleisch,
 *  3 hellrot (Übergang) */
export function apple(part: number) {
  // drei überlappende Happen → unregelmäßiger Bissrand
  const bites = [
    { at: dir(-0.42, 0.42, 0.8), r: 0.42 },
    { at: dir(-0.2, 0.12, 0.97), r: 0.36 },
    { at: dir(-0.58, 0.14, 0.8), r: 0.3 },
  ];
  const depth = (v: THREE.Vector3) => Math.max(...bites.map((b) => 1 - v.distanceTo(b.at) / b.r), 0);
  return memo(`apple:${part}`, () =>
    blob(
      part,
      (v) => {
        // oben und unten eingedellt, oben breiter, leicht unrund
        let k = 1 - 0.2 * Math.exp(-((1 - v.y) / 0.07)) - 0.11 * Math.exp(-((1 + v.y) / 0.08));
        k *= 1 + 0.018 * Math.sin(Math.atan2(v.x, v.z) * 5) * (1 - v.y * v.y);
        k -= 0.17 * Math.min(depth(v) * 2.2, 1);
        const wide = 1 + 0.08 * v.y;
        return new THREE.Vector3(v.x * 0.25 * wide * k, v.y * 0.235 * k, v.z * 0.24 * wide * k);
      },
      (v) => {
        if (depth(v) > 0) return 2;
        const a = Math.atan2(v.x, v.z);
        const blush =
          0.55 * Math.sin(a * 1.4 + 2.4) +
          0.25 * Math.sin(v.y * 3 + a * 2) +
          0.4 * Math.sin(a * 31 + v.y * 4) * Math.sin(a * 13 - v.y * 2) +
          0.18 * Math.sin(v.x * 61 + v.y * 47) * Math.sin(v.z * 53 - v.y * 29);
        return blush > 0.35 ? 1 : blush > 0 ? 3 : 0;
      },
    ),
  );
}

/** Zwiebel: bauchig mit spitzem Hals. Teile: 0 goldbraune Schale, 1 feine dunkle
 *  Längsadern, 2 hellere Stellen,
 *  3 braune Faulstellen, 4 deren fast schwarze Mitte */
export function onion(part: number) {
  return memo(`onion:${part}`, () => {
    const cols = 132;
    const rows = 44;
    const point = (i: number, j: number) => {
      const a = ((i % cols) / cols) * Math.PI * 2;
      const polar = (j / rows) * Math.PI;
      const y = -Math.cos(polar);
      const neck = Math.exp(-((1 - y) / 0.12));
      const r = Math.sin(polar) * (1 - 0.35 * neck) * (1 + 0.02 * Math.sin(a * 6 + 1) + 0.025 * Math.sin(a * 2));
      return new THREE.Vector3(
        r * Math.sin(a) * 0.245,
        y * 0.19 + 0.085 * neck - 0.012 * Math.exp(-((1 + y) / 0.1)),
        r * Math.cos(a) * 0.235,
      );
    };
    const pos: number[] = [];
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const wander = i;
        const vein = wander % 11 === 0 && j > 1 && j < rows - 1;
        const pale = Math.sin((i / cols) * Math.PI * 6 + 0.7) + Math.sin(j * 0.21 + (i / cols) * 9) > 1.25;
        // Faulstellen: [Spalte, Reihe, Radius] – unrunder Rand, innen dunkler
        const rot = Math.max(
          ...[
            [123, 14, 12],
            [22, 27, 8],
            [9, 8, 6],
          ].map(([ci, cj, radius]) => {
            const di = Math.min(Math.abs(i - ci), cols - Math.abs(i - ci)) * 0.6;
            const edge = radius * (1 + 0.22 * Math.sin(i * 0.55 + j * 0.8));
            return 1 - Math.hypot(di, j - cj) / edge;
          }),
        );
        if ((rot > 0.62 ? 4 : rot > 0 ? 3 : vein ? 1 : pale ? 2 : 0) !== part) continue;
        const [a, b, c, d] = [point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1)];
        for (const p of [a, b, c, a, c, d]) pos.push(p.x, p.y, p.z);
      }
    }
    return pos;
  });
}

/** Schalenhälfte (unten rund, oben offen): rim(a) = Winkel vom Boden bis zum Rand,
 *  size = Halbachsen, bump(v) = Vergrößerungsfaktor der Oberfläche */
function bowl(
  rim: (a: number) => number,
  size: [number, number, number],
  bump: (v: THREE.Vector3) => number,
  keep: (v: THREE.Vector3) => boolean,
) {
  const around = 96;
  const up = 28;
  const point = (i: number, j: number) => {
    const a = ((i % around) / around) * Math.PI * 2;
    const polar = (j / up) * rim(a);
    const v = new THREE.Vector3(Math.sin(polar) * Math.sin(a), -Math.cos(polar), Math.sin(polar) * Math.cos(a));
    const k = bump(v);
    return new THREE.Vector3(v.x * size[0] * k, v.y * size[1] * k, v.z * size[2] * k);
  };
  const pos: number[] = [];
  const middle = new THREE.Vector3();
  for (let i = 0; i < around; i++) {
    for (let j = 0; j < up; j++) {
      const q = [point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1)];
      for (const tri of [
        [q[0], q[1], q[2]],
        [q[0], q[2], q[3]],
      ]) {
        middle.copy(tri[0]).add(tri[1]).add(tri[2]).normalize();
        if (keep(middle)) for (const c of tri) pos.push(c.x, c.y, c.z);
      }
    }
  }
  return pos;
}

/** Ring zwischen Außen- und Innenschale (die sichtbare Bruchkante) */
function lip(rim: (a: number) => number, outer: [number, number, number], inner: [number, number, number]) {
  const around = 96;
  const at = (i: number, size: [number, number, number]) => {
    const a = ((i % around) / around) * Math.PI * 2;
    const polar = rim(a);
    return new THREE.Vector3(
      Math.sin(polar) * Math.sin(a) * size[0],
      -Math.cos(polar) * size[1],
      Math.sin(polar) * Math.cos(a) * size[2],
    );
  };
  const pos: number[] = [];
  for (let i = 0; i < around; i++) {
    const [a, b, c, d] = [at(i, outer), at(i + 1, outer), at(i + 1, inner), at(i, inner)];
    for (const p of [a, b, c, a, c, d]) pos.push(p.x, p.y, p.z);
  }
  return pos;
}

// Eierschale: unregelmäßig gebrochen – große und kleine Zacken
const eggRim = (a: number) => {
  const zigzag = (teeth: number, seed: number) => {
    const t = (((a / (Math.PI * 2)) % 1) + 1) % 1 * teeth;
    const i = Math.floor(t) % teeth;
    const f = t - Math.floor(t);
    const peak = 0.2 + 0.6 * rand(i + seed + 50);
    return (f < peak ? f / peak : (1 - f) / (1 - peak)) * (0.35 + 0.65 * rand(i + seed));
  };
  return 1.55 + 0.26 * zigzag(7, 0) + 0.09 * zigzag(19, 7) + 0.07 * Math.sin(a + 0.6);
};
const EGG_OUT: [number, number, number] = [0.23, 0.27, 0.23];
const EGG_IN: [number, number, number] = [0.214, 0.254, 0.214];

/** Untere Eierschalen-Hälfte. Teile: 0 außen, 1 innen, 2 Bruchkante */
export function eggShell(part: number) {
  return memo(`egg:${part}`, () =>
    part === 2 ? lip(eggRim, EGG_OUT, EGG_IN) : bowl(eggRim, part === 0 ? EGG_OUT : EGG_IN, () => 1, () => true),
  );
}

// Walnussschale: runzlige Außenseite mit dunklen Furchen, dicker heller Rand
const nutRim = (a: number) => 1.72 + 0.05 * Math.sin(a * 3) + 0.03 * Math.sin(a * 7 + 1);
const NUT_OUT: [number, number, number] = [0.29, 0.22, 0.25];
const NUT_IN: [number, number, number] = [0.25, 0.185, 0.213];
const groove = (v: THREE.Vector3) =>
  Math.abs(
    Math.sin(v.x * 11 + Math.sin(v.y * 9) * 1.6) +
      Math.sin(v.y * 13 + Math.sin(v.z * 10) * 1.6) +
      Math.sin(v.z * 12 + Math.sin(v.x * 8) * 1.6),
  );
const wrinkle = (v: THREE.Vector3) =>
  (1 - 0.085 * Math.max(1 - groove(v) / 0.9, 0)) * (1 + 0.018 * Math.sin(v.x * 19) * Math.sin(v.z * 17 + v.y * 11));

/** Halbe Walnussschale. Teile: 0 außen, 1 Furchen, 2 innen, 3 Rand */
export function walnut(part: number) {
  return memo(`walnut:${part}`, () => {
    if (part === 3) return lip(nutRim, NUT_OUT, NUT_IN);
    if (part === 2) return bowl(nutRim, NUT_IN, () => 1, () => true);
    return bowl(nutRim, NUT_OUT, wrinkle, (v) => (groove(v) < 0.26 ? 1 : 0) === part);
  });
}

/** Flaches Band entlang eines Weges (Bananenschale, Kartoffelschale …).
 *  path = x,y,z,…; face = Richtung, in die die breite Seite zeigt;
 *  widths = halbe Breiten gleichmäßig über die Länge; thick = halbe Dicke.
 *  half: 1 nur die Vorderseite, -1 nur die Rückseite, 0 beide */
export function strip(
  key: string,
  path: number[],
  face: [number, number, number],
  widths: number[],
  thick: number,
  half: -1 | 0 | 1 = 0,
  keep: (along: number, round: number) => boolean = () => true,
  /** Unterteilung längs und rundherum – für viele kleine Streifen gröber */
  along = 30,
  round = 16,
) {
  return memo(`strip:${key}`, () => {
    const points: THREE.Vector3[] = [];
    for (let i = 0; i < path.length; i += 3) points.push(new THREE.Vector3(path[i], path[i + 1], path[i + 2]));
    const curve = new THREE.CatmullRomCurve3(points);
    const normal = new THREE.Vector3(...face).normalize();
    const ring = (i: number) => {
      const t = i / along;
      const center = curve.getPoint(t);
      const tangent = curve.getTangent(t);
      const side = new THREE.Vector3().crossVectors(tangent, normal).normalize();
      const out = new THREE.Vector3().crossVectors(side, tangent).normalize();
      const s = t * (widths.length - 1);
      const k = Math.min(Math.floor(s), widths.length - 2);
      const w = widths[k] + (widths[k + 1] - widths[k]) * (s - k);
      return Array.from({ length: round + 1 }, (_, j) => {
        const a = (j / round) * Math.PI * 2;
        return center
          .clone()
          .addScaledVector(side, Math.cos(a) * w)
          .addScaledVector(out, Math.sin(a) * Math.min(thick, w));
      });
    };
    const rings = Array.from({ length: along + 1 }, (_, i) => ring(i));
    const pos: number[] = [];
    const add = (...tri: THREE.Vector3[]) => tri.forEach((p) => pos.push(p.x, p.y, p.z));
    for (let i = 0; i < along; i++) {
      for (let j = 0; j < round; j++) {
        // erste Hälfte des Querschnitts zeigt nach vorn (face)
        if (half !== 0 && (j < round / 2 ? 1 : -1) !== half) continue;
        if (!keep(i, j)) continue;
        add(rings[i][j], rings[i][j + 1], rings[i + 1][j + 1]);
        add(rings[i][j], rings[i + 1][j + 1], rings[i + 1][j]);
      }
    }
    return pos;
  });
}
