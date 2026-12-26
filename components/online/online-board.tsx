// Datei: components/online/online-board.tsx — Bereich „Online“ nach dem Entwurf des Nutzers (13.12.)
//
// Wie das Regal (app/buch.tsx): alle Teile sind aus dem Entwurf ausgeschnitten (tools/online-bilder.ps1,
// assets/online/entwurf) und liegen an ihren Entwurfs-Koordinaten (756 × 1344 Bildpunkte). Die Höhe wird auf
// den freien Platz zwischen Statusleiste und unterer Leiste gerechnet, die Breite begrenzt die Größe.
//   Kopf:      Zurück · Holzschild „ONLINE“ · Spieler (Spitzname) · Sterne
//   Tafel:     Parcours des Tages – Restzeit, Bestwert, Aufgabe, „Spielen“ startet sofort
//   Wettkampf: Zeit-Sprint, Survival und 10er-Rennen (Auswahl im Blatt)
//   Freunde · Rangliste

import { Image, type ImageSource, type ImageStyle } from "expo-image";
import { type ReactNode, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useShell } from "@/components/nav/shell-context";
import { useEnter } from "@/components/ui/idle";
import { tapHaptic } from "@/components/ui/press";
import { useAppSettings } from "@/providers/app-settings";
import { sfx } from "@/utils/sfx";

export const BOARD_ART = {
  scene: require("@/assets/online/entwurf/kulisse.jpg"),
  back: require("@/assets/regal/zurueck.png"),
  banner: require("@/assets/regal/schild.png"),
  player: require("@/assets/online/entwurf/spieler.png"),
  stars: require("@/assets/online/entwurf/sterne.png"),
  board: require("@/assets/online/entwurf/tafel.png"),
  target: require("@/assets/online/entwurf/ziel.png"),
  clock: require("@/assets/online/entwurf/uhr.png"),
  cup: require("@/assets/online/entwurf/pokal-klein.png"),
  list: require("@/assets/online/entwurf/liste.png"),
  bigButton: require("@/assets/online/entwurf/knopf-gross.png"),
  button: require("@/assets/online/entwurf/knopf.png"),
  woodButton: require("@/assets/online/entwurf/knopf-holz.png"),
  plankWide: require("@/assets/online/entwurf/brett-breit.png"),
  plank: require("@/assets/online/entwurf/brett.png"),
  flags: require("@/assets/online/entwurf/flaggen.png"),
  friends: require("@/assets/online/entwurf/freunde.png"),
  trophy: require("@/assets/online/entwurf/pokal.png"),
};

/** Entwurf in Bildpunkten; sichtbarer Inhalt liegt in y 40…1232, x 28…730. */
const W = 756;
const TOP = 40;
const BOTTOM = 1234;
export const INK = "#4A2B14";
const FONT = "Fredoka_700Bold";
const FONT_SEMI = "Fredoka_600SemiBold";

type Box = [x: number, y: number, w: number, h: number];

/** Zusätzlicher Himmel oben und Wiese unten in kulisse.jpg (Entwurfs-Punkte, tools/online-bilder.ps1 $PAD). */
const SCENE_PAD = 200;

/**
 * Maßstab und Lage: Entwurfs-Koordinaten → Bildschirm, für Kulisse und Karten gleich (die gefüllten Stellen der
 * Kulisse liegen so immer genau unter den Karten). Die Breite bestimmt die Größe – die Karten reichen fast bis an
 * den Rand; übrige Höhe kommt zu ⅓ über, zu ⅔ unter die Karten, die verlängerte Kulisse deckt den ganzen Bildschirm.
 * `height` = gemessene Höhe der Seite; bis zur Messung gilt die Fensterhöhe.
 */
