// Datei: components/game/backyard.tsx — Kulisse „Hinterhof“ nach dem neuen Low-Poly-Entwurf
//
// Große Steinplatten, brauner Holzzaun, dahinter zwei Häuser, runde Bäume an den
// Seiten und ein Basketballkorb. Reine Deko hinter den Tonnen – nichts davon
// berührt den Wurf. Auf dem Startschirm (painted) steht statt Häusern die gemalte Kulisse aus dem
// Regal-Entwurf hinter dem Zaun (Nutzer, 13.12.: Hintergrund im Stil von Pfad/Online/Regal).

import { useThree } from "@react-three/fiber/native";
import * as THREE from "three";

import { CAMERA_FOV } from "@/game/layout";

import { lowpoly } from "./materials";

const FENCE_Z = -2.5;

export const BACKYARD_SKY = { top: "#1F86E8", horizon: "#6CC1FF" };

const TILE = ["#F7E3C6", "#F1DAB9"];
const JOINT = "#CBAE88";
const WOOD = ["#C98A4B", "#BC7D40"];
const WOOD_DARK = "#9C6331";
const LEAVES = ["#8FCB3C", "#6FB432", "#A9D94B"];

/** Oberer Teil von assets/regal/kulisse.jpg ohne die leere Himmelsmitte (tools/kulisse-hof.ps1), 1122 × 600. */
const PAINTED = require("../../assets/start/kulisse-hof.jpg");
/** Gemalte Kulisse je Pfad-Welt (Nutzer, 14.12.: „Level im Stil des Hauptmenüs“). Index = Welt (0 = Welt 1);
 *  fehlt eine Welt, gilt die Hof-Kulisse. Bilder: tools/entwurf/welten (erzeugt mit Figma), Himmel oben = top. */
export type Backdrop = { src: number; w: number; h: number; top: string };
const YARD: Backdrop = { src: PAINTED, w: 1122, h: 600, top: "#9DD4EE" };
export const WORLD_BACKDROPS: (Backdrop | undefined)[] = [
  { src: require("../../assets/start/welt1.jpg"), w: 1152, h: 585, top: "#9BB6D6" }, // Müllhalde
  { src: require("../../assets/start/welt2.jpg"), w: 1152, h: 585, top: "#6EB9FE" }, // Scheune
  { src: require("../../assets/start/welt3.jpg"), w: 1152, h: 585, top: "#4CA9FD" }, // Blumenwiese
  { src: require("../../assets/start/welt4.jpg"), w: 1152, h: 585, top: "#47A8FA" }, // Tannenwald
];
const paintedTextures = new Map<number, THREE.Texture>();
function paintedMap(src: number) {
  let tex = paintedTextures.get(src);
  if (!tex) {
    // R3F (native) lädt Asset-Module über expo-asset – Modul-ID als „URL“ (wie bin-label-textures.ts)
    tex = new THREE.TextureLoader().load(src as unknown as string);
    tex.colorSpace = THREE.SRGBColorSpace;
    paintedTextures.set(src, tex);
  }
  return tex;
}

/** Boden-Texturen im Stil des Pfads (tools/boden-texturen.ps1): Sand mit Wagenspuren, facettierte Wiese.
 *  Je Fläche eigene Textur (eigene Wiederholung), gespiegelt wiederholt – keine Nähte. */
const SAND = require("../../assets/start/sand.jpg");
const GRASS = require("../../assets/start/gras.jpg");
const groundCache = new Map<string, THREE.Texture>();
function groundMap(source: number, rx: number, ry: number) {
  const key = `${source}|${rx}|${ry}`;
  let tex = groundCache.get(key);
  if (!tex) {
    tex = new THREE.TextureLoader().load(source as unknown as string);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.MirroredRepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.anisotropy = 4;
    groundCache.set(key, tex);
  }
  return tex;
}

