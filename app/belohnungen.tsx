// Datei: app/belohnungen.tsx — Belohnungen (neuer Look)
//
// Wurfspuren und Tonnen-Sticker (game/rewards.ts) als schwebende Kugeln auf der Wiese. Oben eine
// Vorschau der gewählten Spur. Antippen wählt aus;
// bei gesperrten steht in der Vorschau, was noch fehlt.
// `RewardsPanel` steht auch als Reiter im Regal (app/sammlung.tsx).

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";

import { Outlined } from "@/components/ui/outlined-text";
import { PlaquePage } from "@/components/ui/plaque-page";
import { tapHaptic } from "@/components/ui/press";
import {
  BIN_SKINS,
  type BinSkinId,
  isUnlocked,
  type Progress,
  type TrailId,
  TRAILS,
  usableSkin,
  usableTrail,
} from "@/game/rewards";
import { useAppSettings, useI18n } from "@/providers/app-settings";
import { sfx } from "@/utils/sfx";
import { getBinSkin, getRewardProgress, getTrail, saveBinSkin, saveTrail } from "@/utils/storage";

const INK = "#33303F";
const GOLD = "#FFC83A";
const NIGHT = "#2E4272";

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

/** Sticker: Symbol + Farbe. */
const SKIN_PREVIEW: Record<BinSkinId, { icon: IconName; color: string }> = {
  keiner: { icon: "cancel", color: "#C9D2E6" },
  stern: { icon: "star", color: "#FFC93C" },
  herz: { icon: "heart", color: "#FF5C8A" },
  punkte: { icon: "dots-horizontal", color: "#FFFFFF" },
};

/** Vorschau-Farben je Spur (wie sie im Spiel ungefähr aussehen). */
const SWATCH: Record<TrailId, string[]> = {
  standard: ["#FFFFFF"],
  gold: ["#FFB300", "#FFD54A", "#FFE89A"],
  komet: ["#5AA9FF", "#9CCBFF", "#FFFFFF"],
  regenbogen: ["#FF5A5F", "#FFB347", "#FFD54A", "#3DDC97", "#4D9DE0", "#B57EDC"],
  konfetti: ["#FF5A5F", "#FFD54A", "#3DDC97", "#4D9DE0", "#B57EDC"],
  polarlicht: ["#3DDC97", "#38BDF8", "#8B5CF6"],
  herbstlaub: ["#9C5B2E", "#C94A2A", "#E8772E", "#F2B134"],
  seifenblasen: ["#B9F3F0", "#D9CCFF", "#FFD1EC"],
  funken: ["#FF9F1C", "#FFD54A", "#FFFFFF"],
  sternenstaub: ["#8E80E0", "#FFFFFF", "#B3A8F0", "#FFFFFF"],
  smaragd: ["#0E9A55", "#2BBF73", "#8FF0B8"],
  lava: ["#C22A12", "#E2481B", "#FFB000"],
  diamant: ["#FFFFFF", "#9FE3FF", "#FFFFFF", "#C8F0FF"],
  ozean: ["#1F8FD6", "#2EC4D6", "#8FE6F2"],
  kirschbluete: ["#FFD6E4", "#F27AA6", "#FFD6E4", "#F27AA6"],
  neon: ["#FF2BD6", "#1FF2F2", "#FF2BD6", "#1FF2F2"],
};

type Need = { stars?: number; level?: number; gold?: number; chests?: number };

/** Kurz für das Schildchen: Symbol + Zahl, auch ohne Deutsch verständlich. */
function shortNeed(r: Need): { icon: IconName; color: string; n: number } {
  if (r.chests !== undefined) return { icon: "gift", color: "#E0605A", n: r.chests };
  if (r.gold !== undefined) return { icon: "medal", color: "#D99A10", n: r.gold };
  if (r.stars !== undefined) return { icon: "star", color: "#F0A91E", n: r.stars };
  return { icon: "arrow-up-bold-circle", color: "#3F7FD6", n: r.level ?? 0 };
}

/** Endlos-Schleife 0 → 1 (steht still bei „Weniger Bewegung“). */
function useLoop(duration: number, delay = 0, running = true) {
  const { reduceMotion } = useAppSettings();
  const [t] = useState(() => new Animated.Value(0));
  const on = running && !reduceMotion;
  useEffect(() => {
    if (!on) {
      t.setValue(0);
      return;
    }
    const loop = Animated.sequence([
      Animated.delay(delay),
      Animated.loop(Animated.timing(t, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true })),
    ]);
    loop.start();
    return () => loop.stop();
  }, [on, duration, delay, t]);
  return { t, on };
}

/** Sanftes Auf und Ab, jedes Element etwas versetzt. */
function Float({ index, children }: { index: number; children: React.ReactNode }) {
  const { t } = useLoop(2600 + (index % 4) * 350, (index % 5) * 220);
  const y = t.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, -5, 0, 5, 0] });
  return <Animated.View style={{ transform: [{ translateY: y }] }}>{children}</Animated.View>;
}

