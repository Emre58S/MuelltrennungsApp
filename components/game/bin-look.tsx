/**
 * Tonnen passend zur gemalten Welt im Pfad (Nutzer, 14.12.): nur Optik – Farbe leicht angepasst
 * und kleine Details (Staub, Blumen, Moos), dazu Gras, Steine, Blumen oder Moospolster rund um den
 * Fuß, damit die Tonne in der Szene steht statt davor. Lage, Größe, Deckel und Physik bleiben gleich.
 * Alle Teile sitzen knapp vor der eingelassenen Front bzw. auf dem Deckel (gleiche Rechnung wie
 * Aufkleber), unten unter der Beschriftung oder oben darüber – nie über dem Schriftzug.
 */
import * as THREE from "three";

import { lowpoly } from "./materials";

export type BinLook = {
  /** Sättigung / Helligkeit der Grundfarbe verschieben. */
  sat: number;
  light: number;
  decor: "dust" | "flowers" | "moss";
  /** Was um den Fuß wächst: Welten von verschmutzt (trockenes Gras) bis sauber (Moos im Wald). */
  ground: "dry" | "sprout" | "meadow" | "moss";
};

/** Index = Welt im Pfad (0 Müllkippe, 1 Brachland, 2 Blumenwiese, 3 Tannenwald). */
export const BIN_LOOKS: (BinLook | undefined)[] = [
  { sat: -0.1, light: -0.02, decor: "dust", ground: "dry" },
  { sat: 0.04, light: 0.02, decor: "dust", ground: "sprout" },
  { sat: 0.08, light: 0.04, decor: "flowers", ground: "meadow" },
  { sat: 0.02, light: -0.01, decor: "moss", ground: "moss" },
];

export function lookColor(hex: string, look: BinLook | undefined) {
  if (!look) return hex;
  return `#${new THREE.Color(hex).offsetHSL(0, look.sat, look.light).getHexString()}`;
}

const DECAL = (color: string, opacity: number) =>
  new THREE.MeshLambertMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });

const MAT = {
  mud: DECAL("#7A6142", 0.45),
  dust: DECAL("#A58A64", 0.4),
  dryGrass: lowpoly("#8C7A4E"),
  grass: lowpoly("#5E9A38"),
  grassLight: lowpoly("#79B144"),
  stone: lowpoly("#9A958C"),
  mossBed: lowpoly("#4F8A36"),
  mossBedLight: lowpoly("#6FA845"),
  poppy: lowpoly("#E8463A"),
  daisy: lowpoly("#FFFFFF"),
  yellow: lowpoly("#FFD23F"),
  petal: lowpoly("#FFFFFF"),
  petalPink: lowpoly("#FF9EC4"),
  center: lowpoly("#FFC93C"),
  moss: DECAL("#4F7F35", 0.75),
  mossLight: DECAL("#77A84A", 0.7),
};

const GEO = {
  blob: new THREE.CircleGeometry(1, 9),
  blade: new THREE.ConeGeometry(0.03, 1, 4),
  stone: new THREE.DodecahedronGeometry(1, 0),
  cushion: new THREE.SphereGeometry(1, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2),
  bloom: new THREE.IcosahedronGeometry(0.045, 0),
  petal: new THREE.CircleGeometry(0.04, 7),
  center: new THREE.CircleGeometry(0.032, 8),
};

/** Fleck in der Frontebene: [x, y, Breite, Höhe, Drehung]. */
type Spot = [number, number, number, number, number];

