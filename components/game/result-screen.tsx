// Datei: components/game/result-screen.tsx — Endbildschirm im neuen Entwurfs-Look
//
// Wie Frame „06 Level geschafft“: drei Sterne, grünes Band, Creme-Karte mit Zahl
// und Häkchen, unten Haus · Teilen · Weiter. Der Pfeil oben links blendet alles
// aus, damit man die Szene dahinter sieht. Genutzt vom Rundenende (end-screen)
// und vom Test-Level (trick-round). Holz-Look wie Pfad/Online/Regal (Nutzer, 13.12.): Titel auf dem
// Holzschild, Karte auf hellem Holzbrett, Knöpfe aus Holz bzw. blau („Weiter“ wie „SPIELEN“).

import { Feather, FontAwesome } from "@expo/vector-icons";
import { Image } from "expo-image";
import { type ReactNode, useEffect, useState } from "react";
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Outlined } from "@/components/ui/outlined-text";
import { tapHaptic } from "@/components/ui/press";
import { useAppSettings, useI18n } from "@/providers/app-settings";
import { sfx } from "@/utils/sfx";

/** Schrift auf Holz. */
const INK = "#4A2B14";
const GREEN = "#56C23F";
const ART = {
  banner: require("@/assets/regal/schild.png"),
  plank: require("@/assets/online/entwurf/brett.png"),
  wood: require("@/assets/online/entwurf/knopf-holz.png"),
  blue: require("@/assets/online/entwurf/knopf.png"),
};
/** Bild füllt den Knopf/die Karte. */
function Fill({ source }: { source: number }) {
  return <Image source={source} contentFit="fill" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />;
}
const STAR = "#FFC83A";
const STAR_EDGE = "#E08A00";

export type CheckRow = { done: boolean; text: string };

/** Dicker Rand um den Stern: dieselbe Form ringsum versetzt, darüber die gelbe. */
const EDGE = [0, 45, 90, 135, 180, 225, 270, 315].map((deg) => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)]);

function BigStar({ size, filled }: { size: number; filled: boolean }) {
  const r = size * 0.07;
  const box = size * 1.2;
  const layer = (color: string, x: number, y: number, key?: number) => (
    <FontAwesome key={key} name="star" size={size} color={color} style={[styles.layer, { width: box, lineHeight: box, left: x, top: y }]} />
  );
  return (
    <View style={{ width: box, height: box }}>
      {EDGE.map(([x, y], i) => layer(filled ? STAR_EDGE : "#9C7A55", x * r, y * r, i))}
      {layer(filled ? STAR : "#D9C4A0", 0, 0)}
    </View>
  );
}

/** Stern, der nacheinander aufploppt (verdiente mit eigenem Ton). */
function PopStar({ n, filled, size, lift }: { n: 1 | 2 | 3; filled: boolean; size: number; lift: number }) {
  const { reduceMotion } = useAppSettings();
  const [pop] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  const delay = 250 + n * 180;
  useEffect(() => {
    if (reduceMotion) return;
    Animated.timing(pop, { toValue: 1, duration: 380, delay, easing: Easing.out(Easing.back(2.4)), useNativeDriver: true }).start();
  }, [pop, delay, reduceMotion]);
  useEffect(() => {
    if (!filled) return;
    const timer = setTimeout(() => sfx(`star${n}`), delay);
    return () => clearTimeout(timer);
  }, [filled, delay, n]);
  return (
    <Animated.View style={{ marginBottom: lift, opacity: pop, transform: [{ scale: pop }] }}>
      <BigStar size={size} filled={filled} />
    </Animated.View>
  );
}

/** Ab hier erscheinen Zahl, Häkchen und Pille nacheinander (nach Band und Sternen). */
const REVEAL_MS = 650;
const ROW_STEP_MS = 150;

