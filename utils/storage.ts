// Datei: utils/storage.ts — erweitert um Level-Berechnung, Highscore-, Streak- und Wurf-Speicherung
import AsyncStorage from "@react-native-async-storage/async-storage";

// ── Storage Keys ──────────────────────────────────────────────────────
import { type CampaignStars, freePlayBins, getStation, headStartStars, withStars } from "@/game/campaign";
import {
  addMissionCounts,
  EMPTY_COUNTS,
  MISSION_XP,
  type MissionCounts,
  type MissionDay,
  missionDayFor,
} from "@/game/missions";
import { type BinKey } from "@/constants/theme";
import { migrateItemStats } from "@/game/item-stats-migration";
import { CHEST_XP, chestReward, type TrailReward } from "@/game/rewards";
import { goldCount } from "@/game/mastery";
import { type FlameStatus, flameState, nextStreak } from "@/utils/streak";

export const StorageKeys = {
  SOUND_ENABLED: "muell_sound_enabled",
  MUSIC_ENABLED: "muell_music_enabled",
  HIGHSCORE_RUNDEN: "muell_highscore_runden",
  HIGHSCORE_ZEIT: "muell_highscore_zeit",
  HIGHSCORE_ENDLOS: "muell_highscore_endlos",
  HIGHSCORE_ZIELWURF: "muell_highscore_zielwurf",
  /** Längste Serie richtiger Würfe in der Trickwurf-Arena (Hauptseite). */
  ARENA_BEST: "muell_arena_best",
  STREAK_COUNT: "muell_streak_count",
  STREAK_LAST_DATE: "muell_streak_last_date",
  STREAK_RESCUE: "muell_streak_rescue",
  TOTAL_XP: "muell_total_xp",
  LEVEL: "muell_level",
  TOTAL_CORRECT: "muell_total_correct",
  TOTAL_PLAYED: "muell_total_played",
  HAS_SEEN_TUTORIAL: "muell_has_seen_tutorial",
  USER_NAME: "muell_user_name",
  THEME_MODE: "muell_theme_mode",
  LANGUAGE: "muell_language",
  LAST_MODE: "muell_last_mode",
  MODE_STATS: "muell_mode_stats",
  // v2: neue Level-Reihe und Sterne mit Bonus-Ziel (alte Sterne passen nicht mehr)
  TRICK_STARS: "muell_trick_stars_v2",
  TRICK_DAILY: "muell_trick_daily",
  SEEN_TIPS: "muell_seen_tips",
  TRAIL: "muell_trail",
  BIN_SKIN: "muell_bin_skin",
  PLAYER_ID: "muell_player_id",
  PLAYER_NAME: "muell_player_name",
  PENDING_SCORES: "muell_pending_scores",
  REDUCE_MOTION: "muell_reduce_motion",
  LEARN_REASON: "muell_learn_reason",
  ITEM_STATS: "muell_item_stats",
  DAILY_RESULT: "muell_daily_result",
  /** Schnell-Duell schon einmal geöffnet (sonst „Neu“-Punkt im Menü). */
  SEEN_DUEL: "muell_seen_duel",
  /** Neues Menü (untere Leiste, app/bereiche.tsx) statt der Menü-Tonnen – Test. */
  /** Ghost-Rennen: bester Lauf von heute (game/ghost.ts). */
  GHOST_BEST: "muell_ghost_best",
  SPRINT_BEST: "muell_sprint_best",
  SURVIVAL_BEST: "muell_survival_best",
  /** Zeit-Sprint / Survival: Allzeit-Rekord (richtige Würfe, Zahl als Text). */
  SPRINT_RECORD: "muell_sprint_record",
  SURVIVAL_RECORD: "muell_survival_record",
  /** Kampagne: Sterne je Station (game/campaign.ts). */
  CAMPAIGN_STARS: "muell_campaign_stars",
  /** Kampagne: Vorsprung nach Level schon vergeben (einmalig, „1“). */
  CAMPAIGN_HEAD_START: "muell_campaign_head_start",
  /** Tagesmissionen von heute mit Fortschritt (game/missions.ts). */
  MISSIONS: "muell_missions",
  /** Truhen: verdient (alle 3 Missionen eines Tages) und geöffnet. */
  CHESTS_EARNED: "muell_chests_earned",
  CHESTS_OPENED: "muell_chests_opened",
  /** Tag, an dem der Hinweis „Flamme gerettet“ schon gezeigt wurde. */
  FLAME_RESCUE_SEEN: "muell_flame_rescue_seen",
  /** Parcours-Runde: beste Punkte je Parcours (eigener Schlüssel, nicht die Trick-Sterne). */
  PARCOURS_BEST: "muell_parcours_best",
  PARCOURS_TODAY: "muell_parcours_today",
} as const;