export function useBoardLayout(height: number | null) {
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const shell = useShell();
  const bottom = (shell.inShell ? shell.bottomInset : insets.bottom) + 6;
  // In der Hülle beginnt die Seite unter der Holz-Kopfleiste
  const head = insets.top + shell.topBar;
  const avail = (height ?? window.height) - head - bottom;
  const k = Math.min(window.width / 680, avail / (BOTTOM - TOP));
  const origin = head + 2 + Math.max(0, avail - (BOTTOM - TOP) * k) / 3;
  const at = ([x, y, w, h]: Box) => ({
    position: "absolute" as const,
    // nie über den Bildschirmrand (Zurück-Knopf, Sterne-Chip)
    left: Math.min(Math.max(6, window.width / 2 + (x - W / 2) * k), window.width - 6 - w * k),
    top: origin + (y - TOP) * k,
    width: w * k,
    height: h * k,
  });
  /** Kulisse (mit Himmel oben und Wiese unten) unter den Karten. Ist die Höhe knapp (hohe Kopfleiste), wird `k`
   *  kleiner als die Breite verlangt – dann wäre die Kulisse schmaler als der Bildschirm und rechts schaute ein
   *  zweiter Hintergrund heraus (Nutzer 23.12.). Daher nie schmaler als der Bildschirm, um die Kartenmitte vergrößert. */
  const ks = Math.max(k, (window.width + 2) / W);
  const midY = origin + ((TOP + BOTTOM) / 2 - TOP) * k;
  const scene = {
    position: "absolute" as const,
    left: window.width / 2 - (W / 2) * ks,
    top: midY - ((TOP + BOTTOM) / 2 + SCENE_PAD) * ks,
    width: W * ks,
    height: (1344 + 2 * SCENE_PAD) * ks,
  };
  /** Unterkante des Kopfes (Zurück-Knopf, Schild). */
  const headerBottom = origin + (150 - TOP) * k;
  return { k, at, window, scene, headerBottom };
}

/** Knopf mit Federdruck (wie auf dem Startschirm). */
export function Push({
  box,
  at,
  label,
  onPress,
  enter = 0,
  children,
}: {
  box: Box;
  at: (b: Box) => object;
  label: string;
  onPress: () => void;
  /** Verzögerung (ms) fürs einmalige Einblenden beim ersten Zeigen */
  enter?: number;
  children: ReactNode;
}) {
  const { reduceMotion } = useAppSettings();
  const [v] = useState(() => new Animated.Value(1));
  const appear = useEnter(enter);
  const to = (n: number) => Animated.spring(v, { toValue: n, speed: 40, bounciness: n === 1 ? 12 : 0, useNativeDriver: true }).start();
  return (
    <Animated.View style={[at(box), appear]}>
    <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: v }] }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        // Maus darüber (Web/Tablet): leicht größer, federt zurück
        onHoverIn={() => !reduceMotion && to(1.04)}
        onHoverOut={() => to(1)}
        onPressIn={() => !reduceMotion && to(0.93)}
        onPressOut={() => to(1)}
        onPress={() => {
          sfx("tap");
          tapHaptic();
          onPress();
        }}
        style={StyleSheet.absoluteFill}
      >
        {children}
      </Pressable>
    </Animated.View>
    </Animated.View>
  );
}

/** Bild füllt seinen Platz. */
export function Art({ source, style }: { source: ImageSource; style?: object }) {
  return <Image source={source} contentFit="fill" style={[StyleSheet.absoluteFill as ImageStyle, style]} accessibilityIgnoresInvertColors />;
}

/** Schrift in einem Kasten des Entwurfs (zentriert oder linksbündig). */
export function Label({
  text,
  size,
  k,
  color = INK,
  bold = true,
  align = "center",
  header,
  left = 0,
  lines = 1,
  boxW,
}: {
  text: string;
  size: number;
  k: number;
  color?: string;
  bold?: boolean;
  align?: "center" | "left";
  header?: boolean;
  /** Abstand links (Bildschirmpunkte), z. B. neben einem Symbol. */
  left?: number;
  /** Höchstzahl der Zeilen (lange Aufgaben dürfen umbrechen). */
  lines?: number;
  /** Breite des Feldes im Entwurf: Schrift wird verkleinert, damit der Text sicher passt (auch im Web) */
  boxW?: number;
}) {
  // grobe Schätzung: Fredoka-Zeichen ≈ 0,56 Schriftgröße breit; mehrzeilig etwas Reserve für Umbrüche
  const avail = boxW ? (boxW * k - left - (left ? 8 : 0)) * (lines > 1 ? lines * 0.85 : 1) : 0;
  const fontSize = boxW ? Math.min(size * k, avail / Math.max(1, text.length * 0.56)) : size * k;
  return (
    <View style={[StyleSheet.absoluteFill, styles.center, align === "left" && styles.left, { left, right: left ? 8 : 0 }]}>
      <Text
        accessibilityRole={header ? "header" : undefined}
        allowFontScaling={false}
        numberOfLines={lines}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
        style={{ fontFamily: bold ? FONT : FONT_SEMI, fontSize, color, textAlign: align }}
      >
        {text}
      </Text>
    </View>
  );
}

