// Datei: components/game/items.tsx
// Vorschau-Item (schwebt, holt beim Zielen Schwung), gepunktete Flugbahn
// und die geworfenen Items (Flug mit Leuchtspur → Einsinken oder Abprallen).
//
// Würfe laufen in einem festen Pool (ThrowLayer): alle Plätze sind von Anfang
// an aufgebaut, ein Wurf belegt nur einen freien Platz und hängt eine Kopie
// des Modells ein. Kein React-Render, kein neues Mesh/Material pro Wurf.

import { useFrame } from "@react-three/fiber/native";
import * as Haptics from "expo-haptics";
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import { bendAccel, bendOf, hookAccel, hookOf, powerOf, bowAccel, bowStartVx, CURVE_AFTER_DAMP, CURVE_ARC_REACH, CURVE_ARRIVE_SPEED, CURVE_REACH, CURVE_STEER_REACH } from "@/game/curve-throw";
import { JUICE_CRISP, JUICE_CURVE_ARC, JUICE_CURVE_BELL, JUICE_CURVE_HOOK, JUICE_CURVE_SNAP, JUICE_PARALLEL_THROW, JUICE_SPIN_STEERS } from "@/game/juice";
import { type Item } from "@/constants/items";
import {
  arcFor,
  type Ball,
  type BallEvent,
  ballSettled,
  BIN_SHAPE,
  type BinCollider,
  type BinSlide,
  type LidFlap,
  FLIGHT_TIME,
  freshBall,
  lobVelocity,
  PHYSICS_STEP,
  type PropCollider,
  stepBall,
  throwArc,
  TRACE_POINTS,
  traceShot,
  waveSlide,
} from "@/game/physics";
import { itemMaterial } from "@/game/item-mass";
import { type TrailId } from "@/game/rewards";
import { perfMark } from "@/utils/perf-marks";
import { sfx, sfxMaterial } from "@/utils/sfx";

import {
  easeOutBack,
  flightPoint,
  type FxRef,
  hitStop,
  setLook,
  shake,
  trackFlying,
} from "./fx";
import { cloneModel, hasModel } from "./model-cache";
import {
  type BusRef,
  landThrow,
  markRingPass,
  queueBinEvent,
  queueBurst,
  type ThrowSpec,
  takeThrows,
} from "./scene-bus";

/* ── Vorschau ──────────────────────────────────────────────── */

/** Der schwebende Gegenstand. Welcher es ist, steht in bus.preview; das
 *  Modell wird hier im Frame getauscht (Kopie der Vorlage) – die Szene
 *  rendert dafür nicht neu, egal wie schnell geworfen wird. */
export const PreviewItem = memo(function PreviewItem({
  position,
  scale,
  openings,
  bus,
  fx,
}: {
  position: THREE.Vector3;
  scale: number;
  /** Öffnungen der Tonnen – das Item lehnt sich zur anvisierten. */
  openings: THREE.Vector3[];
  bus: BusRef;
  fx: FxRef;
}) {
  const ref = useRef<THREE.Group>(null);
  const shown = useRef<{
    item: Item | null;
    model: THREE.Object3D | null;
    /** false = Ersatzform, bis die Vorlage fertig ist. */
    real: boolean;
  }>({ item: null, model: null, real: false });
  const age = useRef(0);
  const aim = useRef(0);
  const lean = useRef(0);
  const pull = useRef(0);
  const spin = useRef(0);
  const grabbed = useRef(0);

  useFrame((state, rawDelta) => {
    const g = ref.current;
    if (!g) return;
    const item = bus.current.preview;
    const cur = shown.current;
    const changed = item !== cur.item;
    if (changed || (item && !cur.real && hasModel(item.name))) {
      if (changed) age.current = 0;
      if (cur.model) g.remove(cur.model);
      cur.model = item ? cloneModel(item.name) : null;
      if (cur.model) g.add(cur.model);
      cur.item = item;
      cur.real = !!item && hasModel(item.name);
    }
    if (!item) {
      g.visible = false;
      return;
    }
    const delta = Math.min(rawDelta, 0.05);
    age.current += delta;
    // Erst zeigen, wenn das richtige Modell fertig ist – kein graues Knäuel (nur zur Not nach 2 s)
    g.visible = cur.real || age.current > 2;
    const t = state.clock.elapsedTime;
    const calm = fx.current.calm;
    const aimIndex = bus.current.aim;
    const target = aimIndex !== null ? openings[aimIndex] : undefined;
    // Zielwurf: Zurückziehen spannt den Gegenstand wie eine Schleuder
    const guide = bus.current.shotGuide;

    aim.current = THREE.MathUtils.damp(aim.current, target ? 1 : 0, 12, delta);
    pull.current = THREE.MathUtils.damp(pull.current, guide ? guide.strength : 0, 18, delta);
    const toX = guide ? guide.x : target?.x;
    const dirX = toX !== undefined ? THREE.MathUtils.clamp((toX - position.x) / 2, -1, 1) : 0;
    lean.current = THREE.MathUtils.damp(lean.current, dirX, 10, delta);

    // Am Finger (Test-Level): folgt ihm und wirbelt mit Drall
    const held = bus.current.held;
    // Losgelassen: Dreh-Winkel vergessen – der nächste Gegenstand liegt wieder gerade in der Hand
    if (!held) spin.current = 0;
    if (!held) grabbed.current = 0;
    if (held) {
      if (Math.abs(held.curve) > 0.01) spin.current += held.curve * delta * 16;
      else {
        // Ohne Drall dreht er sich zurück auf die gerade Stellung (nächste ganze Umdrehung)
        const home = Math.round(spin.current / (Math.PI * 2)) * Math.PI * 2;
        spin.current = THREE.MathUtils.damp(spin.current, home, 9, delta);
      }
      // Anfassen: kurz aufpoppen
      grabbed.current += delta;
      const poke = JUICE_CRISP && !calm ? Math.max(0, 1 - grabbed.current / 0.16) : 0;
      g.scale.setScalar(scale * (1.06 + 0.2 * poke));
      g.position.x = THREE.MathUtils.damp(g.position.x, held.x, 30, delta);
      g.position.y = THREE.MathUtils.damp(g.position.y, held.y, 30, delta);
      g.position.z = THREE.MathUtils.damp(g.position.z, held.z, 30, delta);
      g.rotation.set(0.15, -0.3 - spin.current, -held.curve * 0.35);
      return;
    }

    // Auftauchen mit Überschwinger
    const pop = calm ? 1 : easeOutBack(Math.min(age.current / 0.3, 1));
    // Schwung holen: beim Zielen etwas zurück/runter und kleiner
    const windUp = aim.current;
    const p = pull.current;
    // Volle Kraft: leichtes Zittern vor Spannung
    const tremble = calm || p < 0.85 ? 0 : Math.sin(t * 70) * 0.012 * (p - 0.85) * 6;
    const size = scale * pop * (1 - windUp * 0.06);
    // Gespannt: breiter und flacher, zurück zur Kamera und nach unten gezogen
    g.scale.set(size * (1 + p * 0.1), size * (1 - p * 0.14), size * (1 + p * 0.1));
    g.position.set(
      position.x - lean.current * (0.08 + p * 0.12) + tremble,
      position.y + (calm ? 0 : Math.sin(t * 2.2) * 0.04 * (1 - p)) - windUp * 0.1 - p * 0.16,
      position.z + windUp * 0.12 + p * 0.3,
    );
    g.rotation.set(
      0.15 - windUp * 0.25 - p * 0.35,
      calm ? -0.3 : -0.3 + Math.sin(t * 0.9) * 0.35 * (1 - p),
      -lean.current * 0.35,
    );
    setLook(fx.current, g.position);
  });

  return (
    // Positionen als Array: R3F nutzt eine eigene three-Kopie (CJS), ein
    // Vector3 aus unserem Import würde nicht erkannt („read-only position“).
    <group
      ref={ref}
      position={[position.x, position.y, position.z]}
      scale={0.001}
      visible={false}
    />
  );
});