type StorageKey = (typeof StorageKeys)[keyof typeof StorageKeys];

// ── Helpers ───────────────────────────────────────────────────────────
export async function getItem(key: StorageKey): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(key);
  } catch (error: unknown) {
    console.warn(`[Storage] Fehler beim Lesen von "${key}":`, error);
    return null;
  }
}

export async function setItem(key: StorageKey, value: string): Promise<void> {
  try {
    await AsyncStorage.setItem(key, value);
  } catch (error: unknown) {
    console.warn(`[Storage] Fehler beim Schreiben von "${key}":`, error);
  }
}

export async function getNumber(key: StorageKey): Promise<number> {
  const value = await getItem(key);
  return value !== null ? parseInt(value, 10) || 0 : 0;
}

export async function setNumber(key: StorageKey, value: number): Promise<void> {
  await setItem(key, value.toString());
}

export async function getBoolean(
  key: StorageKey,
  defaultValue = true,
): Promise<boolean> {
  const value = await getItem(key);
  return value !== null ? value === "true" : defaultValue;
}

export async function setBoolean(
  key: StorageKey,
  value: boolean,
): Promise<void> {
  await setItem(key, value.toString());
}

export async function removeItems(keys: StorageKey[]): Promise<void> {
  try {
    await AsyncStorage.multiRemove(keys);
  } catch (error: unknown) {
    console.warn(`[Storage] Fehler beim Löschen:`, error);
  }
}

// Schreibzugriffe laufen nacheinander, damit sich schnelle Würfe nicht überschreiben.
let writeQueue: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(task);
  writeQueue = run.catch(() => undefined);
  return run;
}

// ── Zurücksetzen ──────────────────────────────────────────────────────

/** Bleiben beim Zurücksetzen: Einstellungen, gesehene Hinweise und das
 *  Online-Profil (das löscht „Online-Daten löschen“). Alles andere ist
 *  Spielfortschritt – neue Schlüssel werden also automatisch mitgelöscht. */
const KEEP_ON_RESET: readonly StorageKey[] = [
  StorageKeys.SOUND_ENABLED,
  StorageKeys.MUSIC_ENABLED,
  StorageKeys.THEME_MODE,
  StorageKeys.LANGUAGE,
  StorageKeys.REDUCE_MOTION,
  StorageKeys.LEARN_REASON,
  StorageKeys.LAST_MODE,
  StorageKeys.HAS_SEEN_TUTORIAL,
  StorageKeys.SEEN_TIPS,
  StorageKeys.SEEN_DUEL,
  StorageKeys.USER_NAME,
  StorageKeys.PLAYER_ID,
  StorageKeys.PLAYER_NAME,
];

export async function resetProgress(): Promise<void> {
  // Erst offene Würfe schreiben, sonst tauchen sie nach dem Löschen wieder auf.
  await flushThrowRecords();
  await enqueue(() => removeItems(Object.values(StorageKeys).filter((k) => !KEEP_ON_RESET.includes(k))));
}

// ── Highscore Helpers ─────────────────────────────────────────────────
export type HighscoreMode = "runden" | "zeit" | "endlos" | "zielwurf";

export function getHighscoreKey(mode: HighscoreMode): StorageKey {
  const map: Record<string, StorageKey> = {
    runden: StorageKeys.HIGHSCORE_RUNDEN,
    zeit: StorageKeys.HIGHSCORE_ZEIT,
    endlos: StorageKeys.HIGHSCORE_ENDLOS,
    zielwurf: StorageKeys.HIGHSCORE_ZIELWURF,
  };
  return map[mode];
}

export async function getBestHighscore(): Promise<number> {
  const scores = await Promise.all([
    getNumber(StorageKeys.HIGHSCORE_RUNDEN),
    getNumber(StorageKeys.HIGHSCORE_ZEIT),
    getNumber(StorageKeys.HIGHSCORE_ENDLOS),
    getNumber(StorageKeys.HIGHSCORE_ZIELWURF),
  ]);
  return Math.max(...scores);
}

