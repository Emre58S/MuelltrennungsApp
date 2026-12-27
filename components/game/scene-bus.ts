// Datei: components/game/scene-bus.ts
// Imperative Brücke zwischen Spiel-Logik (React) und 3D-Szene (useFrame).
//
// Würfe, Konfetti und Tonnen-Reaktionen laufen NICHT über React-State: die
// Logik legt sie hier in Warteschlangen, die Szene holt sie im nächsten Frame
// ab und spielt sie in fest vorab angelegten Pools ab. So löst ein Wurf kein
// Neu-Rendern der 3D-Szene aus – auch nicht bei vielen Würfen pro Sekunde.
// Wie bei fx.ts wird das Objekt nur über die Funktionen hier verändert.

import { useSyncExternalStore } from "react";

import { type Item } from "@/constants/items";
import { JUICE_ALL } from "@/game/juice";

import { type Burst } from "./effects";
import { type BinSkinId, type TrailId } from "@/game/rewards";

/** „gulp“ = Treffer, bei dem die Tonne sichtbar schluckt (Hinterhof). */
export type BinEventType = "hit" | "perfect" | "wow" | "gulp" | "gulpWow" | "reject" | "peek" | "bump";

/** Ergebnis eines physikalischen Wurfs (Zielwurf): in welcher Tonne er
 *  gelandet ist (oder null), ob ohne Anstoßen, und wo er liegt (Welt-x). */
export type LandOutcome = {
  bin: number | null;
  clean: boolean;
  x: number;
  /** Zuletzt abgeprallt an (Rand/Wand/Deckel) – für Basketball-Lob. */
  via?: "rim" | "wall" | "lid" | null;
  /** Daneben, aber eine Tonne berührt („Knapp!“). */
  near?: boolean;
  /** Durchflogene Reifen (Trickwürfe), in Reihenfolge. */
  props?: number[];
};

/** Flugbahn-Vorschau beim Zurückziehen (Zielwurf, Trickwürfe): Landestelle
 *  und Kraft 0…1 (bestimmt Bogenhöhe und wie weit der Gegenstand gespannt ist). */
export type ShotGuide = {
  x: number;
  z: number;
  strength: number;
  /** Gewicht des Gegenstands (game/item-mass.ts): Bogenhöhe und Wind. */
  loft?: number;
  drift?: number;
};

export type ThrowSpec = {
  id: number;
  item: Item;
  binIndex: number;
  hit: boolean;
  perfect: boolean;
  /** Goldene Spur (Perfekt oder Fieber). */
  glow: boolean;
  /** „On Fire“: orange Feuerspur (Serie ab 3 im Zielwurf). */
  fire?: boolean;
  /** Wischstärke 0.8…1.3: höher = kräftiger, flacherer Wurf (Standard 1). */
  power?: number;
  /** Ghost-Rennen: Wurf des Ghosts – durchsichtig, schlichte Spur. */
  ghost?: boolean;
  /** Zielwurf: eigene Landestelle (Welt x/z auf Höhe der Öffnungen). */
  land?: { x: number; z: number };
  /** Zielwurf: Kraft 0…1 aus der Zuglänge – derselbe Bogen wie die Vorschau. */
  strength?: number;
  /** Gewicht des Gegenstands: Bogenhöhe und Wind (wie die Vorschau). */
  feel?: { loft: number; drift: number };
  /** Zielwurf: echte Physik entscheidet, wo er landet; `accept` = welche
   *  Tonnen richtig wären (falsche spucken ihn wieder aus). */
  /** Test-Level: Abwurf-Effekte (Strecken, dickere Spur) – rein optisch. */
  juice?: boolean;
  /** Test-Level: knackiges Feedback (Rand-Stopp, Fehlwurf früh melden). */
  crisp?: boolean;
  /** Test-Level: Hinterrand unter dem Deckel lenkt in die Öffnung. */
  softRim?: boolean;
  /** Test-Level: Abwurf dort, wo der Finger losgelassen hat. */
  from?: { x: number; y: number; z: number };
  /** Test-Level: Drall −1 … 1 (+ = Kurve nach rechts). */
  curve?: number;
  /** Wurf vom Rand (finger-point.ts, edgeShift): so weit wandert das Ziel zusätzlich nach außen. */
  aimShift?: number;
  /** Test-Level: wie schnell geschnippt wurde, 0 … 1 (schneller = früher eindrehen). */
  snap?: number;
  /** Test-Level: wie lang gewischt wurde, 0 … 1 (länger = weiterer Bogen). */
  long?: number;
  free?: {
    accept: boolean[];
    /** Genau mittig gezielt (nur dann zählt ein sauberer Treffer als „Perfekt“). */
    center: boolean;
  };
};

export type Held = { x: number; y: number; z: number; curve: number };

export type SceneBus = {
  /** Anvisierte Tonne (oder null). */
  aim: number | null;
  aimListeners: Set<() => void>;
  /** Schwebender Gegenstand (Vorschau). Die Szene tauscht das Modell selbst. */
  preview: Item | null;
  /** Pro Tonne: Anzahl fliegender Treffer (Deckel bleibt dafür offen). */
  incoming: number[];
  throws: ThrowSpec[];
  bursts: Burst[];
  binEvents: (BinEventType | null)[];
  /** Aktueller Deckel-Winkel pro Tonne (rad) – für die Wurf-Physik. */
  lids: number[];
  /** Flugbahn-Vorschau (oder null). */
  shotGuide: ShotGuide | null;
  /** Test-Level: Gegenstand am Finger (Welt-Punkt und Drall). */
  held: Held | null;
  /** Uhr der Szene (s, läuft mit Zeitlupe): bewegte Reifen hängen davon ab. */
  clock: number;
  /** Gewählte Wurfspur (Belohnungen, game/rewards.ts). */
  trail: TrailId;
  /** Gewählter Tonnen-Sticker (Belohnungen). */
  binSkin: BinSkinId;
  /** Wann (Szenen-Uhr) jeder Reifen zuletzt durchflogen wurde – er leuchtet kurz auf. */
  ringPass: number[];
  onLand: (id: number, outcome?: LandOutcome) => void;
};