/** Zahl zählt hoch („12“, „12/20“, „1.234 Pkt.“: nur die führende Zahl), am Ende ein kleiner Hüpfer. */
function CountUp({ text, delay }: { text: string; delay: number }) {
  const { reduceMotion } = useAppSettings();
  const { formatNumber } = useI18n();
  // führende Zahl mit Tausender-Trennzeichen („1.234“ / „1,234“)
  // „a : b“ (Duell, Ghost) nicht zählen – sonst läuft nur eine Seite hoch und die andere verrät das Ergebnis
  const m = /\d.*\D\d/s.test(text.replace(/^\d{1,3}(?:[.,\s]\d{3})+/, "0")) ? null : /^(\d{1,3}(?:[.,\s]\d{3})+|\d+)(.*)$/s.exec(text);
  const target = m ? Number(m[1].replace(/[.,\s]/g, "")) : 0;
  const [shown, setShown] = useState(reduceMotion || !m ? target : 0);
  const [pop] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reduceMotion || !m || target === 0) return;
    const duration = Math.min(900, 140 + target * 45);
    let raf = 0;
    let start = 0;
    const timer = setTimeout(() => {
      const step = (time: number) => {
        if (!start) start = time;
        const k = Math.min(1, (time - start) / duration);
        // schnell los, weich ans Ziel
        setShown(Math.round(target * (1 - (1 - k) * (1 - k))));
        if (k < 1) raf = requestAnimationFrame(step);
        else {
          pop.setValue(1.25);
          Animated.timing(pop, { toValue: 1, duration: 320, easing: Easing.out(Easing.back(2.2)), useNativeDriver: true }).start();
        }
      };
      raf = requestAnimationFrame(step);
    }, delay);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur beim Öffnen zählen
  }, [target, delay, reduceMotion]);
  return (
    <Animated.Text allowFontScaling={false} style={[styles.score, { transform: [{ scale: pop }] }]}>
      {m ? `${formatNumber(shown)}${m[2]}` : text}
    </Animated.Text>
  );
}

/** Gleitet mit kleiner Verzögerung herein (Häkchen-Zeilen, Pille). */
function Reveal({ delay, children, bounce }: { delay: number; children: ReactNode; bounce?: boolean }) {
  const { reduceMotion } = useAppSettings();
  const [k] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  useEffect(() => {
    if (reduceMotion) return;
    Animated.timing(k, { toValue: 1, duration: bounce ? 420 : 300, delay, easing: Easing.out(Easing.back(bounce ? 2.6 : 1.2)), useNativeDriver: true }).start();
  }, [k, delay, bounce, reduceMotion]);
  const move = bounce
    ? { transform: [{ scale: k.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }] }
    : { transform: [{ translateX: k.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) }] };
  return <Animated.View style={[{ opacity: k.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }) }, move]}>{children}</Animated.View>;
}

/** „Noch eine Runde“: der blaue Knopf atmet sanft, sobald alles da ist. */
function useBreath(delay: number) {
  const { reduceMotion } = useAppSettings();
  const [k] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(k, { toValue: 1, duration: 650, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(k, { toValue: 0, duration: 650, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    const timer = setTimeout(() => loop.start(), delay);
    return () => {
      clearTimeout(timer);
      loop.stop();
    };
  }, [k, delay, reduceMotion]);
  return k.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] });
}

