// Datei: components/ui/wood.tsx — Bausteine im neuen Holz-Look (wie Einstellungen, Regal, Online):
// Pergament-Karte mit Holzrahmen und Holz-Reiter. Für lange Listen, auf denen ein gestrecktes Brett-Bild verzerren würde.

import { type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { tapHaptic } from "@/components/ui/press";
import { sfx } from "@/utils/sfx";

export const WOOD_COLORS = {
  parchment: "#FBE7C6",
  parchmentDark: "#F0D6A8",
  wood: "#A0683A",
  woodDark: "#7A4A24",
  ink: "#5A3517",
  inkSoft: "#8A6440",
  blue: "#3E86D6",
  blueDark: "#245A9C",
  green: "#56C23F",
};

/** Pergament-Fläche in Holzrahmen (unten dicker: wirkt wie ein Brett mit Kante). */
export function WoodCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/** Fuge zwischen Zeilen einer Karte. */
export const woodDivider = { borderTopWidth: 2, borderTopColor: "rgba(122,74,36,0.22)" } as const;

/** Reiter in einer Holzrille; gewählter Reiter ist ein blauer Knopf wie im Online-Bereich. */
export function WoodTabs<T extends string>({
  value,
  options,
  onChange,
  small,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  small?: boolean;
}) {
  return (
    <View style={[styles.tabs, small && styles.tabsSmall]} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (on) return;
              sfx("tap");
              tapHaptic();
              onChange(o.value);
            }}
            style={({ pressed }) => [styles.tab, small && styles.tabSmall, on && styles.tabOn, pressed && styles.pressed]}
          >
            {/* kleine Reiter: Breite aus dem Text (Web kürzt sonst mit „…“) */}
            <Text numberOfLines={small ? undefined : 1} adjustsFontSizeToFit={!small} style={[styles.tabText, small && styles.tabTextSmall, on && styles.tabTextOn]}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Knopf im Online-Blau (wie „Spielen“); `plain` = nur Schrift (z. B. „Abbrechen“). */
export function WoodButton({
  title,
  onPress,
  plain,
  icon,
  style,
}: {
  title: string;
  onPress: () => void;
  plain?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={() => {
        sfx("tap");
        tapHaptic();
        onPress();
      }}
      style={({ pressed }) => [plain ? styles.plainButton : styles.button, pressed && styles.pressed, style]}
    >
      {icon}
      <Text numberOfLines={1} style={plain ? styles.plainText : styles.buttonText}>
        {title}
      </Text>
    </Pressable>
  );
}

export const woodText = StyleSheet.create({
  title: { fontFamily: "Fredoka_700Bold", fontSize: 18, color: WOOD_COLORS.ink },
  body: { fontFamily: "Fredoka_600SemiBold", fontSize: 15, lineHeight: 20, color: WOOD_COLORS.ink },
  muted: { fontFamily: "Fredoka_600SemiBold", fontSize: 13, lineHeight: 17, color: WOOD_COLORS.inkSoft },
  /** Heller Text direkt auf der Wiese (mit Schatten lesbar). */
  onGrass: {
    fontFamily: "Fredoka_600SemiBold",
    fontSize: 14,
    lineHeight: 19,
    color: "#FFFFFF",
    textAlign: "center",
    textShadowColor: "rgba(60,36,14,0.85)",
    textShadowRadius: 4,
    textShadowOffset: { width: 0, height: 1 },
  },
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: WOOD_COLORS.parchment,
    borderRadius: 18,
    borderWidth: 4,
    borderBottomWidth: 7,
    borderColor: WOOD_COLORS.wood,
    borderBottomColor: WOOD_COLORS.woodDark,
    paddingHorizontal: 16,
    paddingVertical: 12,
    overflow: "hidden",
  },
  tabs: {
    flexDirection: "row",
    gap: 6,
    padding: 5,
    borderRadius: 16,
    backgroundColor: WOOD_COLORS.woodDark,
    borderBottomWidth: 3,
    borderBottomColor: "#4A2B14",
  },
  tabsSmall: { alignSelf: "flex-start", padding: 4, borderRadius: 14 },
  tab: { flex: 1, minHeight: 42, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  tabSmall: { flex: 0, minWidth: 122, minHeight: 34, paddingHorizontal: 14 },
  tabOn: { backgroundColor: WOOD_COLORS.blue, borderBottomWidth: 4, borderBottomColor: WOOD_COLORS.blueDark },
  tabText: { fontFamily: "Fredoka_700Bold", fontSize: 16, color: "#F3DDB8" },
  tabTextSmall: { fontSize: 14 },
  tabTextOn: { color: "#FFFFFF" },
  pressed: { transform: [{ scale: 0.96 }] },
  button: {
    minHeight: 48,
    paddingHorizontal: 20,
    borderRadius: 14,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: WOOD_COLORS.blue,
    borderWidth: 2,
    borderColor: "#1D4E85",
    borderBottomWidth: 5,
  },
  buttonText: { fontFamily: "Fredoka_700Bold", fontSize: 17, color: "#FFFFFF" },
  plainButton: { minHeight: 44, paddingHorizontal: 14, alignItems: "center", justifyContent: "center" },
  plainText: { fontFamily: "Fredoka_700Bold", fontSize: 16, color: WOOD_COLORS.inkSoft },
});
