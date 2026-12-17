// Datei: components/game/world-scene.tsx — Level-Hintergrund als ganzes gemaltes Bild (Nutzer, 14.12.: „alles 1:1
// übernehmen, auch den Boden“). Das Bild ist der Hintergrund der Szene; es wird so verschoben und skaliert, dass die
// 3D-Tonnen genau auf den Stellplätzen der (aus dem Bild entfernten) gemalten Tonnen stehen – Tonnen bleiben in Lage
// und Größe wie immer. Bilder: tools/welt1-kulisse.ps1. Unter jeder Tonne ein weicher Schatten.

import { useThree } from "@react-three/fiber/native";
import { Asset } from "expo-asset";
import { Image } from "expo-image";
import { useEffect } from "react";
import * as THREE from "three";

import { type GameLayout } from "@/game/layout";

/** Gemaltes Level-Bild: Größe, Breite einer gemalten Tonne, deren Unterkante (y) und die Mitte der Reihe (x). */
type FullScene = { src: number; w: number; h: number; binW: number; binBottom: number; centerX: number; cover?: number };

/** Index = Pfad-Welt (0 = Welt 1). */
export const WORLD_SCENES: (FullScene | undefined)[] = [
  // Die sechs Welten 1:1 aus den Vorlagen des Nutzers (15.12., tools/welten-sechs.ps1). Bilder in voller Größe,
  // 2× vergrößert – gemalte Tonnen 314 px breit, Reihe bei x 849 (seitlich je 80 px gespiegelt verbreitert)
  { src: require("../../assets/welten/welt1.jpg"), w: 1672, h: 3968, binW: 314, binBottom: 2360, centerX: 849 },
  { src: require("../../assets/welten/welt2.jpg"), w: 1672, h: 3968, binW: 314, binBottom: 2318, centerX: 849 },
  { src: require("../../assets/welten/welt3.jpg"), w: 1672, h: 3968, binW: 314, binBottom: 2330, centerX: 849 },
  { src: require("../../assets/welten/welt4.jpg"), w: 1672, h: 3968, binW: 314, binBottom: 2196, centerX: 849 },
  { src: require("../../assets/welten/welt5.jpg"), w: 1672, h: 3968, binW: 314, binBottom: 2192, centerX: 849 },
  { src: require("../../assets/welten/welt6.jpg"), w: 1672, h: 3968, binW: 314, binBottom: 2168, centerX: 849 },
  // Welt 7 (Boss-Welt) behält ihre eigene Kulisse
  undefined,
  // Trickwürfe-Hinterhof (Nutzer 15.12.), gleiche Tonnenreihe wie Welt 6 – Index TRICK_SCENE
  // cover: dasselbe Bild mit unseren Tonnen (tools/trick-tonnen.ps1) – Abdeckung beim Laden, Tonnen sind sofort da
  {
    src: require("../../assets/welten/trick-hinterhof.jpg"),
    cover: require("../../assets/welten/trick-hinterhof-tonnen.jpg"),
    w: 1672,
    h: 3968,
    binW: 314,
    binBottom: 2168,
    centerX: 849,
  },
];

/** Index des gemalten Trickwürfe-Hinterhofs in WORLD_SCENES (keine Pfad-Welt). */
export const TRICK_SCENE = 7;

/** Kulisse der Online-Runden (Zeit-Sprint, Survival, Ghost, Duell): Welt 1 (Nutzer 15.12.). */
export const ONLINE_SCENE = 0;

/** Einstellungen der Hinterhof-Trickrunde für computeLayout (trick-round.tsx; das Menü rechnet damit die Abdeckung). */
export const TRICK_LAYOUT = { sideMargin: 0.9, itemNdcY: -0.66, itemWidth: 0.2 };

