// Datei: components/game/grab-throw.tsx — Werfen wie im Hinterhof-Testlevel
//
// Gegenstand anfassen, ziehen, nach oben schnippen; vorher kreisen = Drall. Dazu Zielring, Drall-Anzeige
// und Deckel, die erst beim Anfassen aufgehen. Die Rechnung ist dieselbe wie im Testlevel
// (game/curve-throw.ts); der Zielring verrät nicht, welche Tonne richtig ist.

import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Animated, StyleSheet } from "react-native";
import { Gesture } from "react-native-gesture-handler";

import {
  addSample,
  createSwirl,
  curveOf,
  CURVE_STEER_REACH,
  flickSegment,
  hookOf,
  longOf,
  MIN_FLICK,
  snapOf,
  spinBoost,
  strokeLength,
  type Swirl,
} from "@/game/curve-throw";
import { JUICE_AIM_RING, JUICE_CURVE_HOOK, JUICE_PARALLEL_THROW, JUICE_SPIN_STEERS } from "@/game/juice";
import { type GameLayout } from "@/game/layout";
import { adaptiveIdeal, driftShot, flickShot, type FreeShot, FULL_SWIPE_SHARE } from "@/game/logic";

import { edgeShift, fingerPoint } from "./finger-point";
import { type AimGrade, AimRing, SpinMeter, spinStage } from "./hit-juice";
import { sfx } from "@/utils/sfx";
import { type BusRef, queueBurst, setHeld, type ThrowSpec } from "./scene-bus";
import { beginThrow, createThrowInput, releaseShot } from "./throw-input";

/** Kamera wie im Testlevel: weiter weg, damit man die Kulisse sieht. */
export const GRAB_LAYOUT = { sideMargin: 0.9, itemNdcY: -0.66, itemWidth: 0.2 };

export type GrabSpin = Pick<ThrowSpec, "from" | "curve" | "snap" | "long" | "aimShift">;

type Options = {
  layout: GameLayout;
  binXs: number[];
  width: number;
  height: number;
  bus: BusRef;
  /** Geste aus (Rundenende). */
  enabled: boolean;
  /** Darf der Gegenstand gerade angefasst werden? */
  canGrab: () => boolean;
  /** Klick, sobald der Zielring golden wird. */
  tick?: boolean;
  /** Pech-Hilfe nach Fehlwürfen in Folge. */
  assist: () => number | undefined;
  onThrow: (shot: FreeShot, spin: GrabSpin) => void;
};