/** Spur als Bogen aus Punkten, zum Kopf hin größer; mit `running` läuft ein Leuchten nach vorn. */
function Arc({ colors, width, height, count, dot, running }: { colors: string[]; width: number; height: number; count: number; dot: number; running?: boolean }) {
  const { t, on } = useLoop(1100, 0, !!running);
  return (
    <View style={{ width, height }}>
      {Array.from({ length: count }, (_, i) => {
        const k = i / (count - 1);
        const size = dot * (0.45 + 0.55 * k);
        const a = 0.12 + k * 0.7;
        const wave = (low: number, high: number) =>
          t.interpolate({ inputRange: [0, a - 0.12, a, a + 0.12, 1], outputRange: [low, low, high, low, low] });
        return (
          <Animated.View
            key={i}
            style={{
              position: "absolute",
              left: k * (width - dot) + (dot - size) / 2,
              top: (1 - 4 * k * (1 - k) * 0.9 - k * 0.1) * (height - dot) + (dot - size) / 2,
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: colors[i % colors.length],
              opacity: on ? wave(0.65, 1) : 1,
              transform: [{ scale: on ? wave(1, 1.55) : 1 }],
            }}
          />
        );
      })}
    </View>
  );
}

/** Schwebende Kugel mit Schildchen darunter. */
function Orb({ index, name, need, label, open, active, onPress, children }: { index: number; need: ReturnType<typeof shortNeed>; name: string; label: string; open: boolean; active: boolean; onPress: () => void; children: React.ReactNode }) {
  const [pop] = useState(() => new Animated.Value(1));
  return (
    <View style={[styles.cell, index % 3 === 1 && styles.cellLow]}>
      <Float index={index}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: active }}
          accessibilityLabel={label}
          onPress={() => {
            sfx("tap");
            tapHaptic();
            pop.setValue(0.82);
            Animated.spring(pop, { toValue: 1, speed: 20, bounciness: 18, useNativeDriver: true }).start();
            onPress();
          }}
          style={styles.orbPress}
        >
          <Animated.View style={[styles.orb, !open && styles.orbLocked, active && styles.orbActive, { transform: [{ scale: pop }] }]}>
            <View style={{ opacity: open ? 1 : 0.7 }}>{children}</View>
          </Animated.View>
          {(active || !open) && (
            <View style={[styles.mark, active && styles.markActive]}>
              <MaterialCommunityIcons name={active ? "check-bold" : "lock"} size={15} color={active ? "#FFFFFF" : "#6B6477"} />
            </View>
          )}
          <View style={[styles.tag, active && styles.tagActive]}>
            {!open && <MaterialCommunityIcons name={need.icon} size={14} color={need.color} />}
            <Text maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit style={styles.tagText}>
              {open ? name : need.n}
            </Text>
          </View>
        </Pressable>
      </Float>
    </View>
  );
}

