// Datei: components/start/start-yard.tsx — Startschirm: der Hinterhof aus den Leveln, mit echtem Wurf
//
// Dieselbe 3D-Szene, dieselben Tonnen an denselben Plätzen und derselbe Wurf (anfassen, schnippen, kreisen
// = Drall) wie im Pfad. Grün = Pfad, blau = Online, gelb = Regal: wer das Papier in eine Tonne wirft,
// öffnet den Bereich. Der Hof ist am Anfang grau und vermüllt und wird mit jeder Welt sauberer (dirt).

import * as Haptics from "expo-haptics";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { GestureDetector } from "react-native-gesture-handler";

import { createFx } from "@/components/game/fx";
import { SceneCanvas } from "@/components/game/game-round";
import { useGrabThrow, useSkyCover, GRAB_LAYOUT } from "@/components/game/grab-throw";
import { createBus, queueBinEvent, queueThrow, setLandHandler, setPreview, type ThrowSpec } from "@/components/game/scene-bus";
import { type Item, ITEMS } from "@/constants/items";
import { BACKYARD_BINS, getItemsForBins } from "@/game/bins";
import { computeLayout, shotLanding } from "@/game/layout";
import { useAppSettings, useAppTheme, useI18n } from "@/providers/app-settings";
import { sfx } from "@/utils/sfx";

export type YardArea = "pfad" | "online" | "regal";
/** Bereich je Tonne, in der Reihenfolge der Level (grün, blau, gelb – links nach rechts). */
export const YARD_AREAS: YardArea[] = ["pfad", "online", "regal"];

/** Tonnen des Startschirms: eigene Farben je Bereich (Nutzer, 13.12.: dürfen anders aussehen als im Spiel) –
 *  grün = Pfad, blau = Online, gold = Regal. Die Schlüssel bleiben (nur Optik). */
const START_BINS = BACKYARD_BINS.map((b, i) => {
  const color = ["#4DAA3F", "#2F7FD8", "#F0B52C"][i] ?? b.color;
  return { ...b, color, colorLight: b.colorLight };
});

/** Geworfen wird ein Blatt Papier (passt in jede der drei – hier zählt nur, wohin man wirft). */
const PAPER = ITEMS.find((i) => i.name === "Schreibpapier") ?? ITEMS[0];
const WARM = [PAPER];
/** Trickwurf-Arena: alles, was in die drei Hof-Tonnen gehört. */
const ARENA_ITEMS = getItemsForBins(BACKYARD_BINS);
const randomItem = (not?: Item) => {
  const pool = ARENA_ITEMS.filter((i) => i !== not);
  return pool[Math.floor(Math.random() * pool.length)] ?? PAPER;
};

export function StartYard({
  width,
  height,
  dirt,
  enabled,
  onHit,
  onMiss,
  arena = false,
}: {
  width: number;
  height: number;
  /** 0 = sauber … 1 = grau und vermüllt. */
  dirt: number;
  enabled: boolean;
  /** Papier ist in Tonne `index` gelandet (Bildschirm-Mitte der Öffnung dazu). */
  onHit: (index: number, at: { x: number; y: number }, item: Item) => void;
  /** Daneben geworfen (nur Arena). */
  onMiss?: () => void;
  /** Trickwurf-Arena (Nutzer, 13.12.): echte Hof-Tonnen mit Schild, jeder Wurf ein anderer Gegenstand. */
  arena?: boolean;
}) {
  const { scheme } = useAppTheme();
  const { lang } = useI18n();
  const { reduceMotion } = useAppSettings();
  const fx = useRef(createFx());
  const bus = useRef(createBus());
  const layout = useMemo(() => computeLayout(width, height, BACKYARD_BINS.length, GRAB_LAYOUT), [width, height]);
  const binXs = useMemo(() => layout.bins.map((b) => b.x), [layout]);
  /** Papier unterwegs: erst nach der Landung liegt das nächste da. */
  const inAir = useRef(false);
  const ids = useRef(0);
  const sky = useSkyCover(true);
  /** Gegenstand, der gerade bereitliegt bzw. fliegt. */
  const [first] = useState(() => (arena ? randomItem() : PAPER));
  const current = useRef(first);


  const grab = useGrabThrow({
    layout,
    binXs,
    width,
    height,
    bus,
    enabled,
    canGrab: () => !inAir.current,
    assist: () => undefined,
    onThrow: (shot, spin) => {
      inAir.current = true;
      const spec: ThrowSpec = {
        id: ++ids.current,
        item: current.current,
        binIndex: -1,
        hit: false,
        perfect: false,
        glow: false,
        power: 1,
        land: shotLanding(layout, shot),
        strength: shot.strength,
        free: { accept: BACKYARD_BINS.map(() => true), center: shot.perfect && !spin.curve },
        crisp: true,
        softRim: true,
        ...spin,
      };
      queueThrow(bus.current, spec);
      setPreview(bus.current, null);
      sfx("throw");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    },
  });
  // Der Lande-Takt liest immer die neuesten Werte (ohne die Szene neu zu verdrahten)
  const live = useRef({ onHit, onMiss, closeLids: grab.closeLids, arena });
  useLayoutEffect(() => {
    live.current = { onHit, onMiss, closeLids: grab.closeLids, arena };
  });

  useEffect(() => {
    const b = bus.current;
    setPreview(b, current.current);
    /** Nächster Gegenstand: in der Arena ein anderer, sonst wieder das Papier. */
    const ready = () => {
      inAir.current = false;
      live.current.closeLids();
      if (live.current.arena) current.current = randomItem(current.current);
      setPreview(b, current.current);
    };
    let wait: ReturnType<typeof setTimeout> | undefined;
    setLandHandler(b, (_id, outcome) => {
      const bin = outcome?.bin ?? null;
      if (bin === null) {
        // Daneben: kurz „plopp“, dann liegt das Papier wieder bereit
        sfx("plop");
        live.current.onMiss?.();
        wait = setTimeout(ready, 350);
        return;
      }
      queueBinEvent(b, bin, outcome?.clean ? "perfect" : "hit");
      sfx(outcome?.clean ? "swish" : "tick");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      live.current.onHit(bin, layout.binTops[bin], current.current);
      // Wenn man zurückkommt (bzw. in der Arena gleich), liegt der nächste Gegenstand da
      wait = setTimeout(ready, live.current.arena ? 650 : 900);
    });
    return () => clearTimeout(wait);
  }, [layout]);

  return (
    <GestureDetector gesture={grab.gesture}>
      <View style={[StyleSheet.absoluteFill, { width, height }]}>
        <SceneCanvas
          width={width}
          height={height}
          layout={layout}
          bins={arena ? BACKYARD_BINS : START_BINS}
          scheme={scheme}
          fever={false}
          fx={fx}
          bus={bus}
          calm={reduceMotion}
          lang={lang}
          scene="hinterhof"
          guide={false}
          openLids={grab.lidsUp}
          onShown={sky.onShown}
          warmItems={arena ? ARENA_ITEMS : WARM}
          dirt={dirt}
          labels={arena}
        />
        {sky.element}
        {grab.overlay}
      </View>
    </GestureDetector>
  );
}

/** Lage der Tonnen auf dem Schirm (für Schilder und Tippflächen) – dieselbe Rechnung wie die Szene. */
export function yardLayout(width: number, height: number) {
  return computeLayout(width, height, BACKYARD_BINS.length, GRAB_LAYOUT);
}
