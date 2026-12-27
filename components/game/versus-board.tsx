// Datei: components/game/versus-board.tsx — eine Tafel oben für die Online-Läufe
//
// Nutzer (26.12.): statt verstreuter Fenster eine einheitliche Tafel im Pergament-Holz-Look –
// und nur, was der Modus wirklich braucht (sonst verwirrt es):
//   Survival: nur die Punkte · Zeit-Sprint: Punkte + Restzeit · Ghost-Rennen: Du + Fortschritt + Ghost.
//   Kampagne (Nutzer 27.12.): Richtig + Wurf/Zeit (Boss: In Folge + Würfe übrig).
// Gleich breite Felder, oben klein die Beschriftung, darunter groß der Wert.
// Die Uhr zeichnet sich selbst neu (nicht die ganze Runde).

import { type ReactNode, useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";

import { useAppSettings } from "@/providers/app-settings";

const INK = "#5A3517";
const SOFT = "#8A6440";
const WARN = "#D8432F";

/** Hüpft kurz, wenn sich `value` ändert (nativ animiert). */
function usePop(value: number) {
  const { reduceMotion } = useAppSettings();
  const [scale] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reduceMotion || value === 0) return;
    scale.setValue(1.35);
    Animated.timing(scale, { toValue: 1, duration: 260, easing: Easing.out(Easing.back(2)), useNativeDriver: true }).start();
  }, [scale, reduceMotion, value]);
  return scale;
}

function Cell({ caption, children, label }: { caption: string; children: ReactNode; label: string }) {
  return (
    <View style={styles.cell} accessible accessibilityLabel={label}>
      <Text allowFontScaling={false} numberOfLines={1} style={styles.caption}>
        {caption}
      </Text>
      {children}
    </View>
  );
}

function NumberCell({
  caption,
  value,
  goal,
  color = INK,
  pop,
}: {
  caption: string;
  value: number;
  /** Ziel dahinter („3/7“), klein. */
  goal?: number;
  color?: string;
  pop?: boolean;
}) {
  const scale = usePop(pop ? value : 0);
  return (
    <Cell caption={caption} label={goal === undefined ? `${caption}: ${value}` : `${caption}: ${value} / ${goal}`}>
      <Animated.Text allowFontScaling={false} numberOfLines={1} style={[styles.value, { color, transform: [{ scale }] }]}>
        {value}
        {goal === undefined ? null : <Text style={styles.goal}>/{goal}</Text>}
      </Animated.Text>
    </Cell>
  );
}

function TextCell({ caption, value, color = INK }: { caption: string; value: string; color?: string }) {
  return (
    <Cell caption={caption} label={`${caption}: ${value}`}>
      <Text allowFontScaling={false} numberOfLines={1} style={[styles.value, { color }]}>
        {value}
      </Text>
    </Cell>
  );
}

/** Restzeit; die letzten 5 s rot. */
function TimeCell({ caption, since, stop, total }: { caption: string; since: number | null; stop: number | null; total: number }) {
  const [now, setNow] = useState(() => since ?? 0);
  const ms = since === null ? 0 : Math.max(0, (stop ?? now) - since);
  const shown = Math.max(0, Math.ceil((total - ms) / 1000));
  const done = since === null || stop !== null || shown === 0;
  useEffect(() => {
    if (done) return;
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, [done]);
  return <TextCell caption={caption} value={`${shown} s`} color={since !== null && shown <= 5 ? WARN : INK} />;
}

/** Kurze Jubel-Zeile (z. B. Überholen): ploppt auf, steht kurz, blendet aus – volle Breite, eine Zeile. */
export function Cheer({ text }: { text: string }) {
  const { reduceMotion } = useAppSettings();
  const [k] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.sequence([
      Animated.timing(k, { toValue: 1, duration: reduceMotion ? 120 : 260, easing: Easing.out(Easing.back(2)), useNativeDriver: true }),
      Animated.delay(1100),
      Animated.timing(k, { toValue: 2, duration: 300, useNativeDriver: true }),
    ]).start();
  }, [k, reduceMotion]);
  const opacity = k.interpolate({ inputRange: [0, 0.5, 1, 2], outputRange: [0, 1, 1, 0] });
  const scale = reduceMotion ? 1 : k.interpolate({ inputRange: [0, 1, 2], outputRange: [0.6, 1, 1] });
  return (
    <Animated.View style={[styles.cheer, { opacity, transform: [{ scale }] }]} accessibilityLiveRegion="polite">
      <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={styles.cheerText}>
        {text}
      </Text>
    </Animated.View>
  );
}

