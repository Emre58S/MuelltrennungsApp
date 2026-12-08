// Datei: components/game/backyard-hud.tsx — Kopfzeile und „Treffer!“ im neuen Entwurfs-Look
//
// Creme-Knopf zum Schließen, dunkelblaues Schild mit dem Level, rechts die
// Versuche mit den Sternen. Farben und Schrift wie auf dem Startschirm.

import { Pressable, StyleSheet, Text, View } from "react-native";

import { tapHaptic } from "@/components/ui/press";
import { useI18n } from "@/providers/app-settings";

const NAVY = "#3E4D72";
const NAVY_DARK = "#232E4B";

export function BackyardHud({
  title,
  attempt,
  stars,
  onExit,
}: {
  title: string;
  attempt: number;
  /** Erreichte Sterne dieses Versuchs (0 solange offen). */
  stars: number;
  onExit: () => void;
}) {
  const { t } = useI18n();
  const shown = Math.max(attempt, 1);
  return (
    <View pointerEvents="box-none" style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("common.close")}
        hitSlop={8}
        onPress={() => {
          tapHaptic();
          onExit();
        }}
        style={({ pressed }) => [styles.close, pressed && styles.pressed]}
      >
        <Text allowFontScaling={false} style={styles.closeText}>
          ✕
        </Text>
      </Pressable>
      <View style={styles.title}>
        <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={styles.titleText}>
          {title}
        </Text>
      </View>
      <View style={styles.side}>
        <View style={styles.tries}>
          <Text allowFontScaling={false} style={styles.triesLabel}>
            {t("trick.tries")}
          </Text>
          {/* Bis zum 3. Versuch zählt der Stern „höchstens 3“, danach nur noch die Zahl */}
          <Text allowFontScaling={false} style={styles.triesValue}>
            {shown <= 3 ? `${shown} / 3` : shown}
          </Text>
        </View>
        <Text allowFontScaling={false} style={styles.stars}>
          {[1, 2, 3].map((n) => (n <= stars ? "★" : "☆")).join(" ")}
        </Text>
      </View>
    </View>
  );
}

/** Dunkelblaues Schild unten mit dem Namen des Gegenstands. */
export function ItemPill({ text, hint, bottom }: { text: string; /** Wurf-Hinweis, bis zum ersten Wurf. */ hint?: string; bottom: number }) {
  return (
    <View pointerEvents="none" style={[styles.itemRow, { bottom }]}>
      <View style={styles.item}>
        <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={styles.itemText}>
          {text}
        </Text>
        {hint ? (
          <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={styles.itemHint}>
            {hint}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** Grünes Schild nach einem Treffer. */
export function HitSign() {
  const { t } = useI18n();
  return (
    <View pointerEvents="none" style={styles.hitRow}>
      <View style={styles.hit}>
        <Text allowFontScaling={false} style={styles.hitText}>
          {t("trick.hit")}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: "row", alignItems: "flex-start", gap: 10 },
  close: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFF8E6",
    borderBottomWidth: 5,
    borderColor: "#CFBB8C",
  },
  pressed: { transform: [{ scale: 0.94 }] },
  closeText: { fontSize: 24, fontWeight: "800", color: NAVY },
  title: {
    flex: 1,
    height: 48,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: NAVY,
    borderBottomWidth: 5,
    borderColor: NAVY_DARK,
  },
  titleText: { fontFamily: "Fredoka_600SemiBold", fontSize: 18, color: "#FFFFFF", textAlign: "center" },
  side: { alignItems: "center" },
  tries: {
    minWidth: 82,
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 16,
    backgroundColor: NAVY,
    borderBottomWidth: 5,
    borderColor: NAVY_DARK,
  },
  triesLabel: { fontFamily: "Fredoka_600SemiBold", fontSize: 12, color: "#DDE3F2" },
  triesValue: { fontFamily: "Fredoka_700Bold", fontSize: 22, color: "#FFFFFF" },
  stars: { marginTop: 2, fontSize: 20, color: "#FFC12E", textShadowColor: NAVY_DARK, textShadowRadius: 3 },
  itemRow: { position: "absolute", left: 24, right: 24, alignItems: "center" },
  item: {
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 22,
    backgroundColor: NAVY,
    borderBottomWidth: 5,
    borderColor: NAVY_DARK,
  },
  itemText: { fontFamily: "Fredoka_600SemiBold", fontSize: 18, color: "#FFFFFF", textAlign: "center" },
  itemHint: { fontFamily: "Fredoka_600SemiBold", fontSize: 13, color: "#DDE3F2", textAlign: "center" },
  hitRow: { position: "absolute", left: 0, right: 0, top: "56%", alignItems: "center" },
  hit: {
    paddingHorizontal: 30,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: "#56C23F",
    borderWidth: 3,
    borderBottomWidth: 7,
    borderColor: "#FFFFFF",
    transform: [{ rotate: "-3deg" }],
  },
  hitText: { fontFamily: "Fredoka_700Bold", fontSize: 30, color: "#FFFFFF" },
});
