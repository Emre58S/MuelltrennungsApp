// Datei: components/pfad/path-map.tsx — der Lernpfad als Gipfel-Karte
//
// Gezeichnete Karte (game/path-layout.ts), am Weg stehen Holzschilder in gleichem Abstand (Nutzer, 13.12.), eines
// je Level, 1 unten bis 116 am Schloss. Alles steht auf dem Schild selbst: Nummer, darunter Sterne (gesperrt:
// Schloss, Schild dunkler; Boss: Krone). Das aktuelle Level hüpft, Antippen lässt das Schild wackeln.
// Die Welt steht im Schild oben (app/kampagne.tsx). Welten, die noch gesperrt sind, liegen unter einer Wolkendecke
// (Nutzer, 13.12.): die Karte endet kurz darüber; wird eine Welt frei, ziehen die Wolken weg.

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";

import { tapHaptic } from "@/components/ui/press";
import { type CampaignStars, isMixedStation, isUnlocked, type Station, STATIONS, type World, WORLDS } from "@/game/campaign";
import { PATH_HEIGHT, PATH_WIDTH, type Stone, STONES, TILE_HEIGHTS, WORLD_TOPS } from "@/game/path-layout";
import type { TranslationKey } from "@/i18n";
import { useAppSettings, useI18n } from "@/providers/app-settings";
import { sfx } from "@/utils/sfx";

/** Die Karte: je Welt ein Bild, von oben (Welt 6) nach unten (Welt 1), siehe game/path-layout.ts. */
const TILES: number[] = [
  require("@/assets/pfad/karte-1.jpg"),
  require("@/assets/pfad/karte-2.jpg"),
  require("@/assets/pfad/karte-3.jpg"),
  require("@/assets/pfad/karte-4.jpg"),
  require("@/assets/pfad/karte-5.jpg"),
  require("@/assets/pfad/karte-6.jpg"),
  require("@/assets/pfad/karte-7.jpg"),
  require("@/assets/pfad/karte-8.jpg"),
];

/** Holzschild (aus dem Entwurf des Nutzers, tools/pfad-schilder.ps1 + tools/schild-fuss.ps1: ohne Grasinsel, mit
 *  Schatten), 360 × 418; Fußpunkt = Fuß des Pfostens im Schatten. */
const SIGN = require("@/assets/pfad/schild.png");
const SIGN_RATIO = 418 / 360;
const SIGN_FOOT = 0.93;
/** Schilder etwas größer als die Steine der Karte (Feedback 23.12.: Level schwer zu erkennen). */
const SIGN_GROW = 1.4;

/** Wolkenband (tools/wolken.ps1), 1000 × 330 Karten-Einheiten; Unterkante der Bausche bei CLOUD_EDGE. */
const CLOUDS = require("@/assets/pfad/wolken.png");
const CLOUD_H = 330;
const CLOUD_EDGE = 300;
/** Farbe über dem Wolkenband (oben im Bild). */
export const CLOUD_FILL = "#ECF3FB";

/** Sichtbarer Teil der Karte: oberste freie Welt; darüber Wolken ab `edge`, die Karte beginnt bei `cut`
 *  (Karten-Einheiten). Sind alle Welten frei: edge = cut = 0. */
export type Reveal = { world: number; edge: number; cut: number };

export function pathReveal(stars: CampaignStars): Reveal {
  let open = WORLDS[0];
  for (const w of WORLDS) if (w.index > open.index && isUnlocked(stars, w.stations[0].id)) open = w;
  if (open.index >= WORLDS[WORLDS.length - 1].index) return { world: open.index, edge: 0, cut: 0 };
  // Wolkenkante über dem höchsten Schild der Welt (Boss-Schild ist größer, aktuelles Level hüpft)
  let top = worldTop(open);
  for (const st of open.stations) {
    const stone = STONES[stationNumber(st.id) - 1];
    if (stone) top = Math.min(top, stone.y - stone.w * SIGN_GROW * 1.25 * SIGN_RATIO * SIGN_FOOT - 20);
  }
  return { world: open.index, edge: top, cut: Math.max(0, top - CLOUD_EDGE + 40) };
}

/** Schlüssel des Namens der Station (nur für Vorleser): Schwierigkeit bzw. Spielart. */
function labelKey(world: World, station: Station, index: number): TranslationKey {
  if (station.kind === "boss") return "path.boss";
  if (station.kind === "survival") return "path.survival";
  if (station.kind === "time") return "path.time";
  if (world.newBins.length === 0) return isMixedStation(station) ? "path.mixed" : "path.trap";
  return `path.${station.upTo}` as TranslationKey;
}