/** Spritzstaub unten an der Front – unregelmäßig, nicht symmetrisch (sonst wirkt es wie ein Gesicht). */
const DUST: Spot[] = [
  [-0.24, 0.25, 0.07, 0.03, 0.3],
  [-0.13, 0.27, 0.05, 0.022, -0.2],
  [-0.02, 0.245, 0.08, 0.026, 0.1],
  [0.11, 0.275, 0.04, 0.02, 0.5],
  [0.22, 0.255, 0.06, 0.028, -0.3],
];
const DUST_TOP: Spot[] = [
  [-0.18, 0.31, 0.035, 0.018, 0.2],
  [0.05, 0.3, 0.028, 0.015, -0.4],
  [0.27, 0.32, 0.03, 0.016, 0.1],
];
const MOSS: Spot[] = [
  [-0.25, 0.27, 0.1, 0.05, 0.2],
  [-0.15, 0.25, 0.07, 0.035, -0.1],
  [0.27, 0.28, 0.07, 0.045, -0.3],
];
const MOSS_LIGHT: Spot[] = [
  [-0.22, 0.29, 0.05, 0.03, 0],
  [0.25, 0.3, 0.035, 0.025, 0.2],
];
/** Blumen oben links und rechts: [x, y, Drehung, rosa?] */
const FLOWERS: [number, number, number, boolean][] = [
  [-0.22, 1.02, 0.2, false],
  [0.24, 1.0, -0.4, true],
  [-0.08, 0.27, 0.6, true],
];
/* ── Rund um den Fuß ─────────────────────────────────────────
   Tonnenfuß: 0,9 breit, 0,84 tief (Mitte 0) – alles liegt knapp außerhalb, vorn nur an den Ecken
   und niedrig (≤ 0,3), damit Beschriftung (y ≈ 0,8) und Räder sichtbar bleiben. */

/** Grasbüschel: [x, z, Größe] */
const TUFTS: [number, number, number][] = [
  [-0.5, 0.4, 1],
  [-0.36, 0.5, 0.7],
  [0.46, 0.44, 0.9],
  [0.56, 0.05, 0.75],
  [-0.56, -0.1, 0.8],
  [0.12, 0.52, 0.55],
];
/** Steinchen: [x, z, Größe] */
const STONES: [number, number, number][] = [
  [0.3, 0.55, 0.05],
  [-0.62, 0.22, 0.04],
  [0.62, 0.3, 0.035],
];
/** Blumen auf der Wiese: [x, z, Höhe, Farbe] */
const BLOOMS: [number, number, number, "poppy" | "daisy" | "yellow"][] = [
  [-0.44, 0.52, 0.3, "poppy"],
  [0.52, 0.4, 0.26, "daisy"],
  [-0.6, 0.12, 0.22, "yellow"],
  [0.58, -0.05, 0.3, "poppy"],
];
/** Moospolster am Fuß: [x, z, Breite, Tiefe, Höhe, hell?] */
const CUSHIONS: [number, number, number, number, number, boolean][] = [
  [-0.42, 0.4, 0.2, 0.12, 0.08, false],
  [-0.24, 0.45, 0.13, 0.08, 0.05, true],
  [0.46, 0.36, 0.17, 0.11, 0.07, false],
  [0.52, -0.12, 0.12, 0.16, 0.06, true],
  [-0.5, -0.2, 0.12, 0.14, 0.06, false],
];

/** Büschel aus vier schmalen Halmen, leicht nach außen geneigt. */
function Tuft({ x, z, size, mat, alt }: { x: number; z: number; size: number; mat: THREE.Material; alt: THREE.Material }) {
  return (
    <group position={[x, 0, z]} scale={size}>
      {[
        [0, 0.26, 0, 0],
        [0.035, 0.2, 0.35, alt],
        [-0.035, 0.22, -0.3, alt],
        [0.01, 0.16, 0.1, 0],
      ].map(([dx, h, lean, m], i) => (
        <mesh
          key={i}
          geometry={GEO.blade}
          material={m ? (m as THREE.Material) : mat}
          position={[dx as number, (h as number) / 2, (i - 1.5) * 0.012]}
          rotation={[0.1 * (i - 1.5), 0, lean as number]}
          scale={[1, h as number, 1]}
        />
      ))}
    </group>
  );
}