/** Wiese, Sandplatz und Weg mit gemalten Texturen (außerhalb von Baked: eigene Materialien). */
export function PaintedFloor({ dirt, forest = false }: { dirt: number; /** Welt 4: Waldgras wie die Kulisse, ohne Sandplatz. */ forest?: boolean }) {
  const tint = mix("#FFFFFF", "#A8A496", dirt);
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 4]} receiveShadow>
        <planeGeometry args={[40, 30]} />
        {/* Wald (Nutzer, 14.12.: Boden wie der Hintergrund): Gras auf das satte Grün der Kulisse getönt */}
        <meshLambertMaterial map={groundMap(GRASS, 5, 24)} color={forest ? "#8AD6CC" : tint} />
      </mesh>
      {!forest && <SandArea tint={tint} />}
    </>
  );
}

function SandArea({ tint }: { tint: string }) {
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, Math.PI / 9]} position={[0, -0.01, 0.35]} scale={[1.3, 1, 0.62]} receiveShadow>
        <circleGeometry args={[2.6, 9]} />
        <meshLambertMaterial map={groundMap(SAND, 3, 3)} color={tint} polygonOffset polygonOffsetFactor={-1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0.06]} position={[0.05, -0.012, 5]} receiveShadow>
        <planeGeometry args={[1.35, 8]} />
        <meshLambertMaterial map={groundMap(SAND, 1, 5)} color={tint} polygonOffset polygonOffsetFactor={-1} />
      </mesh>
    </>
  );
}

/** Gemalte Kulisse hinter dem Zaun; je schmutziger der Hof, desto grauer. Bei z = −7 zeigt der Schirm etwa
 *  y = 1,6 (Zaunkante) bis 6,4 (oberer Rand): die Baumreihe des Bildes steht knapp über dem Zaun, darüber
 *  geht der Himmel in seiner Farbe weiter (oberste Bildzeile ≈ #9DD4EE). */
export function PaintedBackdrop({ dirt, backdrop = YARD }: { dirt: number; backdrop?: Backdrop }) {
  const W = 8.4;
  const H = W * (backdrop.h / backdrop.w);
  const BOTTOM = 0.6;
  return (
    <>
      <mesh position={[0, BOTTOM + H / 2, -7]}>
        <planeGeometry args={[W, H]} />
        <meshBasicMaterial map={paintedMap(backdrop.src)} color={mix("#FFFFFF", "#A4A8AC", dirt)} fog={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, BOTTOM + H + 3, -7.05]}>
        <planeGeometry args={[W, 6.4]} />
        <meshBasicMaterial color={mix(backdrop.top, "#658CA1", dirt)} fog={false} toneMapped={false} />
      </mesh>
    </>
  );
}

/** Welt-Kulisse ganz (Nutzer, 14.12.: „das Bild 1:1“): direkt hinter den Tonnen, unten auf dem Boden, so breit wie
 *  der Bildschirm in dieser Tiefe – ohne Hecke und Zaun davor. Darüber geht der Himmel in seiner Farbe weiter. */
export function WorldBackdrop({ world, camZ }: { world: number; camZ: number }) {
  const backdrop = WORLD_BACKDROPS[world];
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  if (!backdrop) return null;
  const Z = -7.5;
  const W = 2 * (camZ - Z) * Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV / 2)) * aspect * 1.12;
  const H = W * (backdrop.h / backdrop.w);
  return (
    <>
      <mesh position={[0, H / 2 + 0.15, Z]}>
        <planeGeometry args={[W, H]} />
        <meshBasicMaterial map={paintedMap(backdrop.src)} fog={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, H + 6 + 0.14, Z - 0.05]}>
        <planeGeometry args={[W * 1.6, 12]} />
        <meshBasicMaterial color={backdrop.top} fog={false} toneMapped={false} />
      </mesh>
    </>
  );
}

const PLANKS = Array.from({ length: 45 }, (_, i) => -8.8 + i * 0.4);

/** Farbe a → b (t = 0 … 1) als Hex-Text (für lowpoly). */
function mix(a: string, b: string, t: number) {
  return t <= 0 ? a : "#" + new THREE.Color(a).lerp(new THREE.Color(b), Math.min(t, 1)).getHexString();
}

