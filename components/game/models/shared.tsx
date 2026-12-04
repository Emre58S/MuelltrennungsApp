// Datei: components/game/models/shared.tsx
// Gemeinsame Bausteine der Objekt-Modelle: Geometrie-Cache, <Part /> und
// statische Umrisse.

import * as THREE from "three";

export function lighten(hex: string, amount: number) {
  return `#${new THREE.Color(hex).offsetHSL(0, 0, amount).getHexString()}`;
}

/* ── Hilfsfunktionen für die Objekt-Modelle ───────────────────────────────
 * Geometrien werden einmal erzeugt und danach geteilt (Cache), Teile werden
 * über <Part /> zusammengesetzt. So bleiben die Modelle kurz und schnell.
 */

const geoCache = new Map<string, THREE.BufferGeometry>();

function memoGeo<A extends unknown[]>(
  name: string,
  build: (...args: A) => THREE.BufferGeometry,
) {
  return (...args: A): THREE.BufferGeometry => {
    const key = `${name}:${args.join(",")}`;
    let geometry = geoCache.get(key);
    if (!geometry) {
      geometry = build(...args);
      geoCache.set(key, geometry);
    }
    return geometry;
  };
}

function polyShape(points: number[]) {
  const shape = new THREE.Shape();
  for (let i = 0; i < points.length; i += 2) {
    if (i === 0) shape.moveTo(points[i], points[i + 1]);
    else shape.lineTo(points[i], points[i + 1]);
  }
  shape.closePath();
  return shape;
}

/** Halbe Dicke der aufgerissenen Tüte an der Stelle (x, y): unten flach verschweißt, oben offen */
function bagDepth(x: number, y: number) {
  const u = Math.min(Math.abs(x) / 0.25, 1);
  const v = Math.min(Math.abs(Math.min(y, 0)) / 0.33, 1);
  const open = y > 0 ? 1 - 0.5 * y : Math.sqrt(1 - v ** 4);
  return 0.008 + 0.095 * open * (1 - u ** 4);
}

/** Breiten- und Tiefenfaktor der Tube in Höhe y */
function squeezeFactors(y: number): [number, number] {
  const t = Math.min(Math.max((y + 0.3) / 0.5, 0), 1);
  const k = t * t * (3 - 2 * t);
  return [1.55 - 0.55 * k, 0.08 + 0.92 * k];
}

/** Punkt auf der Zigarettenkippe: x längs, a rundherum; zur Spitze hin verkohlt */
function buttPoint(x: number, a: number, lift: number) {
  const char = Math.min(Math.max((-0.17 - x) / 0.09, 0), 1);
  const r = 0.078 * (1 + char * 0.2 * Math.sin(a * 5 + x * 90) - char * char * 0.35) + lift;
  return new THREE.Vector3(x, Math.cos(a) * r, Math.sin(a) * r);
}

/** Halbe Breite der Höschenwindel in Höhe y (−0,3 … 0,3), unten rund, mit Beinausschnitt */
function diaperWidth(y: number) {
  const pts = [-0.3, 0.1, -0.26, 0.18, -0.17, 0.25, -0.07, 0.222, 0.06, 0.255, 0.3, 0.285];
  for (let i = 2; i < pts.length; i += 2) {
    if (y <= pts[i]) {
      const t = Math.max((y - pts[i - 2]) / (pts[i] - pts[i - 2]), 0);
      return pts[i - 1] + (pts[i + 1] - pts[i - 1]) * t;
    }
  }
  return pts[pts.length - 1];
}

/** Halbe Dicke der Höschenwindel: unten prall und gefüllt, oben offen */
function diaperDepth(x: number, y: number) {
  const u = Math.min(Math.abs(x) / diaperWidth(y), 1);
  const t = Math.min(Math.max((y + 0.3) / 0.6, 0), 1);
  const crease = 0.004 * Math.sin(x * 55 + y * 13) * Math.cos(y * 31 - x * 17);
  return 0.008 + 0.1 * Math.sin(Math.PI * (0.1 + t * 0.7)) * (1 - u ** 4) + crease;
}

/** Umriss der Duschgel-Flasche: [Höhe, halbe Breite, halbe Tiefe] von unten nach oben */
const GEL_RINGS = [
  [-0.27, 0.15, 0.09],
  [-0.16, 0.172, 0.096],
  [0.02, 0.16, 0.09],
  [0.2, 0.18, 0.096],
  [0.3, 0.165, 0.082],
  [0.345, 0.11, 0.055],
  [0.36, 0.001, 0.001],
];

/** Umriss der Ketchup-Quetschflasche, in der Mitte tailliert */
const KETCHUP_RINGS = [
  [-0.25, 0.115, 0.08],
  [-0.19, 0.152, 0.1],
  [-0.04, 0.132, 0.092],
  [0.13, 0.165, 0.106],
  [0.24, 0.158, 0.098],
  [0.31, 0.11, 0.07],
  [0.34, 0.001, 0.001],
];