/** Nummer einer Station im ganzen Pfad (1…116), wie auf den Steinen. */
export function stationNumber(id: string): number {
  return STATIONS.findIndex((s) => s.id === id) + 1;
}

/** Höhe einer Station im Pfad (Karten-Einheiten) – zum Hinscrollen. */
export function stationY(id: string): number | undefined {
  return STONES[stationNumber(id) - 1]?.y;
}

/** Oberkante einer Welt (Karten-Einheiten): Oberkante ihres Bildes. */
export function worldTop(world: World): number {
  return WORLD_TOPS[world.index] ?? 0;
}

export const pathScale = (width: number) => width / PATH_WIDTH;

export function PathMap({
  stars,
  current,
  reveal,
  width,
  onStation,
}: {
  stars: CampaignStars;
  current: Station;
  reveal: Reveal;
  /** Breite der Karte in Punkten (ganzer Bildschirm). */
  width: number;
  onStation: (station: Station) => void;
}) {
  const { t } = useI18n();
  const s = pathScale(width);
  const { reduceMotion } = useAppSettings();
  // Neue Welt frei: die alte Wolkendecke bleibt kurz liegen und zieht dann nach oben weg
  const [shownEdge, setShownEdge] = useState(reveal.edge);
  const [leaving, setLeaving] = useState<number | null>(null);
  if (reveal.edge !== shownEdge) {
    setShownEdge(reveal.edge);
    if (shownEdge > 0 && (reveal.edge === 0 || reveal.edge < shownEdge)) setLeaving(shownEdge);
  }
  const [lift] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (leaving === null) return;
    lift.setValue(0);
    const anim = Animated.sequence([
      Animated.delay(450),
      Animated.timing(lift, { toValue: 1, duration: reduceMotion ? 500 : 1700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]);
    anim.start(({ finished }) => finished && setLeaving(null));
    return () => anim.stop();
  }, [leaving, lift, reduceMotion]);

  const cut = reveal.cut;
  return (
    <View style={{ width, height: (PATH_HEIGHT - cut) * s, overflow: "hidden" }}>
     <View style={{ position: "absolute", left: 0, top: -cut * s, width, height: PATH_HEIGHT * s }}>
      {TILES.map((tile, i) => TILE_HEIGHTS.slice(0, i + 1).reduce((a, b) => a + b, 0) < cut ? null : (
        <Image
          key={i}
          source={tile}
          contentFit="fill"
          // ein Punkt Überlappung, damit zwischen den Kacheln nie eine Naht blitzt
          style={{ position: "absolute", left: 0, top: TILE_HEIGHTS.slice(0, i).reduce((a, b) => a + b, 0) * s, width, height: TILE_HEIGHTS[i] * s + 1 }}
          accessibilityIgnoresInvertColors
        />
      ))}
      {/* keine kleinen „Welt N“-Holzschilder mehr auf dem Weg (Nutzer, 15.12.) – das große Schild oben reicht */}
      {/* Von oben nach unten gezeichnet: untere (nähere) Schilder stehen vorn */}
      {WORLDS.filter((world) => world.index <= reveal.world)
        .flatMap((world) => world.stations.map((station, i) => ({ world, station, i })))
        .reverse()
        .map(({ world, station, i }) => {
          const stone = STONES[stationNumber(station.id) - 1];
          if (!stone) return null;
          return (
            <Spot
              key={station.id}
              number={stationNumber(station.id)}
              label={t(labelKey(world, station, i))}
              station={station}
              scale={s}
              stone={stone}
              stars={stars[station.id] ?? 0}
              unlocked={isUnlocked(stars, station.id)}
              isCurrent={station.id === current.id}
              onPress={() => onStation(station)}
            />
          );
        })}
      {reveal.edge > 0 && (
        <CloudCover top={cut} edge={reveal.edge} scale={s} width={width} world={reveal.world + 1} />
      )}
      {leaving !== null && (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              opacity: lift.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 0.6, 0] }),
              transform: [{ translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, reduceMotion ? 0 : -260 * s] }) }],
            },
          ]}
        >
          <CloudCover top={cut} edge={leaving} scale={s} width={width} />
        </Animated.View>
      )}
     </View>
    </View>
  );
}