export function VersusBoard({
  me,
  meLabel,
  meGoal,
  clock,
  progress,
  ghost,
  extra,
}: {
  me: number;
  meLabel: string;
  /** Kampagne: Ziel der Station („3/7“). */
  meGoal?: number;
  /** Zeit-Sprint: Restzeit. */
  clock?: { label: string; since: number | null; stop: number | null; total: number };
  /** Ghost-Rennen: Fortschritt („3/10“). */
  progress?: { label: string; value: string };
  /** Ghost-Rennen: Punkte des Ghosts (null = noch nicht gestartet). */
  ghost?: { name: string; score: number | null };
  /** Weitere Felder (Kampagne: Wurf „3/10“, Restzeit, Würfe übrig); warn = rot. */
  extra?: { label: string; value: string; warn?: boolean }[];
}) {
  const single = !clock && !progress && !ghost && !extra?.length;
  return (
    <View style={[styles.board, single ? styles.single : styles.wide]}>
      <NumberCell caption={meLabel} value={me} goal={meGoal} pop />
      {clock ? (
        <>
          <View style={styles.rule} />
          <TimeCell caption={clock.label} since={clock.since} stop={clock.stop} total={clock.total} />
        </>
      ) : null}
      {progress ? (
        <>
          <View style={styles.rule} />
          <TextCell caption={progress.label} value={progress.value} />
        </>
      ) : null}
      {extra?.map((c) => (
        <View key={c.label} style={styles.pair}>
          <View style={styles.rule} />
          <TextCell caption={c.label} value={c.value} color={c.warn ? WARN : INK} />
        </View>
      ))}
      {ghost ? (
        <>
          <View style={styles.rule} />
          {ghost.score === null ? (
            <TextCell caption="👻" value={ghost.name} color={SOFT} />
          ) : (
            <NumberCell caption={`👻 ${ghost.name}`} value={ghost.score} color={SOFT} />
          )}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: "row", flexShrink: 1 },
  goal: { fontSize: 17, color: "#6E4A28" },
  // Wie die Pergament-Schilder der Runde (hud.tsx „wood“), nur als eine Tafel
  board: {
    flexDirection: "row",
    alignItems: "stretch",
    paddingVertical: 4,
    paddingHorizontal: 4,
    borderRadius: 18,
    backgroundColor: "rgba(251,231,198,0.85)",
    borderColor: "rgba(122,74,36,0.5)",
    borderWidth: 1.5,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  wide: { flexShrink: 1 },
  single: { minWidth: 96, paddingHorizontal: 14 },
  cell: { minWidth: 64, flexShrink: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  rule: { width: 1, marginVertical: 6, backgroundColor: "rgba(122,74,36,0.25)" },
  caption: { fontFamily: "Fredoka_600SemiBold", fontSize: 11, color: SOFT },
  value: { fontFamily: "Fredoka_700Bold", fontSize: 21, lineHeight: 25, color: INK, fontVariant: ["tabular-nums"] },
  cheer: {
    maxWidth: "100%",
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 14,
    backgroundColor: "#2C70C4",
    borderColor: "#1D4470",
    borderWidth: 1.5,
  },
  cheerText: { fontFamily: "Fredoka_700Bold", fontSize: 17, color: "#FFFFFF" },
});