/** Vorderseite einer Flasche aus Ringen an der Stelle (x, y) */
function gelDepth(x: number, y: number, rings: number[][] = GEL_RINGS) {
  let i = 1;
  while (i < rings.length - 1 && y > rings[i][0]) i++;
  const [y0, w0, d0] = rings[i - 1];
  const [y1, w1, d1] = rings[i];
  const t = Math.min(Math.max((y - y0) / (y1 - y0), 0), 1);
  const c = Math.min(Math.abs(x) / (w0 + (w1 - w0) * t), 1) ** 1.25;
  return (d0 + (d1 - d0) * t) * Math.sqrt(1 - c * c) ** 0.8;
}

/** Fläche aus Ringen mit leicht eckig-ovalem Querschnitt */
function loftRings(rings: number[][], n: number) {
  const round = (v: number) => Math.sign(v) * Math.abs(v) ** 0.8;
  const pos: number[] = [];
  const index: number[] = [];
  for (const [y, w, d] of rings) {
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      pos.push(round(Math.sin(a)) * w, y, round(Math.cos(a)) * d);
    }
  }
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < n; i++) {
      const p = r * (n + 1) + i;
      const q = p + n + 1;
      index.push(p, p + 1, q, p + 1, q + 1, q);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Punkt auf dem leeren Netzbeutel: s = 0 zusammengerafft (rechts) … 1 offenes Ende, a quer */
function netPoint(s: number, a: number, side: number) {
  // ovaler Umriss: zum offenen Ende hin wieder schmaler
  const half = 0.025 + 0.225 * Math.sin(s * Math.PI * 0.87) ** 0.75;
  return new THREE.Vector3(
    0.2 - s * 0.47 + 0.03 * a * a * s - 0.04 * (1 - a * a) * s ** 3,
    a * half + 0.012 * Math.sin(s * 13 + a * 3),
    side * 0.065 * Math.sin(Math.PI * s) * (1 - a * a) + 0.02 * Math.sin(a * 11 + s * 8 + side),
  );
}

/** Punkt auf der abgerollten Folienbahn: u längs der Rolle, t von der Rolle weg */
function foilPoint(u: number, t: number) {
  const drop = (1 - Math.min(t / 0.45, 1)) ** 2;
  return new THREE.Vector3(
    -0.33 + u * (0.66 - 0.3 * t),
    -0.055 + 0.18 * drop + 0.008 * Math.sin(u * 9 + t * 4) * t,
    -0.12 + t * 0.38,
  );
}

/** Knitter-Höhe der Brötchentüte (-1 … 1): zufällige Werte auf einem groben
 *  Raster, dazwischen linear – so entstehen eckige Falten statt Wellen */
function paperNoise(x: number, y: number) {
  const hash = (i: number, j: number) => {
    const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return (s - Math.floor(s)) * 2 - 1;
  };
  const gx = (x + y * 0.45) / 0.085;
  const gy = (y - x * 0.3) / 0.095;
  const i = Math.floor(gx);
  const j = Math.floor(gy);
  const fx = gx - i;
  const fy = gy - j;
  const low = hash(i, j) * (1 - fx) + hash(i + 1, j) * fx;
  const high = hash(i, j + 1) * (1 - fx) + hash(i + 1, j + 1) * fx;
  return low * (1 - fy) + high * fy;
}

/** Eckpunkte der Brötchentüte in Höhe t (0 unten … 1 oben), einmal rundherum:
 *  unten ein Rechteck, oben flach zusammengedrückt, die Seiten nach innen gefaltet */
function paperBagRing(t: number) {
  const w = 0.158 - 0.012 * t;
  const d = 0.098 - 0.074 * t ** 1.5;
  const fold = 0.008 + 0.06 * t ** 1.4;
  const y = -0.25 + 0.47 * t;
  const ring: THREE.Vector3[] = [];
  const face = (steps: number, at: (f: number, mid: number) => [number, number]) => {
    for (let i = 0; i < steps; i++) {
      const f = i / steps;
      const mid = Math.sin(Math.PI * f);
      const [x, z] = at(f, mid);
      // Knitter nur in den Flächen, die Kanten bleiben scharf
      const crease = 0.011 * paperNoise(x * 1.7 + z * 2.3, y) * Math.min(mid * 2, 1);
      const out = new THREE.Vector3(x, 0, z).normalize().multiplyScalar(crease);
      ring.push(new THREE.Vector3(x + out.x, y, z + out.z));
    }
  };
  const belly = (mid: number) => 0.014 * mid * Math.sin(Math.PI * Math.min(t * 1.1, 1));
  const inward = (f: number) => fold * (1 - Math.abs(2 * f - 1));
  face(8, (f, mid) => [-w + 2 * w * f, d + belly(mid)]);
  face(4, (f) => [w - inward(f), d - 2 * d * f]);
  face(8, (f, mid) => [w - 2 * w * f, -d - belly(mid)]);
  face(4, (f) => [-w + inward(f), -d + 2 * d * f]);
  return ring;
}

/** Eckpunkt (i, j) im Faltenraster des Backpapiers: leicht verschoben und
 *  verschieden hoch, dadurch entstehen viele schräge Knitterflächen */
function bakingPoint(i: number, j: number, cols: number, rows: number) {
  const rand = (n: number) => {
    const s = Math.sin(i * 127.1 + j * 311.7 + n * 74.7) * 43758.5453;
    return s - Math.floor(s) - 0.5;
  };
  const edge = i === 0 || j === 0 || i === cols || j === rows;
  // am Rand nur leicht ausgefranst, innen stärker verschoben
  const shift = edge ? 0.35 : 0.7;
  const x = ((i + rand(1) * shift) / cols - 0.5) * 0.56;
  const y = ((j + rand(2) * shift) / rows - 0.5) * 0.4;
  const fold = 0.012 * Math.sin(x * 17 + y * 9) + 0.008 * Math.sin(y * 23 - x * 13);
  return new THREE.Vector3(x, y, fold + rand(3) * 0.034);
}

export const G = {
  /** Zerknittertes Blatt Backpapier. spots: nur die Fettflecken bzw. nur das
   *  übrige Papier – Teile derselben Fläche, darum flackert nichts */
  bakingSheet: memoGeo("bakingSheet", (spots: boolean) => {
    const cols = 9;
    const rows = 7;
    const parts = 6;
    // Fettflecken: [x, y, Radius]
    const marks = [
      [0.07, -0.03, 0.062],
      [-0.12, 0.07, 0.048],
      [0.16, 0.11, 0.03],
      [-0.14, -0.1, 0.032],
      [-0.01, 0.1, 0.018],
      [0.19, -0.12, 0.022],
    ];
    const pos: number[] = [];
    const triangle = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
      // jede Knitterfläche in kleine Dreiecke teilen, damit die Flecken runde Ränder bekommen
      const at = (u: number, v: number) =>
        a.clone().addScaledVector(b.clone().sub(a), u / parts).addScaledVector(c.clone().sub(a), v / parts);
      const add = (...tri: THREE.Vector3[]) => {
        const x = (tri[0].x + tri[1].x + tri[2].x) / 3;
        const y = (tri[0].y + tri[1].y + tri[2].y) / 3;
        const greasy = marks.some(
          ([mx, my, r]) => Math.hypot(x - mx, y - my) < r * (1 + 0.18 * Math.sin(x * 90 + y * 70)),
        );
        if (greasy === spots) for (const q of tri) pos.push(q.x, q.y, q.z);
      };
      for (let u = 0; u < parts; u++) {
        for (let v = 0; v < parts - u; v++) {
          add(at(u, v), at(u + 1, v), at(u, v + 1));
          if (u + v < parts - 1) add(at(u + 1, v), at(u + 1, v + 1), at(u, v + 1));
        }
      }
    };
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const p = bakingPoint(i, j, cols, rows);
        const q = bakingPoint(i + 1, j, cols, rows);
        const r = bakingPoint(i + 1, j + 1, cols, rows);
        const t = bakingPoint(i, j + 1, cols, rows);
        // Diagonale abwechselnd, sonst sehen die Falten gestreift aus
        if ((i * 7 + j * 3) % 5 < 2) {
          triangle(p, q, r);
          triangle(p, r, t);
        } else {
          triangle(p, q, t);
          triangle(q, r, t);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geometry.computeVertexNormals();
    return geometry;
  }),

  /** Brötchentüte ohne den umgerollten Rand */
  paperBag: memoGeo("paperBag", () => {
    const rows = 12;
    const rings = Array.from({ length: rows + 1 }, (_, r) => paperBagRing(r / rows));
    const pos: number[] = [];
    const add = (...points: THREE.Vector3[]) => points.forEach((p) => pos.push(p.x, p.y, p.z));
    const n = rings[0].length;
    for (let r = 0; r < rows; r++) {
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        add(rings[r][i], rings[r][j], rings[r + 1][j], rings[r][i], rings[r + 1][j], rings[r + 1][i]);
      }
    }
    const bottom = new THREE.Vector3(0, -0.25, 0);
    for (let i = 0; i < n; i++) add(bottom, rings[0][(i + 1) % n], rings[0][i]);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geometry.computeVertexNormals();
    return geometry;
  }),

  /** Zerkauter Kaugummi: länglicher, weicher Klumpen mit Knubbeln und Dellen */
  gumLump: memoGeo("gumLump", () => {
    const geometry = new THREE.SphereGeometry(1, 44, 30);
    const p = geometry.attributes.position;
    // [Richtung x, y, z, Höhe (negativ = Delle), Breite]
    const marks = [
      [0.1, 0.95, 0.3, 0.42, 0.22],
      [-0.35, 0.85, 0.4, 0.28, 0.2],
      [0.45, 0.15, 0.88, 0.26, 0.22],
      [-0.05, -0.3, 0.95, 0.22, 0.18],
      [-0.96, 0.05, 0.28, -0.34, 0.3],
      [-0.45, 0.3, 0.84, -0.24, 0.17],
      [0.15, 0.4, 0.9, -0.24, 0.17],
      [0.55, 0.72, 0.42, -0.2, 0.2],
      [-0.7, 0.6, 0.4, 0.18, 0.18],
      [0.85, 0.35, 0.4, 0.14, 0.2],
    ];
    const v = new THREE.Vector3();
    const m = new THREE.Vector3();
    const round = (a: number, e: number) => Math.sign(a) * Math.abs(a) ** e;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      let k = 1 + 0.025 * Math.sin(v.x * 9 + v.y * 5) * Math.sin(v.z * 8 - v.y * 7);
      for (const [x, y, z, height, width] of marks) {
        k += height * Math.exp(-v.distanceToSquared(m.set(x, y, z).normalize()) / width ** 2);
      }
      // zwei schräge Quetschfalten
      k -= 0.13 * Math.exp(-(((v.x + 0.5 * v.y + 0.3) / 0.09) ** 2));
      k -= 0.1 * Math.exp(-(((v.x - 0.4 * v.y - 0.28) / 0.08) ** 2));
      const taper = 1 + 0.12 * v.x;
      p.setXYZ(
        i,
        round(v.x, 0.65) * 0.24 * k,
        Math.max(round(v.y, 0.8) * 0.13 * k * taper, -0.095),
        round(v.z, 0.8) * 0.14 * k * taper,
      );
    }
    geometry.computeVertexNormals();
    return geometry;
  }),

  /** Quader mit abgerundeten Kanten */
  box: memoGeo("box", (w: number, h: number, d: number, r: number = 0.03) => {
    const rr = Math.max(
      Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001),
      0.001,
    );
    const hw = w / 2 - rr;
    const hh = h / 2 - rr;
    const geometry = new THREE.ExtrudeGeometry(
      polyShape([-hw, -hh, hw, -hh, hw, hh, -hw, hh]),
      {
        depth: Math.max(d - rr * 2, 0.001),
        bevelEnabled: true,
        bevelThickness: rr,
        bevelSize: rr,
        bevelSegments: 2,
        curveSegments: 1,
      },
    );
    geometry.center();
    return geometry;
  }),

  cyl: memoGeo(
    "cyl",
    (
      rt: number,
      rb: number,
      h: number,
      seg: number = 16,
      open: boolean = false,
      ts: number = 0,
      tl: number = Math.PI * 2,
    ) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open, ts, tl),
  ),

  dodeca: memoGeo(
    "dodeca",
    (r: number) => new THREE.DodecahedronGeometry(r, 0),
  ),

  ball: memoGeo(
    "ball",
    (
      r: number,
      ws: number = 14,
      hs: number = 10,
      ts: number = 0,
      tl: number = Math.PI,
    ) => new THREE.SphereGeometry(r, ws, hs, 0, Math.PI * 2, ts, tl),
  ),

  torus: memoGeo(
    "torus",
    (
      R: number,
      r: number,
      rs: number = 8,
      ts: number = 18,
      arc: number = Math.PI * 2,
    ) => new THREE.TorusGeometry(R, r, rs, ts, arc),
  ),

  /** Abschnitt (y0 … y1) einer Tube: unten bei −0,3 flach gequetscht, oben bei +0,3 rund */
  squeeze: memoGeo("squeeze", (r: number, y0: number, y1: number) => {
    const geometry = new THREE.CylinderGeometry(r, r, y1 - y0, 20, 8, false);
    geometry.translate(0, (y0 + y1) / 2, 0);
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [kx, kz] = squeezeFactors(p.getY(i));
      p.setX(i, p.getX(i) * kx);
      p.setZ(i, p.getZ(i) * kz);
    }
    geometry.computeVertexNormals();
    return geometry;
  }),

  /** Eine Wand der aufgerissenen Tüte (side 1 = vorn, -1 = hinten) mit gezacktem
   *  Rand; inset rückt die Innenfläche nach innen */
  bag: memoGeo("bag", (side: number, inset: number) => {
    const geometry = new THREE.PlaneGeometry(1, 1, 14, 16);
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const col = Math.round((p.getX(i) + 0.5) * 14);
      const x = p.getX(i) * 0.5;
      const t = p.getY(i) + 0.5;
      const mid = 1 - (x / 0.25) ** 2;
      // unregelmäßig aufgerissen, vorn in der Mitte tiefer
      const tear = [0, 0.016, 0.004, -0.012, 0.01, -0.004, 0.018][(col * (side > 0 ? 1 : 3)) % 7];
      const top = (side > 0 ? 0.28 - 0.09 * mid : 0.33) + tear;
      const y = -0.33 + t * (top + 0.33);
      p.setXYZ(i, x, y, side * (bagDepth(x, y) - inset));
    }
    geometry.computeVertexNormals();
    return geometry;
  }),

  /** Aufdruck (Rechteck oder Ellipse), der der Vorderseite der Kissentüte folgt */
  pillowPrint: memoGeo(
    "pillowPrint",
    (cx: number, cy: number, w: number, h: number, lift: number, round: boolean = false) => {
      const geometry = round
        ? new THREE.RingGeometry(0.001, 0.5, 20, 5)
        : new THREE.PlaneGeometry(1, 1, 12, 8);
      const p = geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = cx + p.getX(i) * w;
        const y = cy + p.getY(i) * h;
        p.setXYZ(i, x, y, bagDepth(x, y) + lift);
      }
      geometry.computeVertexNormals();
      return geometry;
    },
  ),

  /** Längsstreifen auf der Vorderseite einer Tube (passend zu G.squeeze mit r = 0,13);
   *  er läuft mit der Tube nach unten breiter und flacher aus */
  squeezePrint: memoGeo("squeezePrint", (cx: number, w: number, y0: number, y1: number) => {
    const geometry = new THREE.PlaneGeometry(w, y1 - y0, 4, 10);
    geometry.translate(cx, (y0 + y1) / 2, 0);
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [kx, kz] = squeezeFactors(p.getY(i));
      const x = p.getX(i);
      const u = Math.min(Math.abs(x) / 0.13, 1);
      p.setXYZ(i, x * kx, p.getY(i), 0.13 * kz * Math.sqrt(1 - u * u) + 0.006);
    }
    geometry.computeVertexNormals();
    return geometry;
  }),

  /** Kronkorken: gewölbte Oberseite, Rand rundum in 21 Zacken gewellt */
  crown: memoGeo("crown", () => {
    const profile = [0.218, -0.045, 0.202, -0.012, 0.195, 0.03, 0.17, 0.055, 0.12, 0.064, 0.001, 0.068];
    const points: THREE.Vector2[] = [];
    for (let i = 0; i < profile.length; i += 2) {
      points.push(new THREE.Vector2(profile[i], profile[i + 1]));
    }
    const geometry = new THREE.LatheGeometry(points, 126);
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const flute = Math.min(Math.max((0.045 - p.getY(i)) / 0.07, 0), 1);
      const k = 1 + 0.065 * flute * Math.cos(21 * Math.atan2(x, z));
      p.setX(i, x * k);
      p.setZ(i, z * k);
    }
    geometry.computeVertexNormals();
    return geometry;
  }),

  /** Wellenmuster vorn auf der Kaffeekapsel (folgt dem Kegel von r 0,165 auf 0,133) */
  capsuleWave: memoGeo("capsuleWave", () => {
    const geometry = new THREE.PlaneGeometry(1, 1, 40, 2);
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = p.getX(i) + 0.5;
      const a = -1.5 + t * 3;
      const center = -0.095 + 0.13 * Math.sin(Math.PI * Math.min(t * 1.15, 1)) ** 2;
      const y = center + p.getY(i) * (0.028 + 0.04 * Math.sin(Math.PI * t));
      const r = 0.165 - ((y + 0.13) / 0.24) * 0.032 + 0.004;
      p.setXYZ(i, Math.sin(a) * r, y, Math.cos(a) * r);
    }
    geometry.computeVertexNormals();
    return geometry;
  }),

  /** Aluschale: Boden, geriffelte schräge Wand und umgerollter Rand */
  tray: memoGeo("tray", () => {
    // [halbe Breite, halbe Tiefe, Höhe, Riffelung]
    const rings = [
      [0.001, 0.001, -0.075, 0],
      [0.225, 0.14, -0.075, 0],
      [0.245, 0.158, -0.06, 1],
      [0.292, 0.2, 0.065, 1],
      [0.325, 0.232, 0.07, 0.4],
      [0.332, 0.239, 0.05, 0.4],
    ];
    const n = 144;
    const round = (v: number) => Math.sign(v) * Math.abs(v) ** 0.35;
    const pos: number[] = [];
    for (const [w, d, y, ripple] of rings) {
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const k = 1 + (i % 2 ? 0.028 : -0.012) * ripple;
        pos.push(round(Math.cos(a)) * w * k, y, round(Math.sin(a)) * d * k);
      }
    }
    const index: number[] = [];
    for (let r = 0; r < rings.length - 1; r++) {
      for (let i = 0; i < n; i++) {
        const p = r * (n + 1) + i;
        const q = p + n + 1;
        index.push(p, q, p + 1, p + 1, q, q + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  }),

  /** Abschnitt (x0 … x1, a0 … a1) der Zigarettenkippe */
  butt: memoGeo("butt", (x0: number, x1: number, a0: number, a1: number, su: number, sv: number, lift: number) => {
    const geometry = new THREE.PlaneGeometry(1, 1, su, sv);
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = x0 + (p.getX(i) + 0.5) * (x1 - x0);
      const a = a0 + (p.getY(i) + 0.5) * (a1 - a0);
      const q = buttPoint(x, a, lift);
      p.setXYZ(i, q.x, q.y, q.z);
    }
    geometry.computeVertexNormals();
    return geometry;
  }),

  /** Vorder- (side 1) bzw. Rückseite (-1) der dünnen Tragetüte, knittrig;
   *  oben in der Mitte durchhängend */
  bagSheet: memoGeo("bagSheet", (side: number) => {
    const geometry = new THREE.PlaneGeometry(1, 1, 24, 28);
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) * 2;
      const t = p.getY(i) + 0.5;
      const x = u * (0.225 + 0.025 * t);
      const mouth = Math.max(1 - (x / 0.11) ** 2, 0);
      const top = 0.12 - 0.06 * mouth;
      const y = -0.33 + t * (top + 0.33) + (t === 0 ? 0.012 * Math.sin(u * 7) : 0);
      const full = (1 - u ** 4) * Math.sin(Math.PI * Math.min(0.06 + t * 0.8, 1));
      const crease = 0.011 * Math.sin(x * 62 + Math.sin(y * 15) * 2) * Math.cos(y * 19 - x * 9);
      p.setXYZ(i, x, y, side * (0.006 + 0.06 * full) + crease);
    }
    geometry.computeVertexNormals();
    return geometry;
  }),

  /** Ausschnitt (u0 … u1, v0 … v1) der Titelseite eines Prospekts; die Ecke unten
   *  links rollt sich auf. lift > 0 liegt vor, < 0 hinter dem Blatt */
  flyer: memoGeo("flyer", (u0: number, u1: number, v0: number, v1: number, lift: number) => {
    const su = Math.max(Math.round((u1 - u0) / 0.015), 1);
    const sv = Math.max(Math.round((v1 - v0) / 0.015), 1);
    const geometry = new THREE.PlaneGeometry(u1 - u0, v1 - v0, su, sv);
    geometry.translate((u0 + u1) / 2, (v0 + v1) / 2, 0);
    const p = geometry.attributes.position;
    const R = 0.062;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i);
      const v = p.getY(i);
      const s = Math.max((-u - v - 0.27) / Math.SQRT2, 0);
      const angle = s / R;
      // in der Ebene zurück zur Knicklinie, dann auf den Rollradius
      const move = (s - (R - lift) * Math.sin(angle)) / Math.SQRT2;
      p.setXYZ(i, u + move, v + move, R - (R - lift) * Math.cos(angle));
    }
    geometry.computeVertexNormals();
    return geometry;
  }),

  /** Vorder- (side 1) bzw. Rückseite (-1) der Höschenwindel */
  diaper: memoGeo("diaper", (side: number) => {
    const geometry = new THREE.PlaneGeometry(1, 1, 24, 30);
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) * 0.6;
      const x = p.getX(i) * 2 * diaperWidth(y);
      const top = y > 0.299 && side < 0 ? 0.025 : 0;
      p.setXYZ(i, x, y + top, side * diaperDepth(x, y));
    }
    geometry.computeVertexNormals();
    return geometry;
  }),

  /** Aufdruck (Rechteck oder Ellipse) auf der Vorderseite der Windel */
  diaperPrint: memoGeo(
    "diaperPrint",
    (cx: number, cy: number, w: number, h: number, lift: number, round: boolean = false) => {
      const geometry = round
        ? new THREE.RingGeometry(0.001, 0.5, 20, 4)
        : new THREE.PlaneGeometry(1, 1, 24, Math.max(Math.round(h / 0.02), 1));
      const p = geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = cy + p.getY(i) * h;
        const limit = diaperWidth(y);
        const x = Math.min(Math.max(cx + p.getX(i) * w, -limit), limit);
        p.setXYZ(i, x, y, diaperDepth(x, y) + lift);
      }
      geometry.computeVertexNormals();
      return geometry;
    },
  ),

  /** Duschgel-Flasche (ohne Deckel) */
  gel: memoGeo("gel", () => loftRings(GEL_RINGS, 40)),

  /** Rest Duschgel unten in der Flasche */
  gelRest: memoGeo("gelRest", () =>
    loftRings([[-0.265, 0.001, 0.001], [-0.264, 0.14, 0.082], [-0.2, 0.152, 0.086], [-0.198, 0.001, 0.001]], 32),
  ),

  /** Deckel bzw. Verschluss mit demselben Querschnitt */
  gelCap: memoGeo("gelCap", () =>
    loftRings([[-0.37, 0.001, 0.001], [-0.369, 0.132, 0.08], [-0.355, 0.142, 0.088], [-0.268, 0.152, 0.092], [-0.267, 0.001, 0.001]], 40),
  ),

  /** Aufdruck vorn auf der Flasche; die Mitte hebt sich um slope·x (schräge Welle) */
  gelPrint: memoGeo("gelPrint", (cx: number, cy: number, w: number, h: number, lift: number, slope: number = 0) => {
    const geometry = new THREE.PlaneGeometry(w, h, 14, Math.max(Math.round(h / 0.03), 1));
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = cx + p.getX(i);
      const y = cy + p.getY(i) + slope * p.getX(i);
      p.setXYZ(i, x, y, gelDepth(x, y) + lift);
    }
    geometry.computeVertexNormals();
    return geometry;
  }),

  /** Zerknüllte Alukugel; shade 0…2 liefert je ein Drittel der Facetten (für Glanz) */
  foilBall: memoGeo("foilBall", (shade: number) => {
    const noise = (x: number, y: number, z: number) => {
      const v = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
      return v - Math.floor(v);
    };
    const source = new THREE.IcosahedronGeometry(1, 5);
    const p = source.attributes.position;
    const pos: number[] = [];
    for (let face = 0; face < p.count / 3; face++) {
      if (Math.floor(noise(face, 1, 2) * 3) !== shade) continue;
      for (let j = 0; j < 3; j++) {
        const x = p.getX(face * 3 + j);
        const y = p.getY(face * 3 + j);
        const z = p.getZ(face * 3 + j);
        // unregelmäßige Knicke: je Ecke fester Zufallswert plus grobe Beulen
        const k =
          0.23 *
          (0.88 +
            0.17 * noise(Math.round(x * 1000), Math.round(y * 1000), Math.round(z * 1000)) +
            0.1 * Math.sin(x * 5 + y * 3) * Math.cos(z * 4 - y * 5));
        pos.push(x * k, y * k, z * k);
      }
    }
    source.dispose();
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geometry.computeVertexNormals();
    return geometry;
  }),

  /** Netz aus schrägen Fäden (Rautenmuster), Vorder- und Rückseite */
  net: memoGeo("net", () => {
    const pos: number[] = [];
    const strand = (points: THREE.Vector3[]) => {
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        const n = new THREE.Vector3(a.y - b.y, b.x - a.x, 0).normalize().multiplyScalar(0.0042);
        for (const v of [a.clone().add(n), a.clone().sub(n), b.clone().add(n), b.clone().add(n), a.clone().sub(n), b.clone().sub(n)]) {
          pos.push(v.x, v.y, v.z);
        }
      }
    };
    for (const side of [1, -1]) {
      for (const dir of [1, -1]) {
        for (let c = -3.4; c <= 3.4; c += 0.27) {
          const points: THREE.Vector3[] = [];
          for (let i = 0; i <= 26; i++) {
            const s = i / 26;
            const a = dir * (c + 2.6 * s + side * 0.07);
            if (Math.abs(a) <= 1) points.push(netPoint(s, a, side));
          }
          strand(points);
        }
      }
      for (const a of [-1, 1]) strand(Array.from({ length: 27 }, (_, i) => netPoint(i / 26, a, side)));
      strand(Array.from({ length: 21 }, (_, i) => netPoint(1, i / 10 - 1, side)));
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geometry.computeVertexNormals();
    return geometry;
  }),

  /** Abgerollte Folienbahn bzw. ein Glanzstreifen darauf (u0 … u1) */
  foilSheet: memoGeo("foilSheet", (u0: number, u1: number, lift: number) => {
    const geometry = new THREE.PlaneGeometry(1, 1, 6, 16);
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const q = foilPoint(u0 + (p.getX(i) + 0.5) * (u1 - u0), 0.5 - p.getY(i));
      p.setXYZ(i, q.x, q.y + lift, q.z);
    }
    geometry.computeVertexNormals();
    return geometry;
  }),

  /** Ketchupflasche (ohne Deckel) */
  ketchup: memoGeo("ketchup", () => loftRings(KETCHUP_RINGS, 40)),

  /** Ketchuprest unten in der Flasche */
  ketchupRest: memoGeo("ketchupRest", () =>
    loftRings([[-0.245, 0.001, 0.001], [-0.244, 0.108, 0.073], [-0.19, 0.14, 0.09], [-0.13, 0.132, 0.086], [-0.128, 0.001, 0.001]], 32),
  ),

  /** Aufdruck (Rechteck oder Ellipse) vorn auf der Ketchupflasche */
  ketchupPrint: memoGeo(
    "ketchupPrint",
    (cx: number, cy: number, w: number, h: number, lift: number, round: boolean = false) => {
      const geometry = round
        ? new THREE.RingGeometry(0.001, 0.5, 24, 5)
        : new THREE.PlaneGeometry(1, 1, 14, 8);
      const p = geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = cx + p.getX(i) * w;
        const y = cy + p.getY(i) * h;
        p.setXYZ(i, x, y, gelDepth(x, y, KETCHUP_RINGS) + lift);
      }
      geometry.computeVertexNormals();
      return geometry;
    },
  ),

  cone: memoGeo(
    "cone",
    (r: number, h: number, seg: number = 12) =>
      new THREE.ConeGeometry(r, h, seg),
  ),

  ring: memoGeo(
    "ring",
    (ri: number, ro: number, seg: number = 24) =>
      new THREE.RingGeometry(ri, ro, seg),
  ),

  circle: memoGeo(
    "circle",
    (r: number, seg: number = 20) => new THREE.CircleGeometry(r, seg),
  ),

  /** Drehkörper: pts = [radius, höhe, radius, höhe, ...] von unten nach oben */
  lathe: memoGeo("lathe", (seg: number, pts: number[]) => {
    const profile: THREE.Vector2[] = [];
    for (let i = 0; i < pts.length; i += 2) {
      profile.push(new THREE.Vector2(pts[i], pts[i + 1]));
    }
    return new THREE.LatheGeometry(profile, seg);
  }),

  /** Flache Form aus Umriss-Punkten (x, y, x, y, ...) mit Dicke */
  poly: memoGeo("poly", (depth: number, bevel: number, pts: number[]) => {
    const geometry = new THREE.ExtrudeGeometry(polyShape(pts), {
      depth,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 1,
      curveSegments: 1,
    });
    geometry.center();
    return geometry;
  }),

  /** Zerknitterte Kugel (Folie, Papier, Brot, Streu ...) */
  crumple: memoGeo(
    "crumple",
    (r: number, amp: number, seed: number, detail: number = 1) => {
      const geometry = new THREE.IcosahedronGeometry(r, detail);
      const p = geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const y = p.getY(i);
        const z = p.getZ(i);
        const n =
          Math.sin(x * 11 + seed) * Math.cos(y * 9 - seed * 1.3) +
          Math.sin(z * 13 + seed * 0.7) * 0.7 +
          Math.sin((x + y + z) * 17 + seed) * 0.4;
        const k = 1 + (amp * n) / 2.1;
        p.setXYZ(i, x * k, y * k, z * k);
      }
      geometry.computeVertexNormals();
      return geometry;
    },
  ),

  /** Gewellte Fläche (Folie, Papier) */
  wave: memoGeo(
    "wave",
    (w: number, h: number, amp: number, freq: number, seed: number = 0) => {
      const geometry = new THREE.PlaneGeometry(w, h, 10, 8);
      const p = geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const y = p.getY(i);
        p.setZ(
          i,
          amp * (Math.sin(x * freq + seed) + Math.cos(y * freq * 1.3 - seed)),
        );
      }
      geometry.computeVertexNormals();
      return geometry;
    },
  ),

  /** Gebogenes Rohr entlang von Punkten (x, y, z, ...) */
  tube: memoGeo("tube", (r: number, pts: number[]) => {
    const points: THREE.Vector3[] = [];
    for (let i = 0; i < pts.length; i += 3) {
      points.push(new THREE.Vector3(pts[i], pts[i + 1], pts[i + 2]));
    }
    return new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(points),
      18,
      r,
      6,
      false,
    );
  }),
};

