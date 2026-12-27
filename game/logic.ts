// Datei: game/logic.ts
// Reine Spielregeln: Zielen, Wertung, Serien, Fieber, Item-Ziehung.

import { type Item } from "@/constants/items";

export type HitResult = "perfect" | "correct" | "wrong";

/* ── Zielen ────────────────────────────────────────────────── */

/** Mindest-Wischweg nach oben, bevor gezielt wird (px). */
const MIN_AIM_DISTANCE = 34;

export type Aim = { binIndex: number; perfect: boolean };

/**
 * Nur die RICHTUNG zählt, nicht die Länge: Die Tonne, deren Richtung
 * (vom Item aus gesehen) dem Wischwinkel am nächsten ist, wird gewählt.
 * „Perfekt“ = sehr genau auf die Mitte der Tonne gezielt.
 */
export function aimFromDrag(
  dx: number,
  dy: number,
  binAngles: number[],
): Aim | null {
  if (dy > -MIN_AIM_DISTANCE * 0.6 || Math.hypot(dx, dy) < MIN_AIM_DISTANCE) {
    return null;
  }
  const angle = (Math.atan2(dx, -dy) * 180) / Math.PI;

  let best = 0;
  let bestDiff = Infinity;
  binAngles.forEach((a, i) => {
    const diff = Math.abs(angle - a);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = i;
    }
  });

  const spacing =
    binAngles.length > 1
      ? Math.abs(binAngles[1] - binAngles[0])
      : 30;
  const perfectTolerance = Math.max(spacing * 0.22, 2.5);

  return { binIndex: best, perfect: bestDiff <= perfectTolerance };
}

/* ── Zielwurf und Trickwürfe: werfen wie beim Basketball ───── */
//
// Zwei Arten, die man nicht umschalten muss:
//  - schnell wischen: normaler Wurf, der SCHWUNG (Tempo und Länge des
//    Wischs) bestimmt die Weite; der „richtige“ Schwung lernt vom Spieler
//    (siehe adaptiveIdeal)
//  - länger halten: Flugbahn-Vorschau erscheint, die WISCHLÄNGE bestimmt
//    die Weite – genau planbar

/** Ab dieser Wischlänge (px) zählt ein Wurf; kürzer = abbrechen. */
const MIN_PULL = 18;
/** Wischlänge für volle Kraft als Anteil der Bildschirmhöhe (Halten-Modus). */
export const FULL_SWIPE_SHARE = 0.24;
/** Normaler Wisch: so schnell (px/s) und so lang (px) – Schwung 1. */
export const IDEAL_FLICK = 1500;
const FLICK_LENGTH = 120;
/** Wie stark der Schwung die Weite ändert (logarithmisch: sehr kräftige
 *  Wische fliegen weiter, aber nicht maßlos – Tempo allein schwankt stark). */
const FLICK_SLOPE = 0.4;
/** So viele der letzten schnellen Würfe bestimmen das „richtige“ Tempo. */
export const LEARN_WINDOW = 8;
/** Kraft (0…1), bei der ein Wurf genau in den Tonnen landet. */
export const SWEET_STRENGTH = 0.7;
/** Schwächster Wurf landet so weit vor den Tonnen (Welt-Einheiten). */
const SHORT_RANGE = 6;
/** Stärkster Wurf fliegt so weit hinter die Tonnen (bis zur Rückwand). */
const LONG_RANGE = 2.2;
/** Kurven-Form: 1 = gleichmäßig. Gleichmäßig ist am besten planbar – davor
 *  stehen die Trick-Hindernisse, und die Vorschau zeigt den Rest. */
const NEAR_CURVE = 1.0;
const FAR_CURVE = 1.0;

/** Wischlänge (px) → Kraft 0…1. `full` = Länge für volle Kraft. */
export function pullStrength(length: number, full: number): number {
  return Math.min(Math.max((length - MIN_PULL) / (full - MIN_PULL), 0), 1);
}

/**
 * Kraft → Landestelle vor (+) bzw. hinter (−) den Tonnen. Länger ziehen
 * fliegt immer weiter (und höher); bei SWEET_STRENGTH genau in die Öffnung.
 */
