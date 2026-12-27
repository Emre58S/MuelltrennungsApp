// Datei: components/nav/wood-top-bar.tsx — Holz-Kopfleiste der vier Hauptseiten (Pfad, Trickwurf, Online, Regal)
//
// Auf allen vier Seiten gleich (Nutzer, 13.12.): links Level mit XP-Balken, rechts Sterne, Flamme und Zahnrad –
// jeweils auf einem Holzbrett wie früher im Startschirm. Kein Zurück-Pfeil: gewechselt wird über die untere Leiste.
// Die Werte lädt die Leiste selbst, jedes Mal wenn die Hülle wieder sichtbar wird (z. B. nach einer Runde).

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { type ImageStyle, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { tapHaptic } from "@/components/ui/press";
import { useI18n } from "@/providers/app-settings";
import { sfx } from "@/utils/sfx";
import { getCampaignStars, getFlame, getLevelProgress, getMissionDay, getNumber, StorageKeys } from "@/utils/storage";
import { type FlameStatus } from "@/utils/streak";

const WOOD_BUTTON = require("@/assets/online/entwurf/knopf-holz.png");
const INK = "#4A2B14";

/** XP, die gerade auf der Seite verdient wurden (Trickwurf-Arena) – die Leiste zählt sofort mit; gespeichert wird
 *  gebündelt (queueThrowRecord), beim nächsten Laden steht derselbe Wert im Speicher. */
const xpListeners = new Set<(n: number) => void>();
export function addLiveXp(n: number) {
  xpListeners.forEach((l) => l(n));
}

/** Höhe der Leiste unter dem oberen Sicherheitsabstand. */
export const WOOD_TOP_BAR = 60;

function Plank({ label, onPress, style, children }: { label: string; onPress: () => void; style: object; children: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      onPress={() => {
        sfx("tap");
        tapHaptic();
        onPress();
      }}
      style={({ pressed }) => [style, pressed && styles.down]}
    >
      <Image source={WOOD_BUTTON} contentFit="fill" style={StyleSheet.absoluteFill as ImageStyle} accessibilityIgnoresInvertColors />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.inside]}>
        {children}
      </View>
    </Pressable>
  );
}

