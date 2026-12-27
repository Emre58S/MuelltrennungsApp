// Datei: components/game/star-meter.tsx — Sternen-Leiste einer Station (Pfad)
//
// Holzfarbene Leiste wie auf der Karte: füllt sich mit jedem Treffer, die Sterne sitzen genau dort,
// wo man sie bekommt. Ein neu erreichter Stern springt groß auf und leuchtet. Nur Anzeige.

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";

import { useAppSettings } from "@/providers/app-settings";

const WIDTH = 140;
const PAD = 8;
const INNER = WIDTH - PAD * 2;
const STAR = 16;

/** Stand auf der Leiste (0…1): die Sterne sitzen gleichmäßig, dazwischen läuft die Füllung nach Treffern. */
function progress(value: number, marks: number[]) {
  const n = marks.length;
  let lo = 0;
  for (let i = 0; i < n; i++) {
    if (value <= marks[i] || i === n - 1) return Math.min(1, (i + Math.min(1, Math.max(0, (value - lo) / Math.max(1, marks[i] - lo)))) / n);
    lo = marks[i];
  }
  return 0;
}

/** Mitte des k-ten Sterns (von n) in Punkten, von der Innenkante der Leiste. */
const centerOf = (k: number, n: number) => STAR / 2 + (INNER - STAR) * ((k + 1) / n);

export function StarMeter({ value, marks }: { value: number; marks: number[] }) {
  const { reduceMotion } = useAppSettings();
  const f = progress(value, marks);
  // Füllung endet in der Mitte des erreichten Sterns
  const n = marks.length;
  const part = f === 0 ? 0 : (STAR / 2 + (INNER - STAR) * f) / INNER;
  const [fill] = useState(() => new Animated.Value(part));
  const [enter] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  useEffect(() => {
    Animated.spring(fill, { toValue: part, friction: 6, tension: 90, useNativeDriver: true }).start();
  }, [part, fill]);
  useEffect(() => {
    if (!reduceMotion) Animated.timing(enter, { toValue: 1, duration: 320, useNativeDriver: true }).start();
  }, [reduceMotion, enter]);

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.wrap, styles.wood, { opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }) }] }]}
    >
      <View style={[styles.track, styles.woodTrack]}>
        <Animated.View style={[styles.fill, { transform: [{ scaleX: fill }] }]}>
                  </Animated.View>
      </View>
      {marks.map((mark, i) => (
        <MeterStar key={i} filled={value >= mark} left={PAD + centerOf(i, n) - STAR / 2} calm={reduceMotion} empty="rgba(255,241,214,0.6)" />
      ))}
    </Animated.View>
  );
}

function MeterStar({ filled, left, calm, empty }: { filled: boolean; left: number; calm: boolean; empty: string }) {
  const [scale] = useState(() => new Animated.Value(1));
  const [glow] = useState(() => new Animated.Value(0));
  const was = useRef(filled);
  useEffect(() => {
    const fresh = filled && !was.current;
    was.current = filled;
    if (!fresh || calm) return;
    scale.setValue(2.6);
    glow.setValue(1);
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, friction: 3.5, tension: 90, useNativeDriver: true }),
      Animated.timing(glow, { toValue: 0, duration: 900, useNativeDriver: true }),
    ]).start();
  }, [filled, calm, scale, glow]);
  const spin = scale.interpolate({ inputRange: [1, 2.6], outputRange: ["0deg", "-72deg"] });
  return (
    <Animated.View style={[styles.star, { left, transform: [{ scale }, { rotate: spin }] }]}>
      <Animated.View style={[styles.halo, { opacity: glow }]} />
      <MaterialCommunityIcons name="star" size={STAR} color={filled ? "#FFC21A" : empty} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: WIDTH,
    // Rand (2 + unten 4) kommt dazu, damit die Sterne gleich sitzen
    height: STAR + 10,
    alignSelf: "center",
    justifyContent: "center",
    marginTop: 4,
    paddingHorizontal: PAD,
    borderRadius: 13,
  },
  // Dezent (Nutzer, 14.12.): dunkler Hauch statt Rahmen – nur Leiste und Sterne heben sich ab
  wood: { backgroundColor: "rgba(58,34,14,0.28)" },
  woodTrack: { backgroundColor: "rgba(255,241,214,0.35)" },
  track: { height: 4, borderRadius: 3, overflow: "hidden" },
  fill: { width: INNER, height: 4, backgroundColor: "#56C23F", transformOrigin: "left" },
  star: { position: "absolute", top: 5, width: STAR, height: STAR, alignItems: "center", justifyContent: "center" },
  halo: { position: "absolute", width: STAR * 2, height: STAR * 2, borderRadius: STAR, backgroundColor: "rgba(255,200,40,0.45)" },
});