/** Kopf wie im Entwurf: Zurück, Holzschild mit Titel, Spieler-Chip (Level; Antippen = Spitzname) und Sterne. */
export function BoardHeader({
  height,
  title,
  backLabel,
  onBack,
  level,
  playerLabel,
  onPlayer,
  stars,
  starsLabel,
  onStars,
}: {
  height: number | null;
  title: string;
  backLabel: string;
  /** null = kein Zurück-Pfeil (Hauptseite in der Hülle). */
  onBack: (() => void) | null;
  level: string;
  playerLabel: string;
  /** null = kein Spieler-Chip (Online-Hauptseite: Level steht schon in der Kopfleiste). */
  onPlayer: (() => void) | null;
  stars: number;
  starsLabel: string;
  onStars: () => void;
}) {
  const { k, at } = useBoardLayout(height);
  const shell = useShell();
  return (
    <>
      {onBack && (
        <Push box={[28, 45, 94, 97]} at={at} label={backLabel} onPress={onBack}>
          <Image source={BOARD_ART.back} contentFit="contain" style={StyleSheet.absoluteFill as ImageStyle} accessibilityIgnoresInvertColors />
        </Push>
      )}
      <View pointerEvents="none" style={at([211, 44, 334, 120])}>
        <Image source={BOARD_ART.banner} contentFit="contain" style={StyleSheet.absoluteFill as ImageStyle} accessibilityIgnoresInvertColors />
        <View style={[StyleSheet.absoluteFill, { left: 50 * k, right: 50 * k, bottom: 26 * k }]}>
          {/* Lange Titel („RANGLISTE“, „LEADERBOARD“) passen sich der Brettbreite (234) an */}
          <Outline text={title} size={Math.min(46, 234 / (title.length * 0.64)) * k} />
        </View>
      </View>
      {onPlayer && (
        <Push box={[540, 40, 88, 106]} at={at} label={playerLabel} onPress={onPlayer}>
          <Art source={BOARD_ART.player} />
          <View style={[styles.abs, { left: 10 * k, right: 10 * k, top: 66 * k, height: 26 * k }]}>
            <Label text={level} size={18} k={k} />
          </View>
        </Push>
      )}
      {/* Sterne stehen in der Hülle schon in der Holz-Kopfleiste */}
      {!shell.inShell && (
        <Push box={[648, 52, 82, 92]} at={at} label={`${starsLabel}: ${stars}`} onPress={onStars}>
          <Art source={BOARD_ART.stars} />
          <View style={[styles.abs, { left: 8 * k, right: 8 * k, top: 52 * k, height: 30 * k }]}>
            <Label text={String(stars)} size={25} k={k} />
          </View>
        </Push>
      )}
    </>
  );
}

/** Helle Schrift mit dunkler Kontur (Holzschild). */
function Outline({ text, size }: { text: string; size: number }) {
  const d = Math.max(1.5, size / 16);
  return (
    <View style={[StyleSheet.absoluteFill, styles.center]}>
      {[
        [-d, 0],
        [d, 0],
        [0, -d],
        [0, d],
        [0, d * 2],
      ].map(([x, y]) => (
        <Text key={`${x},${y}`} allowFontScaling={false} numberOfLines={1} style={[styles.outline, { fontSize: size, transform: [{ translateX: x }, { translateY: y }] }]}>
          {text}
        </Text>
      ))}
      <Text accessibilityRole="header" allowFontScaling={false} numberOfLines={1} style={{ fontFamily: FONT, fontSize: size, color: "#FFF1D6" }}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  abs: { position: "absolute" },
  center: { alignItems: "center", justifyContent: "center" },
  left: { alignItems: "flex-start" },
  outline: { position: "absolute", fontFamily: FONT, color: "#5A3517" },
});