/** Speichert den Wert nur, wenn er besser ist. Gibt zurück, ob es ein neuer Bestwert war. */
export function saveHighscore(
  mode: HighscoreMode,
  score: number,
): Promise<boolean> {
  return enqueue(async () => {
    const key = getHighscoreKey(mode);
    const current = await getNumber(key);
    if (score > current) {
      await setNumber(key, score);
      return true;
    }
    return false;
  });
}

// ── Statistik pro Modus ───────────────────────────────────────────────

export type ModeKey = "endless" | "survival" | "time" | "aim";

export type ModeStats = {
  games: number;
  bestStreak: number;
  bestCorrect: number;
  throws: number;
  correct: number;
};

export type ModeStatsMap = Record<ModeKey, ModeStats>;

const EMPTY_MODE_STATS: ModeStats = {
  games: 0,
  bestStreak: 0,
  bestCorrect: 0,
  throws: 0,
  correct: 0,
};

function emptyModeStatsMap(): ModeStatsMap {
  return {
    endless: { ...EMPTY_MODE_STATS },
    survival: { ...EMPTY_MODE_STATS },
    time: { ...EMPTY_MODE_STATS },
    aim: { ...EMPTY_MODE_STATS },
  };
}

export async function getModeStats(): Promise<ModeStatsMap> {
  const base = emptyModeStatsMap();
  const raw = await getItem(StorageKeys.MODE_STATS);
  if (!raw) return base;

  try {
    const parsed = JSON.parse(raw) as Partial<ModeStatsMap>;
    return {
      endless: { ...base.endless, ...parsed.endless },
      survival: { ...base.survival, ...parsed.survival },
      time: { ...base.time, ...parsed.time },
      aim: { ...base.aim, ...parsed.aim },
    };
  } catch {
    return base;
  }
}

/** Wird einmal pro beendeter Runde aufgerufen. */
export function recordRound(
  mode: ModeKey,
  round: { maxStreak: number; throws: number; correct: number },
): Promise<void> {
  return enqueue(async () => {
    const all = await getModeStats();
    const m = all[mode];

    all[mode] = {
      games: m.games + 1,
      bestStreak: Math.max(m.bestStreak, round.maxStreak),
      bestCorrect: Math.max(m.bestCorrect, round.correct),
      throws: m.throws + round.throws,
      correct: m.correct + round.correct,
    };

    await setItem(StorageKeys.MODE_STATS, JSON.stringify(all));
  });
}

// ── Streak Helpers (Tages-Flamme, Logik in utils/streak.ts) ──────────
export async function getStreakData(): Promise<{
  count: number;
  lastDate: string | null;
  lastRescue: string | null;
}> {
  const [count, lastDate, lastRescue] = await Promise.all([
    getNumber(StorageKeys.STREAK_COUNT),
    getItem(StorageKeys.STREAK_LAST_DATE),
    getItem(StorageKeys.STREAK_RESCUE),
  ]);
  return { count, lastDate, lastRescue };
}

/** „Flamme gerettet“ nur einmal zeigen: true beim ersten Abruf des Tages (merkt ihn sich). */
export function takeRescueNotice(): Promise<boolean> {
  return enqueue(async () => {
    const today = todayKey();
    if ((await getItem(StorageKeys.FLAME_RESCUE_SEEN)) === today) return false;
    await setItem(StorageKeys.FLAME_RESCUE_SEEN, today);
    return true;
  });
}

/** Flamme für die Anzeige: Tage in Folge und ob sie heute gerettet wurde/werden kann. */
export async function getFlame(): Promise<{ count: number; status: FlameStatus }> {
  return flameState(await getStreakData(), todayKey());
}

export async function updateStreak(): Promise<{
  newCount: number;
  isNewDay: boolean;
}> {
  const today = todayKey();
  const old = await getStreakData();
  const next = nextStreak(old, today);
  if (next.lastDate === old.lastDate) return { newCount: next.count, isNewDay: false };

  await Promise.all([
    setNumber(StorageKeys.STREAK_COUNT, next.count),
    setItem(StorageKeys.STREAK_LAST_DATE, today),
    next.rescued ? setItem(StorageKeys.STREAK_RESCUE, today) : Promise.resolve(),
  ]);

  return { newCount: next.count, isNewDay: true };
}

