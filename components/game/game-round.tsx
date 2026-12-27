// Datei: components/game/game-round.tsx — eine Spielrunde
// (Route: app/runde.tsx)
//
// Mehrere Würfe gleichzeitig, auch sehr schnell hintereinander. Würfe,
// Konfetti und Tonnen-Reaktionen gehen über den SceneBus direkt an die
// 3D-Szene (feste Pools, kein Re-Render der Szene pro Wurf). React-State
// gibt es nur noch für das, was im HUD sichtbar ist. Gespeichert wird
// gebündelt. Lernkarte nur im Üben-Modus.
import { EndScreen, type Mistake } from "@/components/game/end-screen";
import { cancelSlowMotion, createFx, hitStop, punch, shake } from "@/components/game/fx";
import { GRAB_EVERYWHERE, JUICE_PATH, JUICE_FLY_POINTS, JUICE_SOFT_RIM } from "@/game/juice";
import { ItemPill } from "./backyard-hud";
import { GRAB_LAYOUT, type GrabSpin, useGrabThrow, useSkyCover } from "./grab-throw";
import { useEdgeGlow } from "./edge-glow";
import { VersusBoard } from "./versus-board";
import { modelsPending } from "./model-cache";
import { texturesPending } from "./texture-tracker";
import { MissRing, spinStage } from "./hit-juice";
import { BinHint, type Hint } from "./bin-hint";
import { StarMeter } from "./star-meter";
import { GameScene } from "@/components/game/game-scene";
import {
  Banner,
  BinLabels,
  BinNameTags,
  FeverBanner,
  FloatingText,
  type FloatText,
  HudButton,
  ItemCard,
  LearnCard,
  TipCard,
  Praise,
  ScoreBadge,
  TimerBar,
} from "@/components/game/hud";
import {
  createBus,
  queueBinEvent,
  queueBurst,
  queueThrow,
  setAim,
  setLandHandler,
  setPreview,
  setShotGuide,
  setBinSkin,
  setTrail,
  type LandOutcome,
  type ThrowSpec,
} from "@/components/game/scene-bus";
import { IconButton } from "@/components/ui/icon-button";
import { type Item } from "@/constants/items";
import { type GameMode, isTimed } from "@/constants/modes";
import { type BinKey, Spacing } from "@/constants/theme";
import {
  ALL_BINS,
  getBinByCategory,
  getBinsForScene,
  getItemsForBins,
  getUnlockAtLevel,
  STANDARD_BINS,
} from "@/game/bins";
import { type Station, stationBins, stationPool, stationQueue, stationStars, WORLDS } from "@/game/campaign";
import { addMissionCounts, MISSION_XP, type MissionDay } from "@/game/missions";
import { BIN_OPENING_Y, CAMERA_FOV, computeLayout, shotLanding } from "@/game/layout";
import {
  aimBonus,
  aimFromDrag,
  COMBO_MIN,
  comboProgress,
  DAILY_COUNT,
  dailyItems,
  ENDSPURT_SECONDS,
  FEVER_EVERY,
  FEVER_SECONDS,
  type FreeShot,
  FULL_SWIPE_SHARE,
  getMultiplier,
  getPoints,
  type HitResult,
  INITIAL_STATS,
  itemWeight,
  missAssist,
  pickItem,
  recentLimit,
  statsReducer,
  XP_PER_RESULT,
} from "@/game/logic";
import { useAppSettings, useAppTheme, useI18n } from "@/providers/app-settings";
import { devLog } from "@/utils/dev-error-reporter";
import { perfTime } from "@/utils/perf-marks";
import { preloadSfx, refreshSfxSetting, sfx, sfxMaterial, sfxStreak, sfxTrail } from "@/utils/sfx";
import {
  EMPTY_ITEM_STAT,
  getHighscoreKey,
  getCampaignStars,
  getItemStats,
  getLevelFromXP,
  getMissionDay,
  getNumber,
  getTodayDaily,
  type ItemStats,
  queueThrowRecord,
  todayKey,
  getRewardProgress,
  getBinSkin,
  getTrail,
} from "@/utils/storage";
import { Canvas, useFrame } from "@react-three/fiber/native";
import * as Haptics from "expo-haptics";
import {
  type ComponentProps,
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import {
  Alert,
  PixelRatio,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type BurstStyle } from "./effects";
import {
  boardFor,
  HIGHSCORE_MODE,
  learnCardMs,
  learnEndMs,
  useCommitRound,
  useLater,
} from "./round-hooks";
import { WORLD_BACKDROPS } from "./backyard";
import { WORLD_SCENES } from "./world-scene";
import { nextScene } from "./stage";
import { playMusic } from "@/utils/music";
import {
  newlyUnlocked,
  nextStarReward,
  type Progress,
  TRAIL_SPARKS,
  type TrailId,
  unlockMessageKey,
  usableSkin,
  usableTrail,
} from "@/game/rewards";
import { useTips } from "./tips";
import { itemMass, itemMaterial, type Material, MASS_FEEL } from "@/game/item-mass";
import { ITEM_REASONS } from "@/i18n/item-reasons";
import { type Medal, MEDAL_ICON, medalFor, medalUp } from "@/game/mastery";
import {
  beginThrow,
  createThrowInput,
  FLICK_SPEED,
  previewShot,
  releaseShot,
  stepClick,
} from "./throw-input";

const ROUND_SECONDS = 30;
/** Boss: alle so viele Würfe tauschen zwei Tonnen die Plätze. */
const BOSS_SWAP_EVERY = 4;
/** Nach Zeitablauf: so lange dürfen fliegende Würfe noch landen. */
const TIME_UP_GRACE_MS = 1000;
/** Höchstens so viele „+10“ gleichzeitig. */
const MAX_FLOATS = 5;
/** Zielwurf: ab so vielen Treffern in Folge „On Fire“ (Feuerspur). */
const ON_FIRE_STREAK = 3;
/** „Heiß!“-Text erst bei Serie 4: bei 3 zeigt schon die Multiplikator-Meldung. */
const ON_FIRE_TEXT_STREAK = 4;
/** expo-gl rendert immer in voller Auflösung. Auf 3x-Displays sind Kanten
 *  ohnehin fein – dort Kantenglättung (MSAA) sparen, das entlastet die GPU. */
const ANTIALIAS = PixelRatio.get() < 3;

type Praised = { id: number; text: string; gold: boolean };
type Picker = { recent: string[]; dailyIndex: number };

/** Nächstes Item: Tagesaufgabe der Reihe nach, sonst lernend gewichtet. */
function drawItem(
  picker: Picker,
  pool: Item[],
  dailyList: Item[] | null,
  stats: ItemStats,
  throws: number,
): Item | null {
  // nicht über das Ende hinaus zählen: ein verfehlter Gegenstand wird wieder angehängt
  if (dailyList) return picker.dailyIndex < dailyList.length ? dailyList[picker.dailyIndex++] : null;
  const now = Date.now();
  const item = pickItem(
    pool,
    (i) => itemWeight(i, stats[i.name], throws, now),
    picker.recent,
  );
  if (item) {
    picker.recent.push(item.name);
    while (picker.recent.length > recentLimit(pool.length))
      picker.recent.shift();
  }
  return item;
}
type Learn = { id: number; item: Item; bin: Mistake["bin"] };

/** Pfad: so kurz nach dem Abwurf liegt der nächste Gegenstand bereit. */
const NEXT_ITEM_MS = 300;

/** Tonhöhe des Combo-Klangs je Multiplikator (steigt mit jeder Stufe). */
const COMBO_PITCH: Record<number, number> = { 1.5: 1, 2: 1.12, 3: 1.26 };
/** Flugart der Einwurf-Teile je Material (Bio spritzt, Glas splittert, Papier flattert). */
export const MATERIAL_BURST: Record<Material, BurstStyle> = {
  glas: "shards",
  papier: "flutter",
  plastik: "confetti",
  metall: "sparks",
  bio: "splash",
  rest: "confetti",
};
/** Einwurf-Funken je Material – passend zum Klang. */
export const MATERIAL_SPARKS: Record<Material, string[]> = {
  glas: ["#E0F7FF", "#9EE6FF", "#FFFFFF"],
  papier: ["#F5F0E6", "#E8DCC4", "#FFFFFF"],
  plastik: ["#FFD54A", "#5AC8FA", "#FF6B8B"],
  metall: ["#FFE29A", "#C9D1D9", "#FFB300"],
  bio: ["#7BC96F", "#A3D27F", "#8C5E3C"],
  rest: ["#9AA3AC", "#C9CED3", "#FFFFFF"],
};

export function GameRound({
  mode,
  daily,
  station,
  freeBins,
  level,
  startXp,
  onAgain,
  onNext,
  onExit,
}: {
  mode: GameMode;
  daily: boolean;
  /** Kampagnen-Station: deren Tonnen und Gegenstände, feste Zahl Würfe, Sterne. */
  station?: Station;
  /** Freies Spiel aus dem Pfad: genau diese Tonnen (die der aktuellen Welt). */
  freeBins?: BinKey[];
  level: number;
  startXp: number;
  onAgain: () => void;
  /** Station geschafft → nächste Station (nur mit `station`). */
  onNext?: () => void;
  onExit: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { scheme } = useAppTheme();
  const { t, lang, formatNumber, itemName } = useI18n();
  const { reduceMotion, learnReason } = useAppSettings();
  const fx = useRef(createFx());
  const bus = useRef(createBus());
  useEffect(() => {
    fx.current.calm = reduceMotion;
  }, [reduceMotion]);
  // Jede Runde eine neue Szene; sie bestimmt die 3 Tonnen. Tagesaufgabe immer
  // mit den Grund-Tonnen – damit sie für alle gleich ist.
  const [scene] = useState(nextScene);
  const baseBins = useMemo(
    () =>
      station
        ? stationBins(station)
        : daily
          ? STANDARD_BINS
          : freeBins
            ? ALL_BINS.filter((b) => freeBins.includes(b.key))
            : getBinsForScene(scene, level),
    [station, daily, freeBins, scene, level],
  );
  // Boss: Tonnen tauschen zwischendurch die Plätze (Reihenfolge der Grund-Tonnen)
  const [order, setOrder] = useState<number[] | null>(null);
  /** Tonnen gleiten gerade – Schilder solange aus (sie stünden über der falschen). */
  const [swapping, setSwapping] = useState(false);
  const bins = useMemo(
    () => (order ? order.map((k) => baseBins[k]) : baseBins),
    [order, baseBins],
  );
  const pool = useMemo(
    () => (station ? stationPool(station) : getItemsForBins(baseBins)),
    [station, baseBins],
  );
  const dailyQueue = useMemo(
    () => (daily ? dailyItems(pool, todayKey()) : []),
    [daily, pool],
  );
  // Station: einmal gemischt, ohne Zurücklegen (siehe stationQueue)
  // „Zeit“-Station: so viele Würfe wie die Uhr erlaubt → lernend gewichtet ziehen
  const counted = !!station && station.kind !== "time";
  const [stationList] = useState(() => (station && counted ? stationQueue(station) : null));
  /** Würfe, nach denen die Runde von selbst endet (Tagesaufgabe, Station). */
  const fixedCount = station && counted ? station.total : daily ? DAILY_COUNT : null;
  const { width: screenW, height: screenH } = useWindowDimensions();
  const layout = useMemo(
    () => computeLayout(screenW, screenH, bins.length, GRAB_EVERYWHERE ? GRAB_LAYOUT : {}),
    [screenW, screenH, bins.length],
  );
  const binXs = useMemo(() => layout.bins.map((b) => b.x), [layout]);
  const [stats, dispatch] = useReducer(statsReducer, INITIAL_STATS);
  // Synchroner Spiegel von `stats`: bei schnellen Würfen landen mehrere Items,
  // bevor React neu gerendert hat – dann wäre `stats` im Handler veraltet.
  const liveStats = useRef(INITIAL_STATS);
  // Lernstand pro Item: oft falsch Sortiertes kommt häufiger (siehe itemWeight)
  const itemStats = useRef<ItemStats>({});
  const [picker] = useState<Picker>(() => ({ recent: [], dailyIndex: 0 }));
  const dailyList = daily ? dailyQueue : stationList;
  const [currentItem, setCurrentItemState] = useState<Item | null>(() =>
    drawItem(picker, pool, dailyList, {}, 0),
  );
  // Vorlagen bauen: das erste Item zuerst, dann der ganze Pool.
  const [warmItems] = useState(() =>
    currentItem ? [currentItem, ...pool] : pool,
  );
  const drawNext = () =>
    drawItem(
      picker,
      pool,
      dailyList,
      itemStats.current,
      liveStats.current.throws,
    );
  const itemRef = useRef<Item | null>(currentItem);
  /** Medaille des aktuellen Gegenstands (Sammelbuch) – für die Item-Karte. */
  const [currentMedal, setCurrentMedal] = useState<Medal | null>(null);
  // Die 3D-Szene liest das Item direkt aus dem Bus (kein Neu-Rendern dort);
  // der React-State ist nur für die Item-Karte im HUD.
  const setCurrentItem = useCallback((item: Item | null) => {
    itemRef.current = item;
    setPreview(bus.current, item);
    setCurrentItemState(item);
    setCurrentMedal(item ? medalFor(itemStats.current[item.name]?.correct ?? 0) : null);
  }, []);
  useLayoutEffect(() => {
    setPreview(bus.current, itemRef.current);
  }, []);
  const throwMap = useRef(new Map<number, ThrowSpec>());
  /** Greif-Wurf unterwegs: der nächste Gegenstand kommt erst nach der Landung. */
  const inAir = useRef<Item | null>(null);
  const [missRing, setMissRing] = useState<{ id: number; x: number; y: number; near: boolean } | null>(null);
  const [binHint, setBinHint] = useState<Hint | null>(null);
  // Zielwurf: Fehlwürfe in Folge (Pech-Hilfe) und Wurf-Eingabe (Wischen/Halten)
  const missesInRow = useRef(0);
  const input = useRef(createThrowInput());
  const [floats, setFloats] = useState<FloatText[]>([]);
  const [praise, setPraise] = useState<Praised | null>(null);
  const [learn, setLearn] = useState<Learn | null>(null);
  const [banner, setBanner] = useState<{ id: number; text: string } | null>(
    null,
  );
  const [feverId, setFeverId] = useState<number | null>(null);
  const edgeGlow = useEdgeGlow();
  const feverRef = useRef(false);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  // Für Handler, die zwischen zwei Renders laufen (Endspurt-Bonus)
  const timeLeftRef = useRef(ROUND_SECONDS);
  useEffect(() => {
    timeLeftRef.current = timeLeft;
  }, [timeLeft]);
  const [timerStarted, setTimerStarted] = useState(false);
  const [hasThrown, setHasThrown] = useState(false);
  const [finished, setFinished] = useState(false);
  /** Rückfrage „Runde beenden?“ offen – die Uhr hält solange an. */
  const [asking, setAsking] = useState(false);
  const [mistakes, setMistakes] = useState<Mistake[]>([]);
  const [newItems, setNewItems] = useState<Item[]>([]);
  // Ergebnis pro Wurf (nur Tagesaufgabe: für die Teilen-Kästchen)
  const [results, setResults] = useState<HitResult[]>([]);
  const [xpEarned, setXpEarned] = useState(0);
  const [bestBefore, setBestBefore] = useState<number | null>(null);
  const xpTotal = useRef(startXp);
  const levelNow = useRef(level);
  // Tagesmissionen: Stand zu Rundenbeginn (Station zählt am Ende) und laufend
  // mitgerechnet (Würfe) – nur für die Rückmeldung, gutgeschrieben wird im Speicher.
  const [missionStart, setMissionStart] = useState<MissionDay | null>(null);
  const missionDay = useRef<MissionDay | null>(null);
  const [missionsDone, setMissionsDone] = useState(0);
  useEffect(() => {
    let active = true;
    getMissionDay()
      .then((d) => {
        if (!active) return;
        missionDay.current = d;
        setMissionStart(d);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  // Boss: noch nie besiegt? Dann bringt der Sieg eine Truhe (Speicher: saveCampaignStars)
  const [bossNew, setBossNew] = useState(false);
  /** Sterne dieser Station vor der Runde – nur mehr Sterne zählen für Belohnungen. */
  const [stationBefore, setStationBefore] = useState(0);
  /** Belohnungs-Stand vor der Runde (für „Neue Wurfspur!“ am Ende). */
  const [progressBefore, setProgressBefore] = useState<Progress | null>(null);
  useEffect(() => {
    if (!station) return;
    let active = true;
    getRewardProgress()
      .then((p) => active && setProgressBefore(p))
      .catch(() => undefined);
    getCampaignStars()
      .then((s) => {
        if (!active) return;
        setStationBefore(s[station.id] ?? 0);
        if (station.kind === "boss") setBossNew(!((s[station.id] ?? 0) >= 1));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [station]);
  const fever = feverId !== null;
  const lock = useRef({
    ended: false,
    over: false,
    timeUp: false,
    /** Boss: Tonnen tauschen gerade – solange nicht werfen. */
    swapping: false,
    id: 0,
  });
  /** Boss: nach so vielen Würfen tauschen die Tonnen das nächste Mal. */
  const swapAt = useRef(BOSS_SWAP_EVERY);
  const later = useLater();
  // Einführung: Gewicht, Combo und Halten je einmal erklären (siehe tips.ts)
  /** Lernkarte steht (nur „Üben“) – der Tipp an derselben Stelle wartet. */
  const learnShown = (mode === "endless" || mode === "survival") && !!learn;
  const tips = useTips(learnShown);
  const showTip = tips.show;
  const heldEver = useRef(false);
  const flicksNoHold = useRef(0);
  // Belohnungen: gewählte Wurfspur laden, Fortschritt für „neu freigeschaltet“
  const rewardProgress = useRef<Progress>({ stars: 0, level: 0 });
  /** Gewählte Wurfspur – Gold-Gegenstände leuchten nur, wenn keine eigene gewählt ist. */
  const trailRef = useRef<TrailId>("standard");
  useEffect(() => {
    Promise.all([getTrail(), getRewardProgress(), getBinSkin()])
      .then(([id, progress, skin]) => {
        rewardProgress.current = progress;
        trailRef.current = usableTrail(id, progress);
        setTrail(bus.current, trailRef.current);
        setBinSkin(bus.current, usableSkin(skin, progress));
      })
      .catch(() => undefined);
  }, []);
  // Erster schwerer / leichter Gegenstand im Zielwurf: Gewicht erklären
  useEffect(() => {
    if (mode !== "aim" || !currentItem) return;
    const mass = itemMass(currentItem);
    if (mass !== "normal") showTip(mass === "schwer" ? "heavy" : "light");
  }, [mode, currentItem, showTip]);
  // Rote Sondermüll-Tonne zum ersten Mal: kurz erklären, was hineingehört
  useEffect(() => {
    if (bins.some((b) => b.key === "sonder")) showTip("sonder");
  }, [bins, showTip]);
  // Dezentes Sound-Feedback (siehe utils/sfx.ts)
  useEffect(() => {
    refreshSfxSetting();
    preloadSfx();
    getItemStats()
      .then((s) => {
        itemStats.current = { ...s, ...itemStats.current };
        // Medaille des ersten Gegenstands (war vor dem Laden noch unbekannt)
        const first = itemRef.current;
        if (first) setCurrentMedal(medalFor(itemStats.current[first.name]?.correct ?? 0));
      })
      .catch(() => undefined);
    // Station: es zählen Sterne, kein Punkte-Rekord
    if (station) return;
    if (daily) getTodayDaily().then((d) => setBestBefore(d?.score ?? 0));
    else getNumber(getHighscoreKey(HIGHSCORE_MODE[mode])).then(setBestBefore);
  }, [mode, daily, station]);
  const timerRunning =
    isTimed(mode) && timerStarted && !finished && !asking && timeLeft > 0;
  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      setTimeLeft((v) => Math.max(v - 1, 0));
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);
  useEffect(() => {
    if (!isTimed(mode) || !timerStarted) return;
    if (timeLeft <= 5 && timeLeft > 0) {
      sfx("tick");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
        () => undefined,
      );
    }
    if (timeLeft <= 0 && !lock.current.timeUp) {
      // Keine neuen Würfe mehr; fliegende dürfen noch landen.
      lock.current.timeUp = true;
      lock.current.ended = true;
      setAim(bus.current, null);
      setShotGuide(bus.current, null);
      later(() => setFinished(true), TIME_UP_GRACE_MS);
    }
  }, [mode, timerStarted, timeLeft, later]);
  const showEnd = finished;
  // Station mit Stern → Mission „Eine Station schaffen“ (falls heute noch offen)
  const stationMission =
    showEnd &&
    !!station &&
    !!missionStart &&
    missionStart.missions.some((m) => m.kind === "station") &&
    !missionStart.done.includes("station") &&
    stationStars(station, stats) >= 1;
  // Neue Wurfspur/Sticker durch die Sterne dieser Station? (eine Sternen-Währung)
  const starReward = (() => {
    if (!showEnd || !station || !progressBefore) return undefined;
    const gained = Math.max(0, stationStars(station, stats) - stationBefore);
    const before = progressBefore;
    const reward = gained ? newlyUnlocked(before, { ...before, stars: before.stars + gained })[0] : undefined;
    if (reward) return `🎁 ${t(unlockMessageKey(reward), { name: t(reward.name) })}`;
    // Sonst das nächste Ziel zeigen – ein Grund für „noch eine Runde“
    const next = nextStarReward({ ...before, stars: before.stars + gained });
    if (!next) return undefined;
    const key = unlockMessageKey(next.reward) === "reward.newSticker" ? "reward.toSticker" : "reward.toTrail";
    return `🎯 ${t(key, { n: next.left, name: t(next.reward.name) })}`;
  })();
  // In dieser Runde eine Truhe verdient? (alle 3 Missionen fertig oder erster Boss-Sieg)
  const roundMissions = missionsDone + (stationMission ? 1 : 0);
  // Erster Boss-Sieg öffnet die nächste Welt → ihre neue Tonne feiern (ROADMAP R6d)
  const bossWon = showEnd && bossNew && station?.kind === "boss" && stationStars(station, stats) >= 1;
  const worldAt = station ? WORLDS.findIndex((w) => w.stations.some((s) => s.id === station.id)) : -1;
  /** Pfad-Level mit eigener gemalter Kulisse: Hof wie im Hauptmenü (Holzzaun, Wiese), Tonnen unverändert. */
  const paintedWorld = worldAt >= 0 && (WORLD_BACKDROPS[worldAt] !== undefined || WORLD_SCENES[worldAt] !== undefined);
  const unlockedBins = bossWon
    ? (WORLDS[worldAt + 1]?.newBins ?? []).flatMap((key) => ALL_BINS.filter((b) => b.key === key))
    : [];
  const chestEarned =
    showEnd &&
    ((bossNew && station?.kind === "boss" && stationStars(station, stats) >= 1) ||
      (!!missionStart &&
        roundMissions > 0 &&
        missionStart.done.length + roundMissions >= missionStart.missions.length));

  // „X“ oben: nach den ersten Würfen erst nachfragen – ein versehentlicher
  // Tipp soll eine laufende Runde nicht vorzeitig beenden (gespeichert wird sie
  // beim Verlassen trotzdem – siehe useCommitRound).
  const askExit = () => {
    if (finished || lock.current.over || stats.throws === 0) {
      onExit();
      return;
    }
    setAsking(true);
    Alert.alert(t("game.quit.title"), t(daily ? "game.quit.messageDaily" : "game.quit.message"), [
      { text: t("game.quit.stay"), style: "cancel", onPress: () => setAsking(false) },
      { text: t("game.quit.leave"), style: "destructive", onPress: onExit },
    ], { cancelable: true, onDismiss: () => setAsking(false) });
  };
  const commitRound = useCommitRound(liveStats, mode, daily, station);
  useEffect(() => {
    if (!showEnd) return;
    setAim(bus.current, null);
    setShotGuide(bus.current, null);
    setPreview(bus.current, null);
    commitRound();
    sfx("end");
    // Ergebnis: zurück zur ruhigen Musik
    playMusic("menu");
  }, [showEnd, commitRound]);
  const showBanner = useCallback(
    (text: string, ms = 2200) => {
      const id = ++lock.current.id;
      setBanner({ id, text });
      later(() => {
        setBanner((b) => (b?.id === id ? null : b));
      }, ms);
    },
    [later],
  );
  // Letzte Sekunden (Zeit-Modi): Musik wird schneller und spannender
  useEffect(() => {
    if (isTimed(mode) && timerStarted && timeLeft === ENDSPURT_SECONDS) playMusic("endspurt");
  }, [mode, timerStarted, timeLeft]);
  // Zielwurf: Endspurt ankündigen (letzte Sekunden doppelte Punkte)
  useEffect(() => {
    if (mode === "aim" && timerStarted && timeLeft === ENDSPURT_SECONDS) {
      showBanner(`🔥 ${t("game.endspurt")}`, 2600);
      sfx("fever");
    }
  }, [mode, timerStarted, timeLeft, showBanner, t]);
  // Fever-Restzeit (ms) je Fever – läuft nur, solange keine Rückfrage offen ist
  const feverLeft = useRef({ id: 0, ms: 0 });
  useEffect(() => {
    if (feverId === null || asking) return;
    const started = Date.now();
    const timer = setTimeout(() => {
      // Nur das eigene Fever beenden (ein neues kann schon gestartet sein)
      if (feverLeft.current.id === feverId) feverRef.current = false;
      setFeverId((f) => (f === feverId ? null : f));
    }, feverLeft.current.ms);
    return () => {
      clearTimeout(timer);
      const left = feverLeft.current;
      if (left.id === feverId) left.ms = Math.max(0, left.ms - (Date.now() - started));
    };
  }, [feverId, asking]);
  const startFever = useCallback(() => {
    const id = ++lock.current.id;
    feverRef.current = true;
    feverLeft.current = { id, ms: FEVER_SECONDS * 1000 };
    setFeverId(id);
    sfx("fever");
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      () => undefined,
    );
  }, []);
  /** Wurf in eine Tonne – oder im Zielwurf frei (`shot`, auch daneben). */
  const throwTo = (
    binIndex: number,
    perfect: boolean,
    power = 1,
    shot?: FreeShot,
    grabbed?: GrabSpin,
  ) => {
    const l = lock.current;
    const item = itemRef.current;
    if (!item || l.ended || l.swapping || finished || inAir.current) return;
    setAim(bus.current, null);
    setShotGuide(bus.current, null);
    cancelSlowMotion(fx.current);
    if (isTimed(mode) && !timerStarted) setTimerStarted(true);
    if (!hasThrown) setHasThrown(true);
    // Zielwurf: Ergebnis entscheidet die Physik in der Szene (siehe handleLand)
    const hit = !shot && bins[binIndex].category === item.category;
    const spec: ThrowSpec = {
      id: ++l.id,
      item,
      binIndex: shot ? -1 : binIndex,
      hit,
      perfect: hit && perfect,
      // Gold-Gegenstände (Sammelbuch) treffen mit goldener Spur – aber nur,
      // wenn keine eigene Spur gewählt ist (die soll man sehen)
      glow:
        (hit && perfect) ||
        feverRef.current ||
        (hit &&
          trailRef.current === "standard" &&
          medalFor(itemStats.current[item.name]?.correct ?? 0) === "gold"),
      // Zielwurf: ab 3 Treffern in Folge Feuerspur
      fire: !!shot && !grabbed && liveStats.current.streak >= ON_FIRE_STREAK,
      power,
    };
    if (grabbed) {
      Object.assign(spec, grabbed);
      spec.crisp = true;
      spec.softRim = JUICE_SOFT_RIM;
      // Drall färbt die Spur
      const stage = spinStage(grabbed.curve ?? 0);
      if (stage === 3) spec.fire = true;
      else if (stage > 0) spec.glow = true;
    }
    if (shot) {
      spec.land = shotLanding(layout, shot);
      spec.strength = shot.strength;
      // Gewicht: schwer fliegt flacher, leicht höher (wie die Vorschau)
      spec.feel = MASS_FEEL[itemMass(item)];
      spec.free = {
        accept: bins.map((b) => b.category === item.category),
        center: shot.perfect && !grabbed?.curve,
      };
    }
    throwMap.current.set(spec.id, spec);
    queueThrow(bus.current, spec);

    // Nächstes Item: die Szene tauscht im nächsten Frame nur das Modell
    // (Kopie der Vorlage) – gleich schnell bei jedem Wurftempo.
    if (grabbed) {
      inAir.current = item;
      setCurrentItem(null);
      // Pfad: nicht auf die Landung warten
      if (station)
        later(() => {
          inAir.current = null;
          if (!lock.current.ended) setCurrentItem(drawNext());
        }, NEXT_ITEM_MS);
    } else setCurrentItem(drawNext());

    sfx("throw", { rate: perfect ? 1.1 : 1 });

    sfxTrail(bus.current.trail, "throw");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
      () => undefined,
    );
  };
  const grabThrow = useGrabThrow({
    layout,
    binXs,
    width: screenW,
    height: screenH,
    bus,
    enabled: !showEnd,
    canGrab: () => !!itemRef.current && !inAir.current && !lock.current.ended && !lock.current.swapping,
    assist: () => missAssist(missesInRow.current),
    tick: JUICE_PATH && !!station,
    onThrow: (shot, spin) => throwTo(shot.binIndex ?? 0, false, 1, shot, spin),
  });
  const { closeLids } = grabThrow;
  /** Serie gerissen: ab einer echten Combo kurz zeigen, was weg ist. */
  const comboLost = (streakBefore: number) => {
    if (streakBefore < COMBO_MIN) return;
    // wie der Chip oben: im Fieber doppelt
    const m = getMultiplier(streakBefore) * (feverRef.current ? 2 : 1);
    setFloats((f) => [
      ...f.slice(-(MAX_FLOATS - 1)),
      {
        id: ++lock.current.id,
        x: screenW / 2,
        y: insets.top + 84,
        text: `${t("game.comboLost")} ×${formatNumber(m)}`,
        color: "#FFB4A8",
      },
    ]);
  };
  /** Zielwurf daneben: kein Sortier-Fehler, aber die Serie reißt. */
  const handleMiss = (ts: ThrowSpec, outcome: LandOutcome | undefined) => {
    const worldX = outcome?.x ?? 0;
    const id = ++lock.current.id;
    const action = { type: "result", result: "wrong", points: 0 } as const;
    comboLost(liveStats.current.streak);
    liveStats.current = statsReducer(liveStats.current, action);
    dispatch(action);
    missesInRow.current += 1;
    // Weich statt strafend: „Plopp“ statt Fehlerton
    sfx("plop");
    // Lernhilfe: knapp? zu kurz? zu weit?
    const depth = (ts.land?.z ?? 0) - (layout.bins[0]?.z ?? 0);
    const missText = outcome?.near
      ? t("game.near")
      : depth > 0.6
        ? t("game.short")
        : depth < -0.6
          ? t("game.long")
          : t("game.miss");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
      () => undefined,
    );
    // „Daneben!“ über der Landestelle (Welt-x → Bildschirm-x zwischen den Tonnen)
    const first = layout.binTops[0];
    const last = layout.binTops[layout.binTops.length - 1];
    const x0 = binXs[0];
    const x1 = binXs[binXs.length - 1];
    const k = x1 !== x0 ? (worldX - x0) / (x1 - x0) : 0.5;
    setFloats((f) => [
      ...f.slice(-(MAX_FLOATS - 1)),
      {
        id,
        x: Math.min(Math.max(first.x + k * (last.x - first.x), 50), screenW - 50),
        y: first.y,
        text: missText,
        color: "#FFFFFF",
      },
    ]);
  };
  const handleLand = (throwId: number, outcome?: LandOutcome) => {
    const thrown = throwMap.current.get(throwId);
    if (!thrown) return;
    throwMap.current.delete(throwId);
    const l = lock.current;
    if (mode === "survival" && l.over) return;
    let ts = thrown;
    // Greif-Wurf daneben: zählt nicht (kein Sortierfehler)
    const grab = thrown.from !== undefined;
    if (grab) {
      const again = !outcome || outcome.bin === null;
      if (again) {
        missesInRow.current += 1;
        sfx("plop");
        // Pfad: daneben wird nicht kommentiert. Nur wenn er an einer Tonne abprallt und auf den Boden fällt,
        // kommt dieselbe Einblendung wie bei einem Wurf in die Tonne. Gewertet wird nichts.
        const right = station && outcome?.near ? bins.findIndex((b) => b.category === thrown.item.category) : -1;
        if (right !== -1) {
          setBinHint({ id: ++l.id, ...layout.binTops[right], name: t(bins[right].labelKey), color: bins[right].color });
          queueBinEvent(bus.current, right, "peek");
        }
        if (!station) {
          const top0 = layout.binTops[0];
          const topN = layout.binTops[layout.binTops.length - 1];
          const span = binXs[binXs.length - 1] - binXs[0];
          const k = span ? ((outcome?.x ?? 0) - binXs[0]) / span : 0.5;
          const x = Math.min(Math.max(top0.x + k * (topN.x - top0.x), 40), screenW - 40);
          setMissRing({ id: ++l.id, x, y: top0.y, near: !!outcome?.near });
          setFloats((f) => [...f.slice(-(MAX_FLOATS - 1)), { id: ++l.id, x, y: top0.y, text: t(outcome?.near ? "game.near" : "game.miss"), color: "#FFFFFF" }]);
        }
      }
      if (station) {
        // Pfad: der nächste Gegenstand liegt schon da. Der verfehlte kommt danach noch einmal.
        if (throwMap.current.size === 0) closeLids();
        if (again) {
          stationList?.splice(picker.dailyIndex, 0, thrown.item);
          if (!itemRef.current && !inAir.current && !l.ended) setCurrentItem(drawNext());
          return;
        }
      } else {
        later(() => {
          inAir.current = null;
          closeLids();
          setCurrentItem(again ? thrown.item : drawNext());
        }, 150);
        if (again) return;
      }
    }
    // Zielwurf: über Deckel oder Rand hineingefallen → Basketball-Lob
    const via = thrown.free ? outcome?.via : null;
    const viaText =
      via === "lid" ? t("game.viaLid") : via === "rim" ? t("game.viaRim") : null;
    if (thrown.free) {
      // Zielwurf: wo ist er gelandet? Daneben = kein Sortierfehler
      if (!outcome || outcome.bin === null) {
        handleMiss(thrown, outcome);
        return;
      }
      const ok = thrown.free.accept[outcome.bin] ?? false;
      // Falsche Tonne zählt für die Pech-Hilfe wie ein Fehlwurf
      missesInRow.current = ok ? 0 : missesInRow.current + 1;
      // Perfekt (Swish) = ohne Berührung UND genau mittig gezielt
      // Pfad: jeder saubere Treffer ohne Berührung (Swish) zählt, auch mit Drall oder nicht genau mittig gezielt
      const perfect = ok && outcome.clean && (thrown.free.center || (!!station && JUICE_PATH));
      ts = { ...thrown, binIndex: outcome.bin, hit: ok, perfect };
    }
    const i = ts.binIndex;
    const bin = bins[i];
    const result: HitResult = ts.hit
      ? ts.perfect
        ? "perfect"
        : "correct"
      : "wrong";
    const feverNow = feverRef.current;
    const before = liveStats.current;
    // Zielwurf: Trickwürfe und Endspurt bringen mehr Punkte (und Zeit)
    const bonus =
      thrown.free && !grab && ts.hit
        ? aimBonus({ perfect: ts.perfect, via }, timeLeftRef.current)
        : null;
    const points = Math.round(
      getPoints(result, before.streak, feverNow) * (bonus?.factor ?? 1),
    );
    const top = layout.binTops[i];
    const id = ++l.id;
    const action = { type: "result", result, points } as const;
    const after = statsReducer(before, action);
    liveStats.current = after;
    dispatch(action);
    if (daily) setResults((r) => [...r, result]);
    // Lernstand sofort lokal mitführen (Gewichtung passt sich in der Runde an)
    const old = itemStats.current[ts.item.name] ?? EMPTY_ITEM_STAT;
    itemStats.current[ts.item.name] = ts.hit
      ? { ...old, correct: old.correct + 1, streak: old.streak + 1 }
      : { ...old, wrong: old.wrong + 1, streak: 0, lastWrong: Date.now() };
    // Zum ersten Mal richtig → neu im Sammelbuch (Rundenende)
    if (ts.hit && old.correct === 0) setNewItems((n) => [...n, ts.item]);
    // Neue Medaille für diesen Gegenstand? Gold zählt für neue Wurfspuren
    const medal = ts.hit ? medalUp(old.correct, old.correct + 1) : null;
    if (medal) {
      const name = itemName(ts.item);
      later(() => {
        sfx("unlock");
        showBanner(`${MEDAL_ICON[medal]} ${t(`medal.new.${medal}`, { item: name })}`, 2600);
      }, 700);
      if (medal === "gold") {
        const before = rewardProgress.current;
        const after = { ...before, gold: (before.gold ?? 0) + 1 };
        rewardProgress.current = after;
        const rewards = newlyUnlocked(before, after);
        if (rewards.length)
          later(() => {
            showBanner(`🎁 ${t(unlockMessageKey(rewards[0]), { name: t(rewards[0].name) })}`, 3000);
          }, 3500);
      }
    }
    // Erster richtiger Wurf mit diesem Gegenstand: er zieht ins Sammelbuch ein
    if (ts.hit && old.correct === 0 && !medal) {
      const name = itemName(ts.item);
      later(() => {
        sfx("unlock");
        showBanner(`📖 ${t("book.newItem", { item: name })}`, 2200);
      }, 700);
    }
    // Boss: 10 in Folge → sofort geschafft (sonst nach der festen Zahl Würfe)
    const isBoss = station?.kind === "boss";
    const bossWon = isBoss && after.streak >= station.goal;
    // … oder nicht mehr zu schaffen (zu wenig Würfe übrig) → nicht sinnlos weiterwerfen
    const bossLost = isBoss && !bossWon && after.streak + (station.total - after.throws) < station.goal;
    if (((fixedCount !== null && after.throws >= fixedCount) || bossWon || bossLost) && !l.ended) {
      l.ended = true;
      setAim(bus.current, null);
      // Nach einem Fehler erst die Lernkarte lesen lassen (wie bei „Ohne Fehler“)
      // … auch wenn der letzte Wurf falsch war (Tagesaufgabe, Stationen)
      // Pfad hat keine Lernkarte – nur so lange warten, bis der Hinweis zu sehen war
      later(() => setFinished(true), station ? (ts.hit ? 900 : 1500) : bossLost || !ts.hit ? learnEndMs(!!learnReason) : 900);
    }
    // Boss: alle paar Würfe tauschen zwei Nachbar-Tonnen die Plätze – nur nach
    // einem Treffer (keine Lernkarte offen) und wenn nichts mehr fliegt
    if (
      isBoss &&
      ts.hit &&
      !l.ended &&
      bins.length > 1 &&
      after.throws >= swapAt.current &&
      throwMap.current.size === 0
    ) {
      swapAt.current = after.throws + BOSS_SWAP_EVERY;
      l.swapping = true;
      setAim(bus.current, null);
      // Hinweis sofort – sonst wirkt ein Wisch in der Sperre wie verschluckt
      showBanner(`🔄 ${t("campaign.bossSwap")}`, 1700);
      sfx("aim");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
      later(() => {
        setSwapping(true);
        const k = Math.floor(Math.random() * (bins.length - 1));
        setOrder((o) => {
          const next = o ? [...o] : baseBins.map((_, j) => j);
          [next[k], next[k + 1]] = [next[k + 1], next[k]];
          return next;
        });
        sfx("throw");
      }, 700);
      later(() => {
        l.swapping = false;
        setSwapping(false);
      }, 1500);
    }
    // Pfad: die falsche Tonne schüttelt nicht den Kopf
    if (ts.hit || !station) queueBinEvent(bus.current, i, ts.hit ? (ts.perfect ? "perfect" : "hit") : "reject");
    if (ts.hit) {
      const streakNow = after.streak;
      // Serie spürbar: Bildschirmrand leuchtet in der Tonnenfarbe, kräftiger je länger
      edgeGlow.pulse(bin.colorLight, streakNow);
      // Landeklang je Material: Glas klirrt, Papier raschelt, Dose scheppert …
      sfxMaterial(itemMaterial(ts.item));
      sfxTrail(bus.current.trail, "hit");
      // Pfad: sanfter – leiser „Perfekt“-Ton, die Melodie steigt nicht bis in die schrillen Höhen
      if (ts.perfect) sfx("perfect", station ? { volume: 0.55 } : {});
      else sfxStreak(station ? Math.min(streakNow, 5) : streakNow);
      if (ts.perfect && thrown.free) {
        // Swish: „Wumms“ – kurzer Stillstand, Netz-Klang, doppelte Vibration
        sfx("swish", station ? { volume: 0.6 } : {});
        hitStop(fx.current, 70);
        later(() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined);
        }, 90);
      }
      if (ts.perfect || viaText)
        Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        ).catch(() => undefined);
      else
        // Haptik-Stufen: kräftig bei jeder 5er-Serie, sonst mittel (kein Dauer-Rütteln)
        Haptics.impactAsync(
          streakNow % 5 === 0 ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Medium,
        ).catch(() => undefined);
      // Nur Perfekt-Treffer wackeln (dezent) – sonst zittert die Kamera im Dauerfeuer
      if (ts.perfect) shake(fx.current, thrown.free ? 0.032 : 0.022);
      // Bio-Spritzer bleiben erdig (grün/braun) – Neon-Spritzer wirken bei Essensresten falsch
      const spark = MATERIAL_BURST[itemMaterial(ts.item)] === "splash" ? undefined : TRAIL_SPARKS[trailRef.current];
      queueBurst(bus.current, {
        id,
        x: layout.bins[i].x,
        y: BIN_OPENING_Y + 0.15,
        z: layout.bins[i].z + 0.1,
        // Funken in der Farbe der eigenen Wurfspur (nicht bei Bio) + je Material (Glas
        // glitzert, Papier Schnipsel, Bio Blättchen …); normale Treffer: Tonnenfarbe dabei
        colors: ts.perfect
          ? ["#FFD54A", "#FFFFFF", ...(spark ?? []), ...MATERIAL_SPARKS[itemMaterial(ts.item)]]
          : [...(spark ?? []), bin.colorLight, ...MATERIAL_SPARKS[itemMaterial(ts.item)]],
        count: ts.perfect ? 30 : feverNow ? 20 : 12,
        power: ts.perfect ? 1.25 : 1,
        ring: ts.perfect,
        style: MATERIAL_BURST[itemMaterial(ts.item)],
      });
      setFloats((f) => [
        ...f.slice(-(MAX_FLOATS - 1)),
        {
          id,
          x: top.x,
          y: top.y,
          text: `+${points}`,
          color:
            ts.perfect || feverNow || (bonus?.factor ?? 1) > 1
              ? "#FFD54A"
              : "#FFFFFF",
          // fliegt oben in die Punkte-Anzeige
          to: JUICE_FLY_POINTS && !station ? { x: screenW / 2, y: insets.top + 36 } : undefined,
        },
      ]);
      // Pfad: neuer Stern mit diesem Treffer → eigener kleiner Moment, kurz nach dem Treffer
      const starsNow = station && JUICE_PATH ? stationStars(station, after) : 0;
      if (station && starsNow > stationStars(station, before)) {
        later(() => {
          sfx(`star${starsNow as 1 | 2 | 3}`, { volume: 0.3 });
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
          const praiseId = ++l.id;
          setPraise({ id: praiseId, text: starsNow === 1 ? t("juice.goal") : t("juice.stars", { n: starsNow }), gold: true });
          later(() => setPraise((p) => (p?.id === praiseId ? null : p)), 1100);
          layout.bins.forEach((b, k) => {
            queueBurst(bus.current, { id: ++l.id, x: b.x, y: BIN_OPENING_Y + 0.3, z: b.z + 0.1, colors: ["#FFD54A", "#FFFFFF", "#3DBB63"], count: 10, power: 1.1, ring: false });
            queueBinEvent(bus.current, k, "peek");
          });
        }, 300);
      }
      // Großer Moment, selten: letzter Wurf der Runde sitzt oder der Boss ist geschafft
      if (bossWon || (fixedCount !== null && after.throws >= fixedCount)) punch(fx.current, 600);
      // Zeitbonus (Zielwurf): „+2 s“ unter der Uhr, Zeit läuft länger
      const extra = bonus?.seconds ?? 0;
      if (extra > 0 && !l.timeUp) {
        setTimeLeft((v) => Math.min(v + extra, ROUND_SECONDS));
        setFloats((f) => [
          ...f.slice(-(MAX_FLOATS - 1)),
          {
            id: ++l.id,
            x: screenW / 2,
            y: insets.top + 84,
            text: t("game.timeBonus", { s: extra }),
            color: "#8BE59A",
          },
        ]);
      }
      const praiseKey = (
        [
          "game.praise.1",
          "game.praise.2",
          "game.praise.3",
          "game.praise.4",
        ] as const
      )[id % 4];
      // Zielwurf: genau beim 3. Treffer in Folge „On Fire!“
      const fireText =
        thrown.free && streakNow === ON_FIRE_TEXT_STREAK ? t("game.onFire") : null;
      // Combo steigt (×1,5 → ×2 → ×3): das soll man spüren
      const comboUp = getMultiplier(streakNow) > getMultiplier(before.streak);
      if (comboUp) {
        showTip("combo");
        // Jede Stufe klingt höher (×1,5 → ×2 → ×3)
        sfx("comboUp", station ? { volume: 0.6 } : { rate: COMBO_PITCH[getMultiplier(streakNow)] ?? 1 });
        later(() => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
        }, 120);
      }
      // Dezent: Lob-Text nur bei Combo, Perfekt, Deckel/Rand, On Fire und Serien (5, 10 …)
      if (comboUp || ts.perfect || viaText || fireText || streakNow % 5 === 0) {
        setPraise({
          id,
          text: comboUp
            ? t("game.comboUp", {
                m: formatNumber(getMultiplier(streakNow) * (feverRef.current || streakNow % FEVER_EVERY === 0 ? 2 : 1)),
              })
            : ts.perfect
              ? t("game.perfect")
              : (viaText ?? fireText ?? t("game.praiseRow", { p: t(praiseKey), n: streakNow })),
          gold: comboUp || ts.perfect,
        });
        later(() => {
          setPraise((p) => (p?.id === id ? null : p));
        }, 900);
      }
      if (streakNow % FEVER_EVERY === 0) {
        // Serie 10, 20 …: kurzer Treffer-Stopp + leichtes Wackeln (ROADMAP R6c)
        if (!(ts.perfect && thrown.free)) hitStop(fx.current, 60);
        shake(fx.current, 0.03);
        startFever();
      }
      // Jede 5er-Serie: die anderen Tonnen hüpfen mit
      if (streakNow % 5 === 0)
        bins.forEach((_, k) => {
          if (k !== i) queueBinEvent(bus.current, k, "peek");
        });
    } else {
      // Pfad: kein Fehlerton, kein Wackeln, keine „Serie weg“-Meldung
      if (!station) {
        comboLost(before.streak);
        sfx("wrong");
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
        shake(fx.current, 0.022, "x");
      }
      const correctBin = getBinByCategory(ts.item.category) ?? bin;
      // Dezenter Hinweis in jedem Modus: die richtige Tonne hüpft kurz (nimmt
      // keine Zeit und blockiert nichts) – so lernt man auch unter Zeitdruck
      const correctIndex = bins.findIndex((b) => b.key === correctBin.key);
      if (correctIndex !== -1)
        later(() => queueBinEvent(bus.current, correctIndex, "peek"), 250);
      if (station && correctIndex !== -1)
        setBinHint({ id, ...layout.binTops[correctIndex], name: t(correctBin.labelKey), color: correctBin.color });
      // Lernkarte: beim Üben und bei „Ohne Fehler“ (die Runde endet danach ohnehin)
      if (!station && (mode === "endless" || mode === "survival")) {
        setLearn({ id, item: ts.item, bin: correctBin });
        // Mit Begründung bleibt die Karte etwas länger stehen (zum Lesen)
        later(() => {
          setLearn((v) => (v?.id === id ? null : v));
        }, learnCardMs(!!learnReason));
      }
      setMistakes((m) => [...m, { item: ts.item, bin: correctBin }]);
      if (mode === "survival") {
        l.over = true;
        l.ended = true;
        setAim(bus.current, null);
        later(() => {
          setFinished(true);
        }, station ? 1500 : learnEndMs(!!learnReason));
      }
    }
    // XP + Level-Aufstieg lokal berechnen; gespeichert wird gebündelt.
    const xp = XP_PER_RESULT[result];
    setXpEarned((v) => v + xp);
    const binKey = getBinByCategory(ts.item.category)?.key;
    queueThrowRecord({
      correct: ts.hit,
      xp,
      item: ts.item.name,
      bin: binKey,
      streak: liveStats.current.streak,
    });
    // Tagesmission mit diesem Wurf geschafft? Kurz zeigen und XP mitzählen
    if (ts.hit && missionDay.current) {
      const m = addMissionCounts(missionDay.current, {
        bins: binKey ? { [binKey]: 1 } : {},
        correct: 1,
        maxStreak: liveStats.current.streak,
        stations: 0,
      });
      missionDay.current = m.day;
      if (m.newlyDone.length > 0) {
        const bonus = m.newlyDone.length * MISSION_XP;
        setXpEarned((v) => v + bonus);
        xpTotal.current += bonus;
        setMissionsDone((n) => n + m.newlyDone.length);
        // Sofort zeigen – außer die Runde ist vorbei oder ein Level-Aufstieg hat
        // Vorrang (dann steht es im Endbildschirm)
        if (!l.ended && getLevelFromXP(xpTotal.current + xp) <= levelNow.current) {
          sfx("unlock");
          showBanner(
            m.day.done.length >= m.day.missions.length
              ? t("chest.banner")
              : `✓ ${t("mission.doneBanner", { xp: bonus })}`,
          );
        }
      }
    }
    xpTotal.current += xp;
    const newLevel = getLevelFromXP(xpTotal.current);
    if (newLevel > levelNow.current) {
      // Neue Belohnung (Spur/Sticker) durch das Level?
      const before = { ...rewardProgress.current, level: levelNow.current };
      const after = { ...before, level: newLevel };
      const rewards = newlyUnlocked(before, after);
      rewardProgress.current = after;
      if (rewards.length)
        later(() => {
          sfx("unlock");
          showBanner(`🎁 ${t(unlockMessageKey(rewards[0]), { name: t(rewards[0].name) })}`, 3000);
        }, 3400);
      levelNow.current = newLevel;
      sfx("levelup");
      showBanner(`⬆ ${t("game.levelUp", { level: newLevel })}`);
      // In Stationen und im Freien Spiel gelten deren Tonnen – dort keine „Neue Tonne“ melden
      const unlocked = station || freeBins ? undefined : getUnlockAtLevel(newLevel);
      if (unlocked)
        later(() => {
          showBanner(
            `🎁 ${t("game.newBin", { bin: t(unlocked.labelKey) })}`,
            3000,
          );
        }, 2400);
    }
  };
  const handlers = useRef({
    begin: () => {},
    aim: (_dx: number, _dy: number, _vy: number) => {},
    release: (_dx: number, _dy: number, _vy: number) => {},
    cancel: () => {},
    tap: (_x: number, _y: number) => {},
    throwTo: (_i: number) => {},
    land: (_id: number, _outcome?: LandOutcome) => {},
  });
  // Zielwurf: Wischlänge für volle Kraft (gleich auf jedem Handy: Anteil der Höhe)
  const throwCtx = () => ({
    full: screenH * FULL_SWIPE_SHARE,
    binAngles: layout.binAngles,
    binXs,
    assist: missAssist(missesInRow.current),
  });
  useLayoutEffect(() => {
    handlers.current = {
      begin: () => beginThrow(input.current, Date.now()),
      aim: (dx, dy, vy) => {
        if (lock.current.ended) return;
        if (mode === "aim") {
          // Länger gehalten: Flugbahn zeigen, Kraft mit leisem Vibrations-Klicken
          // (bewusst ohne Ton – der würde das Bild kurz anhalten)
          const shot = previewShot(input.current, Date.now(), dx, dy, vy, throwCtx());
          if (!input.current.aiming) return;
          setShotGuide(
            bus.current,
            shot && itemRef.current
              ? {
                  ...shotLanding(layout, shot),
                  strength: shot.strength,
                  ...MASS_FEEL[itemMass(itemRef.current)],
                }
              : null,
          );
          if (stepClick(input.current, shot)) Haptics.selectionAsync().catch(() => undefined);
          return;
        }
        const idx = aimFromDrag(dx, dy, layout.binAngles)?.binIndex ?? null;
        if (idx === bus.current.aim) return;
        setAim(bus.current, idx);
        if (idx !== null) {
          sfx("aim");
          Haptics.selectionAsync().catch(() => undefined);
        }
      },
      release: (dx, dy, vy) => {
        setAim(bus.current, null);
        setShotGuide(bus.current, null);
        if (mode === "aim") {
          // Schnell gewischt: Tempo = Weite; mit Vorschau: genau wie gezeigt
          const aiming = input.current.aiming && -vy < FLICK_SPEED;
          const shot = releaseShot(input.current, dx, dy, vy, throwCtx());
          if (!shot) {
            // Nach unten gewischt? Kurz erklären, wie es geht
            if (dy > 60 && !lock.current.ended) showBanner(`👆 ${t("game.swipeHint")}`, 1800);
            return;
          }
          if (__DEV__)
            // Zum Nachjustieren (landet im Metro-Log)
            console.log(
              `[wurf] ${aiming ? "halten" : "wisch"} länge=${Math.round(Math.hypot(dx, dy))}px tempo=${Math.round(-vy)} kraft=${shot.strength.toFixed(2)} weite=${shot.depth.toFixed(2)} x=${shot.x.toFixed(2)}`,
            );
          throwTo(shot.binIndex ?? 0, shot.perfect, 1, shot);
          // Dreimal nur gewischt: zeigen, dass Halten die Flugbahn zeigt
          if (aiming) heldEver.current = true;
          else if (!heldEver.current && ++flicksNoHold.current >= 3) showTip("hold");
          return;
        }
        // Schneller Wisch → kräftigere, flachere Bahn; langsamer → höherer Bogen
        const power = Math.min(Math.max(0.8 + -vy / 5000, 0.8), 1.3);
        const aim = aimFromDrag(dx, dy, layout.binAngles);
        if (aim) throwTo(aim.binIndex, aim.perfect, power);
      },
      cancel: () => {
        setAim(bus.current, null);
        setShotGuide(bus.current, null);
      },
      tap: (x, y) => {
        // Im Zielwurf zählt nur echtes Werfen
        if (mode === "aim") return;
        const i = layout.binRects.findIndex(
          (r) =>
            x >= r.x - 8 &&
            x <= r.x + r.w + 8 &&
            y >= r.y - 24 &&
            y <= r.y + r.h + 64,
        );
        if (i !== -1) throwTo(i, false);
      },
      throwTo: (i) => throwTo(i, false),
      land: (id, outcome) => perfTime("landung", () => handleLand(id, outcome)),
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
    (dx: number, dy: number, vy: number) =>
      perfTime("wurf", () => handlers.current.release(dx, dy, vy)),
    [],
  );
  const onCancel = useCallback(() => handlers.current.cancel(), []);
  const onTap = useCallback(
    (x: number, y: number) => handlers.current.tap(x, y),
    [],
  );
  /* eslint-disable react-hooks/refs */
  const gesture = useMemo(() => {
    const pan = Gesture.Pan()
      .enabled(!showEnd)
      .runOnJS(true)
      .minDistance(6)
      .onBegin(onBegin)
      .onUpdate((e) => {
        onAim(e.translationX, e.translationY, e.velocityY);
      })
      .onEnd((e) => {
        onRelease(e.translationX, e.translationY, e.velocityY);
      })
      .onFinalize(onCancel);
    const tap = Gesture.Tap()
      .enabled(!showEnd)
      .runOnJS(true)
      .maxDistance(12)
      .onEnd((e, success) => {
        if (success) onTap(e.x, e.y);
      });
    return Gesture.Race(pan, tap);
  }, [onBegin, onAim, onRelease, onCancel, onTap, showEnd]);
  /* eslint-enable react-hooks/refs */
  const sky = useSkyCover(GRAB_EVERYWHERE);
  const onFloatDone = useCallback((id: number) => {
    setFloats((f) => f.filter((x) => x.id !== id));
  }, []);
  const onActivateBin = useCallback(
    (i: number) => handlers.current.throwTo(i),
    [],
  );
  const ready = screenW > 0 && screenH > 0;
  const praiseTop = (layout.binRects[0]?.y ?? 200) - 80;
  // Name direkt unter dem schwebenden Item (≈ 30 % der Breite groß),
  // Fehler-Hinweis knapp unter den Tonnen – beides im Bild, nicht davor.
  const itemTagTop = layout.item.screen.y + screenW * 0.15 + 4;
  const learnTop = Math.max(0, ...layout.binRects.map((r) => r.y + r.h)) + 10;
  const endTitle = isTimed(mode) ? t("game.end.timeUp") : t("game.end.over");
  const newBest =
    bestBefore !== null && stats.score > bestBefore && stats.score > 0;
  return (
    <GestureDetector gesture={GRAB_EVERYWHERE ? grabThrow.gesture : gesture}>
      <View style={[styles.root, { width: screenW, height: screenH }]}>
        {ready && (
          <SceneCanvas
            width={screenW}
            height={screenH}
            layout={layout}
            bins={bins}
            scheme={scheme}
            fever={fever}
            fx={fx}
            bus={bus}
            calm={reduceMotion}
            lang={lang}
            scene={GRAB_EVERYWHERE || paintedWorld ? "hinterhof" : scene}
            dirt={paintedWorld ? 0 : undefined}
            world={paintedWorld ? worldAt : undefined}
            guide={!GRAB_EVERYWHERE && mode !== "aim"}
            openLids={mode === "aim" || grabThrow.lidsUp}
            onShown={GRAB_EVERYWHERE ? sky.onShown : undefined}
            warmItems={warmItems}
            nameTags
          />
        )}
        {ready && !showEnd && (
          <>
            {GRAB_EVERYWHERE && grabThrow.overlay}
            {missRing && <MissRing key={missRing.id} x={missRing.x} y={missRing.y} near={missRing.near} />}
            {binHint && <BinHint key={binHint.id} hint={binHint} />}
            {!swapping && (
              <BinLabels
                bins={bins}
                rects={layout.binRects}
                onActivate={onActivateBin}
              />
            )}
            {!swapping && (
              <BinNameTags bins={bins} fronts={layout.binFronts} width={layout.binFrontW} instant={GRAB_EVERYWHERE} />
            )}
            {floats.map((f) => (
              <FloatingText key={f.id} item={f} onDone={onFloatDone} />
            ))}

            {praise && (
              <View
                pointerEvents="none"
                style={[styles.praiseWrap, { top: praiseTop }]}
              >
                <Praise key={praise.id} text={praise.text} gold={praise.gold} />
              </View>
            )}
            <View
              pointerEvents="box-none"
              style={[styles.top, { paddingTop: insets.top + Spacing.sm }]}
            >
              <View pointerEvents="box-none" style={styles.topRow}>
                <IconButton
                  subtle
                  icon="x"
                  label={t("common.close")}
                  onPress={askExit}
                />
                {station ? (
                  // Kampagne: eine Tafel wie in den Online-Modi – nur, was die Station braucht (Nutzer 27.12.)
                  <VersusBoard
                    me={station.kind === "boss" ? stats.streak : stats.correct}
                    meLabel={t(station.kind === "boss" ? "versus.inRow" : "versus.correct")}
                    meGoal={station.goal}
                    extra={
                      station.kind === "boss"
                        ? // Restwürfe nur, solange das Ziel in Folge noch erreichbar ist
                          stats.streak + station.total - stats.throws >= station.goal
                          ? [{ label: t("versus.left"), value: String(station.total - stats.throws), warn: station.total - stats.throws <= 2 }]
                          : []
                        : counted
                          ? [{ label: t("versus.throw"), value: `${Math.min(stats.throws + 1, station.total)}/${station.total}` }]
                          : []
                    }
                  />
                ) : (
                <ScoreBadge
                  score={stats.score}
                  streak={stats.streak}
                  multiplier={getMultiplier(stats.streak) * (fever ? 2 : 1)}
                  feverProgress={comboProgress(stats.streak).progress}
                  fever={fever}
                />
                )}
                {station ? (
                  <View style={styles.topSpacer} />
                ) : mode === "endless" && !daily && stats.throws > 0 ? (
                  <HudButton
                    label={t("game.finish")}
                    onPress={() => setFinished(true)}
                  />
                ) : (
                  <View style={styles.topSpacer} />
                )}
              </View>
              {station && JUICE_PATH && sky.revealed && (
                <StarMeter
                  value={station.kind === "boss" ? stats.maxStreak >= station.goal ? station.goal : stats.streak : stats.correct}
                  marks={station.kind === "boss" ? [station.goal] : [station.goal, station.goal + 1, station.total]}
                />
              )}
              {isTimed(mode) && (
                <TimerBar timeLeft={timeLeft} total={ROUND_SECONDS} />
              )}
              {fever && <FeverBanner key={feverId} seconds={FEVER_SECONDS} paused={asking} />}
            </View>
            {banner && (
              <View
                pointerEvents="none"
                style={[styles.bannerWrap, { top: insets.top + (station && JUICE_PATH ? 112 : 96) }]}
              >
                <Banner key={banner.id} text={banner.text} />
              </View>
            )}
            {/* Tipp und Lernkarte liegen an derselben Stelle – die Lernkarte (nach
                einem Fehlwurf) hat Vorrang, der Tipp wartet so lange (Zeit läuft nicht) */}
            {tips.tip && !showEnd && !learnShown && (
              <View pointerEvents="box-none" style={[styles.overlayRow, { top: learnTop }]}>
                <TipCard text={t(tips.tip.key)} onClose={tips.dismiss} />
              </View>
            )}
            {(mode === "endless" || mode === "survival") && learn && (
              <View
                pointerEvents="none"
                style={[styles.overlayRow, { top: learnTop }]}
              >
                <LearnCard
                  key={learn.id}
                  item={learn.item}
                  bin={learn.bin}
                  reason={learnReason ? ITEM_REASONS[learn.item.name]?.[lang] : undefined}
                />
              </View>
            )}
            {GRAB_EVERYWHERE && sky.revealed && currentItem && (
              <ItemPill text={itemName(currentItem)} hint={hasThrown ? undefined : t("trick.curveHint")} bottom={insets.bottom + Spacing.lg} />
            )}
            {!GRAB_EVERYWHERE && currentItem && (
              <View
                pointerEvents="none"
                style={[styles.overlayRow, { top: itemTagTop }]}
              >
                <ItemCard
                  key={currentItem.name}
                  item={currentItem}
                  showHint={!hasThrown}
                  hint={mode === "aim" ? t("game.aimHint") : undefined}
                  mass={mode === "aim" ? itemMass(currentItem) : undefined}
                  medal={currentMedal}
                />
              </View>
            )}
          </>
        )}
        {showEnd && (
          <EndScreen
            title={endTitle}
            stats={stats}
            startXp={startXp}
            xpEarned={xpEarned + (stationMission ? MISSION_XP : 0)}
            missionsDone={roundMissions}
            chestEarned={chestEarned}
            newBins={unlockedBins}
            newItems={newItems}
            rewardText={starReward}
            daily={daily}
            station={station}
            onNext={onNext}
            results={results}
            newBest={newBest}
            mistakes={mistakes}
            onAgain={onAgain}
            onMenu={onExit}
            board={station ? undefined : boardFor(mode, daily)}
            // Solo-Modi ohne Rangliste: auf die Online-Variante mit Rangliste hinweisen (R4f)
            online={!station && !daily ? (mode === "time" ? "sprint" : mode === "survival" ? "survival" : undefined) : undefined}
          />
        )}
        {/* Vorhang zuletzt: deckt Szene UND Anzeigen, bis alles fertig ist – dann erscheint alles zugleich */}
        {edgeGlow.element}
        {sky.element}
      </View>
    </GestureDetector>
  );
}
/** Die 3D-Fläche. Eigene memo-Komponente: Punkte, Lob, „+10“ und Timer
 *  rendern nur das HUD neu – die Canvas (und R3F) bleiben unberührt. */
/** Meldet einmal, wenn die Szene fertig ist: ein paar Bilder gezeichnet (Shader, erste Modelle) und alle Texturen
 *  geladen – dann erscheint alles auf einmal (Nutzer 24.12.). Die Kamera fliegt dabei nicht ein (noIntro). */
function FirstFrames({ onShown }: { onShown: () => void }) {
  const frames = useRef(0);
  const sent = useRef(false);
  useFrame(() => {
    if (sent.current) return;
    frames.current++;
    if (frames.current >= 24 && !texturesPending() && !modelsPending()) {
      sent.current = true;
      onShown();
    }
  });
  return null;
}

export const SceneCanvas = memo(function SceneCanvas({
  width,
  height,
  onShown,
  ...scene
}: { width: number; height: number; onShown?: () => void } & ComponentProps<typeof GameScene>) {
  return (
    <Canvas
      style={{ position: "absolute", left: 0, top: 0, width, height }}
      shadows={false}
      camera={{ fov: CAMERA_FOV, near: 0.1, far: 80 }}
      gl={{ antialias: ANTIALIAS }}
      onCreated={(s) =>
        devLog(
          "CANVAS",
          "erstellt",
          s.size.width,
          s.size.height,
          "screen",
          width,
          height,
        )
      }
    >
      <GameScene {...scene} noIntro={scene.noIntro ?? !!onShown} />
      {onShown && <FirstFrames onShown={onShown} />}
    </Canvas>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: {
    position: "absolute",
    top: 0,
    left: Spacing.md,
    right: Spacing.md,
    gap: Spacing.sm,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  topSpacer: { width: 48 },
  praiseWrap: { position: "absolute", left: 0, right: 0 },
  bannerWrap: { position: "absolute", left: 0, right: 0 },
  overlayRow: {
    position: "absolute",
    left: Spacing.md,
    right: Spacing.md,
    alignItems: "center",
  },
});