export function ResultScreen({
  title,
  stars,
  scoreLabel,
  score,
  rows,
  pill,
  children,
  onHome,
  homeLabel,
  onShare,
  nextLabel,
  nextIcon = "play",
  onNext,
  onAgain,
  againLabel,
  countUp = true,
}: {
  title: string;
  /** 0–3; `null` = keine Sterne anzeigen. */
  stars: number | null;
  scoreLabel: string;
  score: string;
  rows: CheckRow[];
  /** Grüne Zeile unter den Häkchen (XP, neuer Gegenstand). */
  pill?: string;
  /** Weitere Infos in der Karte (Fehler zum Lernen, Rangliste …). */
  children?: ReactNode;
  onHome: () => void;
  homeLabel: string;
  onShare?: () => void;
  nextLabel: string;
  nextIcon?: "play" | "rotate-ccw";
  onNext: () => void;
  /** Zweiter Knopf (Holz, mit Pfeil): z. B. „Nochmal“, wenn der blaue Knopf „Weiter“ ist – ersetzt „Teilen“. */
  onAgain?: () => void;
  againLabel?: string;
  /** Zahl beim Öffnen hochzählen (aus, wenn der Aufrufer schon selbst zählt). */
  countUp?: boolean;
}) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = useAppSettings();
  const [hidden, setHidden] = useState(false);
  const [enter] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  useEffect(() => {
    if (reduceMotion) return;
    Animated.timing(enter, { toValue: 1, duration: 420, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }).start();
  }, [enter, reduceMotion]);

  const settled = REVEAL_MS + rows.length * ROW_STEP_MS + 500;
  const breath = useBreath(settled);
  const tap = (action: () => void) => () => {
    sfx("tap");
    tapHaptic();
    action();
  };

  return (
    <View style={[StyleSheet.absoluteFill, !hidden && styles.veil]} accessibilityViewIsModal>
      <View style={[styles.column, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 18 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t(hidden ? "result.show" : "result.hide")}
          onPress={tap(() => setHidden((h) => !h))}
          style={({ pressed }) => [styles.square, pressed && styles.pressed]}
        >
          <Fill source={ART.wood} />
          <Feather name={hidden ? "chevron-up" : "chevron-down"} size={30} color={INK} />
        </Pressable>

        {/* ausgeblendet statt abgebaut: Sterne und Aufklapper bleiben, wie sie waren */}
        <View style={[styles.body, hidden && styles.gone]}>
          <ScrollView contentContainerStyle={styles.scroll} indicatorStyle="white">
            {stars !== null && (
              <View style={styles.stars} accessible accessibilityLabel={t("common.starsOf", { n: stars })}>
                <PopStar n={1} filled={stars >= 1} size={52} lift={0} />
                <PopStar n={2} filled={stars >= 2} size={72} lift={14} />
                <PopStar n={3} filled={stars >= 3} size={52} lift={0} />
              </View>
            )}
            <Animated.View style={[styles.stretch, { opacity: enter, transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] }]}>
              <View style={styles.ribbon} accessible accessibilityRole="header" accessibilityLabel={title}>
                <Fill source={ART.banner} />
                <View style={styles.ribbonText}>
                  <Outlined text={title.toUpperCase()} style={styles.title} width={2} outline="#5A3517" />
                </View>
              </View>
              <View style={styles.card}>
                <Fill source={ART.plank} />
                <Text style={styles.scoreLabel}>{scoreLabel}</Text>
                <View style={styles.scoreRow} accessible accessibilityLabel={`${scoreLabel}: ${score}`}>
                  <BigStar size={26} filled />
                  {countUp ? (
                    <CountUp text={score} delay={REVEAL_MS} />
                  ) : (
                    <Text allowFontScaling={false} style={styles.score}>
                      {score}
                    </Text>
                  )}
                </View>
                <View style={styles.rows}>
                  {rows.map((row, i) => (
                    <Reveal key={row.text} delay={REVEAL_MS + 200 + i * ROW_STEP_MS}>
                      <View style={styles.row} accessible accessibilityState={{ checked: row.done }}>
                        <View style={[styles.check, !row.done && styles.open]}>{row.done && <Feather name="check" size={18} color="#FFFFFF" />}</View>
                        <Text style={[styles.rowText, !row.done && styles.rowTextOpen]}>{row.text}</Text>
                      </View>
                    </Reveal>
                  ))}
                </View>
                {pill ? (
                  <Reveal delay={REVEAL_MS + 250 + rows.length * ROW_STEP_MS} bounce>
                    <View style={styles.pill}>
                      <Text style={styles.pillText}>{pill}</Text>
                    </View>
                  </Reveal>
                ) : null}
                {children}
              </View>
            </Animated.View>
          </ScrollView>

          <View style={styles.footer}>
            <Pressable accessibilityRole="button" accessibilityLabel={homeLabel} onPress={tap(onHome)} style={({ pressed }) => [styles.square, pressed && styles.pressed]}>
              <Fill source={ART.wood} />
              <FontAwesome name="home" size={30} color={INK} />
            </Pressable>
            {onAgain && againLabel ? (
              <Pressable accessibilityRole="button" onPress={tap(onAgain)} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
                <Fill source={ART.wood} />
                <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.actionText, styles.woodText]}>
                  {againLabel}
                </Text>
                <FontAwesome name="rotate-left" size={16} color={INK} />
              </Pressable>
            ) : onShare && (
              <Pressable accessibilityRole="button" onPress={tap(onShare)} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
                <Fill source={ART.wood} />
                <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.actionText, styles.woodText]}>
                  {t("result.share")}
                </Text>
                <FontAwesome name="star" size={18} color="#E0A11B" />
              </Pressable>
            )}
            <Animated.View style={[styles.grow, { transform: [{ scale: breath }] }]}>
              <Pressable accessibilityRole="button" onPress={tap(onNext)} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
                <Fill source={ART.blue} />
                <Text numberOfLines={1} adjustsFontSizeToFit style={styles.actionText}>
                  {nextLabel}
                </Text>
                <FontAwesome name={nextIcon === "play" ? "play" : "rotate-left"} size={16} color="#FFFFFF" />
              </Pressable>
            </Animated.View>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  veil: { backgroundColor: "rgba(40,26,12,0.42)" },
  column: { flex: 1, width: "100%", maxWidth: 430, alignSelf: "center", paddingHorizontal: 16 },
  body: { flex: 1 },
  gone: { display: "none" },
  scroll: { flexGrow: 1, justifyContent: "center", alignItems: "center", paddingVertical: 8 },
  stretch: { alignSelf: "stretch" },
  square: { width: 62, height: 56, alignItems: "center", justifyContent: "center", paddingBottom: 3 },
  pressed: { transform: [{ scale: 0.95 }] },
  layer: { position: "absolute", textAlign: "center" },
  stars: { flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 20, marginBottom: 8 },
  // Holzschild aus dem Regal (334 × 120): Schrift auf dem Brett, nicht auf den Bändern
  ribbon: { alignSelf: "center", width: 300, height: 108, marginBottom: -14, zIndex: 1 },
  ribbonText: { position: "absolute", left: "16%", right: "17%", top: "14%", height: "52%", alignItems: "center", justifyContent: "center" },
  title: { fontFamily: "Fredoka_700Bold", fontSize: 22, lineHeight: 28, color: "#FFF1D6", textAlign: "center" },
  card: { alignItems: "center", gap: 10, paddingHorizontal: 26, paddingTop: 34, paddingBottom: 26, marginHorizontal: 6 },
  scoreLabel: { fontFamily: "Fredoka_600SemiBold", fontSize: 22, color: INK },
  scoreRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  score: { fontFamily: "Fredoka_700Bold", fontSize: 46, color: INK, fontVariant: ["tabular-nums"] },
  rows: { gap: 10, maxWidth: "100%" },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  check: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: GREEN },
  open: { backgroundColor: "transparent", borderWidth: 3, borderColor: "#B98A55" },
  rowText: { flexShrink: 1, fontFamily: "Fredoka_600SemiBold", fontSize: 18, color: INK },
  rowTextOpen: { color: "#8A6A4A" },
  pill: { marginTop: 4, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: GREEN },
  pillText: { fontFamily: "Fredoka_700Bold", fontSize: 14, color: "#FFFFFF", textAlign: "center" },
  footer: { flexDirection: "row", gap: 12, paddingTop: 10 },
  grow: { flex: 1 },
  action: { flex: 1, height: 60, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 14, paddingBottom: 4 },
  actionText: {
    flexShrink: 1,
    fontFamily: "Fredoka_700Bold",
    fontSize: 19,
    color: "#FFFFFF",
    textShadowColor: "#1D4470",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 0,
  },
  woodText: { color: INK, textShadowColor: "transparent" },
});