/* ── Flugbahn-Vorschau ─────────────────────────────────────── */

const DOTS = 14;
const NO_PROPS: PropCollider[] = [];

/** Bewegte Zieltonne (Trickwürfe): welche Tonne, wie sie fährt und ob ihr
 *  Deckel von selbst auf- und zuklappt (`flapAll`: alle Deckel). */
export type BinSlideSpec = {
  bin: number;
  slide?: BinSlide;
  flap?: LidFlap;
  flapAll?: boolean;
  /** Alle Tonnen rollen (je um einen Takt versetzt), nicht nur die Zieltonne. */
  slideAll?: boolean;
};

/** Klappt der Deckel von Tonne `i`? */
export function flapOf(spec: BinSlideSpec | undefined, i: number): LidFlap | undefined {
  return spec && (spec.bin === i || spec.flapAll) ? spec.flap : undefined;
}

/** Fahrt der Tonne `i` (Zieltonne, oder alle mit `slideAll`). */
export function slideOf(spec: BinSlideSpec | undefined, i: number): BinSlide | undefined {
  if (!spec?.slide) return undefined;
  if (spec.slideAll) return waveSlide(spec.slide, i);
  return spec.bin === i ? spec.slide : undefined;
}

/** Physik-Tonnen aus den Öffnungen (gleitende Tonne mit Ruhelage). */
function binColliders(openings: THREE.Vector3[], binSlide?: BinSlideSpec): BinCollider[] {
  return openings.map((o, i) => {
    const c: BinCollider = { x: o.x, z: o.z - 0.05, lid: 0 };
    const flap = flapOf(binSlide, i);
    if (flap) c.flap = flap;
    const slide = slideOf(binSlide, i);
    if (slide) Object.assign(c, { slide, baseX: o.x, baseZ: o.z - 0.05 });
    return c;
  });
}
const DOT_GEO = new THREE.SphereGeometry(1, 10, 8);
/** Ziel-Ring am Ende der Vorschau: dort berührt der Wurf zuerst etwas. */
const MARK_GEO = new THREE.RingGeometry(0.11, 0.17, 24);

/** Flugbahn-Vorschau beim Halten (Zielwurf, Trickwürfe): genau die Bahn,
 *  die das Loslassen jetzt auslösen würde (dieselbe Physik wie der Wurf,
 *  inklusive Wind und Gewicht), bis zur ersten Berührung. Man sieht nur den Anfang (`share`) – das Ende
 *  schätzt man selbst. Liest bus.shotGuide, kein Neu-Rendern. */
const GUIDE_DOTS = 16;
/** Dunkler Rand um jeden Punkt: lesbar auf Himmel, Wand und Rasen. */
const GUIDE_HALO = 1.55;

