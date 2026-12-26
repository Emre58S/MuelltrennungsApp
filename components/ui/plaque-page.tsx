// Datei: components/ui/plaque-page.tsx — Seite im neuen Look: Wiese (leicht aufgehellt), Zurück-Knopf und Holzschild wie im Regal.

import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Outlined } from "@/components/ui/outlined-text";
import { press, tapHaptic } from "@/components/ui/press";
import { useI18n } from "@/providers/app-settings";
import { sfx } from "@/utils/sfx";

export function PlaquePage({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.screen}>
      <Image source={require("@/assets/book/hintergrund.png")} contentFit="cover" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
      {/* Heller Schleier: der Hintergrund tritt zurück, der Inhalt wirkt ruhiger */}
      <View style={[StyleSheet.absoluteFill, styles.veil]} />
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>
        <View style={styles.head}>
          <View accessible accessibilityRole="header" accessibilityLabel={title} style={styles.plaque}>
            <Image source={require("@/assets/regal/schild.png")} contentFit="contain" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
            <View style={styles.plaqueText}>
              <Outlined text={title.toUpperCase()} style={styles.title} width={2} outline="#5A3517" />
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("common.back")}
            hitSlop={10}
            onPress={() => {
              sfx("tap");
              tapHaptic();
              if (router.canGoBack()) router.back();
              else router.replace("/");
            }}
            style={({ pressed }) => [styles.back, pressed && press.pressed]}
          >
            <Image source={require("@/assets/regal/zurueck.png")} contentFit="contain" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
          </Pressable>
        </View>
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#8CCBEF" },
  veil: { backgroundColor: "rgba(236,246,255,0.42)" },
  content: { paddingHorizontal: 16, gap: 12 },
  head: { alignItems: "center", justifyContent: "center", minHeight: 94 },
  // Schild aus dem Regal (334 × 120): Schrift sitzt auf dem Brett, nicht auf den Bändern
  plaque: { width: 262, height: 94 },
  plaqueText: { position: "absolute", left: "16%", right: "17%", top: "14%", height: "52%", alignItems: "center", justifyContent: "center" },
  title: { fontFamily: "Fredoka_700Bold", color: "#FFF1D6", fontSize: 22, lineHeight: 28, textAlign: "center" },
  back: { position: "absolute", left: -4, top: 10, width: 60, height: 62 },
});
