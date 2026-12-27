// Datei: components/game/trick-round.tsx — ein Trickwurf-Level
// (Route: app/runde.tsx mit mode=trick)
//
// Werfen wie im Zielwurf (schnell wischen = Tempo, halten = Flugbahn),
// dazu Reifen aus game/trick-levels.ts. Ein Wurf zur
// Zeit: der nächste Gegenstand kommt erst nach der Landung – so ist klar,
// welcher Wurf was ausgelöst hat. Kein Zufall in der Physik: gleicher Wurf,
// gleiches Ergebnis. Beim Halten zeigt eine Vorschau die ersten ~60 % des Flugs.
import { BACKYARD_BINS, type BinDef, getItemsForBins, STANDARD_BINS } from "@/game/bins";
import { CURVE_STEER_REACH, addSample, createSwirl, curveOf, flickSegment, MIN_FLICK, hookOf, longOf, powerOf, snapOf, spinBoost, strokeLength, type Swirl } from "@/game/curve-throw";
import { computeLayout, shotLanding } from "@/game/layout";
import {
  adaptiveIdeal,
  driftShot,
  type FreeShot,
  flickShot,
  FULL_SWIPE_SHARE,
  pickItem,
  recentLimit,
} from "@/game/logic";
import { itemMass, itemMaterial, MASS_FEEL } from "@/game/item-mass";
import {
  bankedOff,
  bonusMet,
  hasWind,
  levelColliders,
  meetsRequirement,
  starsFor,
  BACKYARD_LEVELS, BACKYARD_PREVIEW, TRICK_LEVELS,
  type TrickLevel,
} from "@/game/trick-levels";
import { type Item } from "@/constants/items";
import { Spacing } from "@/constants/theme";
import { IconButton } from "@/components/ui/icon-button";
import { useAppSettings, useAppTheme, useI18n } from "@/providers/app-settings";
import { preloadSfx, refreshSfxSetting, sfx, sfxMaterial, sfxTrail } from "@/utils/sfx";
import { newlyUnlocked, type Progress, unlockMessageKey, usableSkin, usableTrail } from "@/game/rewards";
import { dailyBoard, submitScore, trickScore } from "@/utils/leaderboard";
import {
  getRewardProgress,
  getBinSkin,
  getTrail,
  getTrickStars,
  saveTrickDaily,
  saveTrickStars,
} from "@/utils/storage";
import * as Haptics from "expo-haptics";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AccessibilityInfo, Animated, Share, StyleSheet, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ResultScreen } from "@/components/game/result-screen";
import { setPreviewBest } from "@/game/preview-best";

import { cancelSlowMotion, createFx, hitStop, punch, shake } from "./fx";
import { MATERIAL_BURST, MATERIAL_SPARKS, SceneCanvas } from "./game-round";
import { preloadWorldScene, TRICK_LAYOUT, TRICK_SCENE } from "./world-scene";
import {
  BinNameTags,
  FloatingText,
  type FloatText,
  ItemCard,
  TipCard,
  TrickHud,
  TrickResult,
} from "./hud";
import { slideOf } from "./items";
import { edgeShift, fingerPoint } from "./finger-point";
import { BackyardHud, HitSign, ItemPill } from "./backyard-hud";
import { type AimGrade, AimRing, SpinMeter, spinStage, HitRings, type HitTier, hitTier, MissRing } from "./hit-juice";
import { JUICE_AIM_RING, JUICE_CRISP, JUICE_CURVE_DEBUG, JUICE_CURVE_HOOK, JUICE_HIT_TIERS, JUICE_PARALLEL_THROW, JUICE_SOFT_RIM, JUICE_SPIN_STEERS, JUICE_THROW_FX } from "@/game/juice";
import { useLater } from "./round-hooks";
import { useTips } from "./tips";
import {
  beginThrow,
  createThrowInput,
  FLICK_SPEED,
  previewShot,
  releaseShot,
  stepClick,
} from "./throw-input";
import {
  createBus,
  type LandOutcome,
  queueBinEvent,
  queueBurst,
  queueThrow,
  setLandHandler,
  setPreview,
  setHeld,
  setShotGuide,
  setBinSkin,
  setTrail,
  type ThrowSpec,
} from "./scene-bus";