// ── XP / Level Helpers ────────────────────────────────────────────────

/** XP, die für den Aufstieg von `level` auf `level + 1` nötig sind. */
export function getXPForLevel(level: number): number {
  return Math.floor(100 * Math.pow(1.3, level - 1));
}

/** Gesamt-XP, ab der `level` beginnt (Level 1 beginnt bei 0). */
export function getXPToReachLevel(level: number): number {
  let total = 0;
  for (let l = 1; l < level; l++) total += getXPForLevel(l);
  return total;
}

export function getLevelFromXP(totalXP: number): number {
  let xp = Math.max(totalXP, 0);
  let level = 1;
  let needed = getXPForLevel(level);

  while (xp >= needed && level < 999) {
    xp -= needed;
    level++;
    needed = getXPForLevel(level);
  }

  return level;
}

/** Alles, was die Startseite für die Fortschrittsanzeige braucht. */
export function getLevelProgress(totalXP: number) {
  const level = getLevelFromXP(totalXP);
  const levelStartXP = getXPToReachLevel(level);
  const range = getXPForLevel(level);
  const nextLevelXP = levelStartXP + range;
  const xpIntoLevel = Math.max(totalXP - levelStartXP, 0);

  return {
    level,
    levelStartXP,
    nextLevelXP,
    xpIntoLevel,
    progress: Math.min(xpIntoLevel / Math.max(range, 1), 1),
    xpRemaining: Math.max(nextLevelXP - totalXP, 0),
  };
}

export async function addXP(
  amount: number,
): Promise<{ totalXP: number; level: number; leveledUp: boolean }> {
  const currentXP = await getNumber(StorageKeys.TOTAL_XP);
  const oldLevel = getLevelFromXP(currentXP);

  const newXP = currentXP + Math.max(0, Math.round(amount));
  const level = getLevelFromXP(newXP);

  await Promise.all([
    setNumber(StorageKeys.TOTAL_XP, newXP),
    setNumber(StorageKeys.LEVEL, level),
  ]);

  return { totalXP: newXP, level, leveledUp: level > oldLevel };
}

export function getLevelTitle(level: number): string {
  if (level >= 50) return "♻️ Umwelt-Legende";
  if (level >= 30) return "🌟 Recycling-Meister";
  if (level >= 20) return "🏆 Sortier-Experte";
  if (level >= 10) return "📦 Sortier-Profi";
  if (level >= 5) return "🌱 Müll-Kenner";
  return "🔰 Müll-Anfänger";
}

// ── Würfe gebündelt speichern ─────────────────────────────────────────
// Pro Wurf zu speichern hieße ~10 Lese-/Schreibzugriffe – bei Schnellwürfen
// unnötige Last. Stattdessen sammeln und kurz nach dem letzten Wurf (bzw.
// beim Verlassen der Runde) in einem Rutsch schreiben. Level-Aufstiege
// berechnet das Spiel selbst aus der Start-XP.

const pendingThrows = { played: 0, correct: 0, xp: 0 };
const pendingItems = new Map<string, { correct: number; wrong: number }>();
/** Fortschritt der Tagesmissionen seit dem letzten Speichern. */
let pendingMissions: MissionCounts = { ...EMPTY_COUNTS, bins: {} };
let flushTimer: ReturnType<typeof setTimeout> | null = null;

export function queueThrowRecord(params: {
  correct: boolean;
  xp: number;
  item?: string;
  /** Tonne des Gegenstands (für die Tagesmissionen). */
  bin?: BinKey;
  /** Serie nach diesem Wurf. */
  streak?: number;
}) {
  if (params.correct) {
    const m = pendingMissions;
    m.correct += 1;
    if (params.bin) m.bins[params.bin] = (m.bins[params.bin] ?? 0) + 1;
    m.maxStreak = Math.max(m.maxStreak, params.streak ?? 0);
  }
  if (params.item) {
    const p = pendingItems.get(params.item) ?? { correct: 0, wrong: 0 };
    if (params.correct) p.correct += 1;
    else p.wrong += 1;
    pendingItems.set(params.item, p);
  }
  pendingThrows.played += 1;
  pendingThrows.correct += params.correct ? 1 : 0;
  pendingThrows.xp += params.xp;
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushThrowRecords().catch(() => undefined);
  }, 1500);
}

