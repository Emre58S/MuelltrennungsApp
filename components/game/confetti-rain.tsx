import { useEffect, useMemo, useState } from "react";
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from "react-native";

import { useAppSettings } from "@/providers/app-settings";

const COLORS = ["#FF5A5F", "#FFD54A", "#3DDC97", "#4D9DE0", "#B57EDC", "#FFB347"];
const PIECES = 34;
/** Feste Pseudo-Zufallszahl 0..1 (kein Math.random im Render). */
const rnd = (i: number, k: number) => {
  const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

/** Einmaliger Konfetti-Regen über dem ganzen Bildschirm (z. B. neuer Rekord). Nur Native-Driver-Animationen. */
export function ConfettiRain({ delay = 0 }: { delay?: number }) {
  const { width, height } = useWindowDimensions();
  const { reduceMotion } = useAppSettings();
  const [fall] = useState(() => new Animated.Value(0));
  // Feste Zufallswerte je Stück (einmal pro Einblenden)
  const pieces = useMemo(
    () =>
      Array.from({ length: PIECES }, (_, i) => ({
        x: rnd(i, 1) * width,
        drift: (rnd(i, 2) - 0.5) * 120,
        start: -20 - rnd(i, 3) * height * 0.35,
        spin: (rnd(i, 4) < 0.5 ? -1 : 1) * (360 + rnd(i, 5) * 540),
        w: 7 + rnd(i, 6) * 6,
        h: 10 + rnd(i, 7) * 8,
        color: COLORS[i % COLORS.length],
      })),
    [width, height],
  );
  useEffect(() => {
    if (reduceMotion) return;
    const anim = Animated.timing(fall, {
      toValue: 1,
      duration: 2600,
      delay,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [fall, delay, reduceMotion]);
  if (reduceMotion) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((p, i) => (
        <Animated.View
          key={i}
          style={[
            styles.piece,
            {
              left: p.x,
              width: p.w,
              height: p.h,
              backgroundColor: p.color,
              opacity: fall.interpolate({ inputRange: [0, 0.02, 0.85, 1], outputRange: [0, 1, 1, 0] }),
              transform: [
                { translateY: fall.interpolate({ inputRange: [0, 1], outputRange: [p.start, height + 40] }) },
                { translateX: fall.interpolate({ inputRange: [0, 1], outputRange: [0, p.drift] }) },
                { rotate: fall.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${p.spin}deg`] }) },
              ],
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  piece: { position: "absolute", top: 0, borderRadius: 2 },
});
