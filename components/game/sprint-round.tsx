// Datei: components/game/sprint-round.tsx — Zeit-Sprint (R4a) und Survival (R4b)
// (Route: app/runde.tsx?mode=sprint bzw. mode=survival)
//
// Survival (kind="survival"): kein Fehler erlaubt, jeder Gegenstand hat nur
// kurz Zeit (Balken unter dem Gegenstand), das Tempo steigt bis zum
// Höchsttempo. Falsch oder zu langsam = Runde vorbei; oben läuft die Zeit
// hoch. Regeln: game/survival.ts. Sonst alles wie beim Zeit-Sprint:
//
// Zufallsgegner (R4d): Jeder fertige Lauf geht als Code an den Server
// (supabase/online.sql). Gibt es heute einen Lauf eines anderen Spielers mit
// ähnlich vielen Treffern, fliegt er als Gegner mit (umschaltbar auf den eigenen
// Ghost). Ohne Netz oder Server: wie bisher gegen den eigenen Ghost.
//
// 30 Sekunden, so viele richtig wie möglich. Die Gegenstände kommen heute für
// alle in derselben Reihenfolge; dein bester Sprint von heute fliegt als
// durchsichtiger Ghost zur selben Sekunde mit (noch keiner → Übungs-Ghost).
// Oben zeigen Punkte, Restzeit und Tauziehen den Live-Stand. Mehr richtig
// gewinnt. Regeln und Wertung: game/sprint.ts. Aufbau wie das Ghost-Rennen
// (ghost-round.tsx); Zufallsgegner, Freunde und Rangliste folgen (R4d–f).

import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Alert,
  Animated,
  Easing,
  Pressable,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Image } from "expo-image";
import { GestureDetector } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ItemPill } from "@/components/game/backyard-hud";
import { Countdown, PLAYER } from "@/components/game/duel-round";
import { createFx, shake } from "@/components/game/fx";
import { MATERIAL_BURST, MATERIAL_SPARKS, SceneCanvas } from "@/components/game/game-round";
import { GRAB_LAYOUT, type GrabSpin, useGrabThrow, useSkyCover } from "@/components/game/grab-throw";
import { spinStage } from "@/components/game/hit-juice";
import { ConfettiRain } from "@/components/game/confetti-rain";
import { useEdgeGlow } from "@/components/game/edge-glow";
import { ResultScreen } from "@/components/game/result-screen";
import { noEmoji, WoodButton, WoodLearn, WoodPill, WoodRules, WoodText, WoodTitle, useIntroOnce } from "@/components/game/wood-ui";
import { ONLINE_SCENE } from "@/components/game/world-scene";
import { Banner, BinNameTags, FloatingText, type FloatText } from "@/components/game/hud";
import { Cheer, VersusBoard } from "@/components/game/versus-board";
import {
  createBus,
  queueBinEvent,
  queueBurst,
  queueThrow,
  setLandHandler,
  setPreview,
  type LandOutcome,
  type ThrowSpec,
} from "@/components/game/scene-bus";
import { IconButton } from "@/components/ui/icon-button";
import { ITEM_IMAGES } from "@/constants/item-images";
import { type Item } from "@/constants/items";
import { Radius, Spacing } from "@/constants/theme";
import { getBinByCategory } from "@/game/bins";
import { type GhostRun, type GhostThrow } from "@/game/ghost";
import { sprintTrackFor } from "@/game/ghost-track";
import { itemMass, itemMaterial, MASS_FEEL } from "@/game/item-mass";
import { JUICE_SOFT_RIM } from "@/game/juice";
import { BIN_OPENING_Y, computeLayout, shotLanding } from "@/game/layout";
import { type FreeShot } from "@/game/logic";
import {
  decodeSprint,
  encodeSprint,
  parseSprint,
  practiceSprint,
  SPRINT_MS,
  sprintResult,
  type SprintResult,
  sprintRun,
} from "@/game/sprint";
import { MISSION_XP, type MissionDay } from "@/game/missions";
import { itemLimit, practiceSurvival, SURVIVAL_MAX_MS, survivalResult, survivalRun } from "@/game/survival";
import { useAppSettings, useAppTheme, useI18n } from "@/providers/app-settings";
import {
  fetchFriendRun,
  fetchRandomRun,
  formatFriendCode,
  getFriendCode,
  leaderboardReady,
  submitOnlineRun,
} from "@/utils/leaderboard";
import { playMusic } from "@/utils/music";
import { preloadSfx, refreshSfxSetting, sfx, sfxMaterial, sfxTrail } from "@/utils/sfx";
import {
  getMissionDay,
  getSprintBest,
  getSurvivalBest,
  getRunRecord,
  queueOnlineMission,
  saveSprintBest,
  saveSurvivalBest,
  saveRunRecord,
  todayKey,
} from "@/utils/storage";

import { useLater } from "./round-hooks";

type Phase = "ready" | "countdown" | "play" | "end";

/** Holzbrett der Karten (wie das Rundenende, components/game/result-screen.tsx). */
const PLANK = require("@/assets/online/entwurf/brett.png");

/** Nach dem Ablauf der Zeit: so lange fliegen die letzten Würfe noch (ms). */
const END_MS = 1100;
/** Kurze Pause nach jedem Wurf – wahlloses Dauerwischen lohnt sich nicht (ms). */
const THROW_GAP_MS = 400;
/** Survival: nur gegen Doppelwischen – die Zeit je Gegenstand ist ohnehin knapp (ms). */
const SURVIVAL_GAP_MS = 150;
/** Überholen: höchstens so oft melden (ms). */
const OVERTAKE_GAP_MS = 5000;

/** Survival: nach dem Ausscheiden Zeit zum Lesen des Lern-Hinweises (ms). */
const OUT_MS = 1800;

type EndInfo = {
  run: GhostRun;
  result: SprintResult;
  newBest: boolean;
  /** Allzeit-Rekord dieser Art geknackt (Jubel mit Konfetti). */
  newRecord: boolean;
  /** Tagesmission „1 Online-Runde“ mit diesem Lauf geschafft ("chest": war die letzte). */
  mission: "done" | "chest" | null;
};

export type SprintKind = "sprint" | "survival";