export function throwDepth(strength: number): number {
  const s = Math.min(Math.max(strength, 0), 1);
  if (s <= SWEET_STRENGTH)
    return SHORT_RANGE * Math.pow((SWEET_STRENGTH - s) / SWEET_STRENGTH, NEAR_CURVE);
  return -LONG_RANGE * Math.pow((s - SWEET_STRENGTH) / (1 - SWEET_STRENGTH), FAR_CURVE);
}

/**
 * Schwung eines Wischs (1 = normal): Tempo UND Länge zählen, je zur Hälfte
 * (geometrisches Mittel). Tempo allein schwankt beim selben gefühlten Wurf
 * um das Doppelte – zusammen mit der Länge ist es deutlich verlässlicher.
 */
export function flickPower(dx: number, dy: number, vy: number): number {
  const speed = Math.max(-vy, 0) / IDEAL_FLICK;
  const length = Math.max(Math.hypot(dx, dy), 1) / FLICK_LENGTH;
  return Math.sqrt(speed * length);
}

/** Schwung → Kraft 0…1; beim gelernten Schwung genau SWEET_STRENGTH (in die Tonne). */
export function flickStrength(power: number, ideal = 1): number {
  if (power <= 0) return 0;
  return Math.min(Math.max(SWEET_STRENGTH + Math.log(power / ideal) * FLICK_SLOPE, 0), 1);
}

/**
 * Der „richtige“ Schwung lernt vom Spieler: Median der letzten schnellen
 * Würfe. Bis 5 Würfe zählt der Standard (1) mit – ein einzelner Ausreißer
 * verstellt nichts, wer aber dreimal ähnlich wirft, wird erkannt.
 * Begrenzt auf 0,6–1,6.
 */
export function adaptiveIdeal(history: number[]): number {
  const recent = history.slice(-LEARN_WINDOW).filter((v) => v > 0);
  const list = [...recent, ...Array<number>(Math.max(0, 5 - recent.length)).fill(1)];
  const sorted = list.sort((x, y) => x - y);
  const mid = sorted.length >> 1;
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return Math.min(Math.max(median, 0.6), 1.6);
}

/** Unsichtbare Hilfe nach Pech: 0 = keine … 1 = volle, ab 2 Fehlwürfen in Folge. */
export function missAssist(missesInRow: number): number {
  return missesInRow < 2 ? 0 : Math.min((missesInRow - 1) / 2, 1);
}

/** Richtungshilfe: knapp neben einer Tonne zieht ein Teil der Abweichung zur
 *  Mitte – weit weg (z. B. genau zwischen zwei Tonnen) gar nicht. */
function aimAssistX(x: number, binX: number, assist: number): number {
  const off = x - binX;
  const reach = 0.5 + 0.1 * assist;
  const fade = Math.abs(off) <= reach ? 1 : Math.max(0, 1 - (Math.abs(off) - reach) / 0.12);
  return x - off * (0.3 + 0.15 * assist) * fade;
}

/** Öffnung einer Tonne (halbe Breite/Tiefe, Welt-Einheiten) und Randbreite. */
export const OPENING = { halfW: 0.4, halfD: 0.4, rim: 0.16 };

export type FreeShot = {
  /** Seitliche Landestelle (Welt-x auf Höhe der Öffnungen). */
  x: number;
  /** + = zu kurz (Richtung Kamera), − = zu weit (hinter die Tonnen). */
  depth: number;
  /** Tonne, in die der Wurf fällt – oder null (daneben). */
  binIndex: number | null;
  /** Daneben, aber knapp: prallt vom Rand dieser Tonne ab. */
  rimIndex: number | null;
  perfect: boolean;
  /** Kraft 0…1 (aus Wischlänge oder -tempo). */
  strength: number;
};

/** Winkel → Welt-x: zwischen den Tonnen linear, außen weitergeführt. */
function angleToX(angle: number, binAngles: number[], binXs: number[]): number {
  const n = binAngles.length;
  if (n === 1) return binXs[0] + (angle - binAngles[0]) * 0.05;
  let i = 0;
  while (i < n - 2 && angle > binAngles[i + 1]) i++;
  const k = (angle - binAngles[i]) / (binAngles[i + 1] - binAngles[i]);
  return binXs[i] + k * (binXs[i + 1] - binXs[i]);
}