export type V3 = [number, number, number];

type MatProps = {
  color: string;
  roughness?: number;
  metalness?: number;
  opacity?: number;
  flat?: boolean;
  double?: boolean;
  emissive?: string;
};

type PartProps = MatProps & {
  geo: THREE.BufferGeometry;
  pos?: V3;
  rot?: V3;
  scale?: V3 | number;
  /** Unbeleuchtet (für Aufdrucke, Löcher, Linien) */
  basic?: boolean;
  /** Schreibt nicht in den Tiefenpuffer (für weiche, überlagerte Flächen) */
  noDepthWrite?: boolean;
};

/** Materialien werden pro Eigenschaften-Kombination einmal erzeugt und von
 *  allen Teilen geteilt – sonst legt jeder Wurf Dutzende neue Materialien an. */
const materialCache = new Map<string, THREE.Material>();

function partMaterial(
  basic: boolean,
  color: string,
  metallic: boolean,
  opacity: number,
  double: boolean,
  emissive: string | undefined,
  noDepthWrite: boolean,
): THREE.Material {
  const key = `${basic}|${color}|${metallic}|${opacity}|${double}|${emissive ?? ""}|${noDepthWrite}`;
  let material = materialCache.get(key);
  if (!material) {
    const common = {
      transparent: opacity < 1,
      opacity,
      side: double ? THREE.DoubleSide : THREE.FrontSide,
      depthWrite: !noDepthWrite,
    };
    material = basic
      ? new THREE.MeshBasicMaterial({ color, ...common })
      : // Low-Poly: flache Facetten (Lambert, günstig zu rendern).
        // Metall wirkt über eine etwas hellere Farbe.
        new THREE.MeshLambertMaterial({
          color: metallic ? lighten(color, 0.1) : color,
          flatShading: true,
          ...(emissive ? { emissive } : {}),
          ...common,
        });
    materialCache.set(key, material);
  }
  return material;
}

