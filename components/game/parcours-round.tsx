// Datei: components/game/parcours-round.tsx — Parcours-Runde (ROADMAP R5d)
// (Route: app/runde.tsx mit mode=parcours&level=N)
//
// Sortieren UND tricksen: Gegenstände aller Tonnen in der Reihenfolge des
// Tages (game/parcours.ts), die Zieltonne ergibt sich aus dem Gegenstand, der
// Parcours ist für jede Tonne gleich schwer (game/trick-levels.ts PARCOURS).
// Feste Zeit je Parcours, Punkte je Wurf: falsch 0 · richtig 1 · mit Trick 3 ·
// Swish +1. Werfen wie in der Trick-Runde, ein Wurf zur Zeit. Die Hindernisse
// hängen nur an der Rundenzeit der Szene – gleicher Wurf, gleiches Ergebnis.
import { type BinDef, getItemsForBins, STANDARD_BINS } from "@/game/bins";
import { BIN_OPENING_Y, computeLayout, shotLanding } from "@/game/layout";
import { type FreeShot } from "@/game/logic";
import { JUICE_SOFT_RIM } from "@/game/juice";
import { itemMass, itemMaterial, MASS_FEEL } from "@/game/item-mass";
import { dailyParcoursId, decodeParcours, encodeParcours, type ParcoursRun, parcoursPoints, parcoursQueue, parseParcoursRun } from "@/game/parcours";
import { DAILY_PARCOURS_IDS, levelColliders, meetsRequirement, parcoursLane, type ParcoursLevel } from "@/game/trick-levels";
import { type Item } from "@/constants/items";
import { ITEM_REASONS } from "@/i18n/item-reasons";
import { Spacing } from "@/constants/theme";
import { IconButton } from "@/components/ui/icon-button";
import { useAppSettings, useAppTheme, useI18n } from "@/providers/app-settings";
import {
  fetchFriendParcoursRun,
  fetchRandomParcoursRun,
  formatFriendCode,
  getFriendCode,
  leaderboardReady,
  submitParcoursRun,
} from "@/utils/leaderboard";
import { router } from "expo-router";
import { preloadSfx, refreshSfxSetting, sfx, sfxMaterial, sfxTrail } from "@/utils/sfx";
import { usableSkin, usableTrail } from "@/game/rewards";
import {
  getBinSkin,
  getParcoursBest,
  getParcoursToday,
  getRewardProgress,
  getTrail,
  saveParcoursBest,
  saveParcoursToday,
  todayKey,
} from "@/utils/storage";
import * as Haptics from "expo-haptics";
import Reanimated, { FadeOut } from "react-native-reanimated";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, AppState, Pressable, ScrollView, Share, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Image } from "expo-image";
import { GestureDetector } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { cancelSlowMotion, createFx } from "./fx";
import { MATERIAL_BURST, MATERIAL_SPARKS, SceneCanvas } from "./game-round";
import { TRICK_SCENE } from "@/components/game/world-scene";
import { BinNameTags, FloatingText, type FloatText, LearnCard, ParcoursHud, TipCard } from "./hud";
import { slideOf } from "./items";
import { ItemPill } from "./backyard-hud";
import { GRAB_LAYOUT, type GrabSpin, useGrabThrow, useSkyCover } from "./grab-throw";
import { spinStage } from "./hit-juice";
import { ResultScreen } from "./result-screen";
import { noEmoji, WoodButton, WoodRules, WoodText, WoodTitle, WOOD_INK, useIntroOnce } from "./wood-ui";
import { learnCardMs, useLater } from "./round-hooks";
import { type TipId, useTips } from "./tips";
import {
  createBus,
  type LandOutcome,
  queueBinEvent,
  queueBurst,
  queueThrow,
  setBinSkin,
  setLandHandler,
  setPreview,
  setTrail,
  type ThrowSpec,
} from "./scene-bus";

type Phase = "ready" | "play" | "end";
/** Holzbrett der Karten (wie das Rundenende). */
const PLANK = require("@/assets/online/entwurf/brett.png");

