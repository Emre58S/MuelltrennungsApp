// Datei: components/game/backyard-hud.tsx — Kopfzeile und „Treffer!“ im neuen Entwurfs-Look
//
// Holz-Look wie Startschirm, Pfad und Online (Nutzer, 13.12.): Holzknopf zum Schließen, Holzbrett mit dem
// Level, rechts die Versuche mit den Sternen; unten der Gegenstand auf einem Holzbrett.

import { Image } from "expo-image";
import { type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { tapHaptic } from "@/components/ui/press";
import { useI18n } from "@/providers/app-settings";

/** Holzknopf aus dem Online-Entwurf (288 × 136), dehnbar. */
const WOOD = require("@/assets/online/entwurf/knopf-holz.png");
/** Schrift auf Holz. */
const INK = "#4A2B14";

/** Inhalt auf einem Holzbrett. */
function Wood({ style, children }: { style: object; children: ReactNode }) {
  return (
    <View style={style}>
      <Image source={WOOD} contentFit="fill" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
      {children}
    </View>
  );
}

export function BackyardHud({
  title,
  attempt,
  stars,
  onExit,
  total,
  streak = 0,
  task,
}: {
  title: string;
  /** Aufgabe eines Hinterhof-Levels unter dem Titel. */
  task?: string;
  attempt: number;
  /** Serie (Test-Level 2): Zahl der Würfe insgesamt – statt „höchstens 3 Versuche“. */
  total?: number;
  /** Treffer in Folge; ab 2 als Flammen-Schild unter dem Titel. */
  streak?: number;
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
        <Image source={WOOD} contentFit="fill" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
        <Text allowFontScaling={false} style={styles.closeText}>
          ✕
        </Text>
      </Pressable>
      <Wood style={styles.title}>
        <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={styles.titleText}>
          {title}
        </Text>
      </Wood>
      {task ? (
        <View pointerEvents="none" style={styles.streakPos}>
          <Wood style={styles.streak}>
            <Text allowFontScaling={false} numberOfLines={2} adjustsFontSizeToFit style={styles.taskText}>
              {task}
            </Text>
          </Wood>
        </View>
      ) : null}
      {streak >= 2 && (
        <View pointerEvents="none" style={styles.streakPos}>
          <Wood style={styles.streak}>
            <Text allowFontScaling={false} style={styles.streakText}>
              {`🔥 ${t("juice.streak", { n: streak })}`}
            </Text>
          </Wood>
        </View>
      )}
      <View style={styles.side}>
        <Wood style={styles.tries}>
          <Text allowFontScaling={false} style={styles.triesLabel}>
            {total ? t("juice.throws") : t("trick.tries")}
          </Text>
          {/* Bis zum 3. Versuch zählt der Stern „höchstens 3“, danach nur noch die Zahl */}
          <Text allowFontScaling={false} style={styles.triesValue}>
            {total ? `${shown} / ${total}` : shown <= 3 ? `${shown} / 3` : shown}
          </Text>
        </Wood>
        <Text allowFontScaling={false} style={styles.stars}>
          {[1, 2, 3].map((n) => (n <= stars ? "★" : "☆")).join(" ")}
        </Text>
      </View>
    </View>
  );
}

/** Holzbrett unten mit dem Namen des Gegenstands. */
export function ItemPill({ text, hint, bottom }: { text: string; /** Wurf-Hinweis, bis zum ersten Wurf. */ hint?: string; bottom: number }) {
  return (
    <View pointerEvents="none" style={[styles.itemRow, { bottom }]}>
      <Wood style={styles.item}>
        <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={styles.itemText}>
          {text}
        </Text>
        {hint ? (
          <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={styles.itemHint}>
            {hint}
          </Text>
        ) : null}
      </Wood>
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
  taskText: { fontFamily: "Fredoka_600SemiBold", fontSize: 14, lineHeight: 18, color: "#4A2B14", textAlign: "center", maxWidth: 200 },
  row: { flex: 1, flexDirection: "row", alignItems: "flex-start", gap: 10 },
  close: { width: 56, height: 50, alignItems: "center", justifyContent: "center", paddingBottom: 3 },
  pressed: { transform: [{ scale: 0.94 }] },
  closeText: { fontSize: 22, fontWeight: "800", color: INK },
  title: { flex: 1, height: 52, justifyContent: "center", paddingHorizontal: 18, paddingBottom: 3 },
  titleText: { fontFamily: "Fredoka_700Bold", fontSize: 18, color: INK, textAlign: "center" },
  side: { alignItems: "center" },
  streakPos: { position: "absolute", left: 0, top: 62 },
  streak: { paddingHorizontal: 18, paddingTop: 7, paddingBottom: 10 },
  streakText: { fontFamily: "Fredoka_700Bold", fontSize: 16, color: INK },
  tries: { minWidth: 86, alignItems: "center", paddingHorizontal: 12, paddingTop: 5, paddingBottom: 8 },
  triesLabel: { fontFamily: "Fredoka_600SemiBold", fontSize: 12, color: "#7A5434" },
  triesValue: { fontFamily: "Fredoka_700Bold", fontSize: 22, color: INK },
  stars: { marginTop: 2, fontSize: 20, color: "#FFC12E", textShadowColor: "#5A3517", textShadowRadius: 3 },
  itemRow: { position: "absolute", left: 24, right: 24, alignItems: "center" },
  // Dezent (Nutzer, 14.12.): kleineres Brett, damit Boden und Gegenstand frei bleiben
  item: { paddingHorizontal: 24, paddingTop: 6, paddingBottom: 9, opacity: 0.92 },
  itemText: { fontFamily: "Fredoka_700Bold", fontSize: 16, color: INK, textAlign: "center" },
  itemHint: { fontFamily: "Fredoka_600SemiBold", fontSize: 12, color: "#7A5434", textAlign: "center" },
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
