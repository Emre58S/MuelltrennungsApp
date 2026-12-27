import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAppSettings } from "@/providers/app-settings";

/** Wie weit der Schein vom Rand hereinreicht (px). */
const DEPTH = 70;

/**
 * Leuchtender Bildschirmrand bei jedem Treffer: in der Farbe der Tonne, kräftiger mit der Serie.
 * Liegt über der Szene, lässt alle Tipper durch; nur Native-Driver-Animationen (kein Neuzeichnen der Szene).
 */
export function useEdgeGlow() {
  const { reduceMotion } = useAppSettings();
  const insets = useSafeAreaInsets();
  const [glow] = useState(() => new Animated.Value(0));
  const [color, setColor] = useState("#FFD54A");

  /** Ein Puls: `streak` = aktuelle Serie (ab 2 sichtbar, ab 8 voll). */
  const pulse = (c: string, streak: number) => {
    if (reduceMotion || streak < 2) return;
    // Höchstens 0,7 – die Anzeige oben bleibt lesbar
    const peak = Math.min(0.7, 0.3 + (streak - 2) * 0.08);
    // Nur #RRGGBB (für das durchsichtige Ende „…00“), sonst Gold
    setColor(/^#[0-9a-f]{6}$/i.test(c) ? c : "#FFD54A");
    glow.stopAnimation();
    Animated.sequence([
      Animated.timing(glow, { toValue: peak, duration: 70, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(glow, { toValue: 0, duration: 520, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]).start();
  };

  const clear = `${color}00`;
  const element = (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: glow }]}>
      <View style={styles.fill}>
        {/* Oben erst unter der Statusleiste und schwächer – die Anzeige oben bleibt ruhig */}
        <LinearGradient colors={[`${color}99`, clear]} style={[styles.edge, { top: insets.top }]} />
        <LinearGradient colors={[clear, color]} style={[styles.edge, styles.bottom]} />
        <LinearGradient colors={[color, clear]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.side, styles.left]} />
        <LinearGradient colors={[clear, color]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.side, styles.right]} />
      </View>
    </Animated.View>
  );
  return { element, pulse };
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  edge: { position: "absolute", left: 0, right: 0, height: DEPTH },
  bottom: { bottom: 0 },
  side: { position: "absolute", top: 0, bottom: 0, width: DEPTH * 0.6 },
  left: { left: 0 },
  right: { right: 0 },
});
