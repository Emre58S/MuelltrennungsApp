// Datei: components/areas/today-panel.tsx
//
// Tagesmissionen mit Stempeln und Truhe – Reiter „Heute“ im Regal (früher als
// große Karte im Pfad; dort bleibt nur noch eine schmale Stempelleiste).

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { useShell } from "@/components/nav/shell-context";
import { Chest3D } from "@/components/ui/chest-3d";
import { ChestOpening } from "@/components/ui/chest-opening";
import { Outlined } from "@/components/ui/outlined-text";
import { press, tapHaptic } from "@/components/ui/press";
import { type Mission, type MissionDay, MISSION_XP, missionProgress } from "@/game/missions";
import { nextChestTrail, type TrailReward } from "@/game/rewards";
import { useAppSettings, useI18n } from "@/providers/app-settings";
import { sfx } from "@/utils/sfx";
import { getChests, getMissionDay, getTodayDaily, openChest } from "@/utils/storage";

/** Bühne der Truhe und Farben der drei Missionen. */
/** Pergament-Ton (Mitte von assets/regal/pergament.png) – Hintergrund der 3D-Truhe. */
const STAGE = "#FCE9C8";
const WOOD_INK = "#5A3517";
const BADGE = ["#FF7A59", "#2FBFC4", "#9B6BE8"] as const;


type IconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];
const MISSION_ICON = { streak: "fire", correct: "check-decagram", online: "earth", station: "star" } as const;
/** Symbol je Tonne (statt Emoji). */
const BIN_ICON: Record<string, IconName> = { bio: "leaf", papier: "newspaper-variant", gelb: "recycle", glas: "bottle-wine", rest: "trash-can", sondermuell: "battery-alert" };

/** Die 3 Tagesmissionen mit Fortschritt (game/missions.ts). */
export type ChestResult = { reward: TrailReward | null; xp: number; opened: number; levelUp: number | null };