export function Part({
  geo: geometry,
  pos,
  rot,
  scale,
  basic,
  noDepthWrite,
  color,
  metalness = 0,
  opacity = 1,
  double,
  emissive,
}: PartProps) {
  const material = partMaterial(
    !!basic,
    color,
    metalness > 0.3,
    opacity,
    !!double,
    emissive,
    !!noDepthWrite,
  );

  return (
    <mesh
      geometry={geometry}
      material={material}
      position={pos}
      rotation={rot}
      scale={scale}
      castShadow={!basic}
    />
  );
}

// ── Statische Umrisse ─────────────────────────────────────────────────────

export const LEAF_POINTS = (() => {
  const n = 7;
  const width = (t: number) =>
    0.16 * Math.pow(Math.sin(Math.PI * t), 0.75) * (1 - 0.25 * t);
  const pts: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push(width(t), -0.25 + t * 0.5);
  }
  for (let i = n - 1; i >= 1; i--) {
    const t = i / n;
    pts.push(-width(t), -0.25 + t * 0.5);
  }
  return pts;
})();

// Pflasterstreifen mit runden Enden
export const STRIP_POINTS = (() => {
  const w = 0.64;
  const r = 0.085;
  const pts: number[] = [];
  for (let i = 0; i <= 8; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 8;
    pts.push(w / 2 - r + Math.cos(a) * r, Math.sin(a) * r);
  }
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 8;
    pts.push(-(w / 2 - r) + Math.cos(a) * r, Math.sin(a) * r);
  }
  return pts;
})();