/** Pflanzen und Steine rund um den Tonnenfuß (Kind der Platz-Gruppe: bleibt stehen, wenn die Tonne wackelt). */
export function BinGroundDecor({ look, flip }: { look: BinLook; /** Spiegeln, damit nicht jede Tonne gleich aussieht. */ flip: boolean }) {
  const g = look.ground;
  const blade = g === "dry" ? MAT.dryGrass : MAT.grass;
  const bladeAlt = g === "dry" ? MAT.dryGrass : MAT.grassLight;
  // Halme klein und an den Seiten (Nutzer, 14.12.: wirkten wie gelbe Stacheln) – Müllkippe nur Steinchen
  const tufts = g === "dry" ? [] : g === "moss" ? TUFTS.slice(0, 3) : TUFTS.slice(0, 4);
  return (
    <group scale={[flip ? -1 : 1, 1, 1]}>
      {tufts.map(([x, z, size]) => (
        <Tuft key={`${x},${z}`} x={x} z={z} size={size * 0.6} mat={blade} alt={bladeAlt} />
      ))}
      {(g === "dry" || g === "sprout") &&
        STONES.map(([x, z, r]) => <mesh key={x} geometry={GEO.stone} material={MAT.stone} position={[x, r * 0.5, z]} scale={[r, r * 0.7, r]} />)}
      {g === "meadow" &&
        BLOOMS.map(([x, z, h, c]) => (
          <group key={x} position={[x, 0, z]}>
            <mesh geometry={GEO.blade} material={MAT.grass} position={[0, h / 2, 0]} scale={[0.5, h, 0.5]} />
            <mesh geometry={GEO.bloom} material={MAT[c]} position={[0, h, 0]} />
          </group>
        ))}
      {g === "moss" &&
        CUSHIONS.map(([x, z, w, d, h, light]) => (
          <mesh key={x} geometry={GEO.cushion} material={light ? MAT.mossBedLight : MAT.mossBed} position={[x, 0, z]} scale={[w, h, d]} />
        ))}
    </group>
  );
}

function Spots({ spots, mat, z, tilt }: { spots: Spot[]; mat: THREE.Material; z: (y: number) => number; tilt: number }) {
  return spots.map(([x, y, w, h, r]) => (
    <mesh key={`${x},${y}`} geometry={GEO.blob} material={mat} position={[x, y, z(y)]} rotation={[tilt, 0, r]} scale={[w, h, 1]} />
  ));
}

/** Schmuck auf der Front. `z(y)` = Abstand der Frontplatte an Höhe y (wie beim Aufkleber), `tilt` = Neigung. */
export function BinFrontDecor({ look, z, tilt }: { look: BinLook; z: (y: number) => number; tilt: number }) {
  switch (look.decor) {
    case "dust":
      return (
        <>
          <Spots spots={DUST} mat={MAT.mud} z={z} tilt={tilt} />
          <Spots spots={DUST_TOP} mat={MAT.dust} z={z} tilt={tilt} />
        </>
      );
    case "moss":
      return (
        <>
          <Spots spots={MOSS} mat={MAT.moss} z={z} tilt={tilt} />
          <Spots spots={MOSS_LIGHT} mat={MAT.mossLight} z={(y) => z(y) + 0.002} tilt={tilt} />
        </>
      );
    case "flowers":
      return FLOWERS.map(([x, y, r, pink]) => (
        <group key={x} position={[x, y, z(y)]} rotation={[tilt, 0, r]}>
          {[0, 1, 2, 3, 4].map((i) => {
            const a = (i / 5) * Math.PI * 2;
            return (
              <mesh
                key={i}
                geometry={GEO.petal}
                material={pink ? MAT.petalPink : MAT.petal}
                position={[Math.cos(a) * 0.043, Math.sin(a) * 0.043, 0]}
              />
            );
          })}
          <mesh geometry={GEO.center} material={MAT.center} position={[0, 0, 0.003]} />
        </group>
      ));
    default:
      return null;
  }
}

