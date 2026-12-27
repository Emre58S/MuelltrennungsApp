// Datei: components/online/compete-board.tsx
// Ansicht „Wettkampf“ 1:1 nach dem Entwurf des Nutzers (14.12.): Holztafel mit Pokal und Schild, darauf vier
// Pergament-Zeilen mit Symbol und blauem Play-Knopf. Bilder aus tools/wettkampf-bilder.ps1, Texte echt (DE/EN).
// Kulisse wie auf der Online-Hauptseite: Tafel (wie im Entwurf, nicht gestreckt) und darunter das Brett „Echte
// Gegner“ liegen zusammen genau auf dem Platz der Karten dort – deren geglättete Stellen bleiben verdeckt.

import { Image, type ImageSource, type ImageStyle } from "expo-image";
import { Animated, StyleSheet, Text, View } from "react-native";

import { Art, BOARD_ART, Label, Push, useBoardLayout } from "@/components/online/online-board";
import { Idle, Shine, useEnter } from "@/components/ui/idle";
import { Outlined } from "@/components/ui/outlined-text";

const BOARD: ImageSource = require("@/assets/online/wettkampf/tafel.png");
const ROWS: ImageSource[] = [
  require("@/assets/online/wettkampf/zeile1.png"),
  require("@/assets/online/wettkampf/zeile2.png"),
  require("@/assets/online/wettkampf/zeile3.png"),
  require("@/assets/online/wettkampf/zeile4.png"),
];
/** Tafel-Bild in Bildpunkten (Zeilen 772 × 192 im Abstand 200 wie im Entwurf). */
const W = 893;
const H = 1156;
/** Lage in Koordinaten der Online-Seite: Rahmen x 46…710, Schild auf Höhe der Tafel „Parcours des Tages“. */
const PAGE_X = 46;
const PAGE_W = 664;
const PAGE_TOP = 258 - 104 * (PAGE_W / W);
const PAGE_H = H * (PAGE_W / W);
/** Brett darunter: deckt die Stelle der Bretter „Freunde“/„Rangliste“ (x 50…706, y 1016…1228) ab. */
const PLANK: [number, number, number, number] = [42, 1012, 672, 222];

export type CompeteRow = { title: string; desc: string; onPress: () => void };

export function CompeteBoard({
  height,
  title,
  rows,
  vsTitle,
  vsDesc,
  friendsLabel,
  onFriends,
}: {
  height: number | null;
  title: string;
  rows: CompeteRow[];
  vsTitle: string;
  vsDesc: string;
  friendsLabel: string;
  onFriends: () => void;
}) {
  const { k, at: page } = useBoardLayout(height);
  const appear = useEnter(0);
  /** Bildschirmpunkte je Tafel-Bildpunkt. */
  const s = (PAGE_W / W) * k;
  const at = ([x, y, w, h]: [number, number, number, number]) => ({ position: "absolute" as const, left: x * s, top: y * s, width: w * s, height: h * s });
  /** Lage im Brett (Seiten-Koordinaten relativ zum Brett). */
  const inPlank = ([x, y, w, h]: [number, number, number, number]) => ({ position: "absolute" as const, left: x * k, top: y * k, width: w * k, height: h * k });
  // Schriftgröße so, dass die Zeile sicher passt (auch im Web): Fredoka ≈ 0,5 Schriftgröße je Zeichen
  const fit = (text: string, size: number, width: number) => Math.min(size, width / Math.max(1, text.length * 0.5)) * s;

  return (
    <>
      {/* Brett „Echte Gegner“ zuerst: die untere Kante der Tafel liegt darüber */}
      <Push box={PLANK} at={page} label={`${vsTitle}. ${vsDesc}. ${friendsLabel}`} onPress={onFriends} enter={420}>
        <Art source={BOARD_ART.plankWide} />
        <View pointerEvents="none" style={inPlank([22, 56, 140, 108])}>
          <Idle kind="bob" amp={2.5 * k} period={2800} delay={400}>
            <Art source={BOARD_ART.friends} />
          </Idle>
        </View>
        <View style={inPlank([172, 44, 300, 50])}>
          <Label text={vsTitle.toUpperCase()} size={32} k={k} align="left" boxW={300} />
        </View>
        <View style={inPlank([172, 96, 300, 84])}>
          <Label text={vsDesc} size={23} k={k} bold={false} align="left" color="#5B4330" lines={3} boxW={300} />
        </View>
        <View style={inPlank([484, 72, 168, 80])}>
          <Art source={BOARD_ART.woodButton} />
          <View style={[StyleSheet.absoluteFill, { left: 10 * k, right: 10 * k, bottom: 4 * k }]}>
            <Label text={friendsLabel} size={27} k={k} boxW={148} />
          </View>
        </View>
      </Push>

      <Animated.View style={[page([PAGE_X, PAGE_TOP, PAGE_W, PAGE_H]), appear]}>
        <Image source={BOARD} contentFit="fill" style={StyleSheet.absoluteFill as ImageStyle} accessibilityIgnoresInvertColors />
        <View style={[at([200, 128, 494, 84]), styles.center]} accessible accessibilityRole="header" accessibilityLabel={title}>
          <Outlined text={title.toUpperCase()} style={[styles.title, { fontSize: fit(title, 68, 440), lineHeight: 80 * s }]} width={3.5 * s} outline="#6B3E1C" />
        </View>
        {rows.map((row, i) => (
          <Push key={i} box={[60, 272 + i * 200, 772, 192]} at={at} label={`${row.title}. ${row.desc}`} onPress={row.onPress} enter={100 + i * 80}>
            <Image source={ROWS[i]} contentFit="fill" style={StyleSheet.absoluteFill as ImageStyle} accessibilityIgnoresInvertColors />
            <View style={[at([228, 24, 372, 148]), styles.texts]}>
              <Text allowFontScaling={false} numberOfLines={1} style={[styles.rowTitle, { fontSize: fit(row.title, 42, 376) }]}>
                {row.title}
              </Text>
              <Text allowFontScaling={false} numberOfLines={2} style={[styles.rowDesc, { fontSize: 28 * s, lineHeight: 33 * s }]}>
                {row.desc}
              </Text>
            </View>
            <View pointerEvents="none" style={at([610, 36, 140, 116])}>
              <Shine width={140 * s} radius={22 * s} every={5000} delay={900 + i * 350} />
            </View>
          </Push>
        ))}
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  title: { fontFamily: "Fredoka_700Bold", color: "#FFF1D6", textAlign: "center" },
  texts: { justifyContent: "center" },
  rowTitle: { fontFamily: "Fredoka_700Bold", color: "#4A2514" },
  rowDesc: { fontFamily: "Fredoka_600SemiBold", color: "#8A4A22" },
});
