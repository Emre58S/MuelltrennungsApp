// Datei: app/flamme.tsx — Tage in Folge (Flamme), nach dem Entwurf des Nutzers im Holz-Stil (13.12.)
//
// Große Flamme mit Zahl, darunter „Tage in Folge“ auf dem Holzschild, die Woche (Mo–So: gespielt = Flamme,
// heute = goldener Rand) auf einem Holzbrett und das Level mit XP-Balken. Öffnet sich vom Startschirm
// (Flammen-Brett oben) und kommt von unten; Schließen oben links.

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Outlined } from "@/components/ui/outlined-text";
import { tapHaptic } from "@/components/ui/press";
import { useAppSettings, useI18n } from "@/providers/app-settings";
import { goHome } from "@/utils/nav";
import { sfx } from "@/utils/sfx";
import { getLevelProgress, getNumber, getStreakData, StorageKeys, todayKey } from "@/utils/storage";
import { dayDiff, flameState, type FlameStatus } from "@/utils/streak";

const ART = {
  background: require("../assets/book/hintergrund.png"),
  banner: require("../assets/regal/schild.png"),
  wood: require("../assets/online/entwurf/knopf-holz.png"),
  plank: require("../assets/online/entwurf/brett.png"),
};
const INK = "#4A2B14";

/** Tage der laufenden Woche (Mo–So) als Datums-Schlüssel. */
function weekKeys(today: Date): string[] {
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return todayKey(d);
  });
}