export function MissionCard({
  framed = true,
  day,
  dailyDone,
  chestsWaiting,
  chest,
  onOpenChest,
  onClearChest,
}: {
  /** false = auf der eigenen Seite (die hat Hintergrund und Überschrift selbst). */
  framed?: boolean;
  day: MissionDay;
  dailyDone: boolean;
  /** Verdiente, noch nicht geöffnete Truhen. */
  chestsWaiting: number;
  chest: ChestResult | null;
  onOpenChest: () => Promise<boolean>;
  /** Altes Ergebnis vergessen, bevor eine neue Truhe aufgeht. */
  onClearChest: () => void;
}) {
  const { t } = useI18n();
  const shell = useShell();
  const { reduceMotion } = useAppSettings();
  const next = chest ? nextChestTrail(chest.opened) : null;
  // Öffnen: großes Truhen-Fenster (components/ui/chest-opening.tsx)
  const [opening, setOpening] = useState(false);
  const [pop] = useState(() => new Animated.Value(1));
  /** Gesperrt, bis das Ergebnis kurz zu sehen war – sonst überdeckt ein Doppeltipp die neue Spur. */
  const busy = useRef(false);
  /** Online-Mission: Doppeltipp öffnet den Online-Bereich nur einmal. */
  const goneAt = useRef(0);
  const goOnline = () => {
    const now = Date.now();
    if (now - goneAt.current < 1000) return;
    goneAt.current = now;
    // In der Bereichs-Hülle den Reiter wechseln, sonst die Seite öffnen
    if (shell.inShell) shell.goArea("online");
    else router.push("/online");
  };
  const openWithWobble = () => {
    if (busy.current) return;
    busy.current = true;
    tapHaptic();
    onClearChest();
    setOpening(true);
  };
  const closeChest = () => {
    setOpening(false);
    // Kurz sperren, damit ein Doppeltipp nicht gleich die nächste Truhe aufmacht
    setTimeout(() => {
      busy.current = false;
    }, 600);
  };
  const opened = chest?.opened;
  // Vor dem Zeichnen klein setzen – sonst blitzt die Karte einen Frame groß auf
  useLayoutEffect(() => {
    if (opened === undefined || reduceMotion) return;
    pop.setValue(0.6);
    Animated.spring(pop, { toValue: 1, friction: 4, useNativeDriver: true }).start();
  }, [opened, reduceMotion, pop]);
  const allDone = day.done.length >= day.missions.length;
  const text = (m: Mission) => {
    if (m.kind === "bin" && m.bin) return t("mission.bin", { bin: t(`bin.${m.bin}`), n: m.goal });
    if (m.kind === "streak") return t("mission.streak", { n: m.goal });
    if (m.kind === "correct") return t("mission.correct", { n: m.goal });
    if (m.kind === "online") return t("mission.online");
    return t("mission.station");
  };
  const doneN = day.done.length;
  const total = day.missions.length;
  const waiting = chestsWaiting > 0;
  const { width } = useWindowDimensions();
  const stageW = Math.min(width - 110, 340);
  const pulse = usePulse(waiting && !reduceMotion);
  return (
    <View style={framed ? styles.scene : styles.plain}>
      {framed && <Image source={require("@/assets/book/hintergrund.png")} contentFit="cover" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />}

      {/* Truhen-Bühne: echte 3D-Truhe, drei Edelsteine = die drei Missionen */}
      <Enter index={0}>
        <Pressable
          disabled={!waiting}
          onPress={openWithWobble}
          accessible
          accessibilityRole={waiting ? "button" : "header"}
          accessibilityLabel={waiting ? t("chest.open") : `${t("mission.title")} ${doneN}/${total}. ${allDone ? t("mission.allDone") : t("chest.goal")}`}
          style={styles.stage}
        >
          <Image source={require("@/assets/regal/pergament.png")} contentFit="fill" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
          {framed && <Outlined text={t("mission.title")} style={styles.stageTitle} width={2} />}
          <View style={{ width: stageW, height: 170 }}>
            {!opening && <Chest3D mood={waiting ? "ready" : allDone ? "open" : "idle"} calm={reduceMotion} width={stageW} height={170} background={STAGE} />}
          </View>
          <View style={styles.gems}>
            {day.missions.map((m, i) => (
              <View key={m.id} style={[styles.gem, i < doneN && styles.gemOn]}>
                {i < doneN && <MaterialCommunityIcons name="star" size={18} color="#FFFFFF" style={styles.gemText} />}
              </View>
            ))}
          </View>
          <Text maxFontSizeMultiplier={1.2} style={styles.stageText}>
            {allDone ? t("mission.allDone") : t("chest.goal")}
          </Text>
          {waiting && (
            <Animated.View style={[styles.openBtn, { transform: [{ scale: pulse }] }]}>
              <MaterialCommunityIcons name="gift-open" size={22} color="#3A2A00" />
              <Text maxFontSizeMultiplier={1.2} style={styles.openText}>
                {t("chest.open")}
                {chestsWaiting > 1 ? ` (${chestsWaiting})` : ""}
              </Text>
            </Animated.View>
          )}
        </Pressable>
      </Enter>

      {day.missions.map((m, i) => {
        const n = missionProgress(m, day.counts);
        const done = day.done.includes(m.id);
        const icon: IconName = m.kind === "bin" ? (BIN_ICON[m.bin ?? ""] ?? "trash-can") : MISSION_ICON[m.kind];
        // Online-Runde: direkt in den Online-Bereich springen
        const go = m.kind === "online" && !done;
        return (
          <Enter key={m.id} index={i + 1}>
            <Pressable
              style={({ pressed }) => [styles.card, done && styles.cardDone, pressed && press.pressed]}
              disabled={!go}
              onPress={goOnline}
              accessible
              accessibilityRole={go ? "button" : undefined}
              accessibilityLabel={`${text(m)}: ${done ? t("mission.doneA11y") : `${n}/${m.goal}`}`}
            >
              {/* helles Holzbrett aus dem Online-Entwurf */}
              <Image source={require("@/assets/online/entwurf/brett-breit.png")} contentFit="fill" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
              <View style={[styles.badge, { backgroundColor: BADGE[i % BADGE.length] }]}>
                <MaterialCommunityIcons name={icon} size={28} color="#FFFFFF" />
              </View>
              <View style={styles.flex}>
                <Text maxFontSizeMultiplier={1.2} numberOfLines={2} style={styles.cardTitle}>
                  {text(m)}
                  {go ? " ›" : ""}
                </Text>
                <Bar value={done ? 1 : Math.min(1, n / m.goal)} color={done ? "#3FB45A" : BADGE[i % BADGE.length]} label={done ? "✓" : `${n}/${m.goal}`} />
              </View>
              {done ? (
                <Stamp />
              ) : (
                <View style={styles.coin}>
                  <Text maxFontSizeMultiplier={1.2} style={styles.coinText}>
                    {t("mission.xp", { xp: MISSION_XP })}
                  </Text>
                </View>
              )}
            </Pressable>
          </Enter>
        );
      })}

      {/* Flamme heute noch nicht sicher → erklären, was sie hält */}
      {day.done.length === 0 && !dailyDone && (
        <View style={styles.note}>
          <MaterialCommunityIcons name="fire" size={20} color="#FF7A2E" />
          <Text maxFontSizeMultiplier={1.2} style={styles.noteText}>
            {t("mission.flame")}
          </Text>
        </View>
      )}
      <ChestOpening
        visible={opening}
        result={chest}
        onOpen={onOpenChest}
        onClose={closeChest}
        onChoose={() => {
          closeChest();
          router.push("/belohnungen");
        }}
      />
      {chest && (
        <Animated.View style={[styles.result, { transform: [{ scale: pop }] }]} accessibilityLiveRegion="polite">
          <Text maxFontSizeMultiplier={1.2} style={styles.cardTitle}>
            {chest.reward ? t("reward.new", { name: t(chest.reward.name) }) : t("chest.xp", { xp: chest.xp })}
          </Text>
          {chest.levelUp !== null && (
            <Text maxFontSizeMultiplier={1.2} style={styles.cardTitle}>
              {t("game.levelUp", { level: chest.levelUp })}
            </Text>
          )}
          {chest.reward && (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                sfx("tap");
                tapHaptic();
                router.push("/belohnungen");
              }}
              style={({ pressed }) => [styles.choose, pressed && press.pressed]}
            >
              <Text maxFontSizeMultiplier={1.2} style={styles.openText}>
                {t("chest.choose")} ›
              </Text>
            </Pressable>
          )}
          {next && (
            <Text maxFontSizeMultiplier={1.2} style={styles.resultSub}>
              {next.left === 1 ? t("chest.nextOne") : t("chest.next", { n: next.left })}
            </Text>
          )}
        </Animated.View>
      )}
    </View>
  );
}