export const ShotGuideDots = memo(function ShotGuideDots({
  start,
  openingY,
  openings,
  props = NO_PROPS,
  binSlide,
  bus,
  share,
  calm,
}: {
  start: THREE.Vector3;
  openingY: number;
  /** Öffnungen der Tonnen (für die Berührung mit Tonne/Deckel). */
  openings: THREE.Vector3[];
  /** Hindernisse (Trickwürfe). */
  props?: PropCollider[];
  /** Gleitende Zieltonne (Trickwürfe). */
  binSlide?: BinSlideSpec;
  bus: BusRef;
  /** Anteil der Bahn bis zur ersten Berührung, der zu sehen ist (0…1). */
  share: number;
  /** Weniger Bewegung: Punkte stehen still statt zu wandern. */
  calm: boolean;
}) {
  const dots = useRef<THREE.InstancedMesh>(null);
  const halos = useRef<THREE.InstancedMesh>(null);
  const mark = useRef<THREE.Mesh>(null);
  const phase = useRef(0);
  const target = useMemo(() => new THREE.Vector3(), []);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const vel = useMemo(() => new THREE.Vector3(), []);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const s = useMemo(() => new THREE.Vector3(), []);
  // Bahn als Punkte (1/60 s), einmal angelegt und wiederverwendet
  const path = useMemo(() => Array.from({ length: TRACE_POINTS + 1 }, () => new THREE.Vector3()), []);
  // Punkte in der gewählten Wurfspur-Farbe (Belohnungen): Farbpuffer gleich anlegen,
  // sonst wird der Shader erst beim ersten Halten neu übersetzt (Ruckler)
  const tint = useMemo(() => new THREE.Color(), []);
  useLayoutEffect(() => {
    const dot = dots.current;
    if (!dot) return;
    for (let i = 0; i < GUIDE_DOTS; i++) dot.setColorAt(i, WHITE);
  }, []);
  const colliders = useMemo(() => binColliders(openings, binSlide), [openings, binSlide]);
  const moving = useMemo(
    () =>
      !!binSlide ||
      props.some(
        (p) =>
          p.kind === "windmill" || (p.kind === "ring" && !!p.motion) || (p.kind === "trampoline" && !!p.slide),
      ),
    [props, binSlide],
  );
  // Letzte Berechnung: nur neu rechnen, wenn sich der Wurf ändert
  const last = useRef({ x: NaN, z: NaN, loft: 1, drift: 1, count: 0 });
  // Immer obenauf (depthTest aus): die Bahn verschwindet nie hinter einer Tonne
  const mat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#FFFFFF", depthTest: false, depthWrite: false }),
    [],
  );
  const haloMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#0E1A22",
        transparent: true,
        opacity: 0.32,
        depthTest: false,
        depthWrite: false,
      }),
    [],
  );
  useEffect(
    () => () => {
      mat.dispose();
      haloMat.dispose();
    },
    [mat, haloMat],
  );

  useFrame((state, delta) => {
    const dot = dots.current;
    const halo = halos.current;
    if (!dot || !halo) return;
    const guide = bus.current.shotGuide;
    dot.visible = halo.visible = !!guide;
    if (mark.current) mark.current.visible = !!guide && share >= 1;
    if (!guide) return;
    // Punkte wandern Richtung Ziel (wie ein Lauflicht): zeigt die Flugrichtung
    if (!calm) phase.current = (phase.current + Math.min(delta, 0.05) * 1.5) % 1;
    const loft = guide.loft ?? 1;
    const drift = guide.drift ?? 1;
    const l = last.current;
    // Neu rechnen, wenn sich der Wurf ändert – oder Hindernisse sich bewegen
    if (guide.x !== l.x || guide.z !== l.z || loft !== l.loft || drift !== l.drift || moving) {
      target.set(guide.x, openingY, guide.z);
      lobVelocity(vel, start, target, loft);
      colliders.forEach((c, k) => {
        c.lid = bus.current.lids[k] ?? 0;
      });
      l.x = guide.x;
      l.z = guide.z;
      l.loft = loft;
      l.drift = drift;
      l.count = traceShot(start, vel, colliders, props, path, bus.current.clock, drift);
    }
    // Sichtbarer Teil der Bahn (inklusive Wind) – zwischen den Punkten gemischt
    const span = Math.max(l.count - 1, 1) * share;
    for (let i = 0; i < GUIDE_DOTS; i++) {
      const k = (i + phase.current) / GUIDE_DOTS;
      const at = Math.min(k * span, l.count - 1);
      const a = Math.floor(at);
      tmp.lerpVectors(path[a], path[Math.min(a + 1, l.count - 1)], at - a);
      // Nach vorn kleiner; der erste wächst herein, der letzte schrumpft weg
      let size = 0.078 - k * 0.04;
      if (i === 0) size *= phase.current;
      if (i === GUIDE_DOTS - 1) size *= 1 - phase.current;
      m.compose(tmp, q, s.setScalar(size));
      dot.setMatrixAt(i, m);
      // Weniger Bewegung: Spurfarben stehen still (kein Flackern/Wandern)
      dot.setColorAt(i, trailColor(tint, bus.current.trail, k, calm ? 0 : state.clock.elapsedTime, i));
      m.compose(tmp, q, s.setScalar(size * GUIDE_HALO));
      halo.setMatrixAt(i, m);
    }
    dot.instanceMatrix.needsUpdate = true;
    if (dot.instanceColor) dot.instanceColor.needsUpdate = true;
    halo.instanceMatrix.needsUpdate = true;
    // Ganze Bahn (Trickwürfe): Ring genau dort, wo der Wurf zuerst aufkommt –
    // so sieht man, ob er in die Öffnung, aufs Trampolin oder daneben geht
    const end = mark.current;
    if (end && share >= 1) {
      end.position.copy(path[Math.max(l.count - 1, 0)]);
      end.scale.setScalar(calm ? 1 : 1 + 0.12 * Math.sin(state.clock.elapsedTime * 6));
    }
  });

  return (
    <>
      <instancedMesh
        ref={halos}
        args={[DOT_GEO, haloMat, GUIDE_DOTS]}
        frustumCulled={false}
        renderOrder={10}
        visible={false}
      />
      <instancedMesh
        ref={dots}
        args={[DOT_GEO, mat, GUIDE_DOTS]}
        frustumCulled={false}
        renderOrder={11}
        visible={false}
      />
      <mesh
        ref={mark}
        geometry={MARK_GEO}
        material={mat}
        rotation={[-Math.PI / 2, 0, 0]}
        frustumCulled={false}
        renderOrder={12}
        visible={false}
      />
    </>
  );
});

export const AimGuide = memo(function AimGuide({
  start,
  openings,
  colors,
  bus,
}: {
  start: THREE.Vector3;
  openings: THREE.Vector3[];
  /** Punktfarbe pro Tonne (Wurfspur „Standard“). */
  colors: string[];
  bus: BusRef;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const phase = useRef(0);
  const tint = useMemo(() => new THREE.Color(), []);
  // Farbpuffer gleich anlegen (sonst Shader-Neuübersetzung beim ersten Zielen)
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    for (let i = 0; i < DOTS; i++) mesh.setColorAt(i, WHITE);
  }, []);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const s = useMemo(() => new THREE.Vector3(), []);
  const mat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#FFFFFF", transparent: true, opacity: 0.95 }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);

  useFrame((state, delta) => {
    const mesh = ref.current;
    if (!mesh) return;
    const aimIndex = bus.current.aim;
    const target = aimIndex !== null ? openings[aimIndex] : undefined;
    mesh.visible = !!target;
    if (!target || aimIndex === null) return;
    // Wurfspur „Standard“: Farbe der angepeilten Tonne – sonst die gewählte Spur
    const trail = bus.current.trail;
    mat.color.set(trail === "standard" ? (colors[aimIndex] ?? "#FFFFFF") : "#FFFFFF");
    phase.current = (phase.current + delta * 1.6) % 1;
    const arc = arcFor(start, target);

    for (let i = 0; i < DOTS; i++) {
      const t = Math.min((i + phase.current) / DOTS, 1) * 0.94;
      flightPoint(tmp, start, target, t, arc);
      s.setScalar(0.075 - t * 0.035);
      m.compose(tmp, q, s);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, trail === "standard" ? WHITE : trailColor(tint, trail, t, state.clock.elapsedTime, i));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={ref}
      args={[DOT_GEO, mat, DOTS]}
      frustumCulled={false}
      visible={false}
    />
  );
});