/** Farben des Hofs je Verschmutzung (0 = sauber wie im Entwurf, 1 = grau und vermüllt). */
function palette(dirt: number) {
  return {
    tile: [mix(TILE[0], "#A08A6C", dirt), mix(TILE[1], "#968064", dirt)],
    joint: mix(JOINT, "#6E604E", dirt),
    wood: [mix(WOOD[0], "#8C8378", dirt), mix(WOOD[1], "#827970", dirt)],
    woodDark: mix(WOOD_DARK, "#5E574F", dirt),
    leaves: LEAVES.map((c, i) => mix(c, ["#9A9564", "#858156", "#A39E6E"][i], dirt)),
    trunk: mix("#8C5E3C", "#6B5A4A", dirt),
    walls: [mix("#FFF1D6", "#BDB7AC", dirt), mix("#FFD98E", "#B8AE98", dirt)],
    roof: mix("#6E7C93", "#585D66", dirt),
    glass: mix("#6FA8DC", "#7C8890", dirt),
    cloud: mix("#FFFFFF", "#9DA3A8", dirt),
  };
}
type Palette = ReturnType<typeof palette>;

/** Himmel des Hofs je Verschmutzung (Stage). */
export function backyardSky(dirt: number) {
  return { top: mix(BACKYARD_SKY.top, "#7E8A94", dirt), horizon: mix(BACKYARD_SKY.horizon, "#B4BCC2", dirt) };
}

function Floor({ c }: { c: Palette }) {
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 7]} material={lowpoly(c.joint)} receiveShadow>
        <planeGeometry args={[30, 19]} />
      </mesh>
      {/* Platten im Verband; die Lücken dazwischen sind die Fugen */}
      {Array.from({ length: 12 }, (_, row) =>
        Array.from({ length: 11 }, (_, col) => (
          <mesh
            key={`${row}-${col}`}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[(col - 5) * 1.5 + (row % 2) * 0.75 - 0.375, 0, -1.75 + row * 1.5]}
            material={lowpoly(c.tile[(row + col) % 2])}
            receiveShadow
          >
            <planeGeometry args={[1.46, 1.46]} />
          </mesh>
        )),
      )}
    </>
  );
}

/* ── Startschirm im Stil der gemalten Kulissen (Nutzer, 13.12.) ─────────────────────────
 * Wiese mit Sandplatz und Trittsteinen, niedriger Lattenzaun, Hecke davor, Blumenbüsche und Steine –
 * wie in assets/regal/kulisse.jpg. Farben werden mit dem Schmutz grauer (palette). */

const STEPS: [number, number, number][] = [
  [-0.2, 2.1, 0.25], [0.25, 2.8, 0.22], [-0.15, 3.5, 0.26], [0.3, 4.3, 0.24], [-0.2, 5.2, 0.27], [0.25, 6.2, 0.26],
];
const ROCKS: [number, number, number][] = [
  [-2.35, 1.3, 0.3], [2.45, 0.9, 0.26], [-1.9, 4.0, 0.24], [2.1, 3.4, 0.34], [2.7, -1.5, 0.24],
];
const BUSHES: [number, number, number][] = [
  [-2.55, -1.3, 0.5], [2.6, -1.15, 0.46], [-2.5, 2.6, 0.42], [2.55, 2.1, 0.44],
];
const TUFTS: [number, number][] = [
  [-1.9, 1.9], [1.8, 2.4], [-1.3, 4.9], [1.5, 5.6], [-2.2, 0.1], [2.1, -0.4], [-1.2, -1.7], [1.2, 1.7],
];

/** Fliegenpilze wie in der Waldkulisse: [x, z, Größe] */
const MUSHROOMS: [number, number, number][] = [
  [-1.75, 1.6, 1], [-1.95, 1.9, 0.7], [1.9, 2.9, 0.9], [-2.3, 4.6, 1.1], [2.35, 0.4, 0.8], [1.5, 5.4, 1],
];
/** Waldgras: kräftige Grüntöne wie die Bäume der Kulisse. */
const FOREST_LEAVES = ["#3E9A3A", "#57B045", "#2F7F33"];

