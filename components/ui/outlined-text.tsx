// Datei: components/ui/outlined-text.tsx — Schrift mit dunkler Kontur (wie auf den Holzschildern des neuen Looks)

import { StyleSheet, View } from "react-native";

import { AppText } from "@/components/ui/app-text";

export function Outlined({ text, style, width, outline = "#3A2210" }: { text: string; style: object; width: number; outline?: string }) {
  const offsets: [number, number][] = [
    [-width, 0], [width, 0], [0, -width], [0, width],
    [-width, -width], [width, -width], [-width, width], [width, width],
  ];
  return (
    <View>
      {offsets.map(([x, y], i) => (
        <AppText
          key={i}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={[style, styles.outline, { color: outline, transform: [{ translateX: x }, { translateY: y }] }]}
          accessibilityElementsHidden
          importantForAccessibility="no"
        >
          {text}
        </AppText>
      ))}
      <AppText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={style}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  outline: { position: "absolute", left: 0, right: 0, textShadowColor: "transparent", textAlign: "center" },
});