export function WoodTopBar() {
  const insets = useSafeAreaInsets();
  const { t, lang } = useI18n();
  const [xp, setXp] = useState(0);
  const [stars, setStars] = useState(0);
  const [flame, setFlame] = useState<{ count: number; status: FlameStatus }>({ count: 0, status: "none" });
  /** Tagesmissionen: geschafft / alle (Nutzer, 16.12.: klein sichtbar in der Kopfleiste). */
  const [missions, setMissions] = useState<{ done: number; total: number } | null>(null);
  const { width } = useWindowDimensions();
  useFocusEffect(
    useCallback(() => {
      let active = true;
      getNumber(StorageKeys.TOTAL_XP)
        .then((v) => active && setXp(v))
        .catch(() => undefined);
      getCampaignStars()
        .then((all) => active && setStars(Object.values(all).reduce((a, b) => a + b, 0)))
        .catch(() => undefined);
      getFlame()
        .then((f) => active && setFlame(f))
        .catch(() => undefined);
      getMissionDay()
        .then((d) => active && setMissions({ done: d.done.length, total: d.missions.length }))
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  useEffect(() => {
    const listen = (n: number) => setXp((v) => v + n);
    xpListeners.add(listen);
    return () => {
      xpListeners.delete(listen);
    };
  }, []);

  const { level, xpIntoLevel, nextLevelXP, levelStartXP } = getLevelProgress(xp);
  const span = Math.max(1, nextLevelXP - levelStartXP);
  const number = (n: number) => n.toLocaleString(lang === "de" ? "de-DE" : "en-US");
  return (
    <View style={[styles.bar, { paddingTop: insets.top + 4, height: insets.top + WOOD_TOP_BAR }]}>
      <Plank
        label={`${t("header.level.title", { n: level })}, ${number(xpIntoLevel)} / ${number(span)} XP`}
        onPress={() => router.push("/belohnungen")}
        style={[styles.level, { width: Math.max(104, Math.min(142, width - 16 - 64 - 54 - 64 - 46 - 20)) }]}
      >
        <View style={styles.levelInside}>
          <Text allowFontScaling={false} numberOfLines={1} style={styles.levelText}>
            {t("header.level.title", { n: level })}
          </Text>
          <View style={styles.xpTrack}>
            <View style={[styles.xpFill, { width: `${Math.max(4, Math.min(100, (xpIntoLevel / span) * 100))}%` }]} />
            <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={styles.xpText}>
              {number(xpIntoLevel)} / {number(span)} XP
            </Text>
          </View>
        </View>
      </Plank>
      <View style={styles.spacer} />
      <Plank label={`${t("common.stars")}: ${stars}`} onPress={() => router.push("/belohnungen")} style={styles.chip}>
        <MaterialCommunityIcons name="star" size={20} color="#FFC400" style={styles.iconShadow} />
        <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={styles.chipText}>
          {number(stars)}
        </Text>
      </Plank>
      <Plank
        label={`${flame.count} ${t("home.daysInRow")}${flame.status === "atRisk" ? `. ${t("home.flameAtRisk")}` : ""}`}
        onPress={() => router.push("/flamme")}
        style={styles.chipSmall}
      >
        <MaterialCommunityIcons
          name="fire"
          size={21}
          color={flame.count === 0 ? "#9C8A6A" : flame.status === "atRisk" ? "#F2A33A" : "#FF6A1A"}
          style={styles.iconShadow}
        />
        <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={styles.chipText}>
          {flame.count}
        </Text>
      </Plank>
      {missions && missions.total > 0 && (
        <Plank
          label={`${t("mission.title")}: ${missions.done} / ${missions.total}`}
          onPress={() => router.push("/missionen")}
          style={styles.chipMission}
        >
          <MaterialCommunityIcons
            name={missions.done >= missions.total ? "check-circle" : "bullseye-arrow"}
            size={19}
            color={missions.done >= missions.total ? "#56C23F" : "#D9462B"}
            style={styles.iconShadow}
          />
          <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={styles.chipText}>
            {missions.done}/{missions.total}
          </Text>
        </Plank>
      )}
      <Plank label={t("home.settings")} onPress={() => router.push("/einstellung")} style={styles.gear}>
        <MaterialCommunityIcons name="cog" size={24} color={INK} />
      </Plank>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: "absolute", left: 0, right: 0, top: 0, flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 8, zIndex: 5 },
  spacer: { flex: 1 },
  inside: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3, paddingHorizontal: 8, paddingBottom: 3 },
  level: { width: 142, height: 52 },
  levelInside: { flex: 1, gap: 2, paddingHorizontal: 6 },
  levelText: { fontFamily: "Fredoka_700Bold", fontSize: 16, color: INK },
  xpTrack: { height: 13, borderRadius: 7, backgroundColor: "#7A4E2A", borderWidth: 1, borderColor: "#5A3517", overflow: "hidden", justifyContent: "center" },
  xpFill: { position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: "#56C23F" },
  xpText: {
    fontFamily: "Fredoka_700Bold",
    fontSize: 9.5,
    color: "#FFFFFF",
    textAlign: "center",
    textShadowColor: "rgba(0,0,0,0.45)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  chip: { width: 64, height: 48 },
  chipSmall: { width: 54, height: 48 },
  chipMission: { width: 64, height: 48 },
  gear: { width: 46, height: 46 },
  chipText: { flexShrink: 1, fontFamily: "Fredoka_700Bold", fontSize: 16, color: INK },
  iconShadow: { textShadowColor: "rgba(74,43,20,0.55)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1 },
  down: { transform: [{ scale: 0.93 }] },
});
