// Datei: components/ui/idle.tsx
// Kleine Ruhe-Animationen fürs Menü (Nutzer, 14.12.: „lebendig, aber sehr flüssig“):
// atmen (Größe), schaukeln (Drehung), schweben (auf und ab) und ein Glanz, der über Knöpfe streicht.
// Alles läuft als Animated.loop mit Native-Treiber – kein JavaScript pro Bild – und steht bei „Weniger Bewegung“ still.

import { type ReactNode, useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";

import { useAppSettings } from "@/providers/app-settings";

type Kind = "breathe" | "sway" | "bob";

/** Wiegt den Inhalt ruhig hin und her. amp: breathe = Anteil (0,04), sway = Grad, bob = Punkte. */
export function Idle({
  kind,
  amp,
  period = 2400,
  delay = 0,
  style,
  children,
}: {
  kind: Kind;
  amp: number;
  period?: number;
  delay?: number;
  style?: object;
  children: ReactNode;
}) {
  const { reduceMotion } = useAppSettings();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduceMotion) {
      v.setValue(0);
      return;
    }
    const half = period / 2;
    const ease = Easing.inOut(Easing.sin);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: half, easing: ease, useNativeDriver: true }),
        Animated.timing(v, { toValue: -1, duration: period, easing: ease, useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: half, easing: ease, useNativeDriver: true }),
      ]),
    );
    const t = setTimeout(() => loop.start(), delay);
    return () => {
      clearTimeout(t);
      loop.stop();
    };
  }, [v, reduceMotion, period, delay]);

  const transform =
    kind === "breathe"
      ? [{ scale: v.interpolate({ inputRange: [-1, 1], outputRange: [1 - amp / 2, 1 + amp / 2] }) }]
      : kind === "sway"
        ? [{ rotate: v.interpolate({ inputRange: [-1, 1], outputRange: [`${-amp}deg`, `${amp}deg`] }) }]
        : [{ translateY: v.interpolate({ inputRange: [-1, 1], outputRange: [amp, -amp] }) }];
  return <Animated.View style={[StyleSheet.absoluteFill, style, { transform }]}>{children}</Animated.View>;
}

/** Heller Streifen, der alle paar Sekunden schräg über eine Fläche streicht (über einem Knopf platzieren). */
export function Shine({ width, radius, every = 3600, delay = 600 }: { width: number; radius: number; every?: number; delay?: number }) {
  const { reduceMotion } = useAppSettings();
  const [x] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(x, { toValue: 1, duration: 750, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.delay(every),
        Animated.timing(x, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    const t = setTimeout(() => loop.start(), delay);
    return () => {
      clearTimeout(t);
      loop.stop();
    };
  }, [x, reduceMotion, every, delay]);
  if (reduceMotion) return null;
  const bar = Math.max(18, width * 0.16);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: "hidden" }]}>
      <Animated.View
        style={[
          styles.bar,
          {
            width: bar,
            transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [-bar * 2, width + bar] }) }, { skewX: "-20deg" }],
          },
        ]}
      />
    </View>
  );
}

/** Blendet ein Teil beim ersten Zeigen ein: leicht von unten, etwas kleiner → normal (einmalig). */
export function useEnter(delay: number) {
  const { reduceMotion } = useAppSettings();
  const [v] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  useEffect(() => {
    if (reduceMotion) return;
    Animated.spring(v, { toValue: 1, delay, damping: 14, stiffness: 140, useNativeDriver: true }).start();
  }, [v, delay, reduceMotion]);
  return {
    opacity: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1], extrapolate: "clamp" }),
    transform: [
      { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) },
      { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) },
    ],
  };
}

const styles = StyleSheet.create({
  bar: { position: "absolute", top: -10, bottom: -10, backgroundColor: "rgba(255,255,255,0.32)" },
});