/** Richtung (Grad) + Kraft → Landestelle und Vorhersage. */
function shotFrom(
  angle: number,
  strength: number,
  binAngles: number[],
  binXs: number[],
  assist: number,
): FreeShot {
  const rawX = angleToX(angle, binAngles, binXs);
  // Pech-Hilfe macht den Weiten-Bereich der Tonne etwas größer
  const depth = throwDepth(strength) * (1 - 0.35 * assist);

  let best = 0;
  binXs.forEach((bx, i) => {
    if (Math.abs(rawX - bx) < Math.abs(rawX - binXs[best])) best = i;
  });
  const x = aimAssistX(rawX, binXs[best], assist);
  const ox = Math.abs(x - binXs[best]);
  const oz = Math.abs(depth);
  const inside = ox <= OPENING.halfW && oz <= OPENING.halfD;
  const onRim =
    !inside && ox <= OPENING.halfW + OPENING.rim && oz <= OPENING.halfD + OPENING.rim;

  return {
    x,
    depth,
    binIndex: inside ? best : null,
    rimIndex: onRim ? best : null,
    perfect: inside && ox < 0.12 && oz < 0.12,
    strength,
  };
}

/** Wurf, dessen Landestelle der Drall um `driftX` (Welt-x) seitlich versetzt: Tonne neu bestimmen. */
export function driftShot(shot: FreeShot, driftX: number, binXs: number[]): FreeShot {
  const x = shot.x + driftX;
  let best = 0;
  binXs.forEach((bx, i) => {
    if (Math.abs(x - bx) < Math.abs(x - binXs[best])) best = i;
  });
  const ox = Math.abs(x - binXs[best]);
  const oz = Math.abs(shot.depth);
  const inside = ox <= OPENING.halfW && oz <= OPENING.halfD;
  const onRim = !inside && ox <= OPENING.halfW + OPENING.rim && oz <= OPENING.halfD + OPENING.rim;
  return {
    ...shot,
    x,
    binIndex: inside ? best : null,
    rimIndex: onRim ? best : null,
    perfect: inside && ox < 0.12 && oz < 0.12,
  };
}

/** Wurfrichtung (Grad, 0 = gerade nach oben) eines Wischs – null, wenn er
 *  zu kurz ist oder nicht nach oben geht. */
function swipeAngle(dx: number, dy: number): number | null {
  if (-dy < MIN_PULL * 0.6 || Math.hypot(dx, dy) < MIN_PULL) return null;
  return (Math.atan2(dx, -dy) * 180) / Math.PI;
}

/**
 * Halten-Modus: Wischlänge = Weite (gleichmäßig, mit Vorschau planbar), die
 * Richtung bestimmt die Seite. `full` = Länge (px) für volle Kraft,
 * `assist` = Hilfe nach Pech (missAssist).
 */
export function swipeShot(
  dx: number,
  dy: number,
  full: number,
  binAngles: number[],
  binXs: number[],
  opts: { assist?: number } = {},
): FreeShot | null {
  const angle = swipeAngle(dx, dy);
  if (angle === null) return null;
  return shotFrom(angle, pullStrength(Math.hypot(dx, dy), full), binAngles, binXs, opts.assist ?? 0);
}

/**
 * Schneller Wurf: der Schwung (flickPower aus Tempo `vy` und Länge) bestimmt
 * die Weite, `ideal` = gelernter Schwung (adaptiveIdeal). Richtung wie oben.
 */
export function flickShot(
  dx: number,
  dy: number,
  vy: number,
  binAngles: number[],
  binXs: number[],
  opts: { ideal?: number; assist?: number } = {},
): FreeShot | null {
  const angle = swipeAngle(dx, dy);
  if (angle === null) return null;
  const strength = flickStrength(flickPower(dx, dy, vy), opts.ideal);
  return shotFrom(angle, strength, binAngles, binXs, opts.assist ?? 0);
}