function PaintedGround({ c, dirt, forest }: { c: Palette; dirt: number; forest: boolean }) {
  const stone = forest ? "#8E949A" : mix("#C3C7C2", "#A3A39D", dirt);
  const leaves = forest ? FOREST_LEAVES : c.leaves;
  return (
    <>
      {/* Wald: Fliegenpilze statt Trittsteinen (wie in der Kulisse) */}
      {forest &&
        MUSHROOMS.map(([x, z, s]) => (
          <group key={x} position={[x, 0, z]} scale={s}>
            <mesh position={[0, 0.09, 0]} material={lowpoly("#F3EAD8")}>
              <cylinderGeometry args={[0.045, 0.06, 0.18, 6]} />
            </mesh>
            <mesh position={[0, 0.18, 0]} material={lowpoly("#E0332B")} castShadow>
              <sphereGeometry args={[0.14, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2]} />
            </mesh>
            {[[0.05, 0.27, 0.06], [-0.07, 0.24, 0.03], [0.02, 0.23, -0.09]].map(([dx, dy, dz], k) => (
              <mesh key={k} position={[dx, dy, dz]} material={lowpoly("#FFFFFF")}>
                <icosahedronGeometry args={[0.022, 0]} />
              </mesh>
            ))}
          </group>
        ))}
      {/* Wiese, Sandplatz und Weg: PaintedFloor (gemalte Texturen, außerhalb von Baked) */}
      {!forest && STEPS.map(([x, z, r]) => (
        <mesh key={z} position={[x, 0.02, z]} rotation={[0, z, 0]} scale={[1, 1, 0.75]} material={lowpoly(stone)} receiveShadow>
          <cylinderGeometry args={[r, r * 1.08, 0.07, 6]} />
        </mesh>
      ))}
      {ROCKS.map(([x, z, r]) => (
        <mesh key={x} position={[x, r * 0.35, z]} rotation={[0.3, x, 0.2]} scale={[1.2, 0.7, 1]} material={lowpoly(stone)} castShadow>
          <dodecahedronGeometry args={[r, 0]} />
        </mesh>
      ))}
      {TUFTS.map(([x, z]) =>
        [-0.07, 0, 0.07].map((dx, k) => (
          <mesh key={`${x}-${k}`} position={[x + dx, 0.11, z]} rotation={[0, 0, dx * 4]} material={lowpoly(leaves[k])}>
            <coneGeometry args={[0.045, 0.24, 3]} />
          </mesh>
        )),
      )}
      {BUSHES.map(([x, z, r]) => (
        <group key={x} position={[x, r * 0.7, z]}>
          <mesh material={lowpoly(leaves[1])} castShadow>
            <icosahedronGeometry args={[r, 1]} />
          </mesh>
          {/* rosa Blüten auf der Vorderseite (nicht im Wald) */}
          {!forest && [[-0.45, 0.35, 0.75], [0.3, 0.55, 0.7], [0.55, 0.05, 0.8], [-0.15, -0.1, 0.95], [0.05, 0.8, 0.5]].map(([fx, fy, fz], k) => (
            <mesh key={k} position={[fx * r, fy * r, fz * r]} material={lowpoly(mix(k % 2 ? "#F49AB8" : "#FFC2D4", "#A89CA0", dirt))}>
              <icosahedronGeometry args={[0.075, 0]} />
            </mesh>
          ))}
        </group>
      ))}
    </>
  );
}