export function TrickRound({
  level,
  onExit,
  onNext,
  onRetry,
  daily = false,
  random = false,
}: {
  level: TrickLevel;
  onExit: () => void;
  onNext: () => void;
  onRetry: () => void;
  /** Tages-Trick: eigene Wertung, kein „Nächstes Level“. */
  daily?: boolean;
  /** Zufalls-Trick: zählt nicht für Sterne, Belohnungen oder Rangliste. */
  random?: boolean;
}) {
  const isLast =
    !random && (daily || level.id === TRICK_LEVELS[TRICK_LEVELS.length - 1].id || level.id === BACKYARD_LEVELS[BACKYARD_LEVELS.length - 1].id);
  /** Nummer 1…3 eines Hinterhof-Levels (0 = keins). */
  const yardNo = BACKYARD_LEVELS.findIndex((l) => l.id === level.id) + 1;
  /** Hinterhof-Level mit Nachfolger: Ergebnis bietet „Weiter“. */
  const canGoOn = yardNo > 0 && yardNo < BACKYARD_LEVELS.length && !daily && !random;
  const insets = useSafeAreaInsets();
  const { scheme } = useAppTheme();
  const { t, lang, itemName, itemFact } = useI18n();
  const { reduceMotion } = useAppSettings();
  const fx = useRef(createFx());
  const bus = useRef(createBus());
  useEffect(() => {
    fx.current.calm = reduceMotion;
  }, [reduceMotion]);

  const backyard = level.scene === "hinterhof";
  const bins: BinDef[] = backyard ? BACKYARD_BINS : STANDARD_BINS;
  // Entwurfs-Level: Deckel zu, bis der Finger zum Wurf ansetzt (offen wie sonst beim Werfen)
  const [lidsUp, setLidsUp] = useState(false);
  const series = level.series ?? 0;
  const pool = useMemo(() => getItemsForBins(series > 0 ? bins : [bins[level.target]]), [series, bins, level.target]);
  const { width: screenW, height: screenH } = useWindowDimensions();
  const layout = useMemo(
    // Entwurfs-Level: Kamera weiter weg, damit man die Kulisse sieht
    () => computeLayout(screenW, screenH, bins.length, backyard ? TRICK_LAYOUT : {}),
    [screenW, screenH, bins.length, backyard],
  );
  const binXs = useMemo(() => layout.bins.map((b) => b.x), [layout]);
  const trick = useMemo(
    () => ({
      props: level.props,
      colliders: levelColliders(level),
      binSlide:
        level.binSlide || level.binFlap
          ? { bin: level.target, slide: level.binSlide, flap: level.binFlap, flapAll: level.flapAll, slideAll: level.slideAll }
          : undefined,
    }),
    [level],
  );
  /** Gewicht im Trickmodus: gleicher Bogen (die Reifen hängen an der Wurfkurve),
   *  aber leichte Sachen treibt der Wind weiter ab. */
  const feelOf = (it: Item) => ({ loft: 1, drift: MASS_FEEL[itemMass(it)].drift });

  // Nur Gegenstände der Zieltonne, ohne direkte Wiederholung: jeder Wurf ist
  // ein Trick (Nutzer, 29.10.: keine Köder, kein Auswählen). Sortiert wird
  // über die Hindernisse – wer abprallt, kann in einer falschen Tonne landen.
  // (veränderliche Listen wie der „picker“ der Spielrunde – dürfen beim ersten Render gelesen werden)
  const [recent] = useState<string[]>(() => []);
  const draw = useCallback(() => {
    const item = pickItem(pool, () => 1, recent);
    if (item) {
      recent.push(item.name);
      while (recent.length > recentLimit(pool.length)) recent.shift();
    }
    return item;
  }, [pool, recent]);
  const [item, setItemState] = useState<Item | null>(draw);
  // Serie: Zieltonne ist die des aktuellen Gegenstands (bleibt bis zum nächsten Gegenstand stehen)
  const [lastItem, setLastItem] = useState<Item | null>(item);
  const targetIdx = series > 0 && lastItem ? Math.max(0, bins.findIndex((b) => b.category === lastItem.category)) : level.target;
  const target = bins[targetIdx];
  // Alle Modelle vorab aufbauen (sonst ruckelt der erste)
  const [warmItems] = useState(() => pool);
  const itemRef = useRef<Item | null>(item);
  const setItem = useCallback((next: Item | null) => {
    itemRef.current = next;
    if (next) setLastItem(next);
    setPreview(bus.current, next);
    setItemState(next);
  }, []);
  useLayoutEffect(() => {
    setPreview(bus.current, itemRef.current);
  }, []);

  const busy = useRef(false);
  /** Zuletzt geworfener Gegenstand (ein Wurf zur Zeit). */
  const thrownRef = useRef<Item | null>(null);
  const done = useRef(false);
  const ids = useRef(0);
  /** Wurf-Eingabe: schnell wischen oder halten (Vorschau). */
  const input = useRef(createThrowInput());
  // Test-Level: Gegenstand greifen, drehen, schnippen (game/curve-throw.ts)
  const swirl = useRef<Swirl | null>(null);
  /** Hält der Finger still, kommt keine Bewegung an – dieser Takt lässt den Drall trotzdem ausklingen. */
  const holdAt = useRef<{ x: number; y: number } | null>(null);
  const holdTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopHold = () => {
    if (holdTimer.current) clearInterval(holdTimer.current);
    holdTimer.current = null;
    holdAt.current = null;
  };
  useEffect(() => stopHold, []);
  const thrownCurve = useRef(0);
  // Hinterhof: das gemalte Bild (genau wie der Szenen-Hintergrund) liegt davor, bis Szene und Bild geladen sind –
  // dann blenden nur Tonnen und Gegenstand weich ein, der Hintergrund bleibt stehen (Nutzer 15.12.)
  const [cover] = useState(() => new Animated.Value(1));
  const [covered, setCovered] = useState(backyard);
  const showScene = useCallback(() => {
    void preloadWorldScene(TRICK_SCENE).then(() =>
      Animated.timing(cover, { toValue: 0, duration: 260, useNativeDriver: true }).start(() => setCovered(false)),
    );
  }, [cover]);
  useEffect(() => {
    // Falls die Meldung der Szene ausbleibt, nie verdeckt hängen bleiben
    // (die Szene wartet auf ihre Texturen – etwas Luft lassen)
    const id = setTimeout(showScene, 3500);
    return () => clearTimeout(id);
  }, [showScene]);
  // Spin-Anzeiger (Stufe 0–3 + Richtung), nur bei Stufenwechsel neu gezeichnet
  const [spin, setSpin] = useState<{ stage: 0 | 1 | 2 | 3; dir: 1 | -1 }>({ stage: 0, dir: 1 });
  const spinStageRef = useRef(0);
  const spinPeak = useRef(0);
  const [spinLeft] = useState(() => new Animated.Value(1));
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
  const sparkAt = useRef(0);
  const attemptsRef = useRef(0);
  /** Serie (Test-Level 2): Würfe, Treffer, Serie und beste Serie. */
  const seriesRef = useRef({ thrown: 0, hits: 0, streak: 0, best: 0 });
  const [streak, setStreak] = useState(0);
  const [hitId, setHitId] = useState(0);
  /** Angezeigter Versuch: der laufende bzw. der nächste nach einem Fehlwurf. */
  const [attempt, setAttempt] = useState(1);
  const [floats, setFloats] = useState<FloatText[]>([]);
  const [hit, setHit] = useState(false);
  const [tier, setTier] = useState<HitTier | null>(null);
  const [aimRing, setAimRing] = useState<{ bin: number; grade: AimGrade }>({ bin: 0, grade: 0 });
  const [miss, setMiss] = useState<{ id: number; x: number; y: number; near: boolean } | null>(null);
  const [result, setResult] = useState<{
    stars: number;
    attempts: number;
    bonus: boolean;
    unlocked?: string;
    fact?: { name: string; text: string };
  } | null>(null);
  const [hasThrown, setHasThrown] = useState(false);
  const later = useLater();
  // Einführung: je Hindernis einmal erklären; Halten-Tipp nach Fehlwürfen ohne Vorschau
  const tips = useTips();
  const showTip = tips.show;
  // Belohnungen: gewählte Spur, Fortschritt und bisherige Sterne dieses Levels
  const rewardProgress = useRef<Progress>({ stars: 0, level: 0 });
  const levelStars = useRef(0);
  useEffect(() => {
    Promise.all([getTrail(), getRewardProgress(), getTrickStars(), getBinSkin()])
      .then(([id, progress, stars, skin]) => {
        rewardProgress.current = progress;
        levelStars.current = stars[level.id] ?? 0;
        setTrail(bus.current, usableTrail(id, progress));
        setBinSkin(bus.current, usableSkin(skin, progress));
      })
      .catch(() => undefined);
  }, [level.id]);
  const heldEver = useRef(false);
  const missesNoHold = useRef(0);
  useEffect(() => {
    const has = (kind: string) => level.props.some((p) => p.kind === kind);
    const ring = level.props.find((p) => p.kind === "ring");
    const motion = ring?.kind === "ring" ? ring.motion : undefined;
    const id = has("trampoline")
      ? "trampoline"
      : has("board")
      ? "board"
      : level.binFlap
        ? "flap"
        : hasWind(level)
      ? "wind"
      : level.binSlide
        ? "movingBin"
        : has("sign")
          ? "sign"
          : has("lamp")
          ? "lamp"
          : has("fence")
          ? "fence"
          : has("windmill")
          ? "windmill"
          : motion?.kind === "spin"
            ? "spin"
            : motion
              ? "movingRing"
              : "stars";
    const timer = setTimeout(() => showTip(id), 900);
    return () => clearTimeout(timer);
  }, [level, showTip]);

  useEffect(() => {
    refreshSfxSetting();
    preloadSfx();
  }, []);

  const float = useCallback((text: string, x: number, y: number, color = "#FFFFFF") => {
    setFloats((f) => [...f.slice(-4), { id: ++ids.current, x, y, text, color }]);
    // VoiceOver: schwebende Rückmeldungen auch vorlesen (ohne Zierzeichen)
    const spoken = text.replace(/[★☆✨✓👆]/gu, "").trim();
    if (spoken) AccessibilityInfo.announceForAccessibility(spoken);
  }, []);

  /** Welt-x → Bildschirm-x (zwischen den Tonnen linear). */
  const screenX = (worldX: number) => {
    const first = layout.binTops[0];
    const last = layout.binTops[layout.binTops.length - 1];
    const x0 = binXs[0];
    const x1 = binXs[binXs.length - 1];
    const k = x1 !== x0 ? (worldX - x0) / (x1 - x0) : 0.5;
    return Math.min(Math.max(first.x + k * (last.x - first.x), 60), screenW - 60);
  };

  const throwShot = (shot: FreeShot, spin?: Pick<ThrowSpec, "from" | "curve" | "snap" | "long" | "aimShift">) => {
    const current = itemRef.current;
    if (!current || busy.current || done.current) return;
    busy.current = true;
    thrownRef.current = current;
    // Versuch zählt nur für Gegenstände der Zieltonne (falsch Sortiertes zählt bei der Landung)
    if (series > 0) {
      seriesRef.current.thrown += 1;
      setAttempt(seriesRef.current.thrown);
    } else if (current.category === target.category) {
      attemptsRef.current += 1;
      setAttempt(attemptsRef.current);
    }
    if (!hasThrown) setHasThrown(true);
    cancelSlowMotion(fx.current);
    const spec: ThrowSpec = {
      id: ++ids.current,
      item: current,
      binIndex: -1,
      hit: false,
      perfect: false,
      glow: false,
      land: shotLanding(layout, shot),
      strength: shot.strength,
      feel: feelOf(current),
      free: { accept: bins.map((b) => b.category === current.category), center: shot.perfect && !spin?.curve },
      ...spin,
    };
    thrownCurve.current = spin?.curve ?? 0;
    // Mehr Wumms (nur Hinterhof, rein optisch): Drall färbt die Spur, am Abwurf Staub und ein kurzer Ruck
    const juicy = JUICE_THROW_FX && backyard;
    const stage = juicy ? spinStage(spec.curve ?? 0) : 0;
    if (juicy) {
      spec.juice = true;
      spec.glow = stage === 1 || stage === 2;
      spec.fire = stage === 3;
    }
    spec.crisp = JUICE_CRISP && backyard;
    spec.softRim = JUICE_SOFT_RIM && backyard;
    queueThrow(bus.current, spec);
    if (juicy && spec.from && !fx.current.calm) {
      queueBurst(bus.current, {
        id: ++ids.current,
        ...spec.from,
        colors: stage === 3 ? ["#FF6A2E", "#FFC12E", "#FFFFFF"] : stage > 0 ? ["#FFC12E", "#FFF3B0", "#FFFFFF"] : ["#FFFFFF", "#E8E0CF"],
        count: 10 + stage * 6,
        power: 0.55 + stage * 0.15,
        ring: false,
      });
      shake(fx.current, 0.01 + stage * 0.006);
    }
    // Ein Wurf zur Zeit: der nächste Gegenstand erst nach der Landung
    setItem(null);
    sfx("throw");
    sfxTrail(bus.current.trail, "throw");
    Haptics.impactAsync(stage >= 2 ? Haptics.ImpactFeedbackStyle.Heavy : juicy ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  };

  /** Serie: nach dem letzten Wurf Ergebnis zeigen, sonst nächster Gegenstand. */
  const endOrNext = () => {
    const s = seriesRef.current;
    if (s.thrown < series) {
      next();
      return;
    }
    done.current = true;
    const stars = s.hits >= 9 ? 3 : s.hits >= 7 ? 2 : s.hits >= 5 ? 1 : 0;
    // Beste Sterne der Serie merken (mehr Sterne bei einem weiteren Versuch → überschreibt)
    if (!random) saveTrickStars(level.id, stars).catch(() => undefined);
    setResult({ stars, attempts: s.hits, bonus: s.best >= 3 });
  };

  /** Läuft gerade eine Treffer-Feier, die man wegtippen kann? */
  const skipRef = useRef<{ at: number; go: () => void } | null>(null);
  /** `run` nach `ms` – oder früher, wenn man tippt (frühestens nach 250 ms, damit man den Treffer sieht). */
  const afterCheer = (run: () => void, ms: number) => {
    const cheer = {
      at: Date.now(),
      go: () => {
        if (skipRef.current !== cheer) return;
        skipRef.current = null;
        run();
      },
    };
    skipRef.current = cheer;
    later(cheer.go, ms);
  };

  /** Dazu je Material: Glas splittert, Papier flattert, Metall sprüht Funken. */
  const materialBurst = () => {
    const thrown = thrownRef.current;
    if (!thrown) return;
    const material = itemMaterial(thrown);
    queueBurst(bus.current, {
      id: ++ids.current,
      x: layout.bins[targetIdx].x,
      y: 1.85,
      z: layout.bins[targetIdx].z + 0.15,
      colors: MATERIAL_SPARKS[material],
      count: 16,
      power: 1,
      ring: false,
      style: MATERIAL_BURST[material],
    });
  };

  /** Treffer in der Serie: gleiche Effekte wie beim Level-Ende, aber es geht weiter. */
  const seriesHit = (clean: boolean, banked: boolean, via?: string | null) => {
    const s = seriesRef.current;
    s.hits += 1;
    s.streak += 1;
    s.best = Math.max(s.best, s.streak);
    setStreak(s.streak);
    setAttempt(Math.min(s.thrown + 1, series));
    const tr = hitTier({ clean, curved: !!thrownCurve.current, banked, via });
    const idx = ["hit", "clean", "swish", "wow"].indexOf(tr);
    setTier(tr);
    setHitId((n) => n + 1);
    setHit(true);
    queueBinEvent(bus.current, targetIdx, JUICE_CRISP ? (tr === "wow" ? "gulpWow" : "gulp") : tr === "wow" ? "wow" : "perfect");
    queueBurst(bus.current, {
      id: ++ids.current,
      x: layout.bins[targetIdx].x,
      y: 1.75,
      z: layout.bins[targetIdx].z + 0.1,
      colors: ["#FFD54A", "#FFFFFF", target.colorLight, "#FFB300"],
      count: tr === "hit" ? 16 : 32,
      power: tr === "hit" ? 1 : 1.3,
      ring: true,
    });
    materialBurst();
    // Großer Moment: „Krass“ oder der letzte Wurf der Serie sitzt
    if (tr === "wow" || s.thrown + 1 >= series) punch(fx.current, 550);
    hitStop(fx.current, tr === "hit" ? 40 : 90);
    shake(fx.current, 0.015 + 0.01 * idx);
    // Je besser der Treffer und je länger die Serie, desto höher der Ton
    // Serie hörbar: je Treffer in Folge ein Halbton höher (bis +7), bessere Treffer noch etwas heller
    sfx("perfect", { rate: JUICE_CRISP ? 2 ** (Math.min(s.streak - 1, 7) / 12) * (1 + 0.03 * idx) : 1 + 0.07 * idx + Math.min(0.2, s.streak * 0.02) });
    if (clean) sfx("swish");
    if (thrownRef.current) {
      sfxMaterial(itemMaterial(thrownRef.current));
      sfxTrail(bus.current.trail, "hit");
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    afterCheer(() => {
      setHit(false);
      endOrNext();
    }, 900);
  };

  /** Geschafft; `clean` = ohne jede Berührung hinein (Swish), `banked` = übers Schild. */
  const succeed = (clean: boolean, banked: boolean, via?: string | null) => {
    if (series > 0) {
      seriesHit(clean, banked, via);
      return;
    }
    done.current = true;
    setHit(true);
    if (JUICE_HIT_TIERS && backyard) setTier(hitTier({ clean, curved: !!thrownCurve.current, banked, via }));
    const attempts = attemptsRef.current;
    const bonus = bonusMet(level.bonus, { attempts, clean, banked });
    const stars = starsFor(attempts, bonus);
    // Nur das alte Test-Level (99) zählt nicht; Hinterhof-Level 1–3 speichern ihre besten Sterne (Nutzer 24.12.)
    const preview = level.id === BACKYARD_PREVIEW.id;
    if (preview) setPreviewBest(stars);
    if (!random && !preview) (daily ? saveTrickDaily(stars) : saveTrickStars(level.id, stars)).catch(() => undefined);
    // Tages-Trick: Rangliste (mehr Sterne, dann weniger Versuche)
    if (daily && !random) submitScore(dailyBoard("tagestrick"), trickScore(stars, attempts)).catch(() => undefined);
    // Neue Belohnung (Spur/Sticker) durch die Sterne? (Tages-Trick zählt nicht)
    const before = rewardProgress.current;
    const gained = daily || random || preview ? 0 : Math.max(0, stars - levelStars.current);
    const unlocked = newlyUnlocked(before, { ...before, stars: before.stars + gained })[0];
    const top = layout.binTops[targetIdx];
    const tierNow = JUICE_HIT_TIERS && backyard ? hitTier({ clean, curved: !!thrownCurve.current, banked, via }) : null;
    queueBinEvent(bus.current, targetIdx, JUICE_CRISP && backyard ? (tierNow === "wow" ? "gulpWow" : "gulp") : tierNow === "wow" ? "wow" : "perfect");
    queueBurst(bus.current, {
      id: ++ids.current,
      x: layout.bins[targetIdx].x,
      y: 1.75,
      z: layout.bins[targetIdx].z + 0.1,
      colors: ["#FFD54A", "#FFFFFF", target.colorLight, "#FFB300"],
      count: 32,
      power: 1.3,
      ring: true,
    });
    materialBurst();
    // Level geschafft ohne Berührung oder mit Kurve/Bande: großer Moment
    if (clean || banked || !!thrownCurve.current) punch(fx.current, 600);
    hitStop(fx.current, 90);
    shake(fx.current, 0.035);
    // Je besserer Treffer, desto höher der Ton (Stufen: Treffer < Sauber < Swish < Krass)
    sfx("perfect", tierNow ? { rate: 1 + 0.07 * ["hit", "clean", "swish", "wow"].indexOf(tierNow) } : {});
    sfx("swish");
    if (thrownRef.current) {
      sfxMaterial(itemMaterial(thrownRef.current));
      sfxTrail(bus.current.trail, "hit");
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    float("★".repeat(stars), top.x, top.y, "#FFD54A");
    // Swish: ohne Berührung (Reifen durchfliegen zählt nicht als Berührung)
    if (thrownCurve.current) later(() => float(t("trick.curve"), top.x, top.y + 40, "#FFD54A"), 250);
    else if (clean) later(() => float(t("trick.swish"), top.x, top.y + 40, "#FFFFFF"), 250);
    else if (banked) later(() => float(t("trick.bank"), top.x, top.y + 40, "#FFFFFF"), 250);
    // „Wusstest du?“ zum geworfenen Gegenstand
    const thrown = thrownRef.current;
    const fact = thrown ? itemFact(thrown) : undefined;
    const tip = thrown && fact ? { name: itemName(thrown), text: fact } : undefined;
    const show = () => setResult({ stars, attempts, bonus, unlocked: unlocked && t(unlockMessageKey(unlocked), { name: t(unlocked.name) }), fact: tip });
    if (JUICE_CRISP && backyard) afterCheer(show, 1000);
    else later(show, 1000);
  };

  /** Zielring: wohin ginge der Wurf, wenn man jetzt losließe? (ändert den State nur bei Wechsel) */
  const updateAimRing = (s: Swirl, now: number) => {
    const fl = flickSegment(s, now);
    const sh0 = -fl.vy < MIN_FLICK ? null : flickShot(fl.dx, fl.dy, fl.vy, layout.binAngles, binXs, { ideal: adaptiveIdeal(input.current.flicks) });
    // Drall versetzt die Landung: der Ring zeigt, wo er mit dem jetzigen Drall ankäme
    const spun = JUICE_SPIN_STEERS ? curveOf(s, now) : spinBoost(curveOf(s, now), fl.dx, fl.dy);
    const aimX = sh0 ? sh0.x - layout.item.position.x : 0;
    const drift = JUICE_SPIN_STEERS ? spun * CURVE_STEER_REACH : JUICE_CURVE_HOOK ? hookOf(spun, snapOf(fl.vy), longOf(strokeLength(s)), aimX) : 0;
    // Seitlich gezogen wandert das Ziel mit (Parallelwurf)
    const last = s.samples[s.samples.length - 1];
    const shift = JUICE_PARALLEL_THROW ? fingerPoint(layout, screenW, screenH, last.x, last.y).x - layout.item.position.x + edgeShift(layout, screenW, screenH, last.x - fl.dx) : 0;
    const sh = sh0 && (drift || shift) ? driftShot(sh0, drift + shift, binXs) : sh0;
    const bin = sh ? (sh.binIndex ?? sh.rimIndex) : null;
    // Serie: der Ring darf nicht verraten, welche Tonne richtig ist – nur wie mittig der Wurf ginge
    const right = series > 0 ? sh?.binIndex != null : sh?.binIndex === targetIdx;
    const grade: AimGrade = !sh || bin === null ? 0 : right ? (sh.perfect ? 3 : 2) : 1;
    setAimRing((a) => (a.grade === grade && (grade === 0 || a.bin === bin) ? a : { bin: bin ?? a.bin, grade }));
  };

  /** Nächster Wurf: neuer Gegenstand der Zieltonne. */
  const next = () => {
    if (!done.current) {
      setItem(draw());
      setLidsUp(false);
    }
  };

  const handleLand = (_id: number, outcome?: LandOutcome) => {
    busy.current = false;
    const bin = outcome?.bin ?? null;
    const y = layout.binTops[0].y;
    if (bin === targetIdx && meetsRequirement(level, outcome?.props ?? [])) {
      succeed(!!outcome?.clean, bankedOff(level, outcome?.props ?? []), outcome?.via);
      return;
    }
    if (series > 0) {
      seriesRef.current.streak = 0;
      setStreak(0);
    }
    if (bin === targetIdx) {
      // In der richtigen Tonne – aber ohne den verlangten Trick
      const needsSign = level.requires.some((i) => level.props[i]?.kind === "sign");
      const passed = outcome?.props ?? [];
      const needsBoard = level.requires.some((i) => level.props[i]?.kind === "board" && !passed.includes(i));
      // Durch ein anderes Loch der Torwand geflogen (das einer anderen Tonne)
      const otherHole = passed.some((i) => level.props[i]?.kind === "board" && !level.requires.includes(i));
      const needsTrampoline = level.requires.some(
        (i) => level.props[i]?.kind === "trampoline" && !(outcome?.props ?? []).includes(i),
      );
      const rings = level.requires.filter((i) => level.props[i]?.kind === "ring").length;
      float(
        t(
          needsTrampoline
            ? "trick.noTrampoline"
            : needsBoard
              ? otherHole
                ? "trick.otherHole"
                : "trick.noBoard"
              : needsSign
              ? "trick.noSign"
              : rings > 1
                ? "trick.noTrickBoth"
                : "trick.noTrick",
        ),
        screenX(binXs[bin]),
        y,
      );
      sfx("plop");
    } else if (bin !== null) {
      queueBinEvent(bus.current, bin, "reject");
      if (JUICE_HIT_TIERS && backyard) setMiss({ id: ++ids.current, x: screenX(binXs[bin]), y: layout.binTops[bin].y, near: false });
      // Abgeprallt oder verfehlt in eine andere Tonne: sagen, wohin es gehört,
      // und die Zieltonne kurz hüpfen lassen (Sortier-Lernmoment)
      float(t("trick.belongsIn", { bin: t(target.labelKey) }), screenX(binXs[bin]), y);
      later(() => queueBinEvent(bus.current, targetIdx, "peek"), 250);
      sfx("plop");
    } else {
      const text = outcome?.near ? t("game.near") : t("game.miss");
      if (JUICE_HIT_TIERS && backyard) setMiss({ id: ++ids.current, x: screenX(outcome?.x ?? 0), y, near: !!outcome?.near });
      float(text, screenX(outcome?.x ?? 0), y);
      sfx("plop");
    }
    setAttempt(series > 0 ? Math.min(seriesRef.current.thrown + 1, series) : attemptsRef.current + 1);
    // Zweimal daneben, nie gehalten: zeigen, dass Halten die Flugbahn zeigt
    if (!backyard && !heldEver.current && ++missesNoHold.current >= 2) tips.show("hold");
    later(series > 0 ? endOrNext : next, JUICE_CRISP && backyard ? 150 : 350);
  };

  // Gesten-Handler (aktuell halten, ohne die Geste neu zu bauen)
  const handlers = useRef({
    grab: (_x: number, _y: number) => {},
    move: (_x: number, _y: number) => {},
    drop: () => {},
    begin: () => {},
    aim: (_dx: number, _dy: number, _vy: number) => {},
    release: (_dx: number, _dy: number, _vy: number) => {},
    cancel: () => {},
    land: (_id: number, _outcome?: LandOutcome) => {},
  });
  // Wie im Zielwurf: schnell wischen = normaler Wurf, halten = Flugbahn.
  // Keine Pech-Hilfe hier: sie zöge Würfe zur Tonne – am Reifen vorbei.
  const throwCtx = () => ({
    full: screenH * FULL_SWIPE_SHARE,
    binAngles: layout.binAngles,
    binXs,
    // Trampolin: kurze Würfe sind gewollt – sie sollen den Schwung nicht umlernen
    learn: !level.props.some((p) => p.kind === "trampoline"),
  });
  useLayoutEffect(() => {
    handlers.current = {
      grab: (x, y) => {
        const cheer = skipRef.current;
        if (JUICE_CRISP && cheer) {
          if (Date.now() - cheer.at > 250) cheer.go();
          return;
        }
        if (busy.current || done.current || !itemRef.current) return;
        // Wie beim Original: man muss den Gegenstand selbst anfassen
        const at = layout.item.screen;
        if (Math.hypot(x - at.x, y - at.y) > screenW * 0.28) return;
        swirl.current = createSwirl(x, y, Date.now());
        if (JUICE_CRISP) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
        beginThrow(input.current, Date.now());
        setLidsUp(true);
        setHeld(bus.current, { ...fingerPoint(layout, screenW, screenH, x, y), curve: 0 });
        // Drehung nur, solange man kreist: Bleibt der Finger still, klingt der Drall aus
        stopHold();
        holdAt.current = { x, y };
        holdTimer.current = setInterval(() => {
          const sw = swirl.current;
          const at = holdAt.current;
          if (!sw || !at) return;
          const c = curveOf(sw, Date.now());
          showSpin(c);
          setHeld(bus.current, { ...fingerPoint(layout, screenW, screenH, at.x, at.y), curve: c });
        }, 60);
      },
      move: (x, y) => {
        const s = swirl.current;
        if (!s) return;
        const now = Date.now();
        const had = curveOf(s, now);
        addSample(s, x, y, now);
        const curve = curveOf(s, now);
        const point = fingerPoint(layout, screenW, screenH, x, y);
        holdAt.current = { x, y };
        setHeld(bus.current, { ...point, curve });
        showSpin(curve);
        if (JUICE_AIM_RING) updateAimRing(s, now);
        if (curve && !had) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
        // Funkeln zeigt: jetzt hat er Drall
        if (curve && now - sparkAt.current > 140) {
          sparkAt.current = now;
          queueBurst(bus.current, { id: ++ids.current, ...point, colors: ["#FFD54A", "#FFFFFF"], count: 5, power: 0.35, ring: false });
        }
      },
      drop: () => {
        const s = swirl.current;
        if (!s) return;
        swirl.current = null;
        stopHold();
        showSpin(0);
        setHeld(bus.current, null);
        if (JUICE_AIM_RING) setAimRing((a) => (a.grade ? { bin: a.bin, grade: 0 } : a));
        const last = s.samples[s.samples.length - 1];
        const flick = flickSegment(s, Date.now());
        const shot = -flick.vy < MIN_FLICK ? null : releaseShot(input.current, flick.dx, flick.dy, flick.vy, throwCtx());
        // Nicht geschnippt: zurück auf den Platz, Deckel wieder zu
        if (!shot) {
          setLidsUp(false);
          return;
        }
        // Abwurf dort, wo losgelassen wurde (nicht höher als die Bildmitte)
        const from = fingerPoint(layout, screenW, screenH, last.x, Math.max(last.y, screenH * 0.58));
        // Drall lenkt: gleiche Drehung = gleiche Kurve, egal wohin und wie weit gewischt wird
        const curve = (JUICE_SPIN_STEERS ? curveOf(s, Date.now()) : spinBoost(curveOf(s, Date.now()), flick.dx, flick.dy)) || undefined;
        const stroke = strokeLength(s);
        // Einstell-Hilfe: zeigt die gemessenen Werte des Drall-Wurfs
        if (curve && JUICE_CURVE_DEBUG) {
          float(`Tempo ${Math.round(-flick.vy)} · Länge ${Math.round(stroke)} · Haken ${Math.round(powerOf(snapOf(flick.vy), longOf(stroke)) * 100)} %`, screenW / 2, screenH * 0.3, "#FFFFFF");
        }
        throwShot(shot, { from, curve, snap: snapOf(flick.vy), long: longOf(stroke), aimShift: JUICE_PARALLEL_THROW ? edgeShift(layout, screenW, screenH, last.x - flick.dx) : 0 });
      },
      begin: () => {
        if (backyard && !done.current) setLidsUp(true);
        beginThrow(input.current, Date.now());
      },
      aim: (dx, dy, vy) => {
        if (busy.current || done.current) return;
        // Länger gehalten: so würde der Wurf jetzt fliegen (Weite klickt leise mit)
        const shot = previewShot(input.current, Date.now(), dx, dy, vy, throwCtx());
        if (!input.current.aiming) return;
        heldEver.current = true;
        setShotGuide(
          bus.current,
          shot && itemRef.current
            ? { ...shotLanding(layout, shot), strength: shot.strength, ...feelOf(itemRef.current) }
            : null,
        );
        if (stepClick(input.current, shot)) Haptics.selectionAsync().catch(() => undefined);
      },
      release: (dx, dy, vy) => {
        setShotGuide(bus.current, null);
        if (busy.current || done.current) return;
        const aiming = input.current.aiming && -vy < FLICK_SPEED;
        const shot = releaseShot(input.current, dx, dy, vy, throwCtx());
        if (shot && __DEV__)
          // Zum Nachjustieren (landet im Metro-Log)
          console.log(
            `[wurf] trick ${aiming ? "halten" : "wisch"} länge=${Math.round(Math.hypot(dx, dy))}px tempo=${Math.round(-vy)} kraft=${shot.strength.toFixed(2)} weite=${shot.depth.toFixed(2)}`,
          );
        if (shot) throwShot(shot);
        // Nach unten gewischt? Kurz erklären, wie es geht
        else if (dy > 60) float(`👆 ${t("game.swipeHint")}`, screenW / 2, layout.binTops[0].y);
      },
      cancel: () => {
        setShotGuide(bus.current, null);
      },
      land: handleLand,
    };
  });
  useEffect(() => {
    const b = bus.current;
    setLandHandler(b, (id, outcome) => handlers.current.land(id, outcome));
    return () => setLandHandler(b, () => undefined);
  }, []);

  const onBegin = useCallback(() => handlers.current.begin(), []);
  const onAim = useCallback(
    (dx: number, dy: number, vy: number) => handlers.current.aim(dx, dy, vy),
    [],
  );
  const onRelease = useCallback(
    (dx: number, dy: number, vy: number) => handlers.current.release(dx, dy, vy),
    [],
  );
  const onCancel = useCallback(() => handlers.current.cancel(), []);
  const onGrab = useCallback((x: number, y: number) => handlers.current.grab(x, y), []);
  const onMove = useCallback((x: number, y: number) => handlers.current.move(x, y), []);
  const onDrop = useCallback(() => handlers.current.drop(), []);
  const finished = result !== null;
  /* eslint-disable react-hooks/refs */
  const gesture = useMemo(() => {
    if (backyard)
      return Gesture.Pan()
        // nicht blind werfen, solange der Lade-Vorhang liegt
        .enabled(!finished && !covered)
        .runOnJS(true)
        .minDistance(0)
        .onBegin((e) => onGrab(e.x, e.y))
        .onUpdate((e) => onMove(e.x, e.y))
        .onFinalize(onDrop);
    return Gesture.Pan()
      .enabled(!finished)
      .runOnJS(true)
      .minDistance(6)
      .onBegin(onBegin)
      .onUpdate((e) => onAim(e.translationX, e.translationY, e.velocityY))
      .onEnd((e) => onRelease(e.translationX, e.translationY, e.velocityY))
      .onFinalize(onCancel);
  }, [onBegin, onAim, onRelease, onCancel, onGrab, onMove, onDrop, backyard, finished, covered]);
  /* eslint-enable react-hooks/refs */
  const onFloatDone = useCallback((id: number) => {
    setFloats((f) => f.filter((x) => x.id !== id));
  }, []);

  const ready = screenW > 0 && screenH > 0;
  const itemTagTop = layout.item.screen.y + screenW * 0.15 + 4;
  // Tipps knapp unter den Tonnen – im Bild, aber nicht über dem Wurf
  const tipTop = Math.max(0, ...layout.binRects.map((r) => r.y + r.h)) + 10;
  return (
    <GestureDetector gesture={gesture}>
      <View style={[styles.root, { width: screenW, height: screenH }]}>
        {ready && (
          <SceneCanvas
            width={screenW}
            height={screenH}
            layout={layout}
            bins={bins}
            scheme={scheme}
            fever={false}
            fx={fx}
            bus={bus}
            calm={reduceMotion}
            lang={lang}
            scene={level.scene ?? "haus"}
            dirt={backyard ? 0 : undefined}
            world={backyard ? TRICK_SCENE : undefined}
            guide={false}
            openLids={!backyard || lidsUp}
            trick={trick}
            warmItems={warmItems}
            onShown={backyard ? showScene : undefined}
            nameTags
          />
        )}
        {ready && <BinNameTags bins={bins} fronts={layout.binFronts} width={layout.binFrontW} instant={backyard} skip={(i) => !!slideOf(trick?.binSlide, i)} />}
        {ready && (
          <>
            {backyard && hit && !finished && (JUICE_HIT_TIERS && tier ? (
              <HitRings key={hitId} tier={tier} x={layout.binTops[targetIdx].x} y={layout.binTops[targetIdx].y} text={t(`juice.${tier}`)} />
            ) : (
              <HitSign />
            ))}
            {backyard && !hit && spin.stage > 0 && (
              <SpinMeter x={layout.item.screen.x} y={layout.item.screen.y - 130} stage={spin.stage as 1 | 2 | 3} dir={spin.dir} left={spinLeft} />
            )}
            {JUICE_AIM_RING && backyard && !hit && aimRing.grade > 0 && (
              <AimRing x={layout.binTops[aimRing.bin].x} y={layout.binTops[aimRing.bin].y} grade={aimRing.grade} />
            )}
            {JUICE_HIT_TIERS && backyard && miss && !hit && <MissRing key={miss.id} x={miss.x} y={miss.y} near={miss.near} />}
            {floats.map((f) => (
              <FloatingText key={f.id} item={f} onDone={onFloatDone} />
            ))}
            <View
              pointerEvents="box-none"
              style={[styles.top, { paddingTop: insets.top + Spacing.sm }]}
            >
              {backyard ? (
                finished ? null : <BackyardHud
                  title={series > 0 ? t("juice.series.title") : yardNo ? `${t("world.backyard")} ${yardNo}/${BACKYARD_LEVELS.length}` : t("trick.title.backyard")}
                  task={yardNo ? t(level.task) : undefined}
                  attempt={attempt}
                  total={series > 0 ? series : undefined}
                  streak={streak}
                  stars={0}
                  onExit={onExit}
                />
              ) : (
                <>
              <IconButton icon="x" label={t("common.close")} onPress={onExit} />
              <TrickHud
                title={random ? t("tricks.random") : daily ? t("tricks.daily") : t("tricks.level", { n: level.id })}
                attempt={attempt}
                task={t(level.task)}
                bonus={level.bonus}
              />
              <View style={styles.topSpacer} />
                </>
              )}
            </View>
            {backyard && item && !finished && !hit && <ItemPill text={itemName(item)} hint={hasThrown ? undefined : t("trick.curveHint")} bottom={insets.bottom + Spacing.lg} />}
            {!backyard && item && !finished && (
              <View pointerEvents="none" style={[styles.overlayRow, { top: itemTagTop }]}>
                <ItemCard key={item.name} item={item} showHint={!hasThrown} hint={t("trick.hint")}
                  mass={hasWind(level) ? itemMass(item) : undefined}
                />
              </View>
            )}
          </>
        )}
        {ready && tips.tip && !finished && (
          <View pointerEvents="box-none" style={[styles.overlayRow, { top: tipTop }]}>
            <TipCard text={t(tips.tip.key)} onClose={tips.dismiss} />
          </View>
        )}
        {result && backyard && (
          <ResultScreen
            title={t("result.levelDone")}
            stars={result.stars}
            scoreLabel={series > 0 ? t("juice.series.hits") : t("result.yourTries")}
            score={series > 0 ? `${result.attempts} / ${series}` : String(result.attempts)}
            rows={
              series > 0
                ? [
                    { done: result.attempts >= 5, text: t("juice.series.five") },
                    { done: result.attempts >= 9, text: t("juice.series.nine") },
                    { done: result.bonus, text: t("juice.series.run") },
                  ]
                : [
                    { done: true, text: t("result.hit") },
                    { done: result.attempts <= 3, text: result.attempts <= 3 ? t("result.fewTries", { n: result.attempts }) : t("trick.goal.tries") },
                    { done: result.bonus, text: t("trick.goal.swish") },
                  ]
            }
            pill={result.fact ? `💡 ${result.fact.text}` : undefined}
            onHome={onExit}
            homeLabel={t("game.end.menu")}
            onShare={() => {
              Share.share({ message: t("result.shareTrick", { stars: result.stars }) }).catch(() => undefined);
            }}
            // Geschafft und es gibt ein nächstes Level: blau „Weiter“, daneben „Nochmal“ (Nutzer 24.12.)
            nextLabel={canGoOn ? t("result.next") : t("result.again")}
            nextIcon={canGoOn ? "play" : "rotate-ccw"}
            onNext={canGoOn ? onNext : onRetry}
            onAgain={canGoOn ? onRetry : undefined}
            againLabel={t("result.again")}
          />
        )}
        {result && !backyard && (
          <TrickResult
            stars={result.stars}
            attempts={result.attempts}
            bonus={level.bonus}
            bonusDone={result.bonus}
            unlocked={result.unlocked}
            fact={result.fact}
            title={daily || random || !isLast ? t("trick.done") : t("trick.allDone")}
            isLast={isLast}
            nextLabel={random ? t("tricks.randomNext") : undefined}
            onNext={onNext}
            onRetry={onRetry}
            onLevels={onExit}
          />
        )}
        {/* Vorhang zuletzt: deckt Szene UND Anzeigen, bis alles fertig ist – dann erscheint alles zugleich */}
        {covered && (
          // Schlichter Himmel wie im Pfad (Nutzer 25.12.): kein Hintergrundbild vorab – Hintergrund, Tonnen und Anzeigen
          // erscheinen zusammen, wenn die Szene fertig ist
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "#8CCBEF", opacity: cover }]} />
        )}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: {
    position: "absolute",
    top: 0,
    left: Spacing.md,
    right: Spacing.md,
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: Spacing.sm,
  },
  topSpacer: { width: 48 },
  overlayRow: {
    position: "absolute",
    left: Spacing.md,
    right: Spacing.md,
    alignItems: "center",
  },
});
