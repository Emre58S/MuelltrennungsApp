// Datei: app/trickmodus.tsx — Ortsauswahl im neuen Entwurfs-Look (Frame „04 Trickmodus“)
//
// Testweise nur das Aussehen (Nutzer): Der Hinterhof öffnet das Test-Level, die
// anderen Orte sind noch nicht gebaut. Der bisherige Trickmodus (app/tricks.tsx)
// bleibt unverändert.
//
// Holz-Look wie Belohnungen/Tagesmissionen (Nutzer, 13.12.): Holzschild als Titel, blauer Zurück-Knopf,
// Karten auf hellem Holzbrett, Hinweis auf Pergament.
//
// Bewegung: Kopf und Karten fliegen ein, Karten heben sich beim Antippen, gesperrte
// wackeln, beim Öffnen zoomt das Bild des Orts ins Level. „Weniger Bewegung“: nichts davon.

import { FontAwesome } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { AccessibilityInfo, Animated, Easing, type GestureResponderEvent, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { preloadWorldScene, TRICK_LAYOUT, TRICK_SCENE, worldSceneBox, WorldSceneCover } from "@/components/game/world-scene";
import { useShell } from "@/components/nav/shell-context";
import { Outlined } from "@/components/ui/outlined-text";
import { tapHaptic } from "@/components/ui/press";
import { BACKYARD_BINS } from "@/game/bins";
import { BACKYARD_LEVELS, BACKYARD_SERIES } from "@/game/trick-levels";
import { computeLayout } from "@/game/layout";
import { type TranslationKey } from "@/i18n";
import { useAppSettings, useI18n } from "@/providers/app-settings";
import { goHome } from "@/utils/nav";
import { sfx } from "@/utils/sfx";
import { getTrickStars } from "@/utils/storage";


/** Holz und Pergament wie im Regal und bei Online. */
/** Hintergrund des Menüs: der gemalte Hinterhof der Trickrunde (ohne Tonnen). */
const BACKGROUND = require("../assets/welten/trick-hinterhof.jpg");
const ART = {
  banner: require("../assets/regal/schild.png"),
  back: require("../assets/regal/zurueck.png"),
  wood: require("../assets/online/entwurf/knopf-holz.png"),
  plank: require("../assets/online/entwurf/brett.png"),
  parchment: require("../assets/regal/pergament-breit.png"),
};
/** Schrift auf Holz. */
const INK = "#4A2B14";
const GOLD = "#FFC83A";
const GREEN = "#56C23F";
/** Himmel des Hinterhofs – Grund unter dem Bild, in das der Zoom blendet. */
const SKY = "#8CCBEF";

/** `streak`: eigener Akzent (Flamme) für die Serien-Variante. */
type Place = { name: TranslationKey; image: number; streak?: boolean; /** Öffnet die Level-Auswahl (Hinterhof-Level 1…12). */ levels?: boolean; href?: "/runde?mode=trick&level=99" | "/runde?mode=trick&level=98" };
const PLACES: Place[] = [
  { name: "world.backyard", image: require("../assets/tricks/hinterhof-neu.jpg"), levels: true, href: "/runde?mode=trick&level=99" },
  { name: "world.backyardSeries", image: require("../assets/tricks/hinterhof-neu.jpg"), streak: true, href: "/runde?mode=trick&level=98" },
  { name: "world.kitchen", image: require("../assets/tricks/kueche.png") },
  { name: "world.school", image: require("../assets/tricks/schulhof.png") },
  { name: "world.park", image: require("../assets/tricks/stadtpark.png") },
];

/** Fliegt beim Öffnen von `from` (Punkte) herein. */
function Enter({ x = 0, y = 0, delay = 0, style, children }: { x?: number; y?: number; delay?: number; style?: object; children: ReactNode }) {
  const { reduceMotion } = useAppSettings();
  const [v] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  useEffect(() => {
    if (reduceMotion) return;
    Animated.timing(v, { toValue: 1, duration: 420, delay, easing: Easing.out(Easing.back(1.3)), useNativeDriver: true }).start();
  }, [v, delay, reduceMotion]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1] }),
          transform: [
            { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [x, 0] }) },
            { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [y, 0] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Karte eines Orts. `count`: Fortschritt wie im Spiel („1 / 3 Level“, „★ 2 / 3 · 10 Würfe“, „Kommt bald“). */
function PlaceCard({ place, count, icon, done, onOpen, onLocked }: { place: Place; count: string; icon?: "star" | "flag"; done: boolean; onOpen: (event: GestureResponderEvent) => void; onLocked: () => void }) {
  const { t } = useI18n();
  const { reduceMotion } = useAppSettings();
  const open = !!place.href;
  const [down] = useState(() => new Animated.Value(1));
  const [lift] = useState(() => new Animated.Value(0));
  const [shake] = useState(() => new Animated.Value(0));
  const spring = (toValue: number) => Animated.spring(down, { toValue, speed: 40, bounciness: toValue === 1 ? 12 : 0, useNativeDriver: true }).start();
  const highlight = (toValue: number) => Animated.timing(lift, { toValue, duration: toValue ? 110 : 220, useNativeDriver: true }).start();
  const wiggle = () => {
    if (reduceMotion) return;
    shake.setValue(0);
    Animated.timing(shake, { toValue: 1, duration: 380, easing: Easing.linear, useNativeDriver: true }).start();
  };
  const sideways = shake.interpolate({ inputRange: [0, 0.15, 0.35, 0.55, 0.75, 1], outputRange: [0, -10, 9, -6, 4, 0] });
  const grow = lift.interpolate({ inputRange: [0, 1], outputRange: [1, open && !reduceMotion ? 1.025 : 1] });

  return (
    <Animated.View style={{ transform: [{ translateX: sideways }, { scale: Animated.multiply(down, grow) }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !open }}
        accessibilityLabel={`${t(place.name)}, ${count}${open ? "" : `, ${t("tricks.locked")}`}`}
        onHoverIn={() => highlight(1)}
        onHoverOut={() => highlight(0)}
        onPressIn={() => {
          highlight(1);
          spring(0.96);
        }}
        onPressOut={() => {
          highlight(0);
          spring(1);
        }}
        onPress={(event) => {
          sfx("tap");
          tapHaptic();
          if (open) onOpen(event);
          else {
            wiggle();
            onLocked();
          }
        }}
        style={styles.card}
      >
        <Image source={ART.plank} contentFit="fill" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
        {!open && <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.lockedVeil]} />}
        <View>
          <Image source={place.image} contentFit="cover" style={[styles.thumb, !open && styles.thumbLocked]} />
          {place.streak && (
            <View style={styles.streakBadge}>
              <FontAwesome name="fire" size={16} color="#FFFFFF" />
            </View>
          )}
        </View>
        <View style={styles.flex}>
          <Text numberOfLines={2} style={styles.name}>
            {t(place.name)}
          </Text>
          <View style={styles.count}>
            {open && icon && <FontAwesome name={icon} size={18} color={icon === "star" ? GOLD : "#3F8F3A"} />}
            <Text style={styles.countText}>{count}</Text>
          </View>
        </View>
        {!open && <FontAwesome name="lock" size={28} color="#7A5434" />}
        {/* Haken erst, wenn der Ort geschafft ist – sonst tippt man einfach auf die Karte */}
        {open && done && (
          <View style={styles.badge}>
            <FontAwesome name="check" size={18} color="#FFFFFF" />
          </View>
        )}
        <Animated.View pointerEvents="none" style={[styles.shine, { opacity: Animated.multiply(lift, 0.22) }]} />
      </Pressable>
    </Animated.View>
  );
}