const KIND = {
  sprint: { emoji: "⏱️", getBest: getSprintBest, saveBest: saveSprintBest },
  survival: { emoji: "🛡️", getBest: getSurvivalBest, saveBest: saveSurvivalBest },
} as const;

export function SprintRound({
  kind = "sprint",
  friend,
  onAgain,
  onExit,
}: {
  kind?: SprintKind;
  /** Freundes-Code: gegen dessen Lauf von heute statt gegen einen Zufallsgegner. */
  friend?: string;
  onAgain: () => void;
  onExit: () => void;
}) {
  const survival = kind === "survival";
  const insets = useSafeAreaInsets();
  const { scheme } = useAppTheme();
  const { t, lang, itemName } = useI18n();
  const { reduceMotion } = useAppSettings();
  const fx = useRef(createFx());
  const bus = useRef(createBus());
  useEffect(() => {
    fx.current.calm = reduceMotion;
  }, [reduceMotion]);
  const [day] = useState(todayKey);
  const { bins, queue, correctBins } = useMemo(() => sprintTrackFor(day, kind), [day, kind]);
  const binOf = useCallback((it: Item) => bins.findIndex((b) => b.category === it.category), [bins]);
  const practice = useMemo(
    () => (survival ? practiceSurvival : practiceSprint)(day, correctBins, bins.length),
    [survival, day, correctBins, bins.length],
  );
  const { width: screenW, height: screenH } = useWindowDimensions();
  // Kamera und Wurf wie in den Pfad-Runden (Welt 1): Greif-Wurf, Zielring, Drall (Nutzer 15.12.: „1 zu 1 wie Welt 1“)
  const layout = useMemo(() => computeLayout(screenW, screenH, bins.length, GRAB_LAYOUT), [screenW, screenH, bins.length]);
  const binXs = useMemo(() => layout.bins.map((b) => b.x), [layout]);
  const later = useLater();

  // Bester eigener Lauf dieser Art von heute (oder null → Übungs-Ghost)
  const [best, setBest] = useState<GhostRun | null>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    KIND[kind]
      .getBest()
      .then((raw) => setBest(parseSprint(raw, day)))
      .catch(() => undefined)
      .finally(() => setLoaded(true));
  }, [day, kind]);
  // Allzeit-Rekord – dezent oben in der Runde (Nutzer 26.12.: Survival und Zeit-Sprint)
  const [record, setRecord] = useState(0);
  useEffect(() => {
    getRunRecord(kind)
      .then(setRecord)
      .catch(() => undefined);
  }, [kind]);
  const recordNow = Math.max(record, best?.correct ?? 0);
  const phaseRef = useRef<Phase>("ready");
  // Tagesmissionen: ist „1 Online-Runde“ heute noch offen? (fürs Ende)
  const missionDay = useRef<MissionDay | null>(null);
  useEffect(() => {
    getMissionDay()
      .then((d) => {
        missionDay.current = d;
      })
      .catch(() => undefined);
  }, []);
  // Zufallsgegner: ähnlich stark wie der eigene Bestlauf (sonst wie der Übungs-Ghost);
  // mit `friend` der Lauf des Freundes von heute
  const [rival, setRival] = useState<{ name: string; run: GhostRun } | null>(null);
  /** Herausgeforderter Freund hat heute noch keinen Lauf (Name zum Anzeigen). */
  const [friendNoRun, setFriendNoRun] = useState<string | null>(null);
  /** Lauf des Freundes kam nicht an (kein Netz, Server nicht eingerichtet). */
  const [friendLost, setFriendLost] = useState(false);
  const [vsOwn, setVsOwn] = useState(false);
  /** Suche läuft noch (nur mit eingerichtetem Server) – ruhiger Hinweis statt Springen. */
  const [searching, setSearching] = useState(leaderboardReady);
  /** Ghost für die Zeitgeber der Runde (nach jedem Zeichnen aktuell, siehe unten). */
  const ghostRef = useRef({ ghost: practice, ghostName: "", practiceGhost: true, ownBest: false });
  useEffect(() => {
    if (!loaded) return;
    let alive = true;
    const search = friend
      ? fetchFriendRun(friend, kind, day)
      : fetchRandomRun(kind, day, (best ?? practice).correct);
    search
      .then((found) => {
        if (alive && friend && found && !found.code) setFriendNoRun(found.name);
        if (alive && friend && !found) setFriendLost(true);
        const throws = found?.code ? decodeSprint(found.code, correctBins, bins.length) : null;
        // Nur bis zum Ende des 3-2-1 übernehmen – danach fliegt schon der bisherige Ghost
        if (!alive || !found || !throws || (phaseRef.current !== "ready" && phaseRef.current !== "countdown")) return;
        const run = survival ? survivalRun(day, throws, found.ms ?? 0) : sprintRun(day, throws);
        if (run.throws.length === 0) return;
        // Sofort auch für den Anpfiff merken – kommt er vor dem nächsten Zeichnen, fliegt sonst der alte Ghost
        ghostRef.current = { ghost: run, ghostName: found.name, practiceGhost: false, ownBest: false };
        setRival({ name: found.name, run });
      })
      .catch(() => undefined)
      .finally(() => alive && setSearching(false));
    return () => {
      alive = false;
    };
    // Nur einmal nach dem Laden suchen – nicht nach jedem neuen Bestwert
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);
  const vsRival = !!rival && !vsOwn;
  const ghost = vsRival ? rival.run : (best ?? practice);
  const ghostName = vsRival ? rival.name : best ? t("ghost.name") : t("ghost.practiceName");
  // Zeitgeber lesen den Ghost erst beim Anpfiff (ghostRef) – ein Gegner, der im 3-2-1 ankommt, fliegt mit
  useEffect(() => {
    ghostRef.current = { ghost, ghostName, practiceGhost: !vsRival && !best, ownBest: !vsRival && !!best };
  });

  const [phase, setPhase] = useState<Phase>("ready");
  const goPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  }, []);
  const [count, setCount] = useState(3);
  const [index, setIndex] = useState(0);
  const [item, setItem] = useState<Item | null>(null);
  const [me, setMe] = useState(0);
  const [startedAt, setStartedAt] = useState(0);
  /** Ende der Runde – die Uhr bleibt dort stehen. */
  const [stoppedAt, setStoppedAt] = useState<number | null>(null);
  /** Survival: Zeit für den aktuellen Gegenstand (Balken). */
  const [limit, setLimit] = useState(0);
  /** Survival: zählt jeden neuen Gegenstand – ein alter Zu-langsam-Timer greift nicht mehr. */
  const itemSeq = useRef(0);
  /** Survival: Zeitpunkt des Ausscheidens (ms ab Start). */
  const outAt = useRef(0);
  const startRef = useRef(0);
  const myThrows = useRef<GhostThrow[]>([]);
  /** Überholen (Nutzer 26.12.: süchtig machen): Treffer beider Seiten; gemeldet wird nur das eigene Vorbeiziehen. */
  // behind = der Ghost lag schon einmal echt vorne (nur dann ist ein Vorbeiziehen ein Überholen)
  const race = useRef({ me: 0, ghost: 0, behind: false, at: 0 });
  /** Kurze Jubel-Zeile unter der Tafel (Überholen). */
  const [cheer, setCheer] = useState<{ id: number; text: string } | null>(null);
  /** Vor diesem Zeitpunkt zählt kein neuer Wurf (THROW_GAP_MS). */
  const lockUntil = useRef(0);
  /** Lauf per „Beenden“ verworfen – dann wird nichts gespeichert. */
  const quitting = useRef(false);
  const ids = useRef(0);
  /** Eigene Würfe und Ghost-Würfe in der Luft (für die Landung). */
  const flying = useRef(new Map<number, { hit: boolean; bin: number; item: Item; ghost: boolean; at?: number; i?: number }>());
  /** Deckel zu nach der Landung (vom Greif-Wurf, der erst weiter unten entsteht). */
  const closeLids = useRef(() => {});
  const intro = useIntroOnce(kind);
  /** Eigener Gegenstand in der Luft – erst nach der Landung zählt er (danach kommt der nächste). */
  const inAir = useRef<Item | null>(null);
  const [hasThrown, setHasThrown] = useState(false);
  const [floats, setFloats] = useState<FloatText[]>([]);
  const [banner, setBanner] = useState<{ id: number; text: string } | null>(null);
  const [end, setEnd] = useState<EndInfo | null>(null);

  useEffect(() => {
    refreshSfxSetting();
    preloadSfx();
    playMusic("game");
  }, []);

  const showBanner = useCallback(
    (text: string, ms = 1600) => {
      const id = ++ids.current;
      setBanner({ id, text });
      AccessibilityInfo.announceForAccessibility(text.replace(/[^\p{L}\p{N}\s:,.!–-]/gu, "").trim());
      later(() => setBanner((b) => (b?.id === id ? null : b)), ms);
    },
    [later],
  );

  // Die Strecke ist lang genug – zur Sicherheit beginnt sie sonst von vorn
  /** `at` = ms seit dem Start (Survival: bestimmt die Zeit für den Gegenstand). */
  const showItem = (i: number, at = 0) => {
    const next = queue[i % queue.length] ?? null;
    setIndex(i);
    setItem(next);
    setPreview(bus.current, next);
    if (survival && next) {
      // Wer zu lange wartet, scheidet aus
      const seq = ++itemSeq.current;
      const ms = itemLimit(at);
      setLimit(ms);
      later(() => itemSeq.current === seq && out("slow", next), ms);
    }
  };

  /** Wurf des Ghosts – genau zu seiner Zeit, nur solange der Sprint läuft. */
  const ghostThrow = (g: GhostThrow) => {
    if (phaseRef.current !== "play") return;
    const it = queue[g.i % queue.length];
    if (!it) return;
    const spec: ThrowSpec = { id: ++ids.current, item: it, binIndex: g.bin, hit: g.correct, perfect: false, glow: false, ghost: true };
    flying.current.set(spec.id, { hit: g.correct, bin: g.bin, item: it, ghost: true });
    queueThrow(bus.current, spec);
    // Ghost-Punkte stehen nicht mehr oben (Nutzer 26.12.: nur das Nötige) – erst am Ende (gezählt bei seiner Landung)
  };

  const finish = () => {
    const run = survival ? survivalRun(day, myThrows.current, outAt.current) : sprintRun(day, inOrder(myThrows.current, correctBins, bins.length));
    const newBest = !quitting.current && run.correct > 0 && (!best || run.correct > best.correct);
    if (newBest) KIND[kind].saveBest(JSON.stringify(run)).catch(() => undefined);
    const newRecord = !quitting.current && run.correct > recordNow;
    // Jubel erst, wenn es schon einen Rekord gab – der erste Lauf behält seinen „gespeichert“-Hinweis
    const cheerRecord = newRecord && recordNow > 0;
    if (newRecord) {
      setRecord(run.correct);
      saveRunRecord(kind, run.correct).catch(() => undefined);
      // Jubel, sobald die Endtafel steht (Fanfare nach dem End-Ton)
      if (cheerRecord) later(() => {
        sfx("levelup");
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      }, 700);
    }
    let mission: EndInfo["mission"] = null;
    if (!quitting.current) {
      submitOnlineRun(kind, day, encodeSprint(run), run.correct, run.ms).catch(() => undefined);
      queueOnlineMission().catch(() => undefined);
      const d = missionDay.current;
      if (d && d.missions.some((m) => m.id === "online") && !d.done.includes("online")) {
        mission = d.done.length + 1 >= d.missions.length ? "chest" : "done";
        missionDay.current = { ...d, done: [...d.done, "online"] };
      }
    }
    setEnd({ run, result: (survival ? survivalResult : sprintResult)(run, ghostRef.current.ghost), newBest, newRecord: cheerRecord, mission });
    goPhase("end");
    sfx("end");
    playMusic("menu");
  };

  /** Zeit um: keine Würfe mehr, beim Ghost gleich seinen Endstand zeigen. */
  const timeUp = () => {
    if (phaseRef.current !== "play") return;
    phaseRef.current = "end";
    setStoppedAt(Date.now());
    setItem(null);
    setPreview(bus.current, null);
    showBanner(`⏱️ ${t("sprint.timeUp")}`, END_MS);
    later(finish, END_MS);
  };

  /** Survival vorbei: falsch (Hinweis zeigt schon handleThrow), zu langsam oder geschafft. */
  const out = (reason: "wrong" | "slow" | "miss" | "max", missed?: Item) => {
    if (phaseRef.current !== "play") return;
    phaseRef.current = "end";
    const now = Date.now();
    outAt.current = now - startRef.current;
    itemSeq.current += 1;
    setStoppedAt(now);
    setItem(null);
    setPreview(bus.current, null);
    if (reason === "slow" || reason === "miss") {
      // Auch hier lernen: wohin der Gegenstand gehört, richtige Tonne hüpft
      const bin = missed ? getBinByCategory(missed.category) : undefined;
      const right = missed ? binOf(missed) : -1;
      if (right >= 0) queueBinEvent(bus.current, right, "peek");
      showBanner(
        `${t(reason === "miss" ? "survival.missOut" : "survival.slow")}${bin && missed ? ` · ${t("duel.belongsIn", { item: itemName(missed), bin: t(bin.labelKey) })}` : ""}`,
        OUT_MS,
      );
      sfx("plop");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
    }
    if (reason === "max") showBanner(`🏁 ${t("survival.max")}`, OUT_MS);
    later(finish, OUT_MS);
  };

  const start = () => {
    if (phaseRef.current !== "ready") return;
    intro.seen();
    goPhase("countdown");
    setCount(3);
    sfx("tick");
    later(() => {
      setCount(2);
      sfx("tick");
    }, 700);
    later(() => {
      setCount(1);
      sfx("tick");
    }, 1400);
    later(() => {
      goPhase("play");
      sfx("comboUp");
      const now = Date.now();
      startRef.current = now;
      setStartedAt(now);
      race.current = { me: 0, ghost: 0, behind: false, at: 0 };
      setCheer(null);
      showItem(0, 0);
      const { ghost: g0, ghostName: name } = ghostRef.current;
      for (const g of g0.throws) later(() => ghostThrow(g), g.ms);
      if (survival) {
        // Ghost raus: Bescheid geben – jeder weitere Treffer zählt fürs Ergebnis
        if (g0.ms < SURVIVAL_MAX_MS)
          later(() => phaseRef.current === "play" && showBanner(`👻 ${t("survival.ghostOut", { name })}`), g0.ms + 300);
        later(() => out("max"), SURVIVAL_MAX_MS);
        return;
      }
      // Die letzten 3 Sekunden ticken hörbar
      for (const s of [3, 2, 1]) later(() => phaseRef.current === "play" && sfx("tick"), SPRINT_MS - s * 1000);
      later(timeUp, SPRINT_MS);
    }, 2100);
  };

  /** Greif-Wurf losgelassen: fliegt mit echter Physik – gewertet wird erst bei der Landung (resolveLand). */
  const handleThrow = (shot: FreeShot, spin: GrabSpin) => {
    // Sperre zählt nur beim Greifen (canGrab) – ein schon gegriffener Gegenstand wird nie still verschluckt
    if (phaseRef.current !== "play" || !item || (survival && (inAir.current || Date.now() < lockUntil.current))) return;
    const current = item;
    const now = Date.now();
    // Der Zeit-um-Timer kann ein paar ms später kommen – solche Würfe zählen nicht
    if (!survival && now - startRef.current > SPRINT_MS) return;
    lockUntil.current = now + (survival ? SURVIVAL_GAP_MS : THROW_GAP_MS);
    // Survival: geworfen ist rechtzeitig – der Zu-langsam-Timer dieses Gegenstands greift nicht mehr
    itemSeq.current += 1;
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
      free: { accept: bins.map((bn) => bn.category === current.category), center: shot.perfect && !spin.curve },
    };
    // Drall färbt die Spur (wie im Pfad)
    const stage = spinStage(spin.curve ?? 0);
    if (stage === 3) spec.fire = true;
    else if (stage > 0) spec.glow = true;
    flying.current.set(spec.id, { hit: false, bin: -1, item: current, ghost: false, at: now - startRef.current, i: index });
    inAir.current = current;
    setHasThrown(true);
    queueThrow(bus.current, spec);
    // Zeit-Sprint (Nutzer 25.12.): der nächste Gegenstand liegt sofort unten bereit – nicht erst nach der Landung
    if (!survival) showItem(index + 1, now - startRef.current);
    else {
      setItem(null);
      setPreview(bus.current, null);
    }
    sfx("throw");
    sfxTrail(bus.current.trail, "throw");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  };

  /** Lernmoment: sagen, wohin es gehört, richtige Tonne hüpft. */
  const showBelongs = (current: Item) => {
    const right = binOf(current);
    if (right >= 0) later(() => queueBinEvent(bus.current, right, "peek"), 250);
    const binDef = getBinByCategory(current.category);
    if (binDef) showBanner(t("duel.belongsIn", { item: itemName(current), bin: t(binDef.labelKey) }), survival ? OUT_MS : 1500);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
  };
  /** Treffer in Folge (für die Serien-Meldung). */
  const streak = useRef(0);
  const edgeGlow = useEdgeGlow();
  /** Eigener Wurf gelandet: in einer Tonne → zählt (richtig/falsch); daneben → Survival vorbei, Sprint zählt es wie falsch. */
  const resolveLand = (current: Item, at: number, outcome?: LandOutcome, thrownI = index) => {
    // Deckel zu erst, wenn kein eigener Wurf mehr fliegt (Ghost-Würfe zählen nicht)
    if (survival || ![...flying.current.values()].some((f) => !f.ghost)) {
      inAir.current = null;
      closeLids.current();
    }
    if (phaseRef.current !== "play") return;
    if (!outcome || outcome.bin === null || bins[outcome.bin].category !== current.category) streak.current = 0;
    if (!outcome || outcome.bin === null) {
      // Daneben: kurz zeigen, wo
      sfx("plop");
      const top0 = layout.binTops[0];
      const topN = layout.binTops[layout.binTops.length - 1];
      const span = binXs[binXs.length - 1] - binXs[0];
      const k = span ? ((outcome?.x ?? 0) - binXs[0]) / span : 0.5;
      const x = Math.min(Math.max(top0.x + k * (topN.x - top0.x), 40), screenW - 40);
      setFloats((fl) => [...fl.slice(-5), { id: ++ids.current, x, y: top0.y, text: t(outcome?.near ? "game.near" : "game.miss"), color: "#FFFFFF" }]);
      // Survival (Nutzer, 16.12.): auch daneben beendet die Runde
      if (survival) {
        out("miss", current);
        return;
      }
      // Sprint: der nächste liegt schon bereit – daneben zählt wie falsch (kein Punkt); im Lauf-Code als falsche Tonne
      const right = binOf(current);
      // Nutzer 26.12.: kein Anhalten – sofort weiterwerfen; Hinweis, wohin es gehört, bleibt
      myThrows.current.push({ i: thrownI, ms: at, bin: (Math.max(right, 0) + 1) % bins.length, correct: false });
      showBelongs(current);
      return;
    }
    const bin = outcome.bin;
    const correct = bins[bin].category === current.category;
    myThrows.current.push({ i: thrownI, ms: at, bin, correct });
    if (correct) {
      setMe((n) => n + 1);
      const r = race.current;
      r.me += 1;
      const top = layout.binTops[bin];
      // Überholt: eigene Zeile unter der Tafel (nicht als Banner – „gehört in …“ bleibt stehen);
      // höchstens alle 5 s – ein unterdrücktes Überholen wird nicht nachgeholt
      if (r.behind && r.me > r.ghost) {
        r.behind = false;
        if (Date.now() - r.at > OVERTAKE_GAP_MS) {
          r.at = Date.now();
          sfx("unlock");
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
          const { ghostName: name, practiceGhost, ownBest } = ghostRef.current;
          const text = practiceGhost ? t("versus.ahead") : ownBest ? t("versus.overtakeBest") : t("versus.overtake", { name });
          setCheer({ id: ++ids.current, text: `⚡ ${text}` });
        }
      }
      setFloats((fl) => [...fl.slice(-5), { id: ++ids.current, x: top.x, y: top.y, text: "+1", color: "#FFE07A" }]);
      // Saftig: alle 5 in Folge gibt es Klang + Meldung (Treffer-Vibration kommt schon beim Landen)
      streak.current += 1;
      edgeGlow.pulse(bins[bin].colorLight, streak.current);
      if (streak.current % 5 === 0) {
        sfx("comboUp");
        const n = streak.current;
        setFloats((fl) => [...fl.slice(-5), { id: ++ids.current, x: top.x, y: top.y - 50, text: t("sprint.row", { n }), color: "#FFB347" }]);
      }
      if (survival) showItem(index + 1, Date.now() - startRef.current);
      return;
    }
    // Survival: Runde vorbei; Sprint: nur der Hinweis – ohne Sperre, sofort weiterwerfen (Nutzer)
    showBelongs(current);
    if (survival) out("wrong");
  };
  const landRef = useRef(resolveLand);
  useLayoutEffect(() => {
    landRef.current = resolveLand;
  });
  const throwRef = useRef(handleThrow);
  useLayoutEffect(() => {
    throwRef.current = handleThrow;
  });

  // Landung: eigene Treffer jubeln, der Ghost bleibt leise (Tonne wackelt nur)
  useEffect(() => {
    const b = bus.current;
    setLandHandler(b, (id, outcome) => {
      const thrown = flying.current.get(id);
      if (!thrown) return;
      flying.current.delete(id);
      const { item: it, ghost: isGhost } = thrown;
      if (isGhost) {
        if (thrown.hit) {
          queueBinEvent(b, thrown.bin, "bump");
          // Erst wenn der Ghost echt vorne liegt, ist das nächste Vorbeiziehen ein Überholen (Ausgleich zählt nicht)
          const r = race.current;
          r.ghost += 1;
          if (r.ghost > r.me) r.behind = true;
        }
        return;
      }
      // Eigener Greif-Wurf: die Physik sagt, in welcher Tonne er liegt
      landRef.current(it, thrown.at ?? 0, outcome, thrown.i);
      if (!outcome || outcome.bin === null) return;
      const bin = outcome.bin;
      const hit = bins[bin].category === it.category;
      queueBinEvent(b, bin, hit ? "hit" : "reject");
      if (hit) {
        // Landeklang je Material (Glas klirrt, Dose scheppert …)
        sfxMaterial(itemMaterial(it));
        sfxTrail(bus.current.trail, "hit");
        sfx("perfect");
        shake(fx.current, 0.02);
        queueBurst(b, {
          id: ++ids.current,
          x: layout.bins[bin].x,
          y: BIN_OPENING_Y + 0.15,
          z: layout.bins[bin].z + 0.1,
          // Spielerfarbe + Funken je Material; Flugart wie im Hauptspiel (Bio spritzt, Glas splittert …)
          // Bio-Spritzer bleiben erdig (wie im Hauptspiel)
          colors:
            MATERIAL_BURST[itemMaterial(it)] === "splash"
              ? MATERIAL_SPARKS[itemMaterial(it)]
              : [PLAYER[0].color, "#FFFFFF", "#FFD54A", ...MATERIAL_SPARKS[itemMaterial(it)]],
          count: 22,
          power: 1.1,
          ring: true,
          style: MATERIAL_BURST[itemMaterial(it)],
        });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      } else sfx("plop");
    });
    return () => setLandHandler(b, () => undefined);
  }, [layout, bins]);

  // Die Uhr hält im Dialog nicht an – sonst gäbe er Bedenkzeit (Online-Wertung); der Text sagt es.
  // Endet der Lauf, während der Dialog offen ist, zählt er normal (erst „Beenden“ verwirft ihn).
  const askExit = () => {
    if (phaseRef.current === "end" || phaseRef.current === "ready") {
      onExit();
      return;
    }
    Alert.alert(t("ghost.quit.title"), t(survival ? "survival.quit.message" : "sprint.quit.message"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("duel.quit.confirm"),
        style: "destructive",
        onPress: () => {
          // Lauf ist inzwischen zu Ende (zählt schon) → Ergebnis zeigen statt still verlassen
          if (phaseRef.current === "end") return;
          // Vorzeitig beendet: der Lauf zählt nicht, ein neuer Rekord bleibt aber gespeichert
          const hits = myThrows.current.filter((x) => x.correct).length;
          if (hits > recordNow) saveRunRecord(kind, hits).catch(() => undefined);
          quitting.current = true;
          onExit();
        },
      },
    ]);
  };

  const grabThrow = useGrabThrow({
    layout,
    binXs,
    width: screenW,
    height: screenH,
    bus,
    enabled: phase === "play",
    canGrab: () =>
      phaseRef.current === "play" &&
      !!item &&
      (!survival || !inAir.current) &&
      Date.now() >= lockUntil.current,
    assist: () => undefined,
    onThrow: (shot, spin) => throwRef.current(shot, spin),
  });
  useLayoutEffect(() => {
    closeLids.current = grabThrow.closeLids;
  });
  // Bis der Hinterhof steht: Himmelfarbe davor (wie im Pfad)
  const sky = useSkyCover(true);


  const ready = screenW > 0 && screenH > 0;
  const onFloatDone = useCallback((id: number) => setFloats((f) => f.filter((x) => x.id !== id)), []);

  return (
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
          // Neuer Look (Nutzer 15.12.): gemalte Welt 1 als Kulisse, Tonnen wie im Pfad (Tonnen-Satz bleibt der des Tages)
          scene="hinterhof"
          dirt={0}
          world={ONLINE_SCENE}
          guide={false}
          openLids={grabThrow.lidsUp}
          warmItems={queue}
          onShown={sky.onShown}
          nameTags
        />
      )}
      {ready && <BinNameTags bins={bins} fronts={layout.binFronts} width={layout.binFrontW} instant />}
      {phase === "play" && grabThrow.overlay}

      <GestureDetector gesture={grabThrow.gesture}>
        <View
          style={StyleSheet.absoluteFill}
          pointerEvents={phase === "play" ? "auto" : "none"}
          accessible
          accessibilityLabel={t("ghost.swipe")}
        />
      </GestureDetector>

      {floats.map((f) => (
        <FloatingText key={f.id} item={f} onDone={onFloatDone} />
      ))}

      {/* Oben: du gegen den Ghost, Restzeit und Tauziehen */}
      <View pointerEvents="box-none" style={[styles.top, { paddingTop: insets.top + Spacing.sm }]}>
        <View pointerEvents="box-none" style={styles.topRow}>
          <IconButton subtle icon="x" label={t("common.close")} onPress={askExit} />
          {/* Eine Tafel, nur das Nötige (Nutzer 26.12.): Survival nur Punkte, Sprint Punkte + Restzeit */}
          <VersusBoard
            me={me}
            meLabel={t("common.points")}
            clock={
              survival
                ? undefined
                : { label: t("game.time"), since: phase === "play" || phase === "end" ? startedAt : null, stop: stoppedAt, total: SPRINT_MS }
            }
          />
          {/* Gegengewicht zum X-Knopf, damit die Tafel mittig sitzt */}
          <View style={styles.topSpacer} />
        </View>
      </View>

      {cheer && phase === "play" && (
        <View pointerEvents="none" style={[styles.cheerWrap, { top: insets.top + 66 }]}>
          <Cheer key={cheer.id} text={cheer.text} />
        </View>
      )}

      {banner && (
        <View pointerEvents="none" style={[styles.bannerWrap, { top: insets.top + 120 }]}>
          <Banner key={banner.id} text={banner.text} />
        </View>
      )}

      {item && phase === "play" && sky.revealed && (
        <>
          <ItemPill text={itemName(item)} hint={hasThrown ? undefined : t("trick.curveHint")} bottom={insets.bottom + Spacing.lg} />
          {!survival && queue.length > 1 && (
            <NextPreview item={queue[(index + 1) % queue.length]} label={t("sprint.next")} name={itemName(queue[(index + 1) % queue.length])} bottom={insets.bottom + Spacing.lg} />
          )}
          {survival && limit > 0 && (
            <View pointerEvents="none" style={[styles.timerRow, { bottom: insets.bottom + Spacing.lg + 70 }]}>
              <ItemTimer key={`t${index}`} ms={limit} color="#56C23F" warn={TIMER_WARN} />
            </View>
          )}
        </>
      )}

      {phase === "ready" && (
        <View
          pointerEvents="box-none"
          style={[styles.cover, { paddingTop: insets.top + 90, paddingBottom: insets.bottom + Spacing.lg }]}
        >
          <View style={styles.card}>
            <Image source={PLANK} contentFit="fill" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
            <WoodTitle text={t(`${kind}.title`)} />
            {intro.show && <WoodRules text={t(`${kind}.rules`)} />}
            <WoodPill
              text={
                vsRival
                  ? t("online.rival", { name: rival.name, correct: rival.run.correct })
                  : best
                    ? t(`${kind}.best`, { correct: best.correct })
                    : t(`${kind}.practice`)
              }
            />
            {/* Suche, Umschalt-Knopf und Freundes-Hinweise teilen sich einen Platz in Knopfhöhe –
                die Karte springt nicht */}
            {(searching || rival || friendNoRun || friendLost) && (
              <View style={styles.rivalSlot}>
                {friendNoRun ? (
                  <WoodText small muted text={t("friends.noRun", { name: friendNoRun })} />
                ) : friendLost ? (
                  <WoodText small muted text={t("friends.runLost")} />
                ) : rival ? (
                  <WoodButton
                    title={
                      vsOwn
                        ? t("online.playRival", { name: rival.name })
                        : best
                          ? t("ghost.code.mine")
                          : t("online.vsPractice")
                    }
                    icon={vsOwn ? "globe" : "user"}
                    onPress={() => setVsOwn((v) => !v)}
                  />
                ) : (
                  <WoodText small muted text={friend ? t("friends.loading") : t("online.searching")} />
                )}
              </View>
            )}
            <WoodButton blue title={t("duel.start")} icon="play" disabled={!loaded} onPress={start} />
          </View>
        </View>
      )}

      {phase === "countdown" && (
        <View pointerEvents="none" style={styles.countWrap}>
          <Countdown key={count} n={count} calm={reduceMotion} />
        </View>
      )}

      {phase === "end" && end && (
        <SprintEnd
          kind={kind}
          end={end}
          ghost={ghost}
          ghostName={ghostName}
          practice={!vsRival && !best}
          rival={vsRival ? rival.name : null}
          first={!best}
          vsOther={vsRival}
          queue={queue}
          onAgain={onAgain}
          onMenu={onExit}
        />
      )}
      {phase === "end" && end?.newRecord && <ConfettiRain delay={650} />}
      {/* Vorhang zuletzt: deckt Szene UND Anzeigen, bis alles fertig ist */}
      {edgeGlow.element}
      {sky.element}
    </View>
  );
}