export function RewardsPanel({ framed = true }: { framed?: boolean }) {
  const { t } = useI18n();
  const [progress, setProgress] = useState<Progress>({ stars: 0, level: 0 });
  const [selected, setSelected] = useState<TrailId>("standard");
  const [skin, setSkin] = useState<BinSkinId>("keiner");
  const [hint, setHint] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([getRewardProgress(), getTrail(), getBinSkin()])
        .then(([p, id, savedSkin]) => {
          if (!active) return;
          setProgress(p);
          setSelected(usableTrail(id, p));
          setSkin(usableSkin(savedSkin, p));
          setHint(null);
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  const needText = (r: Need) =>
    r.chests !== undefined
      ? t("reward.needChests", { n: r.chests })
      : r.gold !== undefined
        ? t("reward.needGold", { n: r.gold })
        : r.stars !== undefined
          ? t("reward.needStars", { n: r.stars })
          : t("reward.needLevel", { n: r.level ?? 0 });

  const trailName = t(TRAILS.find((r) => r.id === selected)!.name);

  const body = (
    <View style={styles.body}>
      <View style={styles.chips}>
        {[{ stars: progress.stars }, { level: progress.level }, { gold: progress.gold ?? 0 }, { chests: progress.chests ?? 0 }].map((c: Need) => {
          const v = shortNeed(c);
          return (
            <View key={v.icon} style={styles.chip}>
              <MaterialCommunityIcons name={v.icon} size={17} color={v.color} />
              <Text maxFontSizeMultiplier={1.2} style={styles.chipText}>
                {v.n}
              </Text>
            </View>
          );
        })}
      </View>

      {/* Vorschau: so sieht die gewählte Spur aus */}
      <View style={styles.stage}>
        <Arc colors={SWATCH[selected]} width={250} height={74} count={13} dot={18} running />
        <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.2} numberOfLines={2} style={styles.stageText}>
          {hint ?? `${trailName} · ${t("reward.selected")}`}
        </Text>
      </View>

      <Outlined text={t("reward.trailsTitle")} style={styles.section} width={2} />
      <View style={styles.grid}>
        {TRAILS.map((reward, i) => {
          const open = isUnlocked(reward, progress);
          const active = open && selected === reward.id;
          return (
            <Orb
              key={reward.id}
              index={i}
              name={t(reward.name)}
              need={shortNeed(reward)}
              label={`${t(reward.name)}${open ? "" : `, ${needText(reward)}`}`}
              open={open}
              active={active}
              onPress={() => {
                if (!open) {
                  setHint(`${t(reward.name)}: ${needText(reward)}`);
                  return;
                }
                setHint(null);
                setSelected(reward.id);
                saveTrail(reward.id).catch(() => undefined);
              }}
            >
              <Arc colors={SWATCH[reward.id]} width={58} height={34} count={6} dot={13} running={active} />
            </Orb>
          );
        })}
      </View>

      <Outlined text={t("reward.skinsTitle")} style={styles.section} width={2} />
      <View style={styles.grid}>
        {BIN_SKINS.map((reward, i) => {
          const open = isUnlocked(reward, progress);
          const active = open && skin === reward.id;
          const p = SKIN_PREVIEW[reward.id];
          return (
            <Orb
              key={reward.id}
              index={TRAILS.length + i}
              name={t(reward.name)}
              need={shortNeed(reward)}
              label={`${t("reward.skinsTitle")}: ${t(reward.name)}${open ? "" : `, ${needText(reward)}`}`}
              open={open}
              active={active}
              onPress={() => {
                if (!open) {
                  setHint(`${t(reward.name)}: ${needText(reward)}`);
                  return;
                }
                setHint(null);
                setSkin(reward.id);
                saveBinSkin(reward.id).catch(() => undefined);
              }}
            >
              {/* Nur der Sticker selbst, ohne Tonne */}
              <MaterialCommunityIcons name={p.icon} size={46} color={p.color} />
            </Orb>
          );
        })}
      </View>
    </View>
  );

  if (!framed) return body;
  return (
    <View style={styles.framed}>
      <Image source={require("@/assets/book/hintergrund.png")} contentFit="cover" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
      {body}
    </View>
  );
}

export default function RewardsScreen() {
  const { t } = useI18n();
  return (
    <PlaquePage title={t("reward.title")}>
      <RewardsPanel framed={false} />
    </PlaquePage>
  );
}

const styles = StyleSheet.create({
  framed: { borderRadius: 26, overflow: "hidden", backgroundColor: "#8CCBEF", padding: 10 },
  body: { gap: 14 },
  chips: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, backgroundColor: "#FFFFFF", boxShadow: "0px 3px 8px rgba(20,40,80,0.14)" },
  chipText: { fontFamily: "Fredoka_700Bold", fontSize: 15, color: INK },
  stage: { borderRadius: 26, backgroundColor: NIGHT, paddingVertical: 18, paddingHorizontal: 12, alignItems: "center", gap: 10, boxShadow: "0px 6px 16px rgba(20,30,70,0.28)" },
  stageText: { fontFamily: "Fredoka_700Bold", fontSize: 16, color: "#FFFFFF", textAlign: "center" },
  section: { color: "#FFF3D6", fontSize: 22, lineHeight: 28, fontFamily: "Fredoka_700Bold", textAlign: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 6, paddingBottom: 18 },
  cell: { width: "33.333%", alignItems: "center", paddingVertical: 4 },
  cellLow: { transform: [{ translateY: 16 }] },
  orbPress: { alignItems: "center", width: 104 },
  orb: { width: 84, height: 84, borderRadius: 42, backgroundColor: NIGHT, borderWidth: 2, borderColor: "rgba(255,255,255,0.85)", alignItems: "center", justifyContent: "center", boxShadow: "0px 7px 12px rgba(20,40,80,0.28)" },
  orbLocked: { backgroundColor: "#4E5C7E", borderColor: "rgba(255,255,255,0.45)" },
  orbActive: { borderColor: GOLD, borderWidth: 4 },
  mark: { position: "absolute", right: 8, top: 0, width: 25, height: 25, borderRadius: 13, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", boxShadow: "0px 2px 5px rgba(20,40,80,0.25)" },
  markActive: { backgroundColor: "#3FB45A" },
  tag: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: -9, maxWidth: 104, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: "#FFFFFF", boxShadow: "0px 2px 5px rgba(20,40,80,0.2)" },
  tagActive: { backgroundColor: GOLD },
  tagText: { fontFamily: "Fredoka_700Bold", fontSize: 13, color: INK },
});