const cache = new Map<number, { tex: THREE.Texture; ready: Promise<void> }>();
function load(src: number) {
  let entry = cache.get(src);
  if (!entry) {
    let done = () => {};
    const ready = new Promise<void>((resolve) => (done = resolve));
    // R3F (native) lädt Asset-Module über expo-asset – Modul-ID als „URL“ (wie bin-label-textures.ts)
    const tex = new THREE.TextureLoader().load(src as unknown as string, () => done(), undefined, () => done());
    tex.colorSpace = THREE.SRGBColorSpace;
    // Bild wird kaum verkleinert gezeigt: ohne Mipmaps ein Drittel weniger Grafikspeicher und schnelleres Hochladen
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    entry = { tex, ready };
    cache.set(src, entry);
  }
  return entry;
}
const texture = (src: number) => load(src).tex;

/** Bild schon laden (z. B. im Trick-Menü), damit die Runde ohne Warten mit fertigem Hintergrund startet. */
export function preloadWorldScene(world: number): Promise<void> {
  const full = WORLD_SCENES[world];
  if (!full) return Promise.resolve();
  // auch für die Abdeckung (expo-image), sonst ist sie beim ersten Öffnen kurz leer
  const coverSrc = full.cover ?? full.src;
  if (!covered.has(coverSrc)) {
    covered.add(coverSrc);
    const uri = Asset.fromModule(coverSrc).uri;
    if (uri) void Image.prefetch(uri).catch(() => undefined);
  }
  return load(full.src).ready;
}
const covered = new Set<number>();

/** Lage des gemalten Bilds auf dem Bildschirm (Punkte) – genau wie WorldScene es als Hintergrund zeigt. */
export function worldSceneBox(world: number, layout: GameLayout, width: number) {
  const full = WORLD_SCENES[world];
  const rect = layout.binRects[0];
  if (!full || !rect) return null;
  // Bildpunkt → Bildschirm: Maßstab aus der Tonnenbreite, Unterkante und Mitte der Reihe deckungsgleich
  // Mit nur 2 Tonnen rückt die Kamera näher (Tonnen größer) – das Bild dann etwas kleiner, sonst ist von der Szene
  // (Fabrik in Welt 1) zu wenig zu sehen; unsere Tonnen wirken dadurch nur wenig größer als die gemalten
  const s = (rect.w / full.binW) * (layout.bins.length < 3 ? 0.8 : 1);
  return { src: full.cover ?? full.src, s, left: width / 2 - full.centerX * s, top: rect.y + rect.h - full.binBottom * s, width: full.w * s, height: full.h * s };
}

/** Das gemalte Bild als normales Bild vor der 3D-Fläche, solange sie lädt: sieht genau aus wie die fertige Szene (mit
 *  `cover` samt Tonnen) – so ist nichts Leeres oder Verschwommenes zu sehen und der Hintergrund nicht vor den Tonnen da. */
export function WorldSceneCover({ world, layout, width, style }: { world: number; layout: GameLayout; width: number; style?: object }) {
  const box = worldSceneBox(world, layout, width);
  if (!box) return null;
  return (
    <Image
      source={box.src}
      contentFit="fill"
      style={[{ position: "absolute", left: box.left, top: box.top, width: box.width, height: box.height }, style]}
      accessibilityIgnoresInvertColors
    />
  );
}

export function WorldScene({ world, layout }: { world: number; layout: GameLayout }) {
  const full = WORLD_SCENES[world];
  const scene = useThree((s) => s.scene);
  const size = useThree((s) => s.size);

  useEffect(() => {
    if (!full) return;
    const tex = texture(full.src);
    const box = worldSceneBox(world, layout, size.width);
    if (!box) return;
    const { s, left: tx, top: ty } = box;
    tex.repeat.set(size.width / s / full.w, size.height / s / full.h);
    tex.offset.set(-tx / s / full.w, 1 - (size.height - ty) / s / full.h);
    // eslint-disable-next-line react-hooks/immutability -- Hintergrund der R3F-Szene setzen (gehört zur Szene)
    scene.background = tex;
    return () => {
      scene.background = null;
    };
  }, [full, world, scene, size.width, size.height, layout]);

  if (!full) return null;
  return (
    <>
      {layout.bins.map((b, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[b.x - 0.08, 0.004, b.z + 0.08]} scale={[1.15, 0.75, 1]} renderOrder={-1}>
          <circleGeometry args={[0.56, 20]} />
          <meshBasicMaterial color="#2A1C10" transparent opacity={0.3} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}