export type BusRef = { readonly current: SceneBus };

export function createBus(): SceneBus {
  return {
    aim: null,
    aimListeners: new Set(),
    preview: null,
    incoming: [],
    throws: [],
    bursts: [],
    binEvents: [],
    lids: [],
    shotGuide: null,
    held: null,
    clock: 0,
    trail: "standard",
    binSkin: "keiner",
    ringPass: [],
    onLand: () => undefined,
  };
}

/** Alles zurücksetzen (z. B. beim Zurückkehren ins Menü); Abonnenten bleiben. */
export function resetBus(bus: SceneBus) {
  bus.throws = [];
  bus.bursts = [];
  bus.binEvents = [];
  bus.incoming = [];
  setAim(bus, null);
}

/* ── Zielen ─────────────────────────────────────────────────── */

export function setAim(bus: SceneBus, index: number | null) {
  if (bus.aim === index) return;
  bus.aim = index;
  bus.aimListeners.forEach((l) => l());
}

function subscribeAim(bus: BusRef, listener: () => void) {
  const set = bus.current.aimListeners;
  set.add(listener);
  return () => {
    set.delete(listener);
  };
}

function readAim(bus: BusRef) {
  return bus.current.aim;
}

/** Für HUD-Elemente (z. B. Tonnen-Schilder): rendert nur diese Komponente neu. */
export function useAim(bus: BusRef): number | null {
  return useSyncExternalStore(
    (listener) => subscribeAim(bus, listener),
    () => readAim(bus),
  );
}

/* ── Würfe ──────────────────────────────────────────────────── */

export function queueThrow(bus: SceneBus, spec: ThrowSpec) {
  if (JUICE_ALL && !spec.ghost) spec.juice = true;
  bus.throws.push(spec);
  if (spec.hit) bus.incoming[spec.binIndex] = (bus.incoming[spec.binIndex] ?? 0) + 1;
}

export function takeThrows(bus: SceneBus): ThrowSpec[] {
  if (bus.throws.length === 0) return EMPTY;
  const list = bus.throws;
  bus.throws = [];
  return list;
}

/** Wurf ist angekommen: Tonne freigeben und die Spiel-Logik informieren. */
export function landThrow(bus: SceneBus, spec: ThrowSpec, outcome?: LandOutcome) {
  if (spec.hit) {
    bus.incoming[spec.binIndex] = Math.max(0, (bus.incoming[spec.binIndex] ?? 0) - 1);
  }
  bus.onLand(spec.id, outcome);
}

export function setLandHandler(
  bus: SceneBus,
  handler: (id: number, outcome?: LandOutcome) => void,
) {
  bus.onLand = handler;
}

/** Flugbahn-Vorschau setzen/ausblenden (ohne Neu-Rendern der Szene). */
/** Tonnen-Sticker für diese Runde (Auswahl auf der Belohnungs-Seite). */
export function setBinSkin(bus: SceneBus, skin: BinSkinId) {
  bus.binSkin = skin;
}

/** Wurfspur für die nächsten Würfe (Auswahl auf der Belohnungs-Seite). */
export function setTrail(bus: SceneBus, trail: TrailId) {
  bus.trail = trail;
}

/** Reifen wurde durchflogen (für das Aufleuchten). */
export function markRingPass(bus: SceneBus, ring: number) {
  bus.ringPass[ring] = bus.clock;
}

export function setHeld(bus: SceneBus, held: Held | null) {
  bus.held = held;
}

export function setShotGuide(bus: SceneBus, guide: ShotGuide | null) {
  bus.shotGuide = guide;
}

/** Tonne meldet ihren Deckel-Winkel (für die Wurf-Physik). */
export function setLid(bus: SceneBus, index: number, angle: number) {
  bus.lids[index] = angle;
}

/* ── Konfetti ───────────────────────────────────────────────── */

export function queueBurst(bus: SceneBus, burst: Burst) {
  bus.bursts.push(burst);
}

export function takeBursts(bus: SceneBus): Burst[] {
  if (bus.bursts.length === 0) return EMPTY_BURSTS;
  const list = bus.bursts;
  bus.bursts = [];
  return list;
}

/* ── Tonnen-Reaktionen ─────────────────────────────────────── */

export function queueBinEvent(bus: SceneBus, index: number, type: BinEventType) {
  bus.binEvents[index] = type;
}

export function takeBinEvent(bus: SceneBus, index: number): BinEventType | null {
  const type = bus.binEvents[index] ?? null;
  if (type) bus.binEvents[index] = null;
  return type;
}

export function isBinActive(bus: SceneBus, index: number): boolean {
  return bus.aim === index || (bus.incoming[index] ?? 0) > 0;
}

const EMPTY: ThrowSpec[] = [];
const EMPTY_BURSTS: Burst[] = [];

/* ── Vorschau ──────────────────────────────────────────────── */

/** Nächsten Gegenstand zeigen – ohne Neu-Rendern der 3D-Szene. */
export function setPreview(bus: SceneBus, item: Item | null) {
  bus.preview = item;
}