export default function FlameScreen() {
  const { t, lang } = useI18n();
  const { reduceMotion } = useAppSettings();
  const insets = useSafeAreaInsets();
  const [flame, setFlame] = useState<{ count: number; status: FlameStatus; last: string | null }>({ count: 0, status: "none", last: null });
  const [xp, setXp] = useState(0);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      getStreakData()
        .then((data) => {
          if (!active) return;
          const state = flameState(data, todayKey());
          setFlame({ ...state, last: state.count > 0 ? data.lastDate : null });
        })
        .catch(() => undefined);
      getNumber(StorageKeys.TOTAL_XP)
        .then((v) => active && setXp(v))
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  // Flamme lodert sanft (aus bei „Weniger Bewegung“)
  const [flicker] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(flicker, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(flicker, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [flicker, reduceMotion]);

  const today = todayKey();
  const days = weekKeys(new Date());
  const labels = t("flame.days").split(",");
  /** Gespielt: innerhalb der laufenden Flamme (letzter Tag und `count` Tage davor). */
  const played = (key: string) => !!flame.last && flame.count > 0 && dayDiff(key, flame.last) >= 0 && dayDiff(key, flame.last) < flame.count;
  const { level, xpIntoLevel, nextLevelXP, levelStartXP } = getLevelProgress(xp);
  const need = Math.max(1, nextLevelXP - levelStartXP);
  const number = (n: number) => n.toLocaleString(lang === "de" ? "de-DE" : "en-US");
  const lit = flame.count > 0;

  const close = () => {
    sfx("tap");
    tapHaptic();
    if (router.canGoBack()) router.back();
    else goHome();
  };

  return (
    <View style={styles.screen}>
      <Image source={ART.background} contentFit="cover" blurRadius={10} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
      <View style={[StyleSheet.absoluteFill, styles.veil]} />
      <View style={[styles.column, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 20 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t("flame.close")} hitSlop={8} onPress={close} style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
          <Image source={ART.wood} contentFit="fill" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
          <MaterialCommunityIcons name="chevron-down" size={34} color={INK} style={styles.closeIcon} />
        </Pressable>

        {/* Große Flamme mit Zahl */}
        <View style={styles.flameWrap} accessible accessibilityLabel={`${flame.count} ${t("home.daysInRow")}`}>
          <Animated.View
            style={{
              alignItems: "center",
              transform: [{ scaleY: flicker.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) }, { translateY: flicker.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }],
            }}
          >
            <MaterialCommunityIcons name="fire" size={210} color={lit ? "#FF5A1F" : "#A08C74"} />
            <View style={styles.innerFlame}>
              <MaterialCommunityIcons name="fire" size={130} color={lit ? "#FF9A1F" : "#BBA68A"} />
            </View>
            <View style={styles.coreFlame}>
              <MaterialCommunityIcons name="fire" size={70} color={lit ? "#FFD84A" : "#D2C2A6"} />
            </View>
          </Animated.View>
          <View style={styles.count}>
            <Outlined text={String(flame.count)} style={styles.countText} width={4} outline={lit ? "#A8231A" : "#6E5A44"} />
          </View>
        </View>

        <View style={styles.banner}>
          <Image source={ART.banner} contentFit="contain" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
          <View style={styles.bannerText}>
            <Outlined text={t("home.daysInRow")} style={styles.bannerTitle} width={2} outline="#5A3517" />
          </View>
        </View>

        {/* Woche auf dem Holzbrett */}
        <View style={styles.week}>
          <Image source={ART.plank} contentFit="fill" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
          {days.map((key, i) => {
            const on = played(key);
            const isToday = key === today;
            return (
              <View key={key} style={styles.day} accessible accessibilityLabel={`${labels[i] ?? ""}${on ? " 🔥" : ""}`}>
                <View style={[styles.dot, on ? styles.dotOn : styles.dotOff, isToday && styles.dotToday]}>
                  {on && <MaterialCommunityIcons name="fire" size={20} color="#FFF3D6" />}
                </View>
                <Text allowFontScaling={false} style={[styles.dayText, isToday && styles.dayToday]}>
                  {labels[i]}
                </Text>
              </View>
            );
          })}
        </View>
        <Text style={styles.hint}>{t(flame.status === "atRisk" ? "header.flame.risk" : "header.flame.desc")}</Text>

        {/* Level */}
        <View style={styles.level}>
          <Image source={ART.plank} contentFit="fill" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
          <View style={styles.badge}>
            <MaterialCommunityIcons name="decagram" size={86} color="#F5B82E" style={styles.badgeShape} />
            <View style={styles.badgeText}>
              <Outlined text={String(level)} style={styles.badgeNumber} width={2.5} outline="#5A3517" />
            </View>
          </View>
          <View style={styles.levelInfo}>
            <Text allowFontScaling={false} style={styles.levelTitle}>
              {t("header.level.title", { n: level })}
            </Text>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${Math.max(4, Math.min(100, (xpIntoLevel / need) * 100))}%` }]} />
            </View>
            <Text allowFontScaling={false} style={styles.levelXp}>
              {number(xpIntoLevel)} / {number(need)} XP
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#8CCBEF" },
  veil: { backgroundColor: "rgba(236,246,255,0.22)" },
  column: { flex: 1, width: "100%", maxWidth: 430, alignSelf: "center", paddingHorizontal: 18, alignItems: "center", gap: 10 },
  close: { alignSelf: "flex-start", width: 62, height: 50, alignItems: "center", justifyContent: "center", paddingBottom: 3 },
  closeIcon: { marginTop: 1 },
  pressed: { transform: [{ scale: 0.94 }] },
  flameWrap: { alignItems: "center", justifyContent: "center", marginTop: 4 },
  innerFlame: { position: "absolute", top: 70, alignItems: "center" },
  coreFlame: { position: "absolute", top: 128, alignItems: "center" },
  count: { position: "absolute", bottom: 4, alignItems: "center" },
  countText: { fontFamily: "Fredoka_700Bold", fontSize: 84, lineHeight: 96, color: "#FFFFFF", textAlign: "center" },
  banner: { width: 270, height: 92 },
  bannerText: { position: "absolute", left: "16%", right: "17%", top: "14%", height: "52%", alignItems: "center", justifyContent: "center" },
  bannerTitle: { fontFamily: "Fredoka_700Bold", fontSize: 21, lineHeight: 26, color: "#FFF1D6", textAlign: "center" },
  week: { width: "100%", flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 22, paddingVertical: 18 },
  day: { alignItems: "center", gap: 4 },
  dot: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", borderWidth: 3 },
  dotOn: { backgroundColor: "#F27A2A", borderColor: "#FFF3D6" },
  dotOff: { backgroundColor: "rgba(122,84,52,0.18)", borderColor: "rgba(122,84,52,0.45)" },
  dotToday: { borderColor: "#FFC83A", borderWidth: 4 },
  dayText: { fontFamily: "Fredoka_700Bold", fontSize: 14, color: INK },
  dayToday: { color: "#B5651D" },
  hint: {
    fontFamily: "Fredoka_600SemiBold",
    fontSize: 14,
    color: "#FFF8E6",
    textAlign: "center",
    paddingHorizontal: 12,
    textShadowColor: "rgba(58,34,16,0.85)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  level: { width: "100%", flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 22, paddingVertical: 16, marginTop: "auto" },
  badge: { width: 86, height: 86, alignItems: "center", justifyContent: "center" },
  badgeShape: { textShadowColor: "rgba(90,53,23,0.5)", textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 2 },
  badgeText: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  badgeNumber: { fontFamily: "Fredoka_700Bold", fontSize: 30, lineHeight: 36, color: "#FFFFFF", textAlign: "center" },
  levelInfo: { flex: 1, gap: 6 },
  levelTitle: { fontFamily: "Fredoka_700Bold", fontSize: 22, color: INK },
  track: { height: 16, borderRadius: 8, backgroundColor: "#7A4E2A", borderWidth: 1, borderColor: "#5A3517", overflow: "hidden" },
  fill: { height: "100%", backgroundColor: "#56C23F" },
  levelXp: { fontFamily: "Fredoka_600SemiBold", fontSize: 14, color: INK },
});
