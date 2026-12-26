// Datei: game/layout.ts
// Berechnet Kamera, Tonnen- und Item-Position so, dass die Tonnen auf JEDEM
// Bildschirm die volle Breite füllen (egal ob 3, 4 oder 5 Tonnen). Dieselbe
// Kamera wird in JS nachgebaut, um die 3D-Positionen auf den Bildschirm zu
// projizieren – für Beschriftungen, Tipp-Ziele und Punkte-Einblendungen.

import * as THREE from "three";

export const CAMERA_FOV = 42;
export const BIN_WIDTH = 1.12; // Breite des Tonnen-Modells (Welt-Einheiten)
export const BIN_HEIGHT = 1.58;
export const BIN_OPENING_Y = 1.62;
const BIN_GAP = 0.16;
const SIDE_MARGIN = 0.14;
const PITCH = THREE.MathUtils.degToRad(17);

/** Wo die Tonnen vertikal stehen (NDC, +1 = oben). */
const BINS_NDC_Y = 0.12;
/** Wo das Item vor dem Wurf schwebt (NDC). */
const ITEM_NDC_Y = -0.56;
/** So weit auf dem Weg zur Szene schwebt der Gegenstand vor dem Wurf (Anteil der Kamera-Entfernung). */
export const ITEM_DEPTH = 0.38;

export type ScreenRect = { x: number; y: number; w: number; h: number };

export type GameLayout = {
  camera: { position: THREE.Vector3; target: THREE.Vector3 };
  bins: { x: number; z: number }[];
  binRects: ScreenRect[];
  /** Bildschirmpunkt über der Öffnung jeder Tonne (für „+10“). */
  binTops: { x: number; y: number }[];
  /** Bildschirmpunkt auf der Tonnenfront (Höhe des Namensschilds) und Breite des Tonnenkörpers dort in Pixeln. */
  binFronts: { x: number; y: number }[];
  binFrontW: number;
  item: { position: THREE.Vector3; scale: number; screen: { x: number; y: number } };
  /** Wurf-Winkel (Grad, 0 = gerade hoch) vom Item zu jeder Tonne. */
  binAngles: number[];
};

export type LayoutOptions = {
  /** Vertikale Lage der Tonnen (NDC, +1 = oben). */
  binsNdcY?: number;
  /** Vertikale Lage des Items vor dem Wurf (NDC). */
  itemNdcY?: number;
  /** Item-Breite als Anteil der Bildschirmbreite. */
  itemWidth?: number;
  /** Luft links und rechts der Tonnenreihe (Welt-Einheiten): mehr = Kamera weiter weg. */
  sideMargin?: number;
};

export function computeLayout(
  width: number,
  height: number,
  binCount: number,
  options: LayoutOptions = {},
): GameLayout {
  const binsNdcY = options.binsNdcY ?? BINS_NDC_Y;
  const itemNdcY = options.itemNdcY ?? ITEM_NDC_Y;
  const itemWidth = options.itemWidth ?? 0.3;
  const aspect = Math.max(width, 1) / Math.max(height, 1);
  const tanV = Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV / 2));
  const tanH = tanV * aspect;

  const rowWidth = binCount * BIN_WIDTH + (binCount - 1) * BIN_GAP;
  const halfW = rowWidth / 2 + (options.sideMargin ?? SIDE_MARGIN);
  // Abstand, bei dem die Reihe genau in die Breite passt (bei 0.6 Tiefe vorn).
  const distance = halfW / tanH + 0.6;

  const binsY = 0.85;
  const target = new THREE.Vector3(0, binsY - binsNdcY * distance * tanV, 0);
  const position = new THREE.Vector3(
    0,
    target.y + Math.sin(PITCH) * distance,
    Math.cos(PITCH) * distance,
  );

  const cam = new THREE.PerspectiveCamera(CAMERA_FOV, aspect, 0.1, 80);
  cam.position.copy(position);
  cam.lookAt(target);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();

  const toScreen = (v: THREE.Vector3) => {
    const p = v.clone().project(cam);
    return { x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * height };
  };

  const bins = Array.from({ length: binCount }, (_, i) => ({
    x: (i - (binCount - 1) / 2) * (BIN_WIDTH + BIN_GAP),
    z: 0,
  }));

  const binRects = bins.map((b) => {
    const tl = toScreen(new THREE.Vector3(b.x - BIN_WIDTH / 2, BIN_OPENING_Y + 0.2, b.z));
    const br = toScreen(new THREE.Vector3(b.x + BIN_WIDTH / 2, 0, b.z + 0.45));
    return { x: tl.x, y: tl.y, w: br.x - tl.x, h: br.y - tl.y };
  });

  const binTops = bins.map((b) =>
    toScreen(new THREE.Vector3(b.x, BIN_OPENING_Y + 0.1, b.z)),
  );

  // Namensschild als Text (hud.tsx BinNameTags): auf der eingelassenen Frontplatte (trash-bin.tsx: 0,68 breit,
  // y 0,23–1,13), etwas über ihrer Mitte – liegt auf der Tonne, ragt weder seitlich noch unten heraus (Nutzer 24.12.)
  const TAG_Y = 0.76;
  const binFronts = bins.map((b) => toScreen(new THREE.Vector3(b.x, TAG_Y, b.z + 0.5)));
  // Breite des Tonnenkörpers GENAU auf Schildhöhe (trash-bin.tsx: unten 0,9, oben 1,06 breit, Körper ab y 0,08,
  // 1,42 hoch – nach unten schmaler; Nutzer 24.12.): Schild minimal schmaler als die Tonne
  const bodyW = 0.9 + 0.16 * ((TAG_Y - 0.08) / 1.42);
  // (rechnerisch 99 % – im Bild wirkt das wie gut 90 %, die Front steht etwas vor)
  const half = (bodyW * 0.99) / 2;
  const binFrontW = toScreen(new THREE.Vector3(half, TAG_Y, 0.5)).x - toScreen(new THREE.Vector3(-half, TAG_Y, 0.5)).x;

  // Item: auf dem Sichtstrahl durch (0, ITEM_NDC_Y), 38 % des Weges zur Szene.
  const ray = new THREE.Vector3(0, itemNdcY, 0.5).unproject(cam).sub(position).normalize();
  const itemDistance = distance * ITEM_DEPTH;
  const itemPos = position.clone().add(ray.multiplyScalar(itemDistance));
  // Item soll ~30 % (bzw. itemWidth) der Bildschirmbreite einnehmen (Modelle sind ~0.55 groß).
  const visibleWidth = 2 * itemDistance * tanH;
  const itemScale = (visibleWidth * itemWidth) / 0.55;
  const itemScreen = toScreen(itemPos);

  const binAngles = binTops.map((top) =>
    THREE.MathUtils.radToDeg(Math.atan2(top.x - itemScreen.x, itemScreen.y - top.y)),
  );

  return {
    camera: { position, target },
    bins,
    binRects,
    binTops,
    binFronts,
    binFrontW,
    item: { position: itemPos, scale: itemScale, screen: itemScreen },
    binAngles,
  };
}

/** Landestelle eines Zielwurfs (Welt x/z auf Höhe der Öffnungen): `depth`
 *  vor (+) bzw. hinter (−) den Tonnen – aber nie hinter dem Startpunkt. */
export function shotLanding(layout: GameLayout, shot: { x: number; depth: number }) {
  const binZ = layout.bins[0]?.z ?? 0;
  return { x: shot.x, z: Math.min(binZ + shot.depth, layout.item.position.z - 1.2) };
}