/* ── Geworfene Items (Pool) ────────────────────────────────── */

/** Markierung „letzter Wurf“: Ring am Boden, so lange sichtbar (s). */
const MARKER_TIME = 1.8;
const MARKER_GEO = new THREE.RingGeometry(0.16, 0.24, 24);
const TRAIL = 10;
/** Gleichzeitig sichtbare Würfe. Ein Fehlwurf (Abprallen) belegt seinen
 *  Platz ~1,5 s – 10 Plätze reichen auch für sehr schnelles Werfen. */
const SLOTS = 10;

/** Ghost-Rennen: ein gemeinsames, halb durchsichtiges Material für alle
 *  Ghost-Würfe (einmal beim Abwurf gesetzt – die Vorlage bleibt unberührt). */
const GHOST_MAT = new THREE.MeshLambertMaterial({
  color: "#D6ECFF",
  emissive: "#4DA3FF",
  emissiveIntensity: 0.35,
  transparent: true,
  opacity: 0.5,
  depthWrite: false,
});
const TRAIL_GEO = new THREE.SphereGeometry(1, 8, 6);
const WHITE = new THREE.Color("#FFFFFF");
const KONFETTI = ["#FF5A5F", "#FFD54A", "#3DDC97", "#4D9DE0", "#B57EDC"].map((c) => new THREE.Color(c));
const KOMET_TAIL = new THREE.Color("#5AA9FF");
const LAUB = ["#E8772E", "#C94A2A", "#F2B134", "#9C5B2E"].map((c) => new THREE.Color(c));
const STERNENSTAUB = new THREE.Color("#5B4BC4");
const LAVA_DARK = new THREE.Color("#7A1408");
const LAVA_HOT = new THREE.Color("#FFB000");

/** Farbe eines Spur-Punkts: `k` = 0 (Ende) … 1 (Kopf), `t` = Zeit (s),
 *  `i` = Nummer des Punkts. */
function trailColor(out: THREE.Color, style: TrailId | "fire" | "glow", k: number, t: number, i: number) {
  switch (style) {
    case "fire":
      return out.setHSL(0.05 + k * 0.06, 1, 0.55);
    case "glow":
    case "gold":
      return out.setHSL(0.13, 1, 0.5 + k * 0.25);
    case "komet":
      return out.copy(KOMET_TAIL).lerp(WHITE, k);
    case "regenbogen":
      return out.setHSL((k * 0.7 + t * 0.6) % 1, 0.9, 0.6);
    case "konfetti":
      return out.copy(KONFETTI[(i + Math.floor(t * 6)) % KONFETTI.length]);
    case "polarlicht":
      return out.setHSL(0.42 + 0.33 * k + 0.04 * Math.sin(t * 3 + k * 6), 0.85, 0.6);
    case "herbstlaub":
      return out.copy(LAUB[i % LAUB.length]);
    case "seifenblasen":
      // Schillernd hell: Farbton wandert sanft zwischen Türkis und Rosa
      return out.setHSL(0.47 + 0.45 * (0.5 + 0.5 * Math.sin(t * 2 + i * 0.9)), 0.75, 0.72);
    case "funken":
      // Flackern zwischen Weiß und Gelb-Orange
      return out.setHSL(0.1 + 0.04 * k, 1, 0.55 + 0.35 * (0.5 + 0.5 * Math.sin(t * 8 + i * 2.3)));
    case "sternenstaub":
      // Dunkles Violett, jeder dritte Punkt funkelt weiß
      return i % 3 === 0 ? out.copy(WHITE) : out.copy(STERNENSTAUB).lerp(WHITE, k * 0.4);
    case "smaragd":
      // Grün schimmernd, zum Kopf hin heller
      return out.setHSL(0.38 + 0.03 * Math.sin(t * 4 + i), 0.85, 0.35 + 0.35 * k);
    case "lava":
      // Glühend: dunkles Rot am Ende, flackerndes Gelb-Orange am Kopf
      return out.copy(LAVA_DARK).lerp(LAVA_HOT, Math.min(1, k * (0.8 + 0.3 * Math.sin(t * 10 + i * 1.7))));
    case "diamant":
      // Funkelnd: abwechselnd Weiß und eisiges Hellblau
      return i % 2 === 0 ? out.copy(WHITE) : out.setHSL(0.53, 0.8, 0.72 + 0.18 * Math.sin(t * 6 + i));
    case "ozean":
      // Wellen: Blau, das sanft zwischen Tief- und Türkisblau wogt
      return out.setHSL(0.55 + 0.05 * Math.sin(t * 3 + i * 0.7), 0.85, 0.35 + 0.35 * k);
    case "kirschbluete":
      // Blütenblätter: abwechselnd Zartrosa und kräftiges Rosa
      return i % 2 === 0 ? out.setHSL(0.94, 0.7, 0.85) : out.setHSL(0.95, 0.75, 0.62 + 0.1 * k);
    case "neon":
      // Leuchtreklame: hart abwechselnd Pink und Cyan, leicht flackernd
      return out.setHSL(i % 2 === 0 ? 0.86 : 0.5, 1, 0.55 + 0.08 * Math.sin(t * 12 + i));
    default:
      return out.copy(WHITE);
  }
}
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

/** physics = Zielwurf: echte Wurf-Physik (game/physics.ts) statt fester Bahn. */
type Phase = "flight" | "sink" | "bounce" | "fade" | "physics";

type Slot = {
  active: boolean;
  spec: ThrowSpec | null;
  phase: Phase;
  t: number;
  p: number;
  landed: boolean;
  counted: boolean;
  started: number;
  vel: THREE.Vector3;
  trail: THREE.Vector3[];
  head: number;
  trailShown: boolean;
  /** Spur dieses Wurfs: gewählte Belohnung – oder Feuer/Gold als Rückmeldung. */
  style: TrailId | "fire" | "glow";
  model: THREE.Object3D | null;
  target: THREE.Vector3;
  arc: number;
  ball: Ball | null;
  /** Berührte Hindernisse dieses Wurfs (Trickwürfe). */
  touched: number[];
  /** Zeit seit dem Abwurf (s) und geschätzte Flugzeit bis zum Ziel. */
  age: number;
  /** Noch nicht gerechnete Zeit (feste Physik-Schritte). */
  acc: number;
  flightT: number;
  /** Bogen des laufenden Wurfs (JUICE_CURVE_SNAP). */
  bend: { size: number; early: number } | null;
  /** Haken des laufenden Wurfs (seitlicher Versatz der Landung). */
  hook: number;
};

