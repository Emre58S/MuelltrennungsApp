// Datei: components/game/wood-ui.tsx — Schrift, Pillen und Knöpfe auf dem Holzbrett
//
// Start-Karten und Rundenende der Online-Runden sehen aus wie das Rundenende im Pfad
// (result-screen.tsx): Fredoka-Schrift in Holz-Braun, grüne Pille, Knöpfe aus Holz bzw.
// blau. Ohne Emojis (Nutzer, 16.12.) – noEmoji() entfernt sie aus vorhandenen Texten.

import { FontAwesome } from "@expo/vector-icons";
import { Image } from "expo-image";
import { type ComponentProps, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { getBinByCategory } from "@/game/bins";
import type { Item } from "@/constants/items";
import { tapHaptic } from "@/components/ui/press";
import { useI18n } from "@/providers/app-settings";
import { getSeenTips, markTipSeen } from "@/utils/storage";

/** Schrift auf Holz (wie result-screen). */
export const WOOD_INK = "#4A2B14";
const MUTED = "#7A5634";
const GREEN = "#56C23F";
const ART = {
  wood: require("@/assets/online/entwurf/knopf-holz.png"),
  blue: require("@/assets/online/entwurf/knopf.png"),
};

// Emojis ohne \p{…} (Hermes): Symbole, Bildzeichen (Ersatzpaare), Variationszeichen, Verbinder
const EMOJI = /(?:[←-⇿⌀-⏿①-➿⤀-⯿〰〽]|[\uD83C-\uD83E][\uDC00-\uDFFF])[︎️]?|‍|️/g;
/** Text ohne Emojis, doppelte Leerzeichen zusammengezogen. */
export function noEmoji(s: string) {
  return s.replace(EMOJI, "").replace(/ {2,}/g, " ").replace(/^ +| +$/gm, "");
}

/** Regeln nur beim ersten Mal (Nutzer, 16.12.): danach zeigt die Startkarte nur Titel, grüne Zeile und Knopf.
 *  `show` ist erst true, wenn feststeht, dass die Erklärung noch nie gezeigt wurde; `seen()` beim Start aufrufen. */
export function useIntroOnce(id: string) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    let alive = true;
    getSeenTips()
      .then((list) => alive && setShow(!list.includes(`intro.${id}`)))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [id]);
  return { show, seen: () => markTipSeen(`intro.${id}`).catch(() => undefined) };
}

export function WoodTitle({ text }: { text: string }) {
  return (
    <Text style={styles.title} accessibilityRole="header">
      {noEmoji(text)}
    </Text>
  );
}

export function WoodText({ text, small, muted }: { text: string; small?: boolean; muted?: boolean }) {
  return <Text style={[small ? styles.small : styles.body, muted && styles.muted]}>{noEmoji(text)}</Text>;
}

/** Regeln Zeile für Zeile (Text mit \n), jede mit einem kleinen Punkt statt Emoji. */
export function WoodRules({ text }: { text: string }) {
  const lines = noEmoji(text)
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  return (
    <View style={styles.rules}>
      {lines.map((line) => (
        <View key={line} style={styles.rule}>
          <View style={styles.dot} />
          <Text style={styles.ruleText}>{line}</Text>
        </View>
      ))}
    </View>
  );
}

/** Grüne Pille wie „Neuer Rekord“ am Rundenende. */
export function WoodPill({ text }: { text: string }) {
  return (
    <View style={styles.pill}>
      <Text style={styles.pillText} numberOfLines={3}>
        {noEmoji(text)}
      </Text>
    </View>
  );
}

/** Knopf aus Holz (Nebenknopf) oder blau (Hauptknopf, wie „SPIELEN“). */
export function WoodButton({
  title,
  onPress,
  disabled,
  blue,
  icon,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  blue?: boolean;
  icon?: ComponentProps<typeof FontAwesome>["name"];
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={() => {
        tapHaptic();
        onPress();
      }}
      style={({ pressed }) => [styles.button, blue && styles.buttonBig, disabled && styles.disabled, pressed && styles.pressed]}
    >
      <Image source={blue ? ART.blue : ART.wood} contentFit="fill" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
      <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.buttonText, !blue && styles.woodText]}>
        {noEmoji(title)}
      </Text>
      {icon ? <FontAwesome name={icon} size={16} color={blue ? "#FFFFFF" : WOOD_INK} /> : null}
    </Pressable>
  );
}

/** „Das solltest du dir merken“: Gegenstand + richtige Tonne, ohne Emoji. */
export function WoodLearn({ items }: { items: Item[] }) {
  const { t, itemName } = useI18n();
  if (items.length === 0) return null;
  return (
    <View style={styles.learn}>
      <Text style={styles.ruleText}>{noEmoji(t("duel.learn"))}</Text>
      {items.map((it) => {
        const bin = getBinByCategory(it.category);
        return (
          <View key={it.name} style={styles.learnRow}>
            <Text style={[styles.small, styles.flex]}>{itemName(it)}</Text>
            {bin && (
              <View style={[styles.binTag, { backgroundColor: bin.colorLight }]}>
                <Text style={styles.binText}>{t(bin.labelKey)}</Text>
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: "Fredoka_700Bold", fontSize: 26, lineHeight: 32, color: WOOD_INK, textAlign: "center" },
  body: { fontFamily: "Fredoka_600SemiBold", fontSize: 17, lineHeight: 22, color: WOOD_INK, textAlign: "center" },
  small: { fontFamily: "Fredoka_600SemiBold", fontSize: 14, lineHeight: 19, color: WOOD_INK, textAlign: "center" },
  muted: { color: MUTED },
  rules: { gap: 6, alignSelf: "stretch" },
  rule: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 8, backgroundColor: "#B98A55" },
  ruleText: { flex: 1, fontFamily: "Fredoka_600SemiBold", fontSize: 16, lineHeight: 22, color: WOOD_INK },
  pill: { alignSelf: "center", paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: GREEN },
  pillText: { fontFamily: "Fredoka_700Bold", fontSize: 14, lineHeight: 19, color: "#FFFFFF", textAlign: "center" },
  button: { height: 52, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 18, paddingBottom: 4 },
  buttonBig: { height: 60 },
  buttonText: {
    flexShrink: 1,
    fontFamily: "Fredoka_700Bold",
    fontSize: 19,
    color: "#FFFFFF",
    textShadowColor: "#1D4470",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 0,
  },
  woodText: { fontSize: 17, color: WOOD_INK, textShadowColor: "transparent" },
  disabled: { opacity: 0.5 },
  pressed: { transform: [{ scale: 0.96 }] },
  learn: { alignSelf: "stretch", gap: 6, paddingTop: 4 },
  learnRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  flex: { flex: 1, textAlign: "left" },
  binTag: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 2 },
  binText: { fontFamily: "Fredoka_600SemiBold", fontSize: 13, color: "#1A1A1A" },
});