/** Schreibt gesammelte Würfe; wartet außerdem auf alle laufenden Schreibvorgänge. */
export function flushThrowRecords(): Promise<void> {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (pendingThrows.played === 0 && pendingMissions.stations === 0 && !pendingMissions.online) {
    return enqueue(async () => undefined);
  }
  const batch = { ...pendingThrows };
  const missions = pendingMissions;
  pendingMissions = { ...EMPTY_COUNTS, bins: {} };
  const items = new Map(pendingItems);
  pendingThrows.played = 0;
  pendingThrows.correct = 0;
  pendingThrows.xp = 0;
  pendingItems.clear();
  return enqueue(async () => {
    if (items.size > 0) {
      const all = await getItemStats();
      const now = Date.now();
      items.forEach((delta, name) => {
        const old = all[name] ?? EMPTY_ITEM_STAT;
        all[name] = {
          correct: old.correct + delta.correct,
          wrong: old.wrong + delta.wrong,
          // Zuletzt falsch → bald wieder üben; richtig → Fehler „verblassen“
          lastWrong: delta.wrong > 0 ? now : old.lastWrong,
          streak: delta.wrong > 0 ? 0 : old.streak + delta.correct,
        };
      });
      await setItem(StorageKeys.ITEM_STATS, JSON.stringify(all));
    }
    // Tagesmissionen: Fortschritt dazu, geschaffte bringen XP
    const { day, newlyDone } = addMissionCounts(await loadMissionDay(), missions);
    await setItem(StorageKeys.MISSIONS, JSON.stringify(day));
    batch.xp += newlyDone.length * MISSION_XP;
    // Alle 3 gerade geschafft → eine Truhe (öffnen im Pfad)
    if (newlyDone.length > 0 && day.done.length >= day.missions.length) {
      await setNumber(StorageKeys.CHESTS_EARNED, (await getNumber(StorageKeys.CHESTS_EARNED)) + 1);
    }
    // Flamme: zählt, sobald heute eine Mission geschafft oder die Tagesaufgabe gespielt ist
    if (day.done.length > 0 || (await getTodayDaily())) await updateStreak();
    if (batch.played === 0) {
      await addXP(batch.xp);
      return;
    }
    const [played, correct] = await Promise.all([
      getNumber(StorageKeys.TOTAL_PLAYED),
      getNumber(StorageKeys.TOTAL_CORRECT),
    ]);
    await Promise.all([
      setNumber(StorageKeys.TOTAL_PLAYED, played + batch.played),
      setNumber(StorageKeys.TOTAL_CORRECT, correct + batch.correct),
    ]);
    await addXP(batch.xp);
  });
}

// ── Lernstand pro Item (Sammelbuch + Wiederholung) ────────────────────

export type ItemStat = {
  correct: number;
  wrong: number;
  /** Zeitpunkt des letzten Fehlers (ms) oder 0. */
  lastWrong: number;
  /** Richtige Antworten in Folge seit dem letzten Fehler. */
  streak: number;
};
export type ItemStats = Record<string, ItemStat>;

export const EMPTY_ITEM_STAT: ItemStat = { correct: 0, wrong: 0, lastWrong: 0, streak: 0 };

export async function getItemStats(): Promise<ItemStats> {
  const raw = await getItem(StorageKeys.ITEM_STATS);
  if (!raw) return {};
  try {
    return migrateItemStats(JSON.parse(raw) as ItemStats);
  } catch {
    return {};
  }
}

// ── Tagesaufgabe ──────────────────────────────────────────────────────

export type DailyResult = {
  /** Datum (YYYY-MM-DD, lokale Zeit). */
  date: string;
  score: number;
  correct: number;
  total: number;
};

/** Heutiges Datum in lokaler Zeit (Tagesaufgabe wechselt um Mitternacht). */
export function todayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Ergebnis von heute (oder null, falls heute noch nicht gespielt). */
export async function getTodayDaily(): Promise<DailyResult | null> {
  const raw = await getItem(StorageKeys.DAILY_RESULT);
  if (!raw) return null;
  try {
    const result = JSON.parse(raw) as DailyResult;
    return result.date === todayKey() ? result : null;
  } catch {
    return null;
  }
}

