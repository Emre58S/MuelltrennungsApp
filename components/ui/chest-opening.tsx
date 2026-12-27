// Datei: components/ui/chest-opening.tsx
//
// Truhen-Öffnen in einfach (nach Clash-Royale-Art): Die Truhe steht groß vor dunklem Grund, wackelt,
// der Deckel klappt auf, Licht und Funken springen heraus, dann zeigt eine Karte den Gewinn.
// „Weniger Bewegung“: keine Schüttel- und Funken-Bewegung, nur Aufklappen und Karte.

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Modal, Pressable, StyleSheet, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { Chest3D } from "@/components/ui/chest-3d";
import { press, tapHaptic } from "@/components/ui/press";
import { Radius, Spacing } from "@/constants/theme";
import { type TrailReward } from "@/game/rewards";
import { useAppSettings, useI18n } from "@/providers/app-settings";
import { sfx } from "@/utils/sfx";

type Result = { reward: TrailReward | null; xp: number; levelUp: number | null };

const STAGE = "#43307A";

export function ChestOpening({
  visible,
  result,
  onOpen,
  onClose,
  onChoose,
}: {
  visible: boolean;
  /** Ergebnis der gerade geöffneten Truhe (null, solange sie noch zu ist). */
  result: Result | null;
  /** Truhe wirklich öffnen (Speicher) – wird nach dem Wackeln einmal aufgerufen. */
  onOpen: () => Promise<boolean>;
  onClose: () => void;
  /** Bei neuer Wurfspur: zur Auswahl springen. */
  onChoose: () => void;
}) {
  const { t } = useI18n();
  const { reduceMotion } = useAppSettings();
  const [shake] = useState(() => new Animated.Value(0));
  const [lid] = useState(() => new Animated.Value(0));
  const [burst] = useState(() => new Animated.Value(0));
  const [card] = useState(() => new Animated.Value(0));
  /** shake → wartet auf das Ergebnis → opening (Deckel, Licht) → done (Karte). */
  const [phase, setPhase] = useState<"shake" | "opening" | "done">("shake");
  const opened = useRef(false);

  // Start: wackeln, dann öffnen (einmal je Einblenden)
  useEffect(() => {
    if (!visible) return;
    opened.current = false;
    shake.setValue(0);
    lid.setValue(0);
    burst.setValue(0);
    card.setValue(0);
    const go = () => {
      opened.current = true;
      setPhase("opening");
      // Ohne Ergebnis (keine Truhe mehr, Speicherfehler) das Fenster wieder zumachen
      onOpen()
        .then((ok) => {
          if (!ok) onClose();
        })
        .catch(() => onClose());
    };
    if (reduceMotion) {
      const id = setTimeout(go, 150);
      return () => clearTimeout(id);
    }
    const step = (to: number) => Animated.timing(shake, { toValue: to, duration: 80, useNativeDriver: true });
    const anim = Animated.sequence([step(1), step(-1), step(1), step(-1), step(1), step(-1), step(0), Animated.delay(120)]);
    anim.start(({ finished }) => {
      if (finished) go();
    });
    return () => anim.stop();
    // onOpen/onClose kommen von außen und ändern sich bei jedem Render – nur das Einblenden zählt
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Ergebnis da → Deckel auf, Licht und Funken, dann die Karte
  useEffect(() => {
    if (!visible || phase !== "opening" || !result) return;
    tapHaptic();
    const open = Animated.timing(lid, {
      toValue: 1,
      duration: reduceMotion ? 1 : 380,
      easing: Easing.out(Easing.back(1.6)),
      useNativeDriver: true,
    });
    const light = Animated.timing(burst, {
      toValue: 1,
      duration: reduceMotion ? 1 : 900,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    const show = Animated.spring(card, { toValue: 1, friction: 5, useNativeDriver: true });
    const anim = Animated.sequence([open, Animated.parallel([light, Animated.sequence([Animated.delay(reduceMotion ? 0 : 250), show])])]);
    anim.start(({ finished }) => {
      if (finished) setPhase("done");
    });
    return () => anim.stop();
  }, [visible, phase, result, lid, burst, card, reduceMotion]);

  // Nächstes Mal wieder von vorn
  useEffect(() => {
    if (!visible) {
      const id = setTimeout(() => setPhase("shake"), 0);
      return () => clearTimeout(id);
    }
  }, [visible]);

  const glowScale = burst.interpolate({ inputRange: [0, 1], outputRange: [0.3, 2.6] });
  const glowOpacity = burst.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.9, 0.25] });

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={phase === "done" ? onClose : undefined}>
      <View style={styles.backdrop}>
        <View style={styles.stage}>
          {/* Lichtschein rund um die Bühne, darin die 3D-Truhe */}
          <Animated.View style={[styles.glow, { opacity: glowOpacity, transform: [{ scale: glowScale }] }]} />
          <View style={styles.frame}>
            {visible && <Chest3D mood={phase === "shake" || !result ? "shake" : "open"} calm={reduceMotion} width={260} height={260} background={STAGE} />}
          </View>
        </View>

        <Animated.View
          pointerEvents={phase === "done" ? "auto" : "none"}
          style={[
            styles.card,
            { opacity: card, transform: [{ scale: card.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] },
          ]}
          accessibilityLiveRegion="polite"
        >
          {result && (
            <>
              <MaterialCommunityIcons name={result.reward ? "party-popper" : "star-circle"} size={48} color="#F0A91E" />
              <AppText variant="title" center color="#33303F">
                {result.reward ? t("reward.new", { name: t(result.reward.name) }) : t("chest.xp", { xp: result.xp })}
              </AppText>
              {result.levelUp !== null && (
                <AppText variant="label" color="#6B6477" center>
                  {t("game.levelUp", { level: result.levelUp })}
                </AppText>
              )}
              {result.reward && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    sfx("tap");
                    tapHaptic();
                    onChoose();
                  }}
                  style={({ pressed }) => [styles.choose, pressed && press.pressed]}
                >
                  <AppText variant="label" color="#FFFFFF">
                    {t("chest.choose")} ›
                  </AppText>
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("common.close")}
                onPress={() => {
                  sfx("tap");
                  tapHaptic();
                  onClose();
                }}
                style={({ pressed }) => [styles.close, pressed && press.pressed]}
              >
                <AppText variant="label" color="#3A2A00">
                  {t("common.close")}
                </AppText>
              </Pressable>
            </>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(10,14,24,0.88)", alignItems: "center", justifyContent: "center", padding: Spacing.lg, gap: Spacing.lg },
  stage: { width: 268, height: 268, alignItems: "center", justifyContent: "center" },
  glow: { position: "absolute", width: 160, height: 160, borderRadius: 80, backgroundColor: "#FFD966" },
  frame: { width: 268, height: 268, borderRadius: 36, borderWidth: 4, borderColor: "#FFFFFF", backgroundColor: STAGE, overflow: "hidden" },
  card: { width: "100%", maxWidth: 340, borderRadius: 28, padding: Spacing.lg, alignItems: "center", gap: Spacing.sm, backgroundColor: "#FFF8E6", borderBottomWidth: 7, borderColor: "#CFBB8C" },
  choose: { backgroundColor: "#3FB45A", borderBottomWidth: 5, borderColor: "#2F8F2A", borderRadius: Radius.pill, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, minHeight: 44, justifyContent: "center" },
  close: { borderBottomWidth: 5, borderColor: "#C98A00", backgroundColor: "#FFC83A", borderRadius: Radius.pill, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm + 2, minHeight: 44, justifyContent: "center", marginTop: Spacing.xs },
});