/** Wolken von `top` bis zur bauschigen Kante bei `edge` (Karten-Einheiten); mit Hinweis auf die gesperrte Welt. */
function CloudCover({ top, edge, scale, width, world }: { top: number; edge: number; scale: number; width: number; world?: number }) {
  const { t } = useI18n();
  const imgTop = edge - CLOUD_EDGE;
  return (
    <>
      <View pointerEvents="none" style={{ position: "absolute", left: 0, width, top: top * scale, height: Math.max(0, imgTop - top) * scale + 2, backgroundColor: CLOUD_FILL }} />
      <Image
        source={CLOUDS}
        contentFit="fill"
        pointerEvents="none"
        style={{ position: "absolute", left: 0, width, top: imgTop * scale, height: CLOUD_H * scale }}
        accessibilityIgnoresInvertColors
      />
      {world !== undefined && (
        <View
          pointerEvents="none"
          accessible
          accessibilityLabel={`${t("path.clouds", { n: world })}. ${t("path.cloudsHint")}`}
          style={[styles.cloudText, { top: (imgTop + 175) * scale, width }]}
        >
          <MaterialCommunityIcons name="lock" size={14} color="#9DB5CF" />
          <Text allowFontScaling={false} numberOfLines={1} style={styles.cloudTitle}>{t("path.clouds", { n: world })}</Text>
        </View>
      )}
    </>
  );
}