/** Speichert das Tagesergebnis, wenn es heute das erste oder ein besseres ist. */
export function saveDaily(result: DailyResult): Promise<void> {
  return enqueue(async () => {
    const current = await getTodayDaily();
    if (current && current.score >= result.score) return;
    await setItem(StorageKeys.DAILY_RESULT, JSON.stringify(result));
  });
}

// ── Trickwürfe: Sterne pro Level ─────────────────────────────────────

export type TrickStars = Record<number, number>;

export async function getTrickStars(): Promise<TrickStars> {
  const raw = await getItem(StorageKeys.TRICK_STARS);
  if (!raw) return {};
  try {
    return JSON.parse(raw) as TrickStars;
  } catch {
    return {};
  }
}

/** Kampagne: Sterne je Station (leer, wenn noch nichts gespielt). */
export async function getCampaignStars(): Promise<CampaignStars> {
  const raw = await getItem(StorageKeys.CAMPAIGN_STARS);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    // Nur gültige Werte (ganze Zahlen 0–3) übernehmen
    const stars: CampaignStars = {};
    for (const [id, v] of Object.entries(parsed)) {
      if (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 3) stars[id] = v;
    }
    return stars;
  } catch {
    return {};
  }
}

// ── Tagesmissionen (game/missions.ts) ─────────────────────────────────

/** Missionen von heute (neuer Tag → neue, mit den Tonnen der aktuellen Welt). */
async function loadMissionDay(): Promise<MissionDay> {
  let saved: MissionDay | null = null;
  try {
    const raw = await getItem(StorageKeys.MISSIONS);
    saved = raw ? (JSON.parse(raw) as MissionDay) : null;
  } catch {
    saved = null;
  }
  const today = todayKey();
  if (saved?.date === today) return saved;
  return missionDayFor(saved, today, freePlayBins(await getCampaignStars()));
}

/** Für die Anzeige im Pfad – legt die Missionen des Tages fest. */
export function getMissionDay(): Promise<MissionDay> {
  return enqueue(async () => {
    const day = await loadMissionDay();
    await setItem(StorageKeys.MISSIONS, JSON.stringify(day));
    return day;
  });
}

/** Truhen: verdient und schon geöffnet. */
export async function getChests(): Promise<{ earned: number; opened: number }> {
  const [earned, opened] = await Promise.all([
    getNumber(StorageKeys.CHESTS_EARNED),
    getNumber(StorageKeys.CHESTS_OPENED),
  ]);
  return { earned, opened };
}

/** Eine Truhe öffnen: neue Wurfspur oder XP (null = keine Truhe da). */
export function openChest(): Promise<{
  reward: TrailReward | null;
  xp: number;
  opened: number;
  /** Neues Level durch die Truhen-XP (sonst null). */
  levelUp: number | null;
} | null> {
  return enqueue(async () => {
    const { earned, opened } = await getChests();
    if (earned <= opened) return null;
    const n = opened + 1;
    await setNumber(StorageKeys.CHESTS_OPENED, n);
    const reward = chestReward(n);
    const xp = reward ? 0 : CHEST_XP;
    const after = xp > 0 ? await addXP(xp) : null;
    return { reward, xp, opened: n, levelUp: after?.leveledUp ? after.level : null };
  });
}

/** Online-Runde (Sprint/Survival) zu Ende gespielt – gleich speichern. */
export function queueOnlineMission(): Promise<void> {
  pendingMissions.online = (pendingMissions.online ?? 0) + 1;
  return flushThrowRecords();
}

/** Station mit mindestens 1 Stern gespielt (wird mit den Würfen gespeichert). */
export function queueStationMission() {
  pendingMissions.stations += 1;
}

/** Kampagne: Bestandsspieler einmalig nach Level vorab freischalten (beim
 *  ersten Öffnen des Pfads; neue Spieler bekommen nichts und werden markiert).
 *  true = gerade Stationen vorab freigeschaltet (→ einmal erklären). */
export function grantCampaignHeadStart(): Promise<boolean> {
  return enqueue(async () => {
    if (await getItem(StorageKeys.CAMPAIGN_HEAD_START)) return false;
    const head = headStartStars(getLevelFromXP(await getNumber(StorageKeys.TOTAL_XP)));
    const before = await getCampaignStars();
    const next = Object.entries(head).reduce((all, [id, n]) => withStars(all, id, n), before);
    if (next !== before) await setItem(StorageKeys.CAMPAIGN_STARS, JSON.stringify(next));
    await setItem(StorageKeys.CAMPAIGN_HEAD_START, "1");
    return next !== before;
  });
}

