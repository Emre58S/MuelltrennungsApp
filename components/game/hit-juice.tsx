// Datei: components/game/hit-juice.tsx
//
// Trefferstufen (TESTWEISE, nur Hinterhof-Level – siehe JUICE.md zum Rückgängig machen).
// Ein Ring um die Tonne zeigt, wie gut der Wurf war: je besser, desto größer, goldener,
// mit mehr Sternen. Rein optisch – Punkte, Sterne und Physik bleiben unverändert.

import { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";

export type HitTier = "hit" | "clean" | "swish" | "wow";

type Style = { stars: number; gold: boolean; size: number; color: string; edge: boolean };

const TIERS: Record<HitTier, Style> = {
  hit: { stars: 0, gold: false, size: 150, color: "#56C23F", edge: false },
  clean: { stars: 5, gold: true, size: 190, color: "#56C23F", edge: false },
  swish: { stars: 8, gold: true, size: 230, color: "#F5A623", edge: false },
  wow: { stars: 12, gold: true, size: 280, color: "#E8542E", edge: true },
};

/** Stufe aus dem Wurf: Berührungen (Rand/Deckel) → „sauber“, ohne Berührung → Swish, Kurve/Bande + Swish → krass. */
export function hitTier(shot: { clean: boolean; curved: boolean; banked: boolean; via?: string | null }): HitTier {
  if (shot.clean && (shot.curved || shot.banked)) return "wow";
  if (shot.clean) return "swish";
  if (shot.via === "rim" || shot.via === "lid") return "clean";
  return "hit";
}

const GOLD = "#FFC12E";

function Star({ angle, dist, delay, big }: { angle: number; dist: number; delay: number; big: boolean }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 750, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [t, delay]);
  const rad = (angle * Math.PI) / 180;
  return (
    <Animated.Text
      allowFontScaling={false}
      style={[
        styles.star,
        {
          fontSize: big ? 26 : 18,
          color: big ? GOLD : "#FFFFFF",
          opacity: t.interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 1, 1, 0] }),
          transform: [
            { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(rad) * dist] }) },
            { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(rad) * dist] }) },
            { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${angle > 180 ? -200 : 200}deg`] }) },
            { scale: t.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.2, 1.2, 0.6] }) },
          ],
        },
      ]}
    >
      ★
    </Animated.Text>
  );
}

/** Ringe + Sterne um (x, y) auf dem Bildschirm. `text` = Beschriftung der Stufe. */
export function HitRings({ tier, x, y, text }: { tier: HitTier; x: number; y: number; text: string }) {
  const s = TIERS[tier];
  const [outer] = useState(() => new Animated.Value(0));
  const [inner] = useState(() => new Animated.Value(0));
  const [pop] = useState(() => new Animated.Value(0));
  const [edge] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.parallel([
      Animated.timing(outer, { toValue: 1, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(inner, { toValue: 1, duration: 800, delay: 90, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }),
      Animated.spring(pop, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }),
      Animated.timing(edge, { toValue: 1, duration: 700, useNativeDriver: true }),
    ]).start();
  }, [outer, inner, pop, edge]);
  const size = s.size;
  const stars = Array.from({ length: s.stars }, (_, i) => ({
    angle: (360 / s.stars) * i + (i % 2) * 11,
    dist: size * (0.55 + (i % 3) * 0.12),
    delay: (i % 4) * 40,
    big: i % 3 === 0,
  }));
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {s.edge && (
        <Animated.View
          style={[
            styles.edge,
            { opacity: edge.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.9, 0] }) },
          ]}
        />
      )}
      <View style={[styles.anchor, { left: x, top: y }]}>
        <Animated.View
          style={[
            styles.ring,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              borderColor: "rgba(255,255,255,0.9)",
              opacity: outer.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }),
              transform: [{ scale: outer.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1.25] }) }],
            },
          ]}
        />
        {s.gold && (
          <Animated.View
            style={[
              styles.ring,
              styles.inner,
              {
                width: size * 0.62,
                height: size * 0.62,
                borderRadius: size * 0.31,
                borderColor: GOLD,
                opacity: inner.interpolate({ inputRange: [0, 0.2, 0.8, 1], outputRange: [0, 1, 0.8, 0] }),
                transform: [{ scale: inner.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1.2] }) }],
              },
            ]}
          />
        )}
        {stars.map((st, i) => (
          <Star key={i} {...st} />
        ))}
      </View>
      <View style={styles.signRow}>
        <Animated.View
          style={[
            styles.sign,
            {
              backgroundColor: s.color,
              transform: [
                { rotate: "-3deg" },
                { scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.3, tier === "wow" ? 1.25 : 1] }) },
              ],
              opacity: pop.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
            },
          ]}
        >
          <Text allowFontScaling={false} style={styles.signText}>
            {text}
          </Text>
        </Animated.View>
      </View>
    </View>
  );
}

/** Spin-Stufe 0–3 aus dem Drall (−1…1): 1 ab ¾ Kreis, 2 ab 2 Kreisen, 3 = voll (3 Kreise). */
export function spinStage(curve: number): 0 | 1 | 2 | 3 {
  const c = Math.abs(curve);
  if (c >= 0.97) return 3;
  if (c >= 0.62) return 2;
  return c > 0.01 ? 1 : 0;
}

const SPIN_COLOR = ["rgba(255,255,255,0.35)", "#FFF3B0", "#FFC12E", "#FF6A2E"] as const;

/** Spin-Anzeiger über dem Gegenstand: drei Felder füllen sich (1, 2, 3 Kreise), Farbe weiß → gold → orange,
 *  jede Stufe „poppt“; der Pfeil zeigt die Kurvenrichtung. */
export function SpinMeter({ x, y, stage, dir, left }: { x: number; y: number; stage: 1 | 2 | 3; dir: 1 | -1; left: Animated.Value }) {
  const [pop] = useState(() => new Animated.Value(0));
  useEffect(() => {
    pop.setValue(0);
    Animated.spring(pop, { toValue: 1, friction: 4, tension: 260, useNativeDriver: true }).start();
  }, [stage, pop]);
  const scale = pop.interpolate({ inputRange: [0, 1], outputRange: [1.5, 1] });
  return (
    <View pointerEvents="none" style={[styles.anchor, { left: x, top: y }]}>
      <Animated.View style={{ alignItems: "center", transform: [{ scale }] }}>
        <Text style={[styles.spinArrow, { color: SPIN_COLOR[stage] }]}>{dir > 0 ? "↻" : "↺"}</Text>
        <View style={styles.spinRow}>
          {[1, 2, 3].map((n) => (
            <View
              key={n}
              style={[
                styles.spinPip,
                { backgroundColor: n <= stage ? SPIN_COLOR[stage] : SPIN_COLOR[0], width: 22 + n * 8, borderColor: n <= stage ? "rgba(0,0,0,0.25)" : "transparent" },
              ]}
            />
          ))}
        </View>
        {/* Timing: schrumpft, sobald man aufhört zu kreisen – dann schnell werfen */}
        <View style={styles.spinTime}>
          <Animated.View style={[styles.spinTimeFill, { backgroundColor: SPIN_COLOR[stage], width: left.interpolate({ inputRange: [0, 1], outputRange: [0, 76] }) }]} />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  spinTime: { width: 76, height: 6, borderRadius: 3, marginTop: 6, backgroundColor: "rgba(0,0,0,0.3)", overflow: "hidden" },
  spinTimeFill: { height: 6, borderRadius: 3 },
  spinArrow: { fontSize: 34, fontWeight: "900", textShadowColor: "rgba(0,0,0,0.35)", textShadowRadius: 4, lineHeight: 38 },
  spinRow: { flexDirection: "row", alignItems: "flex-end", gap: 5 },
  spinPip: { height: 12, borderRadius: 6, borderWidth: 2 },
  anchor: { position: "absolute", width: 0, height: 0, alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute", borderWidth: 6 },
  inner: { borderWidth: 5 },
  star: { position: "absolute", fontWeight: "900", textShadowColor: "rgba(0,0,0,0.25)", textShadowRadius: 3 },
  edge: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderWidth: 14, borderColor: GOLD, borderRadius: 40 },
  signRow: { position: "absolute", left: 0, right: 0, top: "56%", alignItems: "center" },
  sign: {
    paddingHorizontal: 30,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 3,
    borderBottomWidth: 7,
    borderColor: "#FFFFFF",
  },
  signText: { fontFamily: "Fredoka_700Bold", fontSize: 30, color: "#FFFFFF" },
});

/** Fehlwurf: grauer Ring, der sich freundlich auflöst (kein Rot, keine Strafe). `near` = knapp daneben → heller und größer. */
export function MissRing({ x, y, near }: { x: number; y: number; near: boolean }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 600, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [t]);
  const size = near ? 120 : 90;
  return (
    <View pointerEvents="none" style={[styles.anchor, { left: x, top: y }]}>
      <Animated.View
        style={[
          styles.ring,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderWidth: 4,
            borderColor: near ? "rgba(255,255,255,0.85)" : "rgba(210,215,225,0.7)",
            opacity: t.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }),
            transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [1.15, 0.45] }) }],
          },
        ]}
      />
    </View>
  );
}

/** Zielring (Juice-Test): zeigt an der Tonne, wohin der Wurf mit der jetzigen Wischbewegung ginge.
 *  0 = nichts, 1 = daneben/andere Tonne (grau), 2 = Zieltonne (weiß), 3 = Mitte (gold). */
export type AimGrade = 0 | 1 | 2 | 3;

const AIM_COLOR = ["transparent", "rgba(205,212,225,0.8)", "rgba(255,255,255,0.95)", GOLD] as const;

export function AimRing({ x, y, grade }: { x: number; y: number; grade: AimGrade }) {
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (grade === 0) return;
    pulse.setValue(0);
    Animated.spring(pulse, { toValue: 1, friction: 5, tension: 220, useNativeDriver: true }).start();
  }, [grade, pulse]);
  if (grade === 0) return null;
  const size = grade === 3 ? 150 : 130;
  return (
    <View pointerEvents="none" style={[styles.anchor, { left: x, top: y }]}>
      <Animated.View
        style={[
          styles.ring,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderWidth: grade === 3 ? 7 : 4,
            borderColor: AIM_COLOR[grade],
            opacity: grade === 1 ? 0.7 : 1,
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1.25, 1] }) }],
          },
        ]}
      />
    </View>
  );
}
