import { Feather } from "@expo/vector-icons";
import { type ComponentProps } from "react";
import {
  Pressable,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";

import { Radius, Spacing, TOUCH_MIN } from "@/constants/theme";

import { AppText } from "./app-text";
import { press, tapHaptic } from "./press";

type Variant = "primary" | "secondary" | "ghost";

export type ButtonProps = {
  title: string;
  onPress: () => void;
  variant?: Variant;
  size?: "md" | "lg";
  icon?: ComponentProps<typeof Feather>["name"];
  iconPosition?: "start" | "end";
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
};

const LOOK = {
  primary: { bg: "#3E86D6", down: "#3577C2", edge: "#1D4E85", fg: "#FFFFFF" },
  secondary: { bg: "#FBE7C6", down: "#F0D6A8", edge: "#A0683A", fg: "#5A3517" },
  ghost: { bg: "transparent", down: "rgba(122,74,36,0.12)", edge: "transparent", fg: "#7A4A24" },
} as const;

export function Button({
  title,
  onPress,
  variant = "primary",
  size = "md",
  icon,
  iconPosition = "start",
  accessibilityHint,
  style,
  disabled,
}: ButtonProps) {
  // Holz-Look (Nutzer, 14.12.): Hauptknopf blau wie „SPIELEN“, zweiter Knopf Pergament mit Holzrand
  const look = LOOK[variant];
  const fg = look.fg;

  const iconEl = icon ? (
    <Feather name={icon} size={size === "lg" ? 22 : 18} color={fg} />
  ) : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        tapHaptic();
        onPress();
      }}
      style={({ pressed }) => [
        styles.base,
        size === "lg" && styles.lg,
        { backgroundColor: pressed ? look.down : look.bg },
        // Spielstil: dunklere Unterkante, beim Drücken sinkt der Knopf ein
        variant !== "ghost" && {
          borderWidth: 2,
          borderColor: look.edge,
          borderBottomWidth: pressed ? 2 : 5,
        },
        pressed && (size === "lg" ? press.pressedLarge : press.pressed),
        disabled && styles.disabled,
        style,
      ]}
    >
      <View style={styles.row}>
        {iconPosition === "start" && iconEl}
        <AppText
          variant={size === "lg" ? "heading" : "label"}
          color={fg}
          numberOfLines={1}
          style={styles.text}
        >
          {title}
        </AppText>
        {iconPosition === "end" && iconEl}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: TOUCH_MIN,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  lg: { minHeight: 60, borderRadius: Radius.xl },
  row: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  disabled: { opacity: 0.5 },
  text: { fontFamily: "Fredoka_700Bold" },
});