/** Kampagne: Ergebnis einer Station speichern – nur mehr Sterne zählen.
 *  Boss zum ersten Mal besiegt → eine Truhe (öffnen im Pfad). */
export function saveCampaignStars(id: string, stars: number): Promise<void> {
  return enqueue(async () => {
    const all = await getCampaignStars();
    const next = withStars(all, id, stars);
    if (next !== all) await setItem(StorageKeys.CAMPAIGN_STARS, JSON.stringify(next));
    if (getStation(id)?.kind === "boss" && stars >= 1 && !((all[id] ?? 0) >= 1)) {
      await setNumber(StorageKeys.CHESTS_EARNED, (await getNumber(StorageKeys.CHESTS_EARNED)) + 1);
    }
  });
}

/** Speichert nur, wenn es mehr Sterne als bisher sind. */
export function saveTrickStars(level: number, stars: number): Promise<void> {
  return enqueue(async () => {
    const all = await getTrickStars();
    if ((all[level] ?? 0) >= stars) return;
    all[level] = stars;
    await setItem(StorageKeys.TRICK_STARS, JSON.stringify(all));
  });
}

// ── Belohnungen: Fortschritt und gewählte Wurfspur ──────────────────

/** Trick-Sterne (Summe) und XP-Level – daran hängen die Belohnungen. */
export async function getRewardProgress(): Promise<{ stars: number; level: number; gold: number; chests: number }> {
  const [stars, campaign, xp, items, chests] = await Promise.all([
    getTrickStars(),
    getCampaignStars(),
    getNumber(StorageKeys.TOTAL_XP),
    getItemStats(),
    getNumber(StorageKeys.CHESTS_OPENED),
  ]);
  // Eine Sternen-Währung: Kampagne und Trickwürfe zählen zusammen
  const sum = (o: Record<string, number>) => Object.values(o).reduce((a, n) => a + n, 0);
  return {
    stars: sum(stars) + sum(campaign),
    level: getLevelFromXP(xp),
    gold: goldCount(items),
    chests,
  };
}

export function getTrail(): Promise<string | null> {
  return getItem(StorageKeys.TRAIL);
}

export function saveTrail(id: string): Promise<void> {
  return setItem(StorageKeys.TRAIL, id);
}

export function getBinSkin(): Promise<string | null> {
  return getItem(StorageKeys.BIN_SKIN);
}

export function saveBinSkin(id: string): Promise<void> {
  return setItem(StorageKeys.BIN_SKIN, id);
}

// ── Einführung: welche Tipps schon gezeigt wurden ───────────────────

export async function getSeenTips(): Promise<string[]> {
  const raw = await getItem(StorageKeys.SEEN_TIPS);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as string[];
  } catch {
    return [];
  }
}

export function markTipSeen(id: string): Promise<void> {
  return enqueue(async () => {
    const seen = await getSeenTips();
    if (seen.includes(id)) return;
    await setItem(StorageKeys.SEEN_TIPS, JSON.stringify([...seen, id]));
  });
}

/** Alle Tipps wieder zeigen (über die Warteschlange, damit kein
 *  gleichzeitiges markTipSeen den alten Stand zurückschreibt). */
export function resetSeenTips(): Promise<void> {
  return enqueue(() => removeItems([StorageKeys.SEEN_TIPS]));
}

// ── Tages-Trick: Sterne von heute ───────────────────────────────────

/** Sterne im heutigen Tages-Trick (0 = noch nicht geschafft). */
export async function getTrickDaily(): Promise<number> {
  const raw = await getItem(StorageKeys.TRICK_DAILY);
  if (!raw) return 0;
  try {
    const result = JSON.parse(raw) as { date: string; stars: number };
    return result.date === todayKey() ? result.stars : 0;
  } catch {
    return 0;
  }
}

/** Speichert die heutigen Sterne, wenn es mehr als bisher sind. */
export function saveTrickDaily(stars: number): Promise<void> {
  return enqueue(async () => {
    if ((await getTrickDaily()) >= stars) return;
    await setItem(StorageKeys.TRICK_DAILY, JSON.stringify({ date: todayKey(), stars }));
  });
}