/** Auswahl der Hinterhof-Level: Holzbrett mit 12 Feldern (alle offen), darunter die Sterne. */
function LevelPicker({ stars, onPick, onClose }: { stars: Record<string, number>; onPick: (id: number) => void; onClose: () => void }) {
  const { t } = useI18n();
  return (
    <View style={[StyleSheet.absoluteFill, styles.pickerVeil]}>
      <Pressable accessibilityRole="button" accessibilityLabel={t("common.close")} style={StyleSheet.absoluteFill} onPress={onClose} />
      <View style={styles.pickerBoard}>
        <Image source={ART.plank} contentFit="fill" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
        <Text style={styles.pickerTitle} accessibilityRole="header">
          {t("trick.hof.pick")}
        </Text>
        <View style={styles.pickerGrid}>
          {BACKYARD_LEVELS.map((level, i) => {
            const got = stars[level.id] ?? 0;
            return (
              <Pressable
                key={level.id}
                accessibilityRole="button"
                accessibilityLabel={`${t("tricks.level", { n: i + 1 })}, ${got} / 3 ${t("common.stars")}`}
                onPress={() => {
                  sfx("tap");
                  tapHaptic();
                  onPick(level.id);
                }}
                style={({ pressed }) => [styles.pickerButton, pressed && styles.pressed]}
              >
                <Image source={ART.wood} contentFit="fill" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
                <Text allowFontScaling={false} style={styles.pickerNumber}>
                  {i + 1}
                </Text>
                <Text allowFontScaling={false} style={styles.pickerStars}>
                  {[1, 2, 3].map((n) => (n <= got ? "★" : "☆")).join("")}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

export default function TrickModeScreen() {
  const insets = useSafeAreaInsets();
  // Als Reiter „Trickwurf“ in der Hülle (Nutzer, 14.12.): kein Zurück-Pfeil, Platz für Kopf- und Reiterleiste
  const shell = useShell();
  const { t } = useI18n();
  const { reduceMotion } = useAppSettings();
  const window = useWindowDimensions();
  // Zoom ins Level: das Ortsbild wächst von der Karte über den ganzen Schirm
  const [zoom] = useState(() => new Animated.Value(0));
  const [zoomed, setZoomed] = useState<{ image: number; x: number; y: number; width: number; height: number; href: NonNullable<Place["href"]> } | null>(null);
  useEffect(() => {
    if (!zoomed) return;
    let clear: ReturnType<typeof setTimeout> | undefined;
    zoom.setValue(0);
    const grow = Animated.timing(zoom, { toValue: 1, duration: 460, easing: Easing.in(Easing.quad), useNativeDriver: true });
    grow.start(({ finished }) => {
      if (!finished) return;
      router.push(zoomed.href);
      // erst wegräumen, wenn das Level darüber liegt (sonst blitzt die Auswahl auf)
      clear = setTimeout(() => setZoomed(null), 450);
    });
    return () => {
      grow.stop();
      clearTimeout(clear);
    };
  }, [zoomed, zoom]);
  // Gleiche Lage wie in der Runde – der Zoom endet genau im Bild, mit dem die Runde beginnt (kein Sprung, nichts Unscharfes)
  const roundLayout = useMemo(() => computeLayout(window.width, window.height, BACKYARD_BINS.length, TRICK_LAYOUT), [window.width, window.height]);
  const zoomBox = worldSceneBox(TRICK_SCENE, roundLayout, window.width);
  // Mitte des Vorschaubilds (Bildzeile 524 der Vorlage → Zeile 1168 im großen Bild) steht zu Beginn mittig im Ausschnitt
  const focusShift = zoomBox ? window.height / 2 - (zoomBox.top + 1168 * zoomBox.s) : 0;
  const zoomX = zoom.interpolate({ inputRange: [0, 1], outputRange: [zoomed ? zoomed.width / window.width : 1, 1] });
  const zoomY = zoom.interpolate({ inputRange: [0, 1], outputRange: [zoomed ? zoomed.height / window.height : 1, 1] });
  const [stars, setStars] = useState(0);
  /** Sterne je Hinterhof-Level und die offene Auswahl. */
  const [yardStars, setYardStars] = useState<Record<string, number>>({});
  const [picker, setPicker] = useState(false);
  /** Zählt Tipps auf gesperrte Orte; 0 = Hinweis aus. */
  const [soon, setSoon] = useState(0);
  useEffect(() => {
    if (!soon) return;
    const id = setTimeout(() => setSoon(0), 2600);
    return () => clearTimeout(id);
  }, [soon]);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      // Hinterhof-Bild schon jetzt laden: die Runde startet dann ohne Warten mit fertigem Hintergrund
      void preloadWorldScene(TRICK_SCENE);
      getTrickStars()
        .then((all) => {
          if (!active) return;
          setStars(Object.values(all).reduce((a, b) => a + b, 0));
          setYardStars(all as Record<string, number>);
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  /** Fortschritt auf der Karte – passend zum Spiel: Hinterhof zählt geschaffte Level, die Serie (1 Level, 10 Würfe)
   *  ihre besten Sterne; nicht gebaute Orte „Kommt bald“ (Nutzer 24.12.). */
  const placeCount = (place: Place): { count: string; icon?: "star" | "flag"; done: boolean } => {
    if (place.levels) {
      const doneLevels = BACKYARD_LEVELS.filter((l) => (yardStars[l.id] ?? 0) > 0).length;
      return { count: t("world.levelsDone", { done: doneLevels, n: BACKYARD_LEVELS.length }), icon: "flag", done: doneLevels === BACKYARD_LEVELS.length };
    }
    if (place.streak) {
      const got = yardStars[BACKYARD_SERIES.id] ?? 0;
      return { count: t("world.seriesCount", { stars: got, n: BACKYARD_SERIES.series ?? 10 }), icon: "star", done: got > 0 };
    }
    return { count: t("world.soonShort"), done: false };
  };

  const openPlace = (place: Place, event: GestureResponderEvent) => {
    const href = place.href;
    if (!href || zoomed) return;
    if (place.levels) {
      setPicker(true);
      return;
    }
    if (reduceMotion) {
      router.push(href);
      return;
    }
    // Lage der Karte → daraus die Lage ihres Bilds (links, mit Rand)
    (event.currentTarget as unknown as { measureInWindow: (done: (x: number, y: number) => void) => void }).measureInWindow((x, y) => setZoomed({ image: place.image, x: x + 13, y: y + 13, width: 124, height: 80, href }));
  };
  const showSoon = () => {
    setSoon((n) => n + 1);
    AccessibilityInfo.announceForAccessibility(t("world.soon"));
  };
  const goBack = () => {
    sfx("tap");
    tapHaptic();
    if (router.canGoBack()) router.back();
    else goHome();
  };

  return (
    <View style={styles.screen}>
      {/* Gemalter Hinterhof, überall scharf (Nutzer 15.12.): die Online-Kulisse ist in der Mitte weich gefüllt (dort liegen
          die Online-Karten) – hinter den hereinfliegenden Trick-Karten war das kurz als verschwommene Fläche zu sehen */}
      <Image source={BACKGROUND} contentFit="cover" contentPosition="top" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
      <View
        style={[
          styles.column,
          shell.inShell
            ? { paddingTop: insets.top + shell.topBar + 6, paddingBottom: shell.bottomInset + 12 }
            : { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 18 },
        ]}
      >
        <Enter y={-90}>
          <View style={styles.header}>
            {shell.inShell ? (
              <View style={styles.back} />
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel={t("common.back")} onPress={goBack} style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
                <Image source={ART.back} contentFit="contain" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
              </Pressable>
            )}
            <View style={styles.titleSign} accessible accessibilityRole="header" accessibilityLabel={t("world.title")}>
              <Image source={ART.banner} contentFit="contain" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
              <View style={styles.titleText}>
                <Outlined text={t("world.title").toUpperCase()} style={styles.title} width={2} outline="#5A3517" />
              </View>
            </View>
            {/* In der Hülle stehen die Sterne schon oben in der Holzleiste und auf jeder Karte */}
            {shell.inShell ? (
              <View style={styles.back} />
            ) : (
              <View style={styles.starChip} accessible accessibilityLabel={`${stars} ${t("common.stars")}`}>
                <Image source={ART.wood} contentFit="fill" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
                <FontAwesome name="star" size={20} color={GOLD} style={styles.starIcon} />
                <Text allowFontScaling={false} style={styles.starText}>
                  {stars}
                </Text>
              </View>
            )}
          </View>
        </Enter>
        {/* keine Unterzeile mehr: das Schild oben reicht (Nutzer, 14.12.) */}

        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {PLACES.map((place, i) => (
            <Enter key={place.name} x={window.width} delay={140 + i * 90}>
              <PlaceCard place={place} {...placeCount(place)} onOpen={(event) => openPlace(place, event)} onLocked={showSoon} />
            </Enter>
          ))}
        </ScrollView>

        <Enter y={90} delay={520}>
          <View style={styles.hint} accessibilityLiveRegion="polite">
            <Image source={ART.parchment} contentFit="fill" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
            <FontAwesome name={soon ? "lock" : "star"} size={18} color={soon ? "#7A5434" : "#E0A11B"} />
            <Text style={styles.hintText}>{t(soon ? "world.soon" : "world.hint")}</Text>
          </View>
        </Enter>
      </View>

      {picker && (
        <LevelPicker
          stars={yardStars}
          onClose={() => setPicker(false)}
          onPick={(id) => {
            setPicker(false);
            router.push({ pathname: "/runde", params: { mode: "trick", level: String(id) } });
          }}
        />
      )}

      {zoomed && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {/* Scharfer Zoom (Nutzer 15.12.: nichts Verschwommenes): nicht das kleine Vorschaubild wird aufgeblasen, sondern
              ein Ausschnitt des großen Rundenbilds wächst aus der Karte bis auf den ganzen Schirm – am Ende genau das
              Bild, mit dem die Runde beginnt (samt Tonnen). Außen: Ausschnitt (Rahmen der Karte → Schirm); innen
              gleicht scaleY die ungleiche Streckung aus, das Bild bleibt unverzerrt. */}
          <Animated.View
            style={[
              styles.zoomClip,
              {
                width: window.width,
                height: window.height,
                transform: [
                  { translateX: zoom.interpolate({ inputRange: [0, 1], outputRange: [zoomed.x + zoomed.width / 2 - window.width / 2, 0] }) },
                  { translateY: zoom.interpolate({ inputRange: [0, 1], outputRange: [zoomed.y + zoomed.height / 2 - window.height / 2, 0] }) },
                  { scaleX: zoomX },
                  { scaleY: zoomY },
                ],
              },
            ]}
          >
            <Animated.View
              style={{
                width: window.width,
                height: window.height,
                backgroundColor: SKY,
                transform: [{ scaleY: Animated.divide(zoomX, zoomY) }, { translateY: zoom.interpolate({ inputRange: [0, 1], outputRange: [focusShift, 0] }) }],
              }}
            >
              <WorldSceneCover world={TRICK_SCENE} layout={roundLayout} width={window.width} />
            </Animated.View>
          </Animated.View>
          {/* Vorschaubild der Karte blendet zu Beginn weich in den Ausschnitt über */}
          <Animated.View
            style={{
              position: "absolute",
              left: zoomed.x,
              top: zoomed.y,
              width: zoomed.width,
              height: zoomed.height,
              borderRadius: 13,
              overflow: "hidden",
              opacity: zoom.interpolate({ inputRange: [0, 0.2], outputRange: [1, 0], extrapolate: "clamp" }),
            }}
          >
            <Image source={zoomed.image} contentFit="cover" style={styles.fill} />
          </Animated.View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pickerVeil: { backgroundColor: "rgba(40,26,12,0.55)", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 20 },
  pickerBoard: { width: "100%", maxWidth: 360, paddingHorizontal: 22, paddingTop: 22, paddingBottom: 26, gap: 14 },
  pickerTitle: { fontFamily: "Fredoka_700Bold", fontSize: 22, color: "#4A2B14", textAlign: "center" },
  pickerGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 10 },
  pickerButton: { width: 88, height: 66, alignItems: "center", justifyContent: "center", paddingBottom: 4 },
  pickerNumber: { fontFamily: "Fredoka_700Bold", fontSize: 22, color: "#4A2B14" },
  pickerStars: { fontSize: 14, color: "#C77D00" },
  fill: { width: "100%", height: "100%" },
  shine: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: 19, backgroundColor: "#FFFFFF" },
  screen: { flex: 1, overflow: "hidden", backgroundColor: "#8FD0F0" },
  zoomClip: { position: "absolute", left: 0, top: 0, overflow: "hidden" },
  column: { flex: 1, width: "100%", maxWidth: 430, alignSelf: "center", paddingHorizontal: 16, gap: 12 },
  header: { flexDirection: "row", alignItems: "center", gap: 6 },
  back: { width: 56, height: 58 },
  pressed: { transform: [{ scale: 0.95 }] },
  titleSign: { flex: 1, height: 76 },
  titleText: { position: "absolute", left: "16%", right: "17%", top: "14%", height: "52%", alignItems: "center", justifyContent: "center" },
  title: { fontFamily: "Fredoka_700Bold", fontSize: 19, lineHeight: 24, color: "#FFF1D6", textAlign: "center" },
  starChip: { width: 76, height: 46, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, paddingBottom: 3 },
  starIcon: { textShadowColor: "rgba(74,43,20,0.55)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1 },
  starText: { fontFamily: "Fredoka_700Bold", fontSize: 19, color: INK },
  list: { gap: 12, paddingHorizontal: 4, paddingVertical: 4 },
  card: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 16, paddingLeft: 18, paddingRight: 22, minHeight: 118 },
  lockedVeil: { backgroundColor: "rgba(60,38,20,0.28)", borderRadius: 14, margin: 6 },
  thumb: { width: 116, height: 76, borderRadius: 10, borderWidth: 3, borderColor: "#8A5A2B" },
  thumbLocked: { opacity: 0.7 },
  streakBadge: {
    position: "absolute",
    left: -6,
    top: -6,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F26A1B",
    borderWidth: 2.5,
    borderColor: "#FFF1D6",
  },
  flex: { flex: 1, gap: 6 },
  name: { fontFamily: "Fredoka_700Bold", fontSize: 18, color: INK },
  count: { flexDirection: "row", alignItems: "center", gap: 6 },
  countText: { fontFamily: "Fredoka_600SemiBold", fontSize: 17, color: INK },
  badge: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: GREEN, borderWidth: 3, borderColor: "#FFF3D6" },
  hint: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 26, paddingVertical: 18 },
  hintText: { flex: 1, fontFamily: "Fredoka_600SemiBold", fontSize: 14, color: "#5A3517", textAlign: "center" },
});