/** Niedriger Lattenzaun (zwei Querlatten) wie in den gemalten Bildern, dahinter eine Hecke. */
function RailFence({ c, dirt }: { c: Palette; dirt: number }) {
  const posts = Array.from({ length: 9 }, (_, i) => -6.4 + i * 1.6);
  return (
    <>
      {/* Hecke: verdeckt den unteren Rand der gemalten Kulisse */}
      {Array.from({ length: 17 }, (_, i) => -6.4 + i * 0.8).map((x, i) => (
        <mesh key={x} position={[x, 0.55 + (i % 3) * 0.12, FENCE_Z - 1.6]} material={lowpoly(c.leaves[i % 3])}>
          <icosahedronGeometry args={[0.72, 1]} />
        </mesh>
      ))}
      {posts.map((x, i) => {
        const loose = dirt > 0.3 && i % 3 === 1;
        return (
          <mesh key={x} position={[x, 0.6, FENCE_Z]} rotation={[0, 0, loose ? 0.14 : 0]} material={lowpoly(c.wood[i % 2])} castShadow>
            <boxGeometry args={[0.2, 1.2, 0.2]} />
          </mesh>
        );
      })}
      {[0.48, 0.92].map((y, k) => (
        <mesh key={y} position={[0, y, FENCE_Z + 0.12]} rotation={[0, 0, dirt > 0.5 && k === 0 ? 0.03 : 0]} material={lowpoly(c.wood[k])} castShadow>
          <boxGeometry args={[13, 0.14, 0.08]} />
        </mesh>
      ))}
    </>
  );
}

function Fence({ c, dirt }: { c: Palette; dirt: number }) {
  return (
    <>
      {PLANKS.map((x, i) => {
        // Vermüllt: einzelne Latten schief und abgesackt
        const loose = dirt > 0.3 && (i * 37) % 45 < dirt * 9;
        return (
        <group key={x} position={[x, loose ? -0.12 : 0, FENCE_Z]} rotation={[0, 0, loose ? (i % 2 ? 0.2 : -0.16) : 0]} scale={[1, 1.2, 1]}>
          <mesh position={[0, 0.9, 0]} material={lowpoly(c.wood[i % 2])} castShadow>
            <boxGeometry args={[0.395, 1.8, 0.1]} />
          </mesh>
          {/* spitzes Ende */}
          <mesh position={[0, 1.89, 0]} rotation={[0, Math.PI / 4, 0]} scale={[1, 1, 0.27]} material={lowpoly(c.wood[i % 2])}>
            <coneGeometry args={[0.26, 0.18, 4]} />
          </mesh>
        </group>
        );
      })}
      {[0.45, 1.4].map((y) => (
        <mesh key={y} position={[0, y, FENCE_Z + 0.08]} material={lowpoly(c.woodDark)}>
          <boxGeometry args={[18, 0.12, 0.05]} />
        </mesh>
      ))}
    </>
  );
}

