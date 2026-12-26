// Datei: components/game/bin-hint.tsx — kurze Einblendung über der richtigen Tonne (Pfad)
//
// Statt einer Fehlermeldung: nur zeigen, wohin der Gegenstand gehört. Blendet von selbst aus
// und fängt keine Berührungen ab.

import { useEffect, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";

import { AppText } from "@/components/ui/app-text";

export type Hint = {
  id: number;
  /** Oberkante der richtigen Tonne. */
  x: number;
  y: number;
  name: string;
  color: string;
};

const WIDTH = 140;

export function BinHint({ hint }: { hint: Hint }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 160, useNativeDriver: true }),
      Animated.delay(950),
      Animated.timing(v, { toValue: 0, duration: 300, useNativeDriver: true }),
    ]).start();
  }, [v]);
  const drop = v.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] });

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.wrap, { left: hint.x - WIDTH / 2, top: hint.y - 48, opacity: v, transform: [{ translateY: drop }] }]}
    >
      <View style={[styles.label, { borderColor: hint.color }]}>
        <View style={[styles.swatch, { backgroundColor: hint.color }]} />
        <AppText variant="label" color="#2A2A33" numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.text}>
          {hint.name}
        </AppText>
      </View>
      <View style={[styles.arrow, { borderTopColor: hint.color }]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", width: WIDTH, alignItems: "center" },
  label: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 2,
    backgroundColor: "rgba(255,255,255,0.94)",
  },
  swatch: { width: 10, height: 10, borderRadius: 5 },
  text: { fontSize: 13, lineHeight: 17, fontFamily: "Fredoka_700Bold" },
  arrow: {
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 7,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
  },
});