/** Fest statt Theme: der Balken liegt über der 3D-Szene (sieht hell wie dunkel gleich aus). */
const TIMER_WARN = "#E53935";

/** Survival: Balken unter dem Gegenstand, der in `ms` leer läuft (nativ animiert);
 *  im letzten Drittel blendet er in Rot über (Spielerfarbe ist schon orange) und wird
 *  dicker – so ist „gleich vorbei“ auch ohne Farbe (Rot-Grün-Schwäche) erkennbar. */
function ItemTimer({ ms, color, warn }: { ms: number; color: string; warn: string }) {
  const [k] = useState(() => new Animated.Value(1));
  const [warnOpacity] = useState(() => k.interpolate({ inputRange: [0, 0.3, 0.4, 1], outputRange: [1, 1, 0, 0] }));
  const [thick] = useState(() => k.interpolate({ inputRange: [0, 0.3, 0.4, 1], outputRange: [2, 2, 1, 1] }));
  useEffect(() => {
    const anim = Animated.timing(k, { toValue: 0, duration: ms, easing: Easing.linear, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [k, ms]);
  return (
    <Animated.View style={[styles.timerTrack, { transform: [{ scaleY: thick }] }]}>
      <Animated.View style={[styles.timerFill, { backgroundColor: color, transform: [{ scaleX: k }] }]} />
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          styles.timerFill,
          { backgroundColor: warn, opacity: warnOpacity, transform: [{ scaleX: k }] },
        ]}
      />
    </Animated.View>
  );
}

function SprintEnd({
  kind,
  end,
  ghost,
  ghostName,
  practice,
  rival,
  first,
  vsOther,
  queue,
  onAgain,
  onMenu,
}: {
  kind: SprintKind;
  /** Name des Zufallsgegners, sonst null (eigener oder Übungs-Ghost). */
  rival: string | null;
  end: EndInfo;
  ghost: GhostRun;
  ghostName: string;
  practice: boolean;
  /** Noch kein eigener Lauf dieser Art von heute (erster Lauf wird gespeichert). */
  first: boolean;
  /** Gegen einen Zufallsgegner gespielt – dann kommt beim nächsten Mal wieder einer. */
  vsOther: boolean;
  queue: Item[];
  onAgain: () => void;
  onMenu: () => void;
}) {
  const { t, formatNumber } = useI18n();
  const { run, result, newBest, newRecord, mission } = end;
  const sec = (ms: number) => `${formatNumber(Math.round(ms / 100) / 10)} s`;
  const title = rival
    ? t(result === "win" ? "ghost.winFriend" : result === "lose" ? "ghost.loseFriend" : "ghost.drawFriend", {
        name: rival,
      })
    : result === "win"
      ? t(practice ? "ghost.winPractice" : "ghost.win")
      : result === "lose"
        ? t("ghost.lose")
        : t("ghost.draw");
  // Jeder Gegenstand nur einmal (die Strecke wiederholt sich)
  const learn = [
    ...new Map(
      run.throws
        .filter((x) => !x.correct)
        .map((x) => queue[x.i % queue.length])
        .filter((i): i is Item => !!i)
        .map((i) => [i.name, i]),
    ).values(),
  ];
  const rows: [string, string | number, string | number][] = [
    [t("ghost.row.correct"), run.correct, ghost.correct],
    kind === "survival"
      ? [t("survival.row.time"), sec(run.ms), sec(ghost.ms)]
      : [t("sprint.row.throws"), run.throws.length, ghost.throws.length],
  ];
  const heads = [t("ghost.me"), ghostName];
  const rankLock = useRef(0);
  // Teilen (ROADMAP R8a): Ergebnis + eigener Freundes-Code, damit man zurückfordern kann.
  // Code schon jetzt laden – „Teilen“ wartet nie aufs Netz (fehlt er, ohne Code)
  const [friendCode, setFriendCode] = useState<string | null>(null);
  useEffect(() => {
    if (!leaderboardReady) return;
    let alive = true;
    getFriendCode()
      .then((c) => alive && setFriendCode(c))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  const shareLock = useRef(0);
  const share = () => {
    if (Date.now() < shareLock.current) return;
    shareLock.current = Date.now() + 1500;
    // Gegen einen echten Gegner: geschlagen oder gleichauf nennen, sonst nur das Ergebnis
    const outcome = rival && result === "win" ? "win" : rival && result === "draw" ? "tie" : "score";
    let text = t(`share.${kind}.${outcome}`, { name: rival ?? "", n: run.correct });
    if (friendCode) text += `\n${t("share.code", { code: formatFriendCode(friendCode) })}`;
    Share.share({ message: text }).catch(() => undefined);
  };
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(`${title} ${run.correct} : ${ghost.correct}`);
  }, [title, run.correct, ghost.correct]);

  // Rundenende wie in den Pfad-Runden (Holzschild, Holzbrett, Holzknöpfe) – Inhalt passend zum Modus
  const missionText = mission ? `${t("mission.endDone", { xp: MISSION_XP })}${mission === "chest" ? ` · ${t("chest.end")}` : ""}` : undefined;
  const pill = newRecord
    ? t("record.new", { n: run.correct })
    : newBest ? noEmoji(`${t(vsOther ? "online.newBest" : first ? `${kind}.firstSaved` : `${kind}.newBest`)}`) : missionText;
  return (
    <ResultScreen
      title={t(result === "win" ? "result.win" : result === "lose" ? "result.lose" : "result.draw")}
      stars={null}
      scoreLabel={`${heads[0]} : ${heads[1]}`}
      score={`${run.correct} : ${ghost.correct}`}
      rows={rows.map(([label, l, r]) => ({ done: result !== "lose", text: `${label}: ${l} – ${r}` }))}
      pill={pill}
      onHome={onMenu}
      homeLabel={t("duel.menu")}
      onShare={run.correct > 0 ? share : undefined}
      nextLabel={t("ghost.again")}
      nextIcon="rotate-ccw"
      onNext={onAgain}
    >
      <WoodText text={title} />
      {(newBest || newRecord) && missionText ? <WoodText small text={missionText} /> : null}
      <WoodLearn items={learn} />
      {leaderboardReady && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            // Sperre gegen Doppeltippen (sonst zwei Ranglisten übereinander)
            if (Date.now() < rankLock.current) return;
            rankLock.current = Date.now() + 900;
            router.push({ pathname: "/rangliste", params: { tab: kind } });
          }}
          style={({ pressed }) => [styles.rankLink, pressed && styles.pressed]}
        >
          <Text style={styles.rankText}>{t("home.rank")}</Text>
        </Pressable>
      )}
    </ResultScreen>
  );
}