function createSlot(): Slot {
  return {
    active: false,
    spec: null,
    phase: "flight",
    t: 0,
    p: 0,
    landed: false,
    counted: false,
    started: 0,
    vel: new THREE.Vector3(),
    trail: Array.from({ length: TRAIL }, () => new THREE.Vector3()),
    head: 0,
    trailShown: false,
    style: "standard",
    model: null,
    target: new THREE.Vector3(),
    arc: 1,
    ball: null,
    touched: [],
    age: 0,
    acc: 0,
    flightT: 1,
    bend: null,
    hook: 0,
  };
}

export const ThrowLayer = memo(function ThrowLayer({
  bus,
  fx,
  start,
  startScale,
  endScale,
  openings,
  props = NO_PROPS,
  binSlide,
}: {
  bus: BusRef;
  fx: FxRef;
  start: THREE.Vector3;
  startScale: number;
  endScale: number;
  openings: THREE.Vector3[];
  /** Hindernisse (Trickwürfe) für die Physik. */
  props?: PropCollider[];
  /** Gleitende Zieltonne (Trickwürfe). */
  binSlide?: BinSlideSpec;
}) {
  const groups = useRef<(THREE.Group | null)[]>([]);
  const trails = useRef<(THREE.InstancedMesh | null)[]>([]);
  const slots = useMemo(() => Array.from({ length: SLOTS }, createSlot), []);
  const trailMats = useMemo(
    () =>
      Array.from(
        { length: SLOTS },
        () =>
          new THREE.MeshBasicMaterial({
            color: "#FFFFFF",
            transparent: true,
            opacity: 0.55,
            depthWrite: false,
          }),
      ),
    [],
  );
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const sv = useMemo(() => new THREE.Vector3(), []);
  const tint = useMemo(() => new THREE.Color(), []);
  const colliders = useMemo(() => binColliders(openings, binSlide), [openings, binSlide]);
  // Trampolin steht tiefer als die Tonnenkante: dort ist „unter der Kante“ noch kein Fehlwurf (Ball prallt noch hoch)
  const lowBounce = useMemo(() => props.some((p) => p.kind === "trampoline"), [props]);
  const events = useMemo<BallEvent[]>(() => [], []);
  const vel = useMemo(() => new THREE.Vector3(), []);
  // Markierung „letzter Wurf“ (Zielwurf, nach einem Fehlwurf)
  const markerRef = useRef<THREE.Mesh>(null);
  const markerAt = useRef(new THREE.Vector3());
  const markerAge = useRef(MARKER_TIME);
  const markerMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#FFFFFF",
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    [],
  );
  useEffect(() => () => markerMat.dispose(), [markerMat]);

  useEffect(() => () => trailMats.forEach((mat) => mat.dispose()), [trailMats]);

  useLayoutEffect(() => {
    trails.current.forEach((mesh) => {
      if (!mesh) return;
      for (let i = 0; i < TRAIL; i++) {
        mesh.setMatrixAt(i, ZERO);
        // Farbe je Punkt (Wurfspuren): Puffer einmal anlegen
        mesh.setColorAt(i, WHITE);
      }
      mesh.instanceMatrix.needsUpdate = true;
    });
  }, []);

  // Beim Abbau: noch fliegende Würfe aus dem Zähler nehmen
  useEffect(
    () => () => {
      slots.forEach((s) => {
        if (s.counted) trackFlying(fx.current, -1);
        s.counted = false;
      });
    },
    [slots, fx],
  );

  const hideTrail = (i: number) => {
    const mesh = trails.current[i];
    if (!mesh) return;
    for (let k = 0; k < TRAIL; k++) mesh.setMatrixAt(k, ZERO);
    mesh.instanceMatrix.needsUpdate = true;
    // Unsichtbar = kein Zeichenaufruf für leere Spuren
    mesh.visible = false;
  };

  /** Wurf sofort abschließen (falls der Pool voll ist oder die Szene endet). */
  const finish = (i: number) => {
    const s = slots[i];
    if (!s.active || !s.spec) return;
    if (s.counted) {
      s.counted = false;
      trackFlying(fx.current, -1);
    }
    if (!s.landed) {
      s.landed = true;
      landThrow(bus.current, s.spec);
    }
    s.active = false;
    const g = groups.current[i];
    if (g) g.visible = false;
    if (s.trailShown) {
      s.trailShown = false;
      hideTrail(i);
    }
  };

  const begin = (i: number, spec: ThrowSpec, now: number) => {
    const g = groups.current[i];
    if (!g) return;
    const s = slots[i];
    if (s.model) g.remove(s.model);
    s.model = cloneModel(spec.item.name);
    if (spec.ghost)
      s.model.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = GHOST_MAT;
      });
    g.add(s.model);

    s.active = true;
    s.spec = spec;
    s.phase = "flight";
    s.t = 0;
    s.p = 0;
    s.landed = false;
    s.started = now;
    if (spec.land) s.target.set(spec.land.x, openings[0]?.y ?? start.y, spec.land.z);
    else s.target.copy(openings[spec.binIndex] ?? start);
    // Kräftiger Wisch → flacherer Bogen (feste Bahn der klassischen Modi)
    s.arc = throwArc(start, s.target, spec.power ?? 1);
    // Test-Level: Abwurf am Finger statt am festen Startpunkt
    const origin = spec.from ? new THREE.Vector3(spec.from.x, spec.from.y, spec.from.z) : start;
    // Parallel statt zur Mitte: Wer den Gegenstand seitlich zieht, wirft von dort aus in Wischrichtung
    // (das Ziel wandert mit), statt zurück zur Mitte gelenkt zu werden
    if (JUICE_PARALLEL_THROW && spec.from && spec.land) s.target.x += origin.x - start.x + (spec.aimShift ?? 0);
    s.trail.forEach((v) => v.copy(origin));
    s.head = 0;
    s.trailShown = true;
    const trail = trails.current[i];
    if (trail) trail.visible = true;
    // Orange = „On Fire“ (Serie im Zielwurf), Gold = Perfekt/Fieber – sonst die
    // gewählte Wurfspur (Belohnungen)
    s.style = spec.ghost ? "standard" : spec.fire ? "fire" : spec.glow ? "glow" : bus.current.trail;

    g.position.copy(origin);
    g.scale.setScalar(startScale);
    g.rotation.set(0, 0, 0);
    g.visible = true;

    s.ball = null;
    s.touched = [];
    s.age = 0;
    s.acc = 0;
    s.flightT = FLIGHT_TIME;
    s.bend = null;
    s.hook = 0;
    if (spec.free) {
      // Zielwurf/Trickwürfe: echter Wurf ab dem Loslassen – genau die Bahn der
      // Vorschau, dieselbe Rechnung wie in den Tests (game/physics.ts)
      // Gewicht: schwer = flacher, leicht = höher und windanfällig
      s.flightT = lobVelocity(vel, origin, s.target, spec.feel?.loft ?? 1);
      s.ball = freshBall(origin, vel, bus.current.clock, spec.feel?.drift ?? 1);
      s.ball.softRim = spec.softRim;
      // Drall: biegt bis zum Ziel um bis zu CURVE_REACH zur Seite ab
      if (spec.curve) {
        const reach = JUICE_CURVE_ARC ? Math.min(JUICE_SPIN_STEERS ? CURVE_STEER_REACH : CURVE_ARC_REACH, CURVE_ARRIVE_SPEED * s.flightT) : CURVE_REACH;
        const accel = (spec.curve * 2 * reach) / (s.flightT * s.flightT);
        if (JUICE_CURVE_ARC && JUICE_CURVE_BELL) {
          // Beschleunigung wird je Schritt aus der Flugzeit gerechnet (stepPhysics)
          s.ball.v.x += bowStartVx(spec.curve, s.flightT);
        } else {
          s.ball.curve = accel;
          // Bogen: seitlich versetzt starten, damit der Ball genau am Ziel ankommt
          if (JUICE_CURVE_ARC && !JUICE_SPIN_STEERS) {
            if (JUICE_CURVE_SNAP) {
              // Randschutz: Die Ausbuchtung (Gegenseite der Kurve) bleibt knapp neben den äußeren Tonnen
              const side = -Math.sign(spec.curve);
              const power = JUICE_CURVE_HOOK ? powerOf(spec.snap ?? 0, spec.long ?? 0) : 0;
              const edge = Math.max(...openings.map((o) => Math.abs(o.x - start.x))) + 0.5 + 0.4 * power;
              const chordX = origin.x + (s.target.x - origin.x) * 0.4 - start.x;
              s.bend = bendOf(spec.curve, s.flightT, spec.snap ?? 0, spec.long ?? 0, Math.max(edge - side * chordX, 0.25));
              // Kräftige Würfe holen auch weiter aus (drumherum)
              s.bend.size *= 1 + 0.35 * power;
              if (JUICE_CURVE_HOOK) {
                const aimX = s.target.x - origin.x;
                s.hook = hookOf(spec.curve, spec.snap ?? 0, spec.long ?? 0, aimX);
                // Gegendrall: erst in Wischrichtung los, dann sichtbar abbiegen – ohne Gegen-Ausholen
                // (fließend: bei geradem Wisch bleibt der Bogen wie sonst)
                if (s.hook) s.bend.size *= Math.max(1 - Math.abs(aimX) / 0.5, 0);
              }
              s.ball.v.x -= s.bend.size / s.flightT;
            } else {
              s.ball.v.x -= 0.5 * accel * s.flightT;
            }
          }
        }
      }
      s.phase = "physics";
    }

    // Abwurf: kleines Staubwölkchen und ein Ruck (der Hinterhof macht das selbst, mit Drall-Farben)
    if (spec.juice && !spec.from && !fx.current.calm) {
      queueBurst(bus.current, { id: spec.id * 1000 + 60, x: origin.x, y: origin.y - 0.15, z: origin.z, colors: ["#FFFFFF", "#E8E0CF"], count: 6, power: 0.35, ring: false });
      shake(fx.current, 0.006);
    }

    trackFlying(fx.current, 1);
    s.counted = true;
  };

  /** Ein Zielwurf-Frame: Physik rechnen, auf Anstoßen/Hineinfallen reagieren. */
  const stepPhysics = (i: number, s: Slot, g: THREE.Group, delta: number) => {
    const ball = s.ball;
    const spec = s.spec;
    if (!ball || !spec) return;
    s.age += delta;
    colliders.forEach((c, k) => {
      c.lid = bus.current.lids[k] ?? 0;
    });
    events.length = 0;
    // Drall wirkt nur bis zum Ziel; danach fliegt er geradeaus weiter (sonst schiebt die Seitenkraft
    // verfehlte Würfe immer schneller aus dem Bild)
    if (JUICE_CURVE_ARC && !JUICE_CURVE_BELL && spec.curve && s.age >= s.flightT) {
      ball.curve = 0;
      // Seitentempo klingt ab: verfehlte Würfe fliegen nicht seitlich aus dem Bild
      if (!ball.touched && ball.inside === null) ball.v.x *= Math.exp(-CURVE_AFTER_DAMP * delta);
    }
    // Feste Schritte: gleiches Ergebnis wie Vorschau und Tests, egal bei welcher Bildrate
    s.acc += delta;
    let bowT = s.age - s.acc;
    while (s.acc >= PHYSICS_STEP) {
      if (JUICE_CURVE_ARC && JUICE_CURVE_BELL && spec.curve) ball.curve = bowAccel(spec.curve, s.flightT, bowT);
      else if (s.bend) ball.curve = bendAccel(s.bend, s.flightT, bowT) + hookAccel(s.hook, s.flightT, bowT);
      bowT += PHYSICS_STEP;
      stepBall(ball, PHYSICS_STEP, colliders, events, props);
      s.acc -= PHYSICS_STEP;
    }

    g.position.copy(ball.p);
    if (s.age < s.flightT) setLook(fx.current, ball.p);
    const size = THREE.MathUtils.lerp(startScale, endScale, Math.min((s.age / s.flightT) * 1.4, 1));
    // Abwurf-Wumms: kurz in die Länge gezogen, dann zurück (nur Optik)
    const kick = spec.juice && !fx.current.calm ? Math.max(0, 1 - s.age / 0.2) : 0;
    g.scale.set(size * (1 - 0.18 * kick), size * (1 + 0.38 * kick), size * (1 - 0.18 * kick));
    // Drehen passend zur Bewegung (rollt am Boden in Laufrichtung)
    g.rotation.x += (ball.v.z * 2.5 + 2) * delta;
    if (spec.curve) g.rotation.y -= spec.curve * 18 * delta;
    g.rotation.z -= ball.v.x * 2.5 * delta;
    if (s.counted && s.age >= s.flightT) {
      s.counted = false;
      trackFlying(fx.current, -1);
    }

    for (const e of events) {
      if (e.type === "pass") {
        // Durch den Reifen: leises Rauschen, Funkeln, der Reifen leuchtet auf
        if (s.touched.includes(e.prop)) continue;
        s.touched.push(e.prop);
        markRingPass(bus.current, e.prop);
        sfx("swish", { volume: 0.55, rate: 1.35 });
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
        queueBurst(bus.current, {
          id: spec.id * 1000 + 20 + e.prop,
          x: ball.p.x,
          y: ball.p.y,
          z: ball.p.z,
          colors: ["#FFD54A", "#FFFFFF", "#FFB300"],
          count: 10,
          power: 0.6,
          ring: false,
        });
        continue;
      }
      if (e.type === "bounce") {
        // Rand-Treffer knackig: Mini-Stopp, Ruck und Funken genau an der Kontaktstelle
        if ((spec.crisp || spec.juice) && e.part === "rim" && e.speed > 1.5 && !fx.current.calm) {
          hitStop(fx.current, 40);
          shake(fx.current, 0.014);
          queueBurst(bus.current, { id: spec.id * 1000 + 40, x: ball.p.x, y: ball.p.y, z: ball.p.z, colors: ["#FFFFFF", "#FFD54A"], count: 8, power: 0.5, ring: false });
        }
        if (e.speed > 1.2) {
          // Klang je Bauteil, Tonhöhe und Lautstärke nach Wucht
          const loud = Math.min(e.speed / 6, 0.9);
          const pitch = 0.85 + Math.min(e.speed / 12, 0.35);
          if (e.part === "lid") sfx("lid", { volume: loud, rate: pitch });
          else if (e.part === "ground") sfxMaterial(itemMaterial(spec.item), { volume: loud * 0.6 });
          else if (e.part === "ring") sfx("rim", { volume: loud, rate: pitch * 1.25 });
          else if (e.part === "blade") sfx("lid", { volume: loud, rate: pitch * 0.7 });
          else if (e.part === "sign") sfx("lid", { volume: loud, rate: pitch * 1.1 });
          // Torwand: dumpfer Holz-Ton
          else if (e.part === "board") sfx("lid", { volume: loud, rate: pitch * 0.8 });
          else if (e.part === "lamp") sfx("rim", { volume: loud, rate: pitch * 0.7 });
          // Bauzaun: Gitter scheppert tief
          else if (e.part === "fence") sfx("rim", { volume: loud, rate: pitch * 0.55 });
          // Trampolin: federndes „Boing“ (tiefer Holz-Ton, dann hell)
          else if (e.part === "trampoline") {
            sfx("lid", { volume: loud, rate: 0.6 });
            sfx("note5", { volume: 0.5, rate: 1 });
          }
          else sfx("rim", { volume: loud, rate: e.part === "wall" ? pitch * 0.8 : pitch });
        }
        if (e.prop !== undefined && e.speed > 1.5)
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
        if (e.bin !== null && e.speed > 1.5) {
          queueBinEvent(bus.current, e.bin, "bump");
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
        }
        continue;
      }
      // Hineingefallen
      if (s.landed) {
        finish(i);
        return;
      }
      s.landed = true;
      landThrow(bus.current, spec, {
        bin: e.bin,
        clean: !ball.touched,
        x: ball.p.x,
        via: ball.via,
        props: s.touched.slice(),
      });
      if (spec.free?.accept[e.bin]) {
        finish(i);
        return;
      }
      // Falsche Tonne spuckt ihn sanft wieder aus (nicht Richtung Kamera)
      ball.inside = null;
      ball.touched = true;
      ball.p.y = BIN_SHAPE.top + 0.25;
      ball.v.set(0, 3.8, 1.4);
      break;
    }

    // Sicher daneben (fällt schon unterhalb der Tonnenkante, außerhalb): gleich melden, der Ball rollt
    // nebenbei aus und der nächste Gegenstand kommt sofort
    if (spec.crisp && !lowBounce && !s.landed && ball.inside === null && ball.v.y < 0 && ball.p.y < BIN_SHAPE.top - 0.35) {
      s.landed = true;
      landThrow(bus.current, spec, { bin: null, clean: false, x: ball.p.x, near: ball.touched, props: s.touched.slice() });
      markerAt.current.set(s.target.x, 0.03, s.target.z);
      markerAge.current = 0;
    }

    // Daneben: beim ersten Bodenkontakt sofort auflösen („puff“) – kein
    // langes Herumrollen, dem man beim Verfehlen zusehen muss
    const onGround = events.some((e) => e.type === "bounce" && e.part === "ground");
    if ((onGround && ball.inside === null) || ballSettled(ball) || s.age > 4.5) {
      if (!s.landed) {
        s.landed = true;
        landThrow(bus.current, spec, {
          bin: null,
          clean: false,
          x: ball.p.x,
          near: ball.touched,
          props: s.touched.slice(),
        });
        // Lernhilfe: kurz zeigen, wohin der Wurf gezielt war (zu kurz / zu weit)
        markerAt.current.set(s.target.x, 0.03, s.target.z);
        markerAge.current = 0;
      }
      queueBurst(bus.current, {
        id: spec.id * 1000 + 7,
        x: ball.p.x,
        y: ball.p.y,
        z: ball.p.z,
        colors: ["#FFFFFF", "#E5E7EB", "#F3F4F6"],
        count: 7,
        power: 0.45,
        ring: false,
      });
      s.phase = "fade";
      s.p = 0;
    }
  };

  useFrame((state, rawDelta) => {
    const now = state.clock.elapsedTime;
    const started = __DEV__ ? performance.now() : 0;

    // Neue Würfe auf freie Plätze verteilen (sonst den ältesten abschließen)
    const queued = takeThrows(bus.current);
    for (const spec of queued) {
      let free = slots.findIndex((s) => !s.active);
      if (free === -1) {
        free = 0;
        slots.forEach((s, i) => {
          if (s.started < slots[free].started) free = i;
        });
        finish(free);
      }
      begin(free, spec, now);
    }

    const delta = Math.min(rawDelta, 0.05) * fx.current.timeScale;
    // Szenen-Uhr (bewegte Reifen): läuft genau wie die Wurf-Physik
    bus.current.clock += delta;

    // Markierung „letzter Wurf“ blendet aus
    const marker = markerRef.current;
    if (marker) {
      markerAge.current += rawDelta;
      const k = Math.min(markerAge.current / MARKER_TIME, 1);
      marker.visible = k < 1;
      if (k < 1) {
        marker.position.copy(markerAt.current);
        marker.scale.setScalar(0.8 + k * 0.5);
        markerMat.opacity = 0.7 * (1 - k);
      }
    }

    for (let i = 0; i < SLOTS; i++) {
      const s = slots[i];
      const g = groups.current[i];
      if (!s.active || !g || !s.spec) continue;
      const { hit } = s.spec;

      if (s.phase === "flight") {
        s.t = Math.min(s.t + delta / FLIGHT_TIME, 1);
        flightPoint(tmp, start, s.target, s.t, s.arc);
        g.position.copy(tmp);
        setLook(fx.current, tmp);
        const size = THREE.MathUtils.lerp(startScale, endScale, Math.min(s.t * 1.4, 1));
        // Abwurf: kurz in die Länge gezogen, dann zurück (wirkt kraftvoll)
        const kick = Math.max(0, 1 - s.t / 0.18);
        g.scale.set(size * (1 - 0.14 * kick), size * (1 + 0.28 * kick), size * (1 - 0.14 * kick));
        g.rotation.x += delta * 9;
        g.rotation.y += delta * 6;

        if (s.t >= 1) {
          if (s.counted) {
            s.counted = false;
            trackFlying(fx.current, -1);
          }
          if (!s.landed) {
            s.landed = true;
            landThrow(bus.current, s.spec);
          }
          s.p = 0;
          if (hit) {
            s.phase = "sink";
          } else {
            s.phase = "bounce";
            // Abprallen (falsche Tonne) Richtung Kamera
            s.vel.set((Math.random() - 0.5) * 1.2, 3.2, 2.6);
          }
        }
      } else if (s.phase === "physics") {
        stepPhysics(i, s, g, delta);
        if (!s.active) continue;
      } else if (s.phase === "sink") {
        s.p = Math.min(s.p + delta / 0.22, 1);
        g.position.set(s.target.x, s.target.y - s.p * 0.6, s.target.z);
        const sunk = endScale * (1 - s.p * 0.85);
        if (!fx.current.calm && itemMaterial(s.spec.item) === "metall") {
          // Metall (Dose, Alufolie …) wird beim Einwurf kurz zusammengedrückt: breiter und flacher
          const squash = Math.sin(Math.min(s.p * 2, 1) * Math.PI);
          g.scale.set(sunk * (1 + 0.3 * squash), sunk * (1 - 0.5 * squash), sunk * (1 + 0.3 * squash));
        } else {
          g.scale.setScalar(sunk);
        }
        g.rotation.y += delta * 4;
        if (s.p >= 1) s.phase = "fade";
      } else if (s.phase === "bounce") {
        s.vel.y -= 9.5 * delta;
        g.position.addScaledVector(s.vel, delta);
        g.rotation.x -= delta * 10;
        g.rotation.z += delta * 7;
        if (g.position.y <= 0.18 && s.vel.y < 0) {
          g.position.y = 0.18;
          if (Math.abs(s.vel.y) > 1.2) {
            s.vel.y *= -0.35;
            s.vel.x *= 0.6;
            s.vel.z *= 0.6;
          } else {
            s.phase = "fade";
            s.p = 0;
          }
        }
      } else {
        // Zielwurf daneben: kurzes, weiches „Puff“ (schrumpfen + leicht heben)
        const poof = !!s.spec.free && !hit;
        s.p = Math.min(s.p + delta / (hit ? 0.05 : poof ? 0.28 : 0.45), 1);
        if (!hit) g.scale.setScalar(endScale * (poof ? 1 - s.p * s.p : 1 - s.p));
        if (poof) g.position.y += delta * 0.6;
        if (s.p >= 1) {
          finish(i);
          continue;
        }
      }

      // Leuchtspur (nur im Flug; im Zielwurf bis zum ersten Anstoßen)
      const mesh = trails.current[i];
      if (!mesh) continue;
      const flying =
        s.phase === "flight" ||
        (s.phase === "physics" && !!s.ball && !s.ball.touched && s.ball.inside === null);
      if (!flying) {
        if (s.trailShown) {
          s.trailShown = false;
          hideTrail(i);
        }
        continue;
      }
      s.trail[s.head].copy(g.position);
      s.head = (s.head + 1) % TRAIL;
      const big = s.style === "fire" || s.style === "glow" || s.style === "komet";
      for (let k = 0; k < TRAIL; k++) {
        const idx = (s.head + k) % TRAIL;
        const wide = s.spec.juice ? (big ? 0.15 : 0.085) : big ? 0.09 : 0.06;
        sv.setScalar(0.03 + (k / TRAIL) * wide);
        m.compose(s.trail[idx], q, sv);
        mesh.setMatrixAt(k, m);
        mesh.setColorAt(k, trailColor(tint, s.style, k / TRAIL, fx.current.calm ? 0 : now, k));
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    if (__DEV__) {
      const ms = performance.now() - started;
      if (ms > 2) perfMark("würfe/physik", ms);
    }
  });

  return (
    <>
      <mesh
        ref={markerRef}
        geometry={MARKER_GEO}
        material={markerMat}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
      />
      {trailMats.map((mat, i) => (
        <instancedMesh
          key={`trail-${i}`}
          ref={(mesh) => {
            trails.current[i] = mesh;
          }}
          args={[TRAIL_GEO, mat, TRAIL]}
          frustumCulled={false}
          visible={false}
        />
      ))}
      {trailMats.map((_, i) => (
        <group
          key={`slot-${i}`}
          ref={(g) => {
            groups.current[i] = g;
          }}
          visible={false}
        />
      ))}
    </>
  );
});
