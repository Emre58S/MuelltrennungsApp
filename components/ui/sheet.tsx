// Datei: components/ui/sheet.tsx
// Blatt von unten (z. B. „Zufallsgegner · Freund herausfordern“). Tippen auf den
// dunklen Rand oder auf „Schließen“ macht es zu; Android-Zurück ebenfalls.
// Holz-Look wie der Rest des Spiels (Nutzer, 14.12.): kräftiger Holzrahmen (#A66A3E) mit dunkler Außenkante,
// heller Maserung oben und Schatten nach oben/seitlich; darin vertieftes Pergament (#F5E7C6). Oben ein Griffbalken
// aus Holz, Überschrift in Fredoka mit leichter Prägung. Der Hintergrund blendet ein, das Blatt federt hoch.

import { type ReactNode, useEffect, useState } from "react";
import { Animated, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Radius, Spacing } from "@/constants/theme";
import { useAppSettings, useAppTheme, useI18n } from "@/providers/app-settings";

import { AppText } from "./app-text";

const PARCHMENT = "#F5E7C6";
const WOOD = "#A66A3E";
const WOOD_DARK = "#6E4120";
const INK = "#4A2B14";
const FRAME = 8;

export function Sheet({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const { reduceMotion } = useAppSettings();
  const insets = useSafeAreaInsets();
  const [rise] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!visible) return;
    rise.setValue(reduceMotion ? 1 : 0);
    if (reduceMotion) return;
    Animated.spring(rise, { toValue: 1, damping: 16, stiffness: 170, mass: 0.9, useNativeDriver: true }).start();
  }, [visible, reduceMotion, rise]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {/* Mit Eingabefeld: die Tastatur schiebt das Blatt nach oben, statt es zu verdecken */}
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.avoid}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("common.close")}
          style={[styles.backdrop, { backgroundColor: colors.overlay }]}
          onPress={onClose}
        />
        <Animated.View
          style={[
            styles.frame,
            {
              transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [420, 0] }) }],
            },
          ]}
        >
          {/* helle Maserung oben auf dem Holzrahmen */}
          <View pointerEvents="none" style={styles.frameShine} />
          <View style={[styles.sheet, { paddingBottom: insets.bottom + Spacing.md }]}>
            {/* Griffbalken aus Holz */}
            <View style={styles.grip}>
              <View style={styles.gripShine} />
            </View>
            <AppText variant="heading" accessibilityRole="header" style={styles.title}>
              {title}
            </AppText>
            <View style={styles.body}>{children}</View>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  avoid: { flex: 1 },
  backdrop: { flex: 1 },
  frame: {
    borderTopLeftRadius: Radius.xxl + FRAME,
    borderTopRightRadius: Radius.xxl + FRAME,
    paddingTop: FRAME,
    paddingHorizontal: FRAME,
    backgroundColor: WOOD,
    borderWidth: 2,
    borderBottomWidth: 0,
    borderColor: WOOD_DARK,
    boxShadow: "0px -6px 16px rgba(40,20,6,0.45)",
  },
  frameShine: {
    position: "absolute",
    top: 2,
    left: Radius.xxl,
    right: Radius.xxl,
    height: 3,
    borderRadius: 2,
    backgroundColor: "rgba(255,214,160,0.55)",
  },
  sheet: {
    borderTopLeftRadius: Radius.xxl,
    borderTopRightRadius: Radius.xxl,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    gap: Spacing.sm,
    backgroundColor: PARCHMENT,
    // vertieft: dunkle Kante oben/seitlich wie in den Rahmen eingelassen
    borderWidth: 2,
    borderBottomWidth: 0,
    borderColor: "rgba(110,65,32,0.55)",
    borderTopWidth: 3,
  },
  grip: {
    alignSelf: "center",
    width: 64,
    height: 11,
    borderRadius: 6,
    backgroundColor: WOOD,
    borderWidth: 1.5,
    borderColor: WOOD_DARK,
    overflow: "hidden",
  },
  gripShine: { height: 3, marginHorizontal: 6, marginTop: 1, borderRadius: 2, backgroundColor: "rgba(255,214,160,0.6)" },
  // Prägung: helle Kante unter der Schrift, etwas Luft zum Griffbalken
  title: {
    marginTop: Spacing.sm,
    fontFamily: "Fredoka_700Bold",
    color: INK,
    textShadowColor: "rgba(255,250,235,0.95)",
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 0,
  },
  body: { gap: Spacing.sm },
});
