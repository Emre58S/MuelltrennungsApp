// Datei: components/game/result-screen.tsx — Endbildschirm im neuen Entwurfs-Look
//
// Wie Frame „06 Level geschafft“: drei Sterne, grünes Band, Creme-Karte mit Zahl
// und Häkchen, unten Haus · Teilen · Weiter. Der Pfeil oben links blendet alles
// aus, damit man die Szene dahinter sieht. Genutzt vom Rundenende (end-screen)
// und vom Test-Level (trick-round).

import { Feather, FontAwesome } from "@expo/vector-icons";
import { type ReactNode, useEffect, useState } from "react";
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { tapHaptic } from "@/components/ui/press";
import { useAppSettings, useI18n } from "@/providers/app-settings";
import { sfx } from "@/utils/sfx";

const NAVY = "#3E4D72";
const INK = "#33303F";
const CREAM = "#FFF8E6";
const GREEN = "#56C23F";
const GREEN_DARK = "#2F8F2A";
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
      {EDGE.map(([x, y], i) => layer(filled ? STAR_EDGE : "#8D93A6", x * r, y * r, i))}
      {layer(filled ? STAR : "#C9CDDA", 0, 0)}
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

  const tap = (action: () => void) => () => {
    sfx("tap");
    tapHaptic();
    action();
  };

  return (
    <View style={[StyleSheet.absoluteFill, !hidden && styles.veil]}>
      <View style={[styles.column, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 18 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t(hidden ? "result.show" : "result.hide")}
          onPress={tap(() => setHidden((h) => !h))}
          style={({ pressed }) => [styles.square, pressed && styles.pressed]}
        >
          <Feather name={hidden ? "chevron-up" : "chevron-down"} size={30} color={NAVY} />
        </Pressable>

        {/* ausgeblendet statt abgebaut: Sterne und Aufklapper bleiben, wie sie waren */}
        <View style={[styles.body, hidden && styles.gone]}>
          <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} accessibilityViewIsModal>
            {stars !== null && (
              <View style={styles.stars} accessible accessibilityLabel={t("common.starsOf", { n: stars })}>
                <PopStar n={1} filled={stars >= 1} size={52} lift={0} />
                <PopStar n={2} filled={stars >= 2} size={72} lift={14} />
                <PopStar n={3} filled={stars >= 3} size={52} lift={0} />
              </View>
            )}
            <Animated.View style={[styles.stretch, { opacity: enter, transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] }]}>
              <View style={styles.ribbon}>
                <View style={styles.ribbonBack} />
                <View style={styles.ribbonFront}>
                  <Text accessibilityRole="header" numberOfLines={2} adjustsFontSizeToFit style={styles.title}>
                    {title}
                  </Text>
                </View>
              </View>
              <View style={styles.card}>
                <Text style={styles.scoreLabel}>{scoreLabel}</Text>
                <View style={styles.scoreRow} accessible accessibilityLabel={`${scoreLabel}: ${score}`}>
                  <BigStar size={26} filled />
                  <Text allowFontScaling={false} style={styles.score}>
                    {score}
                  </Text>
                </View>
                <View style={styles.rows}>
                  {rows.map((row) => (
                    <View key={row.text} style={styles.row} accessible accessibilityState={{ checked: row.done }}>
                      <View style={[styles.check, !row.done && styles.open]}>{row.done && <Feather name="check" size={18} color="#FFFFFF" />}</View>
                      <Text style={[styles.rowText, !row.done && styles.rowTextOpen]}>{row.text}</Text>
                    </View>
                  ))}
                </View>
                {pill ? (
                  <View style={styles.pill}>
                    <Text style={styles.pillText}>{pill}</Text>
                  </View>
                ) : null}
                {children}
              </View>
            </Animated.View>
          </ScrollView>

          <View style={styles.footer}>
            <Pressable accessibilityRole="button" accessibilityLabel={homeLabel} onPress={tap(onHome)} style={({ pressed }) => [styles.square, pressed && styles.pressed]}>
              <FontAwesome name="home" size={32} color={NAVY} />
            </Pressable>
            {onShare && (
              <Pressable accessibilityRole="button" onPress={tap(onShare)} style={({ pressed }) => [styles.action, styles.share, pressed && styles.pressed]}>
                <Text numberOfLines={1} adjustsFontSizeToFit style={styles.actionText}>
                  {t("result.share")}
                </Text>
                <FontAwesome name="star" size={18} color="#FFFFFF" />
              </Pressable>
            )}
            <Pressable accessibilityRole="button" onPress={tap(onNext)} style={({ pressed }) => [styles.action, styles.next, pressed && styles.pressed]}>
              <Text numberOfLines={1} adjustsFontSizeToFit style={styles.actionText}>
                {nextLabel}
              </Text>
              <FontAwesome name={nextIcon === "play" ? "play" : "rotate-left"} size={16} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  veil: { backgroundColor: "rgba(30,52,90,0.42)" },
  column: { flex: 1, width: "100%", maxWidth: 430, alignSelf: "center", paddingHorizontal: 16 },
  body: { flex: 1 },
  gone: { display: "none" },
  scroll: { flexGrow: 1, justifyContent: "center", alignItems: "center", paddingVertical: 8 },
  stretch: { alignSelf: "stretch" },
  square: {
    width: 56,
    height: 58,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: CREAM,
    borderBottomWidth: 6,
    borderColor: "#CFBB8C",
  },
  pressed: { transform: [{ scale: 0.95 }] },
  layer: { position: "absolute", textAlign: "center" },
  stars: { flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 20, marginBottom: 8 },
  ribbon: { marginHorizontal: 14, marginBottom: -6, zIndex: 1 },
  ribbonBack: { position: "absolute", left: -8, right: -8, top: 22, bottom: -8, borderRadius: 10, backgroundColor: GREEN_DARK, transform: [{ rotate: "3deg" }] },
  ribbonFront: {
    marginHorizontal: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 18,
    borderWidth: 3,
    borderColor: "#FFFFFF",
    backgroundColor: GREEN,
    transform: [{ rotate: "3deg" }],
  },
  title: {
    fontFamily: "Fredoka_700Bold",
    fontSize: 32,
    color: "#FFFFFF",
    textAlign: "center",
    textShadowColor: GREEN_DARK,
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 0,
  },
  card: {
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingTop: 34,
    paddingBottom: 20,
    marginHorizontal: 20,
    borderRadius: 28,
    backgroundColor: CREAM,
    borderWidth: 3,
    borderBottomWidth: 9,
    borderColor: "#EAD6A4",
  },
  scoreLabel: { fontFamily: "Fredoka_600SemiBold", fontSize: 22, color: INK },
  scoreRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  score: { fontFamily: "Fredoka_700Bold", fontSize: 46, color: INK, fontVariant: ["tabular-nums"] },
  rows: { gap: 10, maxWidth: "100%" },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  check: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: GREEN },
  open: { backgroundColor: "transparent", borderWidth: 3, borderColor: "#C9CDDA" },
  rowText: { flexShrink: 1, fontFamily: "Fredoka_600SemiBold", fontSize: 18, color: INK },
  rowTextOpen: { color: "#6F6B7D" },
  pill: { marginTop: 4, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: GREEN },
  pillText: { fontFamily: "Fredoka_700Bold", fontSize: 14, color: "#FFFFFF", textAlign: "center" },
  footer: { flexDirection: "row", gap: 12, paddingTop: 10 },
  action: {
    flex: 1,
    height: 58,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 8,
    borderRadius: 20,
    borderWidth: 2,
    borderBottomWidth: 7,
  },
  share: { backgroundColor: "#9A6BE3", borderColor: "#6A45AE" },
  next: { backgroundColor: GREEN, borderColor: GREEN_DARK },
  actionText: { flexShrink: 1, fontFamily: "Fredoka_700Bold", fontSize: 19, color: "#FFFFFF" },
});