// ── Parcours-Runde: beste Punkte je Parcours ────────────────────────

export async function getParcoursBest(): Promise<Record<number, number>> {
  const raw = await getItem(StorageKeys.PARCOURS_BEST);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const best: Record<number, number> = {};
    for (const [id, v] of Object.entries(parsed)) {
      if (typeof v === "number" && Number.isFinite(v) && v >= 0) best[Number(id)] = v;
    }
    return best;
  } catch {
    return {};
  }
}

/** Speichert nur, wenn es mehr Punkte als bisher sind. */
export function saveParcoursBest(id: number, points: number): Promise<void> {
  return enqueue(async () => {
    const all = await getParcoursBest();
    if ((all[id] ?? 0) >= points) return;
    all[id] = points;
    await setItem(StorageKeys.PARCOURS_BEST, JSON.stringify(all));
  });
}

/** Bester Parcours-Lauf von heute (als Ghost) – Prüfung: game/parcours.ts parseParcoursRun. */
export async function getParcoursToday(id: number, day = todayKey()): Promise<unknown> {
  const raw = await enqueue(() => getItem(StorageKeys.PARCOURS_TODAY));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { day?: unknown; runs?: Record<string, unknown> };
    return parsed?.day === day ? (parsed.runs?.[id] ?? null) : null;
  } catch {
    return null;
  }
}

/** Speichert den Lauf als Ghost von heute (alte Tage fallen weg; die Runde prüft vorher, ob er besser ist). */
export function saveParcoursToday(id: number, run: unknown, day = todayKey()): Promise<void> {
  return enqueue(async () => {
    let runs: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse((await getItem(StorageKeys.PARCOURS_TODAY)) ?? "null") as { day?: unknown; runs?: Record<string, unknown> } | null;
      if (parsed?.day === day && parsed.runs && typeof parsed.runs === "object") runs = parsed.runs;
    } catch {
      // kaputt → neu anfangen
    }
    runs[id] = run;
    await setItem(StorageKeys.PARCOURS_TODAY, JSON.stringify({ day, runs }));
  });
}

// ── Ghost-Rennen: bester Lauf von heute ─────────────────────────────

/** Bester Lauf von heute als Text (game/ghost.ts parseRun prüft ihn). */
export function getGhostBest(): Promise<string | null> {
  return getItem(StorageKeys.GHOST_BEST);
}

/** Speichert den Lauf als neuen Ghost (die Runde prüft vorher, ob er besser ist). */
export function saveGhostBest(run: string): Promise<void> {
  return enqueue(() => setItem(StorageKeys.GHOST_BEST, run));
}

// ── Zeit-Sprint: bester Sprint von heute ──────────────────────────

/** Bester Sprint von heute als Text (game/sprint.ts parseSprint prüft ihn). */
// Über die Schreib-Warteschlange: „Nochmal“ direkt nach dem Speichern liest schon den neuen Bestwert
export function getSprintBest(): Promise<string | null> {
  return enqueue(() => getItem(StorageKeys.SPRINT_BEST));
}

/** Speichert den Sprint als neuen Gegner (die Runde prüft vorher, ob er besser ist). */
export function saveSprintBest(run: string): Promise<void> {
  return enqueue(() => setItem(StorageKeys.SPRINT_BEST, run));
}

/** Bester Survival-Lauf von heute (wie getSprintBest). */
export function getSurvivalBest(): Promise<string | null> {
  return enqueue(() => getItem(StorageKeys.SURVIVAL_BEST));
}

export function saveSurvivalBest(run: string): Promise<void> {
  return enqueue(() => setItem(StorageKeys.SURVIVAL_BEST, run));
}

const RECORD_KEY = { sprint: StorageKeys.SPRINT_RECORD, survival: StorageKeys.SURVIVAL_RECORD } as const;

/** Allzeit-Rekord von Zeit-Sprint oder Survival (0 = noch keiner). */
export function getRunRecord(kind: "sprint" | "survival"): Promise<number> {
  return enqueue(async () => {
    const n = Number(await getItem(RECORD_KEY[kind]));
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  });
}

export function saveRunRecord(kind: "sprint" | "survival", n: number): Promise<void> {
  return enqueue(() => setItem(RECORD_KEY[kind], String(Math.floor(n))));
}