/** Zeit-Sprint: Würfe landen nicht immer in Wurf-Reihenfolge (der nächste fliegt schon). Der Lauf-Code
 *  (game/sprint.ts) erwartet je Gegenstand einen Eintrag in Reihenfolge – sortieren, Lücken (noch in der Luft,
 *  als die Zeit ablief) als falsch füllen, Zeiten nie rückwärts. */
function inOrder(throws: GhostThrow[], correctBins: number[], binCount: number): GhostThrow[] {
  const byI = new Map(throws.map((t) => [t.i, t]));
  const last = Math.max(-1, ...throws.map((t) => t.i));
  const out: GhostThrow[] = [];
  let ms = 0;
  for (let i = 0; i <= last; i++) {
    const t = byI.get(i);
    ms = Math.max(ms, t?.ms ?? ms);
    const right = correctBins[i % correctBins.length] ?? 0;
    out.push(t ? { ...t, ms } : { i, ms, bin: (right + 1) % binCount, correct: false });
  }
  return out;
}

/** Kleine Vorschau rechts unten: was als Nächstes kommt (Bild + Name). */
function NextPreview({ item, label, name, bottom }: { item: Item | undefined; label: string; name: string; bottom: number }) {
  if (!item) return null;
  const src = ITEM_IMAGES[item.name];
  return (
    <View pointerEvents="none" style={[styles.nextWrap, { bottom }]} accessible accessibilityLabel={`${label}: ${name}`}>
      <Text allowFontScaling={false} style={styles.nextLabel}>{label}</Text>
      <View style={styles.nextThumb}>
        {src ? <Image source={src} contentFit="cover" style={StyleSheet.absoluteFill} /> : <Text style={styles.nextEmoji}>{item.emoji}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  nextWrap: { position: "absolute", right: 12, alignItems: "center", gap: 2, opacity: 0.9 },
  nextLabel: { fontFamily: "Fredoka_700Bold", fontSize: 11, color: "#3E220C", backgroundColor: "#FBEBCB", borderColor: "#7A4A24", borderWidth: 1.5, borderRadius: 8, paddingHorizontal: 6, overflow: "hidden" },
  nextThumb: { width: 38, height: 38, borderRadius: 10, borderWidth: 2, borderColor: "#7A4A24", backgroundColor: "#D9D5CA", overflow: "hidden", alignItems: "center", justifyContent: "center" },
  nextEmoji: { fontSize: 20 },
  root: { flex: 1 },
  rankLink: { minHeight: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: Spacing.md },
  rankText: { fontFamily: "Fredoka_700Bold", fontSize: 16, color: "#4A2B14", textDecorationLine: "underline" },
  pressed: { opacity: 0.7 },
  flex: { flex: 1 },
  center: { textAlign: "center" },
  shadow: { textAlign: "center", textShadowColor: "rgba(0,0,0,0.6)", textShadowRadius: 4 },
  top: { position: "absolute", top: 0, left: Spacing.md, right: Spacing.md, gap: Spacing.sm },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Spacing.sm },
  topSpacer: { width: 44 },
  cheerWrap: { position: "absolute", left: Spacing.md, right: Spacing.md, alignItems: "center" },
  counter: { minWidth: 52, alignItems: "center" },
  bannerWrap: { position: "absolute", left: 0, right: 0 },
  overlayRow: { position: "absolute", left: Spacing.md, right: Spacing.md, alignItems: "center", gap: Spacing.xs },
  cover: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.2)",
    justifyContent: "flex-end",
    paddingHorizontal: Spacing.md,
  },
  // Holz-Look (Nutzer, 14.12.): Pergament mit Holzrahmen wie die Karten im Menü
  // Holzbrett wie das Rundenende (Bild als Hintergrund)
  card: { paddingHorizontal: 26, paddingTop: 26, paddingBottom: 24, gap: Spacing.md },
  timerRow: { position: "absolute", left: "22%", right: "22%" },
  pill: { borderRadius: Radius.lg, paddingVertical: Spacing.sm, paddingHorizontal: Spacing.sm },
  countWrap: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  endRoot: { ...StyleSheet.absoluteFill },
  endContent: { paddingHorizontal: Spacing.md, gap: Spacing.md },
  table: { borderRadius: Radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.sm },
  tableRow: { flexDirection: "row", alignItems: "center", paddingVertical: Spacing.sm, gap: Spacing.sm },
  tableLabel: { flex: 1.2 },
  tableHead: { flex: 1, alignItems: "center", borderRadius: Radius.sm, paddingVertical: Spacing.xs },
  tableCell: { flex: 1, textAlign: "center" },
  highlight: { borderRadius: Radius.lg, padding: Spacing.md, gap: Spacing.xs },
  learn: { borderRadius: Radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.md, gap: Spacing.sm },
  learnRow: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  rivalSlot: { minHeight: 48, justifyContent: "center" },
  timerTrack: {
    width: 120,
    height: 6,
    borderRadius: 3,
    overflow: "hidden",
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  timerFill: { width: "100%", height: "100%", borderRadius: 3, transformOrigin: "left" },
  binTag: { borderRadius: Radius.pill, paddingHorizontal: Spacing.sm, paddingVertical: 2 },
});