/* ── Zielwurf: Trickwürfe und Endspurt ───────────────────── */

/** Letzte Sekunden im Zielwurf: doppelte Punkte. */
export const ENDSPURT_SECONDS = 10;

export type AimBonus = {
  /** Punkte-Faktor für den Wurf. */
  factor: number;
  /** Zeitbonus in Sekunden. */
  seconds: number;
};

/**
 * Belohnung für Trickwürfe: Swish (ohne Berührung) bringt Zeit, über den
 * Deckel Punkte und Zeit, vom Rand rein etwas mehr Punkte. Im Endspurt ×2.
 */
export function aimBonus(
  shot: { perfect: boolean; via: "rim" | "wall" | "lid" | null | undefined },
  timeLeft: number,
): AimBonus {
  let factor = 1;
  let seconds = 0;
  if (shot.perfect) seconds = 2;
  else if (shot.via === "lid") {
    factor = 1.5;
    seconds = 1;
  } else if (shot.via === "rim") factor = 1.2;
  if (timeLeft > 0 && timeLeft <= ENDSPURT_SECONDS) factor *= 2;
  return { factor, seconds };
}

/* ── Wertung ───────────────────────────────────────────────── */

const BASE_POINTS: Record<HitResult, number> = {
  perfect: 25,
  correct: 10,
  wrong: 0,
};

export const XP_PER_RESULT: Record<HitResult, number> = {
  perfect: 8,
  correct: 5,
  wrong: 0,
};

export const STREAK_TIERS = [
  { min: 0, multiplier: 1 },
  { min: 3, multiplier: 1.5 },
  { min: 5, multiplier: 2 },
  { min: 10, multiplier: 3 },
];

export function getMultiplier(streak: number): number {
  let m = 1;
  for (const tier of STREAK_TIERS) if (streak >= tier.min) m = tier.multiplier;
  return m;
}

/** Ab dieser Serie lohnt sich ein „Combo weg“-Hinweis beim Fehlwurf. */
export const COMBO_MIN = 3;

/**
 * Combo-Fortschritt für die Anzeige: aktueller Multiplikator, der nächste
 * (oder null ganz oben) und wie weit es bis dahin ist (0…1). Ganz oben füllt
 * sich der Balken bis zum nächsten Fieber.
 */
export function comboProgress(streak: number): { multiplier: number; next: number | null; progress: number } {
  const multiplier = getMultiplier(streak);
  const i = STREAK_TIERS.findIndex((tier) => tier.min > streak);
  if (i === -1) return { multiplier, next: null, progress: (streak % FEVER_EVERY) / FEVER_EVERY };
  const from = STREAK_TIERS[i - 1].min;
  const to = STREAK_TIERS[i].min;
  return { multiplier, next: STREAK_TIERS[i].multiplier, progress: (streak - from) / (to - from) };
}

/** Fieber: alle 10 Treffer in Folge für einige Sekunden doppelte Punkte. */
export const FEVER_EVERY = 10;
export const FEVER_SECONDS = 8;

export function getPoints(
  result: HitResult,
  streakBefore: number,
  fever: boolean,
): number {
  const base = BASE_POINTS[result];
  if (base === 0) return 0;
  return Math.round(base * getMultiplier(streakBefore) * (fever ? 2 : 1));
}

/* ── Spielstand ────────────────────────────────────────────── */

export type Stats = {
  score: number;
  streak: number;
  maxStreak: number;
  throws: number;
  correct: number;
  perfects: number;
  lastPoints: number;
};

export const INITIAL_STATS: Stats = {
  score: 0,
  streak: 0,
  maxStreak: 0,
  throws: 0,
  correct: 0,
  perfects: 0,
  lastPoints: 0,
};

export type StatsAction =
  | { type: "result"; result: HitResult; points: number }
  | { type: "reset" };

export function statsReducer(state: Stats, action: StatsAction): Stats {
  if (action.type === "reset") return INITIAL_STATS;

  const hit = action.result !== "wrong";
  const streak = hit ? state.streak + 1 : 0;
  return {
    score: state.score + action.points,
    streak,
    maxStreak: Math.max(state.maxStreak, streak),
    throws: state.throws + 1,
    correct: state.correct + (hit ? 1 : 0),
    perfects: state.perfects + (action.result === "perfect" ? 1 : 0),
    lastPoints: action.points,
  };
}