function Spot({
  number,
  label,
  station,
  scale,
  stone,
  stars,
  unlocked,
  isCurrent,
  onPress,
}: {
  number: number;
  label: string;
  station: Station;
  scale: number;
  stone: Stone;
  stars: number;
  unlocked: boolean;
  isCurrent: boolean;
  onPress: () => void;
}) {
  const { t } = useI18n();
  const { reduceMotion } = useAppSettings();
  const [hop] = useState(() => new Animated.Value(0));
  const [press] = useState(() => new Animated.Value(1));
  const [tilt] = useState(() => new Animated.Value(0));
  // Aktuelles Level: hüpft immer wieder kurz
  useEffect(() => {
    if (!isCurrent || reduceMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(hop, { toValue: -7, duration: 380, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(hop, { toValue: 0, duration: 380, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        Animated.delay(700),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      hop.setValue(0);
    };
  }, [isCurrent, reduceMotion, hop]);
  const squeeze = (to: number) => Animated.spring(press, { toValue: to, friction: 5, tension: 200, useNativeDriver: true }).start();
  /** Wackeln beim Antippen (gesperrt: kurzes Nein-Schütteln). */
  const wobble = (strong: boolean) => {
    if (reduceMotion) return;
    tilt.setValue(0);
    const step = (v: number, d: number) => Animated.timing(tilt, { toValue: v, duration: d, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    Animated.sequence(strong ? [step(1, 70), step(-1, 110), step(0.5, 90), step(0, 80)] : [step(0.4, 60), step(-0.4, 80), step(0, 60)]).start();
  };

  // Neue Sterne (zurück aus der Runde): springen kurz auf
  const [pop] = useState(() => new Animated.Value(1));
  const seenStars = useRef(stars);
  useLayoutEffect(() => {
    const more = stars > seenStars.current;
    seenStars.current = stars;
    if (!more || reduceMotion) return;
    pop.setValue(0);
    Animated.sequence([
      Animated.delay(350),
      Animated.spring(pop, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true }),
    ]).start();
  }, [stars, reduceMotion, pop]);

  const boss = station.kind === "boss";
  const goal =
    station.kind === "time"
      ? t("campaign.a11y.goalTime", { goal: station.goal, total: station.total })
      : station.kind === "survival"
        ? t("campaign.a11y.goalSurvival", { goal: station.goal })
        : boss
          ? t("campaign.a11y.goalBoss", { goal: station.goal, total: station.total })
          : t("campaign.goal", { goal: station.goal, total: station.total });
  const name = `${t("campaign.station", { id: number })}, ${label}`;
  const a11y = unlocked
    ? `${name}, ${t("common.starsOf", { n: stars })}, ${goal}`
    : `${name}, ${t("campaign.locked")}`;

  /** Schild: Breite aus der Karte (Boss etwas größer), Fußpunkt auf dem Weg. */
  const w = stone.w * scale * SIGN_GROW * (boss ? 1.25 : 1);
  const h = w * SIGN_RATIO;
  const rotate = tilt.interpolate({ inputRange: [-1, 1], outputRange: ["-9deg", "9deg"] });
  return (
    <Animated.View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        width: w,
        height: h,
        left: stone.x * scale - w / 2,
        top: stone.y * scale - h * SIGN_FOOT,
        // Drehpunkt unten am Fuß: das Schild wackelt auf seinem Fuß
        transform: [{ translateY: h / 2 }, { translateY: hop }, { rotate }, { scale: press }, { translateY: -h / 2 }],
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={a11y}
        accessibilityState={{ disabled: !unlocked }}
        hitSlop={4}
        onHoverIn={() => squeeze(1.06)}
        onHoverOut={() => squeeze(1)}
        onPressIn={() => squeeze(0.92)}
        onPressOut={() => squeeze(1)}
        onPress={() => {
          tapHaptic();
          wobble(unlocked);
          if (!unlocked) return;
          sfx("tap");
          onPress();
        }}
        style={StyleSheet.absoluteFill}
      >
        <Image source={SIGN} contentFit="fill" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
        {/* Gesperrt: Schild im Schatten */}
        {!unlocked && <Image source={SIGN} contentFit="fill" tintColor="#1E1308" style={[StyleSheet.absoluteFill, styles.shade]} accessibilityIgnoresInvertColors />}
        {/* Auf dem Brett: Nummer oben, darunter Sterne / Schloss / Krone */}
        {/* Große Zahl mit fester dunkler Kontur (Feedback 23.12.: Zahlen klar erkennbar) – füllt die obere Tafel */}
        <View pointerEvents="none" style={[styles.board, { top: h * 0.08, height: h * 0.32 }]}>
          <SignNumber value={number} size={w * (number > 99 ? 0.34 : 0.48)} outline={Math.max(1.5, w * 0.035)} boss={boss} locked={!unlocked} />
        </View>
        <Animated.View
          pointerEvents="none"
          style={[styles.board, styles.row, { top: h * 0.4, height: h * 0.16, opacity: pop, transform: [{ scale: pop }] }]}
        >
          {boss ? (
            <MaterialCommunityIcons name="crown" size={w * 0.24} color={unlocked ? "#FFD23E" : "#9C8A6A"} />
          ) : !unlocked ? (
            <MaterialCommunityIcons name="lock" size={w * 0.2} color="#E8D9BC" />
          ) : (
            [0, 1, 2].map((k) => <MaterialCommunityIcons key={k} name="star" size={w * 0.17} color={k < stars ? "#FFC400" : "#7A5434"} style={styles.star} />)
          )}
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

/** Zahl auf dem Schild: helle Füllung, rundum gleich dicke dunkle Kontur (8 versetzte Kopien, feste Größe). */
function SignNumber({ value, size, outline, boss, locked }: { value: number; size: number; outline: number; boss: boolean; locked: boolean }) {
  const text = String(value);
  // Zeilenhöhe = Schriftgröße: Ziffern bleiben sicher unter der oberen Holzkante
  const lh = Math.round(size);
  const d = outline;
  const offsets: [number, number][] = [[-d, 0], [d, 0], [0, -d], [0, d], [-d * 0.7, -d * 0.7], [d * 0.7, -d * 0.7], [-d * 0.7, d * 0.7], [d * 0.7, d * 0.7]];
  return (
    <View>
      {offsets.map(([x, y], i) => (
        <Text
          key={i}
          accessibilityElementsHidden
          importantForAccessibility="no"
          allowFontScaling={false}
          numberOfLines={1}
          style={[styles.number, styles.numberEdge, { fontSize: size, lineHeight: lh, transform: [{ translateX: x }, { translateY: y }] }]}
        >
          {text}
        </Text>
      ))}
      <Text allowFontScaling={false} numberOfLines={1} style={[styles.number, { fontSize: size, lineHeight: lh }, boss && styles.numberBoss, locked && styles.numberLocked]}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cloudText: { position: "absolute", left: 0, flexDirection: "row", alignItems: "center", justifyContent: "center", paddingHorizontal: 24, gap: 5 },
  cloudTitle: { fontFamily: "Fredoka_600SemiBold", fontSize: 13, color: "#8EA8C4" },
  shade: { opacity: 0.38 },
  board: { position: "absolute", left: "10%", right: "10%", alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", gap: 1 },
  number: {
    fontFamily: "Fredoka_700Bold",
    color: "#FFF4DC",
    textAlign: "center",
    textShadowColor: "#3B2210",
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 1.5,
  },
  numberEdge: { position: "absolute", left: 0, right: 0, color: "#2E1A0B", textShadowColor: "transparent" },
  numberBoss: { color: "#FFE07A" },
  numberLocked: { color: "#D9CBB0" },
  star: { textShadowColor: "#3B2210", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1 },
});