/** Karte fliegt beim Öffnen der Seite von unten herein. */
function Enter({ index, children }: { index: number; children: React.ReactNode }) {
  const { reduceMotion } = useAppSettings();
  const [t] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  useEffect(() => {
    if (reduceMotion) return;
    Animated.spring(t, { toValue: 1, delay: index * 90, speed: 12, bounciness: 9, useNativeDriver: true }).start();
  }, [t, index, reduceMotion]);
  return (
    <Animated.View style={{ opacity: t.interpolate({ inputRange: [0, 0.4], outputRange: [0, 1], extrapolate: "clamp" }), transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [46, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}

/** Fortschrittsbalken, der sich sichtbar füllt. */
function Bar({ value, color, label }: { value: number; color: string; label: string }) {
  const { reduceMotion } = useAppSettings();
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(t, { toValue: value, duration: reduceMotion ? 1 : 800, delay: reduceMotion ? 0 : 350, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [t, value, reduceMotion]);
  return (
    <View style={styles.barRow}>
      <View style={styles.track}>
        <Animated.View style={[styles.fill, { backgroundColor: color, width: t.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }]} />
      </View>
      <Text maxFontSizeMultiplier={1.2} style={styles.count}>
        {label}
      </Text>
    </View>
  );
}

/** Grüner Stempel, der auf die fertige Mission knallt. */
function Stamp() {
  const { reduceMotion } = useAppSettings();
  const [t] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  useEffect(() => {
    if (reduceMotion) return;
    Animated.spring(t, { toValue: 1, delay: 700, speed: 18, bounciness: 14, useNativeDriver: true }).start();
  }, [t, reduceMotion]);
  return (
    <Animated.View style={[styles.stamp, { opacity: t.interpolate({ inputRange: [0, 0.2], outputRange: [0, 1], extrapolate: "clamp" }), transform: [{ rotate: "-12deg" }, { scale: t.interpolate({ inputRange: [0, 1], outputRange: [2.4, 1] }) }] }]}>
      <MaterialCommunityIcons name="check-bold" size={26} color="#FFFFFF" />
    </Animated.View>
  );
}

/** Sanftes Pulsieren für den Öffnen-Knopf. */
function usePulse(on: boolean) {
  const [t] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!on) {
      t.setValue(1);
      return;
    }
    const step = (to: number) => Animated.timing(t, { toValue: to, duration: 520, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([step(1.09), step(1)]));
    loop.start();
    return () => loop.stop();
  }, [on, t]);
  return t;
}

export function TodayPanel({ framed = true }: { framed?: boolean }) {
  const shell = useShell();
  const [missions, setMissions] = useState<MissionDay | null>(null);
  const [chests, setChests] = useState({ earned: 0, opened: 0 });
  /** Gerade geöffnete Truhe (nur diese Sitzung). */
  const [chest, setChest] = useState<ChestResult | null>(null);
  /** Tagesaufgabe heute schon gespielt? (erklärt, was die Flamme hält) */
  const [dailyDone, setDailyDone] = useState(true);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getMissionDay()
        .then((m) => active && setMissions(m))
        .catch(() => undefined);
      getChests()
        .then((c) => active && setChests(c))
        .catch(() => undefined);
      getTodayDaily()
        .then((d) => active && setDailyDone(d !== null))
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  if (!missions) return null;
  return (
    <MissionCard
      framed={framed}
      day={missions}
      dailyDone={dailyDone}
      chestsWaiting={chests.earned - chests.opened}
      chest={chest}
      onClearChest={() => setChest(null)}
      onOpenChest={() =>
        openChest()
          .then((res) => {
            if (!res) return false;
            sfx(res.levelUp !== null ? "levelup" : "unlock");
            setChest(res);
            setChests((c) => ({ ...c, opened: res.opened }));
            // Leiste und Reiter im Regal sollen den Punkt gleich zurücknehmen
            shell.setChestWaiting(chests.earned - res.opened > 0);
            return true;
          })
          .catch(() => false)
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scene: { borderRadius: 26, overflow: "hidden", backgroundColor: "#8CCBEF", padding: 10, gap: 10 },
  plain: { gap: 10 },
  stage: { alignItems: "center", paddingTop: 34, paddingBottom: 40, paddingHorizontal: 34, gap: 10 },
  stageTitle: { color: "#FFF3D6", fontSize: 22, lineHeight: 28, fontFamily: "Fredoka_700Bold", textAlign: "center" },
  gems: { flexDirection: "row", gap: 14 },
  gem: { width: 30, height: 30, borderRadius: 9, backgroundColor: "#EBD2A6", borderWidth: 2, borderColor: "#C99A62", alignItems: "center", justifyContent: "center", transform: [{ rotate: "45deg" }] },
  gemOn: { backgroundColor: "#FFC83A", borderColor: "#D99A10" },
  gemText: { transform: [{ rotate: "-45deg" }] },
  stageText: { fontFamily: "Fredoka_600SemiBold", fontSize: 15, color: WOOD_INK, textAlign: "center", paddingHorizontal: 16 },
  openBtn: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 50, justifyContent: "center", paddingHorizontal: 26, borderRadius: 25, backgroundColor: "#FFC83A", borderBottomWidth: 4, borderColor: "#D99A10" },
  openText: { fontFamily: "Fredoka_700Bold", fontSize: 18, color: "#3A2A00" },
  card: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 18, paddingHorizontal: 20 },
  cardDone: { opacity: 0.9 },
  badge: { width: 50, height: 50, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  cardTitle: { fontFamily: "Fredoka_700Bold", fontSize: 16, lineHeight: 20, color: WOOD_INK },
  barRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 },
  track: { flex: 1, height: 10, borderRadius: 5, backgroundColor: "rgba(90,53,23,0.16)", overflow: "hidden" },
  fill: { height: 10, borderRadius: 5 },
  count: { fontFamily: "Fredoka_700Bold", fontSize: 14, color: "#7A5434", minWidth: 32, textAlign: "right" },
  coin: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, backgroundColor: "#F8B54A", borderWidth: 1.5, borderColor: "#C98A2E" },
  coinText: { fontFamily: "Fredoka_700Bold", fontSize: 12, color: WOOD_INK },
  stamp: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#3FB45A" },
  note: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 12, backgroundColor: "#FBE7C6", borderWidth: 3, borderColor: "#A0683A", paddingHorizontal: 14, paddingVertical: 10 },
  noteText: { flex: 1, fontFamily: "Fredoka_600SemiBold", fontSize: 13, color: WOOD_INK },
  result: { borderRadius: 20, backgroundColor: "#FFF4D1", padding: 16, gap: 8, alignItems: "center" },
  resultSub: { fontFamily: "Fredoka_600SemiBold", fontSize: 13, color: "#6B6477", textAlign: "center" },
  choose: { minHeight: 44, justifyContent: "center", paddingHorizontal: 20, borderRadius: 22, backgroundColor: "#FFC83A", borderBottomWidth: 5, borderColor: "#C98A00" },
});