/* ── Item-Ziehung ──────────────────────────────────────────── */

function shuffle<T>(array: T[]): T[] {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Shuffle-Bag: jedes Item einmal pro Durchlauf, keine direkte Wiederholung. */
export function drawFromBag(
  bag: { current: Item[] },
  pool: Item[],
  exclude?: string,
): Item | null {
  if (pool.length === 0) return null;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (bag.current.length === 0) bag.current = shuffle(pool);
    const index = bag.current.findIndex((i) => i.name !== exclude);
    if (index !== -1) return bag.current.splice(index, 1)[0];
    bag.current = [];
  }
  return pool[0];
}

/* ── Lernende Item-Auswahl ─────────────────────────────────── */

/** Lernstand eines Items (Teilmenge von ItemStat in utils/storage). */
export type LearnStat = { wrong: number; streak: number; lastWrong: number };

const DAY_MS = 86_400_000;
/** So viele Würfe dauert das Aufwärmen, bis schwere Items voll dabei sind. */
const WARMUP_THROWS = 15;

/**
 * Wie oft ein Item drankommen soll:
 *  - oft falsch → häufiger (verblasst mit richtigen Antworten in Folge)
 *  - kürzlich falsch → extra häufig (Wiederholung, solange noch unsicher)
 *  - sicher gekonnt → seltener
 *  - noch nie gesehen → leicht bevorzugt (Sammelbuch füllen)
 *  - Schwierigkeit steigt in der Runde: erst leicht, dann mehr „Fallen“
 */
export function itemWeight(
  item: Item,
  stat: LearnStat | undefined,
  throws: number,
  now: number,
): number {
  let w = 1;
  if (stat) {
    w += (Math.min(stat.wrong, 5) * 0.8) / (1 + stat.streak);
    if (stat.lastWrong > 0 && now - stat.lastWrong < 3 * DAY_MS && stat.streak < 2) w += 1.5;
    if (stat.streak >= 4) w *= 0.5;
  } else {
    w += 0.3;
  }
  const ramp = Math.min(throws / WARMUP_THROWS, 1);
  if (item.difficulty === "schwer") w *= 0.25 + ramp;
  else if (item.difficulty === "mittel") w *= 0.6 + ramp * 0.5;
  else w *= 1.3 - ramp * 0.5;
  return w;
}

/** Gewichtete Auswahl; die letzten Items (`recent`) kommen nicht direkt wieder. */
export function pickItem(
  pool: Item[],
  weightOf: (item: Item) => number,
  recent: string[],
  rand: () => number = Math.random,
): Item | null {
  if (pool.length === 0) return null;
  const fresh = pool.filter((i) => !recent.includes(i.name));
  const list = fresh.length > 0 ? fresh : pool;
  const weights = list.map((i) => Math.max(weightOf(i), 0.01));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rand() * total;
  for (let i = 0; i < list.length; i++) {
    r -= weights[i];
    if (r <= 0) return list[i];
  }
  return list[list.length - 1];
}

/** Wie viele zuletzt gezeigte Items gesperrt sind (abhängig von der Pool-Größe). */
export function recentLimit(poolSize: number) {
  return Math.max(0, Math.min(4, poolSize - 1));
}

/* ── Tagesaufgabe ──────────────────────────────────────────── */

export const DAILY_COUNT = 10;

export function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Kleiner, reproduzierbarer Zufallsgenerator (mulberry32). */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Die Items der Tagesaufgabe: für alle gleich (nur vom Datum abhängig). */
export function dailyItems(pool: Item[], date: string, count = DAILY_COUNT): Item[] {
  const rand = seededRandom(hashString(`daily:${date}`));
  const sorted = [...pool].sort((a, b) => a.name.localeCompare(b.name));
  for (let i = sorted.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [sorted[i], sorted[j]] = [sorted[j], sorted[i]];
  }
  return sorted.slice(0, Math.min(count, sorted.length));
}