export function ParcoursRound({
  level,
  friend,
  onExit,
  onRetry,
}: {
  level: ParcoursLevel;
  /** Freundes-Code: gegen dessen Lauf von heute antreten (statt Zufallsgegner). */
  friend?: string;
  onExit: () => void;
  onRetry: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { scheme } = useAppTheme();
  const { t, lang, itemName } = useI18n();
  const { reduceMotion, learnReason } = useAppSettings();
  const fx = useRef(createFx());
  const bus = useRef(createBus());
  useEffect(() => {
    fx.current.calm = reduceMotion;
  }, [reduceMotion]);

  const bins: BinDef[] = STANDARD_BINS;
  const { width: screenW, height: screenH } = useWindowDimensions();
  // Hinterhof (Parcours des Tages): Kamera wie Trickmodus und Online-Runden (Greif-Wurf)
  const backyard = level.scene === "hinterhof";
  const layout = useMemo(
    () => computeLayout(screenW, screenH, bins.length, backyard ? GRAB_LAYOUT : undefined),
    [screenW, screenH, bins.length, backyard],
  );
  const binXs = useMemo(() => layout.bins.map((b) => b.x), [layout]);
  // Gleiche Hindernisse für alle Spuren – nur Zieltonne/Pflicht wechseln je
  // Gegenstand (parcoursLane). Klappende Deckel gelten mit flapAll für alle.
  const trick = useMemo(
    () => ({
      props: level.props,
      colliders: levelColliders(level),
      binSlide:
        level.binSlide || level.binFlap
          ? { bin: 0, slide: level.binSlide, flap: level.binFlap, flapAll: level.flapAll, slideAll: level.slideAll }
          : undefined,
    }),
    [level],
  );
  const binOf = (it: Item) => Math.max(0, bins.findIndex((b) => b.category === it.category)) as 0 | 1 | 2;

  // Gegenstände des Tages – für alle gleich (später: Ghost des Gegners)
  const [day] = useState(todayKey);
  const queue = useMemo(() => parcoursQueue(getItemsForBins(bins), day, level.id), [bins, day, level.id]);
  const indexRef = useRef(0);
  const [item, setItemState] = useState<Item | null>(null);
  const itemRef = useRef<Item | null>(null);
  const setItem = useCallback((next: Item | null) => {
    itemRef.current = next;
    setPreview(bus.current, next);
    setItemState(next);
  }, []);

  const [phase, setPhase] = useState<Phase>("ready");
  const phaseRef = useRef<Phase>("ready");
  const [endsAt, setEndsAt] = useState<number | null>(null);
  /** Rundenende (Date.now()-Zeit) – Timer laufen im Hintergrund nicht weiter. */
  const endsRef = useRef(0);
  /** Zeit um – laufender Wurf darf noch landen, dann Schluss. */
  const over = useRef(false);
  const busy = useRef(false);
  const thrownRef = useRef<Item | null>(null);
  /** Id des Wurfs in der Luft (0 = keiner) – späte oder doppelte Landungen zählen nicht. */
  const flightRef = useRef(0);
  const ids = useRef(0);
  /** Schon einmal geworfen – dann verschwindet der Hinweis unter dem Gegenstand. */
  const [hasThrown, setHasThrown] = useState(false);
  const intro = useIntroOnce("parcours");
  const [points, setPoints] = useState(0);
  const pointsRef = useRef(0);
  const counts = useRef({ right: 0, tricks: 0, wrong: 0 });
  const [floats, setFloats] = useState<FloatText[]>([]);
  /** Lernkarte nach falscher Tonne: Gegenstand → richtige Tonne. */
  const [learn, setLearn] = useState<{ id: number; item: Item; bin: BinDef } | null>(null);
  const [result, setResult] = useState<{ points: number; right: number; tricks: number; wrong: number; best: number } | null>(null);
  const later = useLater();
  // Tipp wartet, solange die Lernkarte an seinem Platz steht
  const tips = useTips(learn !== null);
  const showTip = tips.show;

  // Belohnungen: gewählte Spur/Tonnen-Look, bisheriger Bestwert
  const bestRef = useRef(0);
  const [best, setBest] = useState(0);
  // Ghost: eigener bester Lauf von heute – nur vor dem Start übernommen
  const [ghost, setGhost] = useState<ParcoursRun | null>(null);
  const ghostRef = useRef<ParcoursRun | null>(null);
  /** Gegner von heute (Server) – null: eigener Lauf als Ghost. */
  const [rival, setRival] = useState<string | null>(null);
  /** Suche nach dem Gegner läuft (nur Hinweis auf der Startkarte). */
  const [searching, setSearching] = useState(false);
  /** Suche ohne Ergebnis – Hinweis „spiel vor“ auf der Startkarte. */
  const [noRival, setNoRival] = useState(false);
  /** Freund herausgefordert: hat heute noch nicht gespielt (Name) bzw. Lauf kam nicht an. */
  const [friendNoRun, setFriendNoRun] = useState<string | null>(null);
  const [friendLost, setFriendLost] = useState(false);
  /** Parcours des Tages – nur der hat eine Rangliste (Reiter „Parcours des Tages“). */
  const isDaily = dailyParcoursId(day, DAILY_PARCOURS_IDS) === level.id;
  // Sperre gegen Doppeltippen (sonst zwei Ranglisten übereinander)
  const rankLock = useRef(0);
  // Teilen (ROADMAP R8a): Ergebnis + eigener Freundes-Code – Code vorab laden,
  // „Teilen“ wartet nie aufs Netz (fehlt er, ohne Code)
  const [friendCode, setFriendCode] = useState<string | null>(null);
  useEffect(() => {
    if (!leaderboardReady || !isDaily) return;
    let alive = true;
    getFriendCode()
      .then((c) => alive && setFriendCode(c))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [isDaily]);
  const shareLock = useRef(0);
  /** Punkte des gespeicherten Laufs von heute – auch, wenn er erst nach dem Start geladen ist. */
  const todayRef = useRef(0);
  /** Eigener Lauf: Punktestand nach jedem Treffer (wird ggf. neuer Ghost). */
  const hits = useRef<[number, number][]>([]);
  useEffect(() => {
    Promise.all([getTrail(), getRewardProgress(), getBinSkin(), getParcoursBest(), getParcoursToday(level.id, day)])
      .then(([id, progress, skin, bests, today]) => {
        setTrail(bus.current, usableTrail(id, progress));
        setBinSkin(bus.current, usableSkin(skin, progress));
        bestRef.current = bests[level.id] ?? 0;
        setBest(bestRef.current);
        const run = parseParcoursRun(today);
        todayRef.current = run?.points ?? 0;
        if (phaseRef.current !== "ready") return;
        ghostRef.current = run;
        setGhost(ghostRef.current);
        // Trick-Battle: ein echter Gegner von heute (ähnlich stark) ersetzt den eigenen Ghost
        setSearching(true);
        // Freund herausgefordert: dessen Lauf von heute, sonst ein Zufallsgegner
        const search = friend
          ? fetchFriendParcoursRun(friend, level.id, day).then((found) => {
              if (found && !found.code) setFriendNoRun(found.name);
              if (!found) setFriendLost(true);
              return found?.code ? { name: found.name, code: found.code } : null;
            })
          : fetchRandomParcoursRun(level.id, day, run?.points ?? bestRef.current);
        return search.then((other) => {
          setSearching(false);
          const decoded = other ? decodeParcours(other.code) : null;
          // Lauf des Freundes da, aber nicht lesbar → wie „kam nicht an“
          if (friend && other && !decoded) setFriendLost(true);
          // Kein Gegner da (oder offline): kurz sagen, warum der eigene Ghost bleibt
          if (!friend && !other && leaderboardReady) setNoRival(true);
          // Nur vor dem Start übernehmen – danach fliegt schon der bisherige Ghost
          if (!other || !decoded || phaseRef.current !== "ready") return;
          ghostRef.current = decoded;
          setGhost(decoded);
          setRival(other.name);
        });
      })
      .catch(() => undefined);
  }, [level.id, day, friend]);

  useEffect(() => {
    refreshSfxSetting();
    preloadSfx();
  }, []);

  const float = useCallback((text: string, x: number, y: number, color = "#FFFFFF") => {
    setFloats((f) => [...f.slice(-4), { id: ++ids.current, x, y, text, color }]);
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

  const finish = () => {
    if (phaseRef.current === "end") return;
    phaseRef.current = "end";
    const total = pointsRef.current;
    if (total > bestRef.current) saveParcoursBest(level.id, total).catch(() => undefined);
    // Online (Trick-Battle): jeder Lauf mit Punkten – der Server behält den besten
    if (total > 0) submitParcoursRun(level.id, day, encodeParcours({ points: total, hits: hits.current }), total);
    if (total > todayRef.current) {
      saveParcoursToday(level.id, { points: total, hits: hits.current } satisfies ParcoursRun, day).catch(() => undefined);
    }
    sfx(total > bestRef.current && total > 0 ? "perfect" : "comboUp");
    setItem(null);
    setLearn(null);
    tips.dismiss();
    later(() => {
      setPhase("end");
      setResult({ points: total, ...counts.current, best: bestRef.current });
    }, 500);
  };

  const timeUp = () => {
    if (over.current) return;
    over.current = true;
    setItem(null);
    float(t("parcours.timeUp"), screenW / 2, layout.binTops[0].y - 40, "#FFD54A");
    if (!busy.current) finish();
  };

  const start = () => {
    if (phaseRef.current !== "ready") return;
    intro.seen();
    phaseRef.current = "play";
    setPhase("play");
    sfx("comboUp");
    const ms = level.seconds * 1000;
    endsRef.current = Date.now() + ms;
    setEndsAt(endsRef.current);
    indexRef.current = 0;
    setItem(queue[0] ?? null);
    // Letzte 3 Sekunden ticken hörbar
    for (const s of [3, 2, 1]) later(() => !over.current && sfx("tick"), ms - s * 1000);
    later(timeUp, ms);
    // Hindernis einmal erklären
    const has = (kind: string) => level.props.some((p) => p.kind === kind);
    const tip: TipId = has("trampoline") ? "trampoline" : has("board") ? "board" : level.flapAll ? "flapAll" : "movingRing";
    later(() => showTip(tip), 900);
  };

  const throwShot = (shot: FreeShot, spin: GrabSpin) => {
    const current = itemRef.current;
    if (!current || busy.current || over.current || phaseRef.current !== "play") return;
    // Zeit schon um (z. B. App war im Hintergrund, Timer kam noch nicht)
    if (Date.now() >= endsRef.current) {
      // Spürbar: dieser Wisch zählt nicht mehr (eigener Stoß, nicht die Fehlwurf-Warnung)
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined);
      timeUp();
      return;
    }
    busy.current = true;
    thrownRef.current = current;
    cancelSlowMotion(fx.current);
    const spec: ThrowSpec = {
      id: ++ids.current,
      item: current,
      binIndex: -1,
      hit: false,
      perfect: false,
      glow: false,
      ...spin,
      crisp: true,
      softRim: JUICE_SOFT_RIM,
      land: shotLanding(layout, shot),
      strength: shot.strength,
      feel: MASS_FEEL[itemMass(current)],
      free: { accept: bins.map((b) => b.category === current.category), center: shot.perfect && !spin.curve },
    };
    // Drall färbt die Spur (wie im Pfad)
    const stage = spinStage(spin.curve ?? 0);
    if (stage === 3) spec.fire = true;
    else if (stage > 0) spec.glow = true;
    setLearn(null);
    setHasThrown(true);
    queueThrow(bus.current, spec);
    flightRef.current = spec.id;
    // Sicherheitsnetz: meldet die Szene keine Landung, zählt der Wurf als daneben
    later(() => {
      if (flightRef.current === spec.id) handlers.current.land(spec.id);
    }, 8000);
    setItem(null);
    sfx("throw");
    sfxTrail(bus.current.trail, "throw");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  };

  /** Warum es ohne Trick war – derselbe Hinweis wie in der Trick-Runde. */
  const noTrickText = (lane: ReturnType<typeof parcoursLane>, passed: number[]) => {
    const kindOf = (i: number) => level.props[i]?.kind;
    const missing = lane.requires.filter((i) => !passed.includes(i));
    const other = passed.filter((i) => !lane.requires.includes(i));
    if (missing.some((i) => kindOf(i) === "trampoline"))
      return t(other.some((i) => kindOf(i) === "trampoline") ? "trick.otherTrampoline" : "trick.noTrampoline");
    if (missing.some((i) => kindOf(i) === "board"))
      return t(other.some((i) => kindOf(i) === "board") ? "trick.otherHole" : "trick.noBoard");
    return t("trick.noTrick");
  };

  const handleLand = (id: number, outcome?: LandOutcome) => {
    if (id !== flightRef.current) return;
    flightRef.current = 0;
    busy.current = false;
    const thrown = thrownRef.current;
    if (!thrown) return;
    const correct = binOf(thrown);
    const lane = parcoursLane(level, correct);
    const bin = outcome?.bin ?? null;
    const passed = outcome?.props ?? [];
    const y = layout.binTops[0].y;
    if (bin === correct) {
      const isTrick = meetsRequirement(lane, passed);
      const clean = !!outcome?.clean;
      const gained = parcoursPoints({ correct: true, trick: isTrick, clean });
      pointsRef.current += gained;
      setPoints(pointsRef.current);
      const elapsed = level.seconds * 1000 - Math.max(0, endsRef.current - Date.now());
      hits.current.push([Math.round(elapsed), pointsRef.current]);
      counts.current.right += 1;
      const top = layout.binTops[bin];
      if (isTrick) {
        counts.current.tricks += 1;
        queueBinEvent(bus.current, bin, "perfect");
        queueBurst(bus.current, {
          id: ++ids.current,
          x: layout.bins[bin].x,
          y: BIN_OPENING_Y + 0.15,
          z: layout.bins[bin].z + 0.1,
          // Je Material wie im Hauptspiel (Bio spritzt, Glas splittert, Papier flattert)
          colors: ["#FFD54A", "#FFFFFF", bins[bin].colorLight, ...MATERIAL_SPARKS[itemMaterial(thrown)]],
          count: 18,
          power: 1,
          ring: true,
          style: MATERIAL_BURST[itemMaterial(thrown)],
        });
        sfx("perfect");
        if (clean) sfx("swish");
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
        float(t(clean ? "parcours.plusSwish" : "parcours.plusTrick", { n: gained }), top.x, top.y, "#FFD54A");
      } else {
        queueBinEvent(bus.current, bin, "hit");
        // Auch ohne Trick: kleiner Einwurf-Effekt je Material
        queueBurst(bus.current, {
          id: ++ids.current,
          x: layout.bins[bin].x,
          y: BIN_OPENING_Y + 0.15,
          z: layout.bins[bin].z + 0.1,
          colors: [bins[bin].colorLight, ...MATERIAL_SPARKS[itemMaterial(thrown)]],
          count: 10,
          power: 0.9,
          ring: false,
          style: MATERIAL_BURST[itemMaterial(thrown)],
        });
        sfx("plop");
        float(`${t("parcours.plus", { n: gained })} · ${noTrickText(lane, passed)}`, top.x, top.y);
      }
      sfxMaterial(itemMaterial(thrown));
      sfxTrail(bus.current.trail, "hit");
    } else if (bin !== null) {
      // Falsche Tonne: 0 Punkte – Lernkarte (wohin es gehört), Zieltonne hüpft kurz
      counts.current.wrong += 1;
      queueBinEvent(bus.current, bin, "reject");
      const id = ++ids.current;
      setLearn({ id, item: thrown, bin: bins[correct] });
      // Mit Begründung bleibt die Karte etwas länger stehen (zum Lesen)
      later(() => setLearn((v) => (v?.id === id ? null : v)), learnCardMs(!!learnReason));
      later(() => queueBinEvent(bus.current, correct, "peek"), 250);
      sfx("plop");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
    } else {
      float(outcome?.near ? t("game.near") : t("game.miss"), screenX(outcome?.x ?? 0), y);
      sfx("plop");
    }
    if (over.current) {
      finish();
      return;
    }
    // Nach falscher Tonne kurze Lernpause (Karte lesen; wahlloses Werfen lohnt nicht)
    const wrong = bin !== null && bin !== correct;
    later(() => {
      if (over.current) return;
      if (bin !== null) indexRef.current += 1;
      setItem(queue[indexRef.current % queue.length] ?? null);
    }, wrong ? 1200 : 250);
  };

  // Handler aktuell halten (Szene und AppState rufen über den Ref)
  const handlers = useRef({
    land: (_id: number, _outcome?: LandOutcome) => {},
    /** Zurück aus dem Hintergrund: abgelaufene Zeit sofort beenden. */
    resume: () => {},
  });
  const throwRef = useRef(throwShot);
  useLayoutEffect(() => {
    throwRef.current = throwShot;
    handlers.current = {
      land: handleLand,
      resume: () => {
        if (phaseRef.current === "play" && Date.now() >= endsRef.current) timeUp();
      },
    };
  });
  useEffect(() => {
    const b = bus.current;
    setLandHandler(b, (id, outcome) => handlers.current.land(id, outcome));
    return () => setLandHandler(b, () => undefined);
  }, []);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") handlers.current.resume();
    });
    return () => sub.remove();
  }, []);

  const playing = phase === "play";
  // Greif-Wurf wie in Welt 1 und den Online-Runden: anfassen, kreisen (Drall), schnippen
  const grabThrow = useGrabThrow({
    layout,
    binXs,
    width: screenW,
    height: screenH,
    bus,
    enabled: playing,
    canGrab: () => phaseRef.current === "play" && !!itemRef.current && !busy.current && !over.current,
    assist: () => undefined,
    onThrow: (shot, spin) => throwRef.current(shot, spin),
  });
  // Bis die Kulisse steht: Himmelfarbe davor (wie im Pfad)
  const sky = useSkyCover(backyard);
  const onFloatDone = useCallback((id: number) => {
    setFloats((f) => f.filter((x) => x.id !== id));
  }, []);

  const ready = screenW > 0 && screenH > 0;
  const tipTop = Math.max(0, ...layout.binRects.map((r) => r.y + r.h)) + 10;
  const title = t("parcours.title", { n: level.id });
  const bestLine = !result
    ? ""
    : result.points > result.best && result.points > 0
      ? t("parcours.newBest")
      : result.best > result.points
        ? t(result.best - result.points === 1 ? "parcours.gapOne" : "parcours.gap", {
            n: result.best,
            gap: result.best - result.points,
          })
        : result.best > 0
          ? t("parcours.sameBest", { n: result.best })
          : t("parcours.tryAgain");
  const ghostName = rival ?? t("ghost.name");
  const share = () => {
    if (!result || Date.now() < shareLock.current) return;
    shareLock.current = Date.now() + 1500;
    // „geschlagen“ nur gegen einen echten Gegner/Freund, nicht gegen den eigenen Ghost
    const won = !!rival && !!ghost && result.points > ghost.points;
    let text = t(won ? "share.parcours.win" : "share.parcours.score", { name: rival ?? "", n: result.points });
    if (friendCode) text += `\n${t("share.code", { code: formatFriendCode(friendCode) })}`;
    Share.share({ message: text }).catch(() => undefined);
  };
  const ghostGap = ghost && result ? ghost.points - result.points : 0;
  const ghostLine =
    !ghost || !result
      ? null
      : ghostGap < 0
        ? t("parcours.ghostWon", { name: ghostName, n: ghost.points })
        : ghostGap === 0
          ? t("parcours.ghostTie", { name: ghostName, n: ghost.points })
          : t(ghostGap === 1 ? "parcours.ghostBehindOne" : "parcours.ghostBehind", {
              name: ghostName,
              n: ghost.points,
              gap: ghostGap,
            });

  return (
    <>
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
            // Hinterhof: gemalte Kulisse wie im Trickmodus (Tonnen wie im Pfad)
            dirt={level.scene === "hinterhof" ? 0 : undefined}
            world={level.scene === "hinterhof" ? TRICK_SCENE : undefined}
            guide={false}
            openLids
            trick={trick}
            warmItems={queue}
            onShown={backyard ? sky.onShown : undefined}
            nameTags
          />
        )}
        {ready && <BinNameTags bins={bins} fronts={layout.binFronts} width={layout.binFrontW} instant={backyard} skip={(i) => !!slideOf(trick?.binSlide, i)} />}
        {playing && grabThrow.overlay}
        <GestureDetector gesture={grabThrow.gesture}>
          <View style={StyleSheet.absoluteFill} pointerEvents={playing ? "auto" : "none"} accessible accessibilityLabel={t("ghost.swipe")} />
        </GestureDetector>
        {ready && (
          <>
            {floats.map((f) => (
              <FloatingText key={f.id} item={f} onDone={onFloatDone} />
            ))}
            <View pointerEvents="box-none" style={[styles.top, { paddingTop: insets.top + Spacing.sm }]}>
              <IconButton subtle icon="x" label={t("common.close")} onPress={onExit} />
              <ParcoursHud title={title} task={t(level.task)} points={points} endsAt={endsAt} total={level.seconds} ghost={ghost} ghostName={ghostName} />
              <View style={styles.topSpacer} />
            </View>
            {item && playing && (!backyard || sky.revealed) && (
              <ItemPill text={itemName(item)} hint={hasThrown ? undefined : t("trick.curveHint")} bottom={insets.bottom + Spacing.lg} />
            )}
          </>
        )}
        {ready && learn && playing && (
          // Beim nächsten Wurf weich ausblenden (bei „Weniger Bewegung“ sofort weg)
          <Reanimated.View
            exiting={reduceMotion ? undefined : FadeOut.duration(160)}
            pointerEvents="none"
            style={[styles.overlayRow, { top: tipTop }]}
          >
            <LearnCard
              key={learn.id}
              item={learn.item}
              bin={learn.bin}
              reason={learnReason ? ITEM_REASONS[learn.item.name]?.[lang] : undefined}
            />
          </Reanimated.View>
        )}
        {ready && tips.tip && playing && !learn && (
          <View pointerEvents="box-none" style={[styles.overlayRow, { top: tipTop }]}>
            {/* Erst nach dem Ausblenden der Lernkarte (160 ms) ploppen – sonst liegen beide kurz übereinander */}
            <TipCard text={t(tips.tip.key)} onClose={tips.dismiss} delay={160} />
          </View>
        )}
        {phase === "ready" && (
          <View
            // Oben Platz für den X-Knopf (Runde verlassen), auch wenn die Karte voll ist
            pointerEvents="box-none"
            style={[styles.cover, { paddingTop: insets.top + 64, paddingBottom: insets.bottom + Spacing.lg }]}
          >
            {/* Scrollt nur, wenn die Karte zu hoch wird (kleines iPhone, große Schrift) */}
            <ScrollView style={styles.cardScroll} bounces={false} showsVerticalScrollIndicator={false}>
              <View style={styles.card}>
                <Image source={PLANK} contentFit="fill" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
                <WoodTitle text={title} />
                <WoodText text={t(level.task)} />
                {intro.show && <WoodRules text={t("parcours.rules")} />}
                <WoodText
                  small
                  muted
                  text={`${t("parcours.time", { n: level.seconds })}${best > 0 ? ` · ${t("parcours.best", { n: best })}` : ""}`}
                />
                {/* Während der Suche nur diese Zeile – sonst springt die Karte zweimal */}
                {searching && !rival && <WoodText small muted text={friend ? t("friends.loading") : t("parcours.rivalSearch")} />}
                {ghost && !searching && (
                  <WoodText
                    small
                    text={
                      rival
                        ? t(friend ? "parcours.friendInfo" : "parcours.rivalInfo", {
                            name: rival,
                            points: t("parcours.points", { n: ghost.points }),
                          })
                        : `${t("parcours.ghostInfo")} (${t("parcours.points", { n: ghost.points })})`
                    }
                  />
                )}
                {/* Nur ohne eigenen Lauf von heute – sonst sagt die Ghost-Zeile schon alles */}
                {noRival && !ghost && <WoodText small muted text={t("parcours.noRival")} />}
                {friendNoRun && <WoodText small muted text={t("friends.noRun", { name: friendNoRun })} />}
                {friendLost && <WoodText small muted text={t("parcours.friendLost")} />}
                <WoodButton blue title={t("duel.start")} icon="play" onPress={start} />
              </View>
            </ScrollView>
          </View>
        )}
        {phase === "end" && result && (
          <ResultScreen
            title={
              ghost
                ? t(result.points > ghost.points ? "result.win" : result.points < ghost.points ? "result.lose" : "result.draw")
                : t("parcours.timeUp")
            }
            stars={null}
            scoreLabel={title}
            score={t("parcours.points", { n: result.points })}
            rows={[
              { done: result.right > 0, text: t("parcours.summary", { right: result.right, tricks: result.tricks }) },
              ...(result.wrong > 0 ? [{ done: false, text: t("parcours.wrongCount", { n: result.wrong }) }] : []),
            ]}
            pill={result.points > result.best && result.points > 0 ? noEmoji(bestLine) : undefined}
            onHome={onExit}
            homeLabel={t("parcours.overview")}
            onShare={isDaily && result.points > 0 ? share : undefined}
            nextLabel={t("trick.retry")}
            nextIcon="rotate-ccw"
            onNext={onRetry}
          >
            {ghostLine !== null && ghost ? <WoodText text={ghostLine} /> : null}
            {/* Bestwert-Zeile entfällt, wenn der Ghost schon dasselbe sagt (Bestwert = Lauf von heute) */}
            {!(result.points > result.best && result.points > 0) &&
            (!ghost || rival !== null || ghost.points !== result.best) ? (
              <WoodText small muted text={bestLine} />
            ) : null}
            {leaderboardReady && isDaily && result.points > 0 && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  if (Date.now() < rankLock.current) return;
                  rankLock.current = Date.now() + 900;
                  router.push({ pathname: "/rangliste", params: { tab: "parcours" } });
                }}
                style={({ pressed }) => [styles.rankLink, pressed && styles.pressed]}
              >
                <Text style={styles.rankText}>{t("home.rank")}</Text>
              </Pressable>
            )}
          </ResultScreen>
        )}
        {/* Vorhang zuletzt: deckt Szene UND Anzeigen, bis alles fertig ist */}
        {sky.element}
      </View>
    </>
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
  overlayRow: { position: "absolute", left: Spacing.md, right: Spacing.md, alignItems: "center" },
  cover: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.2)",
    justifyContent: "flex-end",
    paddingHorizontal: Spacing.md,
  },
  // Holzbrett wie das Rundenende (Bild als Hintergrund)
  card: { paddingHorizontal: 26, paddingTop: 26, paddingBottom: 24, gap: Spacing.md },
  rankLink: { minHeight: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: Spacing.md },
  rankText: { fontFamily: "Fredoka_700Bold", fontSize: 16, color: WOOD_INK, textDecorationLine: "underline" },
  pressed: { opacity: 0.7 },
  // Nur so hoch wie der Inhalt (höchstens der Platz) – dann scrollbar
  cardScroll: { flexGrow: 0 },
});
