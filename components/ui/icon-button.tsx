import { Feather } from "@expo/vector-icons";
import { type ComponentProps } from "react";
import { Pressable, type StyleProp, StyleSheet, type ViewStyle } from "react-native";

import { TOUCH_MIN } from "@/constants/theme";

import { press, tapHaptic } from "./press";

/** Icon-Knopf (48×48) im Holz-Look wie Zurück/Aktualisieren (Nutzer, 14.12.). Label ist Pflicht – für Screenreader. */
export function IconButton({
  icon,
  label,
  onPress,
  style,
  subtle,
}: {
  icon: ComponentProps<typeof Feather>["name"];
  label: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  /** Im Spiel (Nutzer, 14.12.): kleiner, durchscheinend, ohne dicke Kante – lenkt nicht von der Szene ab. */
  subtle?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        tapHaptic();
        onPress();
      }}
      hitSlop={subtle ? 10 : 6}
      style={({ pressed }) => [styles.base, subtle && styles.subtle, pressed && styles.down, pressed && press.pressed, style]}
    >
      <Feather name={icon} size={subtle ? 20 : 22} color="#FFF1D6" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    width: TOUCH_MIN,
    height: TOUCH_MIN,
    borderRadius: 14,
    borderWidth: 2,
    borderBottomWidth: 5,
    borderColor: "#5A3517",
    backgroundColor: "#A0683A",
    alignItems: "center",
    justifyContent: "center",
  },
  subtle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: "rgba(255,241,214,0.45)",
    backgroundColor: "rgba(90,53,23,0.55)",
  },
  down: { backgroundColor: "#8A5830" },
});