function House({ x, wall, c }: { x: number; wall: string; c: Palette }) {
  return (
    <group position={[x, 1.1, -7]} scale={0.62}>
      <mesh position={[0, 1.6, 0]} material={lowpoly(wall)}>
        <boxGeometry args={[2.8, 3.2, 1.6]} />
      </mesh>
      {/* Walmdach */}
      <mesh position={[0, 3.85, 0]} rotation={[0, Math.PI / 4, 0]} scale={[1, 1, 0.65]} material={lowpoly(c.roof)}>
        <coneGeometry args={[2.3, 1.3, 4]} />
      </mesh>
      {[-0.65, 0.65].map((wx) => (
        <group key={wx} position={[wx, 2.45, 0.82]}>
          <mesh material={lowpoly("#FFFFFF")}>
            <boxGeometry args={[0.7, 0.8, 0.05]} />
          </mesh>
          <mesh position={[0, 0, 0.03]} material={lowpoly(c.glass)}>
            <boxGeometry args={[0.56, 0.66, 0.02]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Runde Facetten-Krone auf kurzem Stamm. */
function Tree({ x, z, s, c }: { x: number; z: number; s: number; c: Palette }) {
  return (
    <group position={[x, 0, z]} scale={s}>
      <mesh position={[0, 0.9, 0]} material={lowpoly(c.trunk)}>
        <cylinderGeometry args={[0.12, 0.18, 1.8, 6]} />
      </mesh>
      {[
        [0, 2.4, 0, 1.0, 0],
        [0.65, 1.95, 0.2, 0.65, 1],
        [-0.6, 2.05, 0.1, 0.7, 2],
        [0.15, 3.15, -0.1, 0.62, 2],
      ].map(([px, py, pz, r, k], i) => (
        <mesh key={i} position={[px, py, pz]} material={lowpoly(c.leaves[k])} castShadow>
          <icosahedronGeometry args={[r, 1]} />
        </mesh>
      ))}
    </group>
  );
}

function Hoop() {
  return (
    <group position={[0, 0, FENCE_Z - 0.35]}>
      <mesh position={[0, 1.5, -0.1]} material={lowpoly("#4A5160")}>
        <cylinderGeometry args={[0.07, 0.07, 3, 8]} />
      </mesh>
      {/* Brett: roter Rand, weiße Fläche, rotes Zielfeld – je 1 cm voreinander */}
      <mesh position={[0, 3.15, 0]} material={lowpoly("#E4572E")}>
        <boxGeometry args={[1.34, 0.94, 0.06]} />
      </mesh>
      <mesh position={[0, 3.15, 0.04]} material={lowpoly("#FFFFFF")}>
        <boxGeometry args={[1.22, 0.82, 0.02]} />
      </mesh>
      <mesh position={[0, 2.98, 0.06]} material={lowpoly("#E4572E")}>
        <boxGeometry args={[0.46, 0.36, 0.01]} />
      </mesh>
      <mesh position={[0, 2.98, 0.07]} material={lowpoly("#FFFFFF")}>
        <boxGeometry args={[0.36, 0.26, 0.01]} />
      </mesh>
      {/* Ring und Netz */}
      <mesh position={[0, 2.8, 0.34]} rotation={[Math.PI / 2, 0, 0]} material={lowpoly("#F26A21")}>
        <torusGeometry args={[0.24, 0.028, 6, 16]} />
      </mesh>
      <mesh position={[0, 2.62, 0.34]}>
        <cylinderGeometry args={[0.23, 0.14, 0.34, 10, 3, true]} />
        <meshBasicMaterial color="#FFFFFF" wireframe />
      </mesh>
    </group>
  );
}

/** Dicke Facetten-Wolke. */
function Cloud({ x, y, s, color }: { x: number; y: number; s: number; color: string }) {
  return (
    <group position={[x, y, -10]} scale={s}>
      {[
        [0, 0, 0.6],
        [0.65, -0.12, 0.45],
        [-0.65, -0.14, 0.42],
      ].map(([px, py, r]) => (
        <mesh key={px} position={[px, py, 0]} material={lowpoly(color)}>
          <icosahedronGeometry args={[r, 0]} />
        </mesh>
      ))}
    </group>
  );
}

export function BackyardScene({ dirt = 0, painted = false, open = false, forest = false }: { dirt?: number; painted?: boolean; open?: boolean; forest?: boolean }) {
  const c = palette(dirt);
  const litter = Math.round(dirt * LITTER.length);
  return (
    <>
      {painted ? <PaintedGround c={c} dirt={dirt} forest={forest} /> : <Floor c={c} />}
      {/* Baumreihe in der Ferne zwischen den Häusern */}
      {!painted && [-1.5, -0.9, -0.3, 0.35, 0.95, 1.55].map((x, i) => (
        <mesh key={x} position={[x, 1.75 + (i % 2) * 0.18, -6.5]} material={lowpoly(c.leaves[i % 3])}>
          <icosahedronGeometry args={[0.55, 1]} />
        </mesh>
      ))}
      {!painted && <Cloud x={-2.1} y={4.9} s={1} color={c.cloud} />}
      {!painted && <Cloud x={1.9} y={5.5} s={0.75} color={c.cloud} />}
      {/* open: Welt-Kulisse steht frei hinter den Tonnen (kein Zaun, keine Hecke) */}
      {open ? null : painted ? <RailFence c={c} dirt={dirt} /> : <Fence c={c} dirt={dirt} />}
      {/* Basketballkorb nur im Hinterhof, nicht in den Pfad-Welten (Nutzer, 14.12.) */}
      {!open && <Hoop />}
      {!painted && <House x={-2.5} wall={c.walls[0]} c={c} />}
      {!painted && <House x={2.55} wall={c.walls[1]} c={c} />}
      {/* gemalte Kulisse hat eigene Bäume an den Seiten */}
      {!painted && <Tree x={-3} z={-3.4} s={1.05} c={c} />}
      {!painted && <Tree x={3.1} z={-3.6} s={0.95} c={c} />}
      {!painted && [-3.1, -2.6, 2.7, 3.2].map((x, i) => (
        <mesh key={x} position={[x, 0.24, FENCE_Z + 0.45]} material={lowpoly(c.leaves[i % 3])} castShadow>
          <icosahedronGeometry args={[0.34, 1]} />
        </mesh>
      ))}
      {LITTER.slice(0, litter).map((l, i) => (
        <Junk key={i} {...l} />
      ))}
    </>
  );
}

/* ── Müll im Hof (Startschirm: je weniger Welten geschafft, desto mehr) ─────────── */

type JunkKind = "bag" | "box" | "tire" | "can" | "bottle" | "paper";
type JunkSpec = { kind: JunkKind; x: number; z: number; r: number; color?: string };

/** Liegt neben, hinter und vor den Tonnen (die stehen bei x = −1,28 / 0 / 1,28, z = 0) – nie darin.
 *  Reihenfolge: zuerst Verschwindendes verteilt, damit jede Stufe gleichmäßig wirkt. */
const LITTER: JunkSpec[] = [
  { kind: "bag", x: -2.35, z: -1.75, r: 0.3 },
  { kind: "tire", x: 2.3, z: 1.0, r: 0.4 },
  { kind: "can", x: -0.55, z: 1.5, r: 0.9, color: "#D8382F" },
  { kind: "box", x: 2.25, z: -1.6, r: -0.35 },
  { kind: "paper", x: -1.9, z: 1.9, r: 0 },
  { kind: "bottle", x: 0.65, z: -1.35, r: 2.2 },
  { kind: "bag", x: 2.5, z: -0.35, r: 1.2 },
  { kind: "can", x: -2.15, z: 0.55, r: 2.6, color: "#3FA34D" },
  { kind: "paper", x: 1.55, z: 2.1, r: 0 },
  { kind: "box", x: -2.45, z: -0.5, r: 0.5 },
  { kind: "bottle", x: -1.25, z: 2.35, r: 0.4 },
  { kind: "tire", x: -0.6, z: -1.95, r: 0.1 },
  { kind: "paper", x: 0.3, z: 1.2, r: 0 },
  { kind: "can", x: 1.7, z: -1.05, r: 0.3, color: "#2F7FD8" },
  { kind: "bag", x: 1.1, z: -2.05, r: 2.5 },
  { kind: "paper", x: -1.65, z: -1.2, r: 0 },
  { kind: "bottle", x: 2.05, z: 1.75, r: 1.1 },
  { kind: "can", x: -2.6, z: 1.45, r: 1.7, color: "#E9B23A" },
  { kind: "paper", x: 2.6, z: 0.45, r: 0 },
  { kind: "box", x: -0.15, z: -2.1, r: 0.15 },
];

/** Ein Stück Müll – grob und klar erkennbar wie die übrigen Low-Poly-Teile. */
function Junk({ kind, x, z, r, color }: JunkSpec) {
  // Stil der gemalten Kulissen (Nutzer, 13.12.): weichere, wärmere Farben, rundere Formen
  if (kind === "bag")
    return (
      <group position={[x, 0, z]} rotation={[0, r, 0]}>
        <mesh position={[0, 0.26, 0]} scale={[1, 0.82, 0.92]} material={lowpoly("#454C5E")} castShadow>
          <icosahedronGeometry args={[0.33, 1]} />
        </mesh>
        <mesh position={[0.14, 0.2, 0.1]} scale={[0.9, 0.7, 0.8]} material={lowpoly("#3B4252")} castShadow>
          <icosahedronGeometry args={[0.24, 1]} />
        </mesh>
        {/* zugebundene Zipfel */}
        <mesh position={[0, 0.55, 0]} material={lowpoly("#3B4252")}>
          <coneGeometry args={[0.08, 0.14, 5]} />
        </mesh>
        {[-1, 1].map((k) => (
          <mesh key={k} position={[k * 0.07, 0.63, 0]} rotation={[0, 0, -k * 0.8]} material={lowpoly("#454C5E")}>
            <coneGeometry args={[0.04, 0.13, 4]} />
          </mesh>
        ))}
      </group>
    );
  if (kind === "box")
    return (
      <group position={[x, 0, z]} rotation={[0, r, 0]}>
        <mesh position={[0, 0.17, 0]} material={lowpoly("#D9A863")} castShadow>
          <boxGeometry args={[0.52, 0.34, 0.42]} />
        </mesh>
        {/* Klebeband und aufgeklappte Laschen */}
        <mesh position={[0, 0.343, 0]} material={lowpoly("#EBD39E")}>
          <boxGeometry args={[0.1, 0.006, 0.43]} />
        </mesh>
        <mesh position={[0, 0.39, 0.27]} rotation={[0.9, 0, 0]} material={lowpoly("#C48E4E")}>
          <boxGeometry args={[0.5, 0.2, 0.02]} />
        </mesh>
        <mesh position={[0, 0.39, -0.27]} rotation={[-0.9, 0, 0]} material={lowpoly("#C48E4E")}>
          <boxGeometry args={[0.5, 0.2, 0.02]} />
        </mesh>
      </group>
    );
  if (kind === "tire")
    return (
      <group position={[x, 0.1, z]} rotation={[-Math.PI / 2 + 0.12, 0, r]}>
        <mesh material={lowpoly("#3A3D45")} castShadow>
          <torusGeometry args={[0.24, 0.1, 8, 14]} />
        </mesh>
        {/* Felge in der Mitte */}
        <mesh rotation={[Math.PI / 2, 0, 0]} material={lowpoly("#A7ADB5")}>
          <cylinderGeometry args={[0.15, 0.15, 0.06, 10]} />
        </mesh>
      </group>
    );
  if (kind === "can")
    return (
      <group position={[x, 0.07, z]} rotation={[0, r, Math.PI / 2]}>
        <mesh material={lowpoly(color ?? "#E2524A")} castShadow>
          <cylinderGeometry args={[0.07, 0.07, 0.2, 10]} />
        </mesh>
        {/* heller Streifen und Deckel */}
        <mesh material={lowpoly("#F4EFE4")}>
          <cylinderGeometry args={[0.073, 0.073, 0.05, 10]} />
        </mesh>
        <mesh position={[0, 0.105, 0]} material={lowpoly("#CDD2D8")}>
          <cylinderGeometry args={[0.065, 0.07, 0.012, 10]} />
        </mesh>
      </group>
    );
  if (kind === "bottle")
    return (
      <group position={[x, 0.08, z]} rotation={[0, r, Math.PI / 2]}>
        <mesh material={lowpoly("#BFE3F2")} castShadow>
          <cylinderGeometry args={[0.08, 0.08, 0.3, 10]} />
        </mesh>
        {/* Etikett 4 mm über der Flasche, Hals und Deckel */}
        <mesh material={lowpoly("#4C8EE0")}>
          <cylinderGeometry args={[0.084, 0.084, 0.1, 10]} />
        </mesh>
        <mesh position={[0, 0.2, 0]} material={lowpoly("#BFE3F2")}>
          <cylinderGeometry args={[0.035, 0.07, 0.1, 10]} />
        </mesh>
        <mesh position={[0, 0.27, 0]} material={lowpoly("#4C8EE0")}>
          <cylinderGeometry args={[0.038, 0.038, 0.04, 10]} />
        </mesh>
      </group>
    );
  return (
    <mesh position={[x, 0.1, z]} rotation={[0.4, x * 3, 0.2]} material={lowpoly("#F6F3EA")} castShadow>
      <icosahedronGeometry args={[0.13, 1]} />
    </mesh>
  );
}