export function useGrabThrow(options: Options) {
  const opts = useRef(options);
  useLayoutEffect(() => {
    opts.current = options;
  });

  const input = useRef(createThrowInput());
  const swirl = useRef<Swirl | null>(null);
  /** Hält der Finger still, kommt keine Bewegung an – dieser Takt lässt den Drall trotzdem ausklingen. */
  const holdAt = useRef<{ x: number; y: number } | null>(null);
  const holdTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopHold = useCallback(() => {
    if (holdTimer.current) clearInterval(holdTimer.current);
    holdTimer.current = null;
    holdAt.current = null;
  }, []);
  useEffect(() => stopHold, [stopHold]);

  const [lidsUp, setLidsUp] = useState(false);
  const [aimRing, setAimRing] = useState<{ bin: number; grade: AimGrade }>({ bin: 0, grade: 0 });
  /** Letzte Stufe des Zielrings – für den Klick beim Wechsel auf Gold. */
  const lastGrade = useRef<AimGrade>(0);
  const [spin, setSpin] = useState<{ stage: 0 | 1 | 2 | 3; dir: 1 | -1 }>({ stage: 0, dir: 1 });
  const [spinLeft] = useState(() => new Animated.Value(1));
  const spinStageRef = useRef(0);
  const spinPeak = useRef(0);
  const sparkAt = useRef(0);
  const sparkId = useRef(0);

  // Die Handler lesen Refs erst bei der Geste, nicht beim Zeichnen (wie in trick-round.tsx)
  /* eslint-disable react-hooks/refs, react-hooks/purity */
  const gesture = useMemo(() => {
    const point = (x: number, y: number) => fingerPoint(opts.current.layout, opts.current.width, opts.current.height, x, y);
    const showSpin = (curve: number) => {
      const stage = spinStage(curve);
      // Timing-Balken: Anteil des höchsten Dralls dieses Kreisens, der noch da ist
      spinPeak.current = stage === 0 ? 0 : Math.max(spinPeak.current, Math.abs(curve));
      spinLeft.setValue(spinPeak.current ? Math.abs(curve) / spinPeak.current : 0);
      if (stage === spinStageRef.current) return;
      const up = stage > spinStageRef.current;
      spinStageRef.current = stage;
      setSpin({ stage, dir: curve < 0 ? -1 : 1 });
      if (up && stage > 1) Haptics.impactAsync(stage === 3 ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    };
    /** Wohin ginge der Wurf, wenn man jetzt losließe? */
    const updateAimRing = (s: Swirl, now: number) => {
      const { layout, binXs, width, height } = opts.current;
      const fl = flickSegment(s, now);
      const sh0 = -fl.vy < MIN_FLICK ? null : flickShot(fl.dx, fl.dy, fl.vy, layout.binAngles, binXs, { ideal: adaptiveIdeal(input.current.flicks) });
      const spun = JUICE_SPIN_STEERS ? curveOf(s, now) : spinBoost(curveOf(s, now), fl.dx, fl.dy);
      const aimX = sh0 ? sh0.x - layout.item.position.x : 0;
      const drift = JUICE_SPIN_STEERS ? spun * CURVE_STEER_REACH : JUICE_CURVE_HOOK ? hookOf(spun, snapOf(fl.vy), longOf(strokeLength(s)), aimX) : 0;
      const last = s.samples[s.samples.length - 1];
      const shift = JUICE_PARALLEL_THROW ? fingerPoint(layout, width, height, last.x, last.y).x - layout.item.position.x + edgeShift(layout, width, height, last.x - fl.dx) : 0;
      const sh = sh0 && (drift || shift) ? driftShot(sh0, drift + shift, binXs) : sh0;
      const bin = sh ? (sh.binIndex ?? sh.rimIndex) : null;
      // weiß = irgendeine Tonne, gold = Mitte, grau = daneben – nie „richtig/falsch“
      const grade: AimGrade = !sh || bin === null ? 0 : sh.binIndex != null ? (sh.perfect ? 3 : 2) : 1;
      if (opts.current.tick && grade === 3 && lastGrade.current !== 3) {
        Haptics.selectionAsync().catch(() => undefined);
        sfx("tap", { volume: 0.25 });
      }
      lastGrade.current = grade;
      setAimRing((a) => (a.grade === grade && (grade === 0 || a.bin === bin) ? a : { bin: bin ?? a.bin, grade }));
    };

    const grab = (x: number, y: number) => {
      const { layout, width, bus, canGrab } = opts.current;
      if (!canGrab()) return;
      // Man muss den Gegenstand selbst anfassen
      const at = layout.item.screen;
      if (Math.hypot(x - at.x, y - at.y) > width * 0.28) return;
      swirl.current = createSwirl(x, y, Date.now());
      lastGrade.current = 0;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
      beginThrow(input.current, Date.now());
      setLidsUp(true);
      setHeld(bus.current, { ...point(x, y), curve: 0 });
      stopHold();
      holdAt.current = { x, y };
      holdTimer.current = setInterval(() => {
        const sw = swirl.current;
        const pos = holdAt.current;
        if (!sw || !pos) return;
        const c = curveOf(sw, Date.now());
        showSpin(c);
        setHeld(opts.current.bus.current, { ...point(pos.x, pos.y), curve: c });
      }, 60);
    };

    const move = (x: number, y: number) => {
      const s = swirl.current;
      if (!s) return;
      const { bus } = opts.current;
      const now = Date.now();
      const had = curveOf(s, now);
      addSample(s, x, y, now);
      const curve = curveOf(s, now);
      const p = point(x, y);
      holdAt.current = { x, y };
      setHeld(bus.current, { ...p, curve });
      showSpin(curve);
      if (JUICE_AIM_RING) updateAimRing(s, now);
      if (curve && !had) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
      // Funkeln zeigt: jetzt hat er Drall
      if (curve && now - sparkAt.current > 140) {
        sparkAt.current = now;
        queueBurst(bus.current, { id: 900000 + ++sparkId.current, ...p, colors: ["#FFD54A", "#FFFFFF"], count: 5, power: 0.35, ring: false });
      }
    };

    const drop = () => {
      const s = swirl.current;
      if (!s) return;
      swirl.current = null;
      stopHold();
      showSpin(0);
      const { layout, binXs, width, height, bus, assist, onThrow } = opts.current;
      setHeld(bus.current, null);
      setAimRing((a) => (a.grade ? { bin: a.bin, grade: 0 } : a));
      const last = s.samples[s.samples.length - 1];
      const flick = flickSegment(s, Date.now());
      const shot =
        -flick.vy < MIN_FLICK
          ? null
          : releaseShot(input.current, flick.dx, flick.dy, flick.vy, {
              full: height * FULL_SWIPE_SHARE,
              binAngles: layout.binAngles,
              binXs,
              assist: assist(),
            });
      // Nicht geschnippt: zurück auf den Platz, Deckel wieder zu
      if (!shot) {
        setLidsUp(false);
        return;
      }
      // Abwurf dort, wo losgelassen wurde (nicht höher als die Bildmitte)
      const from = fingerPoint(layout, width, height, last.x, Math.max(last.y, height * 0.58));
      const curve = (JUICE_SPIN_STEERS ? curveOf(s, Date.now()) : spinBoost(curveOf(s, Date.now()), flick.dx, flick.dy)) || undefined;
      const aimShift = JUICE_PARALLEL_THROW ? edgeShift(layout, width, height, last.x - flick.dx) : 0;
      onThrow(shot, { from, curve, snap: snapOf(flick.vy), long: longOf(strokeLength(s)), aimShift });
    };

    return Gesture.Pan()
      .enabled(options.enabled)
      .runOnJS(true)
      .minDistance(0)
      .onBegin((e) => grab(e.x, e.y))
      .onUpdate((e) => move(e.x, e.y))
      .onFinalize(drop);
  }, [options.enabled, spinLeft, stopHold]);
  /* eslint-enable react-hooks/refs, react-hooks/purity */

  const { layout } = options;
  const overlay = (
    <>
      {spin.stage > 0 && (
        <SpinMeter x={layout.item.screen.x} y={layout.item.screen.y - 130} stage={spin.stage as 1 | 2 | 3} dir={spin.dir} left={spinLeft} />
      )}
      {JUICE_AIM_RING && aimRing.grade > 0 && layout.binTops[aimRing.bin] && (
        <AimRing x={layout.binTops[aimRing.bin].x} y={layout.binTops[aimRing.bin].y} grade={aimRing.grade} />
      )}
    </>
  );

  /** Deckel zu – nicht, solange schon der nächste Gegenstand in der Hand ist. */
  const closeLids = () => {
    if (!swirl.current) setLidsUp(false);
  };
  return { gesture, overlay, lidsUp, closeLids };
}

/** Himmelfarbe über der Szene, bis der Hinterhof steht – dann weich weg (kein Aufblitzen). */
export function useSkyCover(active: boolean) {
  const [cover] = useState(() => new Animated.Value(1));
  const [covered, setCovered] = useState(active);
  /** Die Szene wird gerade aufgedeckt – erst jetzt gehören Anzeigen darüber. */
  const [revealed, setRevealed] = useState(!active);
  const onShown = useCallback(() => {
    setRevealed(true);
    Animated.timing(cover, { toValue: 0, duration: 260, useNativeDriver: true }).start(() => setCovered(false));
  }, [cover]);
  useEffect(() => {
    // Falls die Meldung der Szene ausbleibt, nie verdeckt hängen bleiben
    // (die Szene wartet auf ihre Texturen – etwas Luft lassen)
    const id = setTimeout(onShown, 3500);
    return () => clearTimeout(id);
  }, [onShown]);
  const element = covered ? (
    // lässt Tipper durch – das X (Runde verlassen) muss immer gehen
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "#8CCBEF", opacity: cover }]} />
  ) : null;
  return { element, onShown, revealed };
}
