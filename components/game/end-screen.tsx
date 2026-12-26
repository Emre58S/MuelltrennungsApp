// Datei: components/game/end-screen.tsx
// Rundenende nach dem Peak-End-Prinzip: zuerst das Positive (Lob, Punkte,
// Bestwert, Level-Fortschritt), dann eine kurze Lern-Zusammenfassung (Fehler
// antippen → Fakt), dann „Nochmal“. Tagesaufgabe: Ergebnis teilen.
// Kampagnen-Station: Sterne nach dem Ziel der Station, „Nächste Station“.
// Aussehen: components/game/result-screen.tsx (neuer Entwurf).

import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useLayoutEffect, useState } from "react";
import { Animated, Easing, Pressable, Share, StyleSheet, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { press, tapHaptic } from "@/components/ui/press";
import { ResultScreen } from "@/components/game/result-screen";
import { type Item } from "@/constants/items";
import { Radius, Spacing } from "@/constants/theme";
import { type BinDef } from "@/game/bins";
import { introExamples, type Station, stationStars } from "@/game/campaign";
import { MISSION_XP } from "@/game/missions";
import { type HitResult, type Stats } from "@/game/logic";
import { useAppSettings, useAppTheme, useI18n } from "@/providers/app-settings";
import { type Board, fetchBoard, leaderboardReady } from "@/utils/leaderboard";
import { sfx } from "@/utils/sfx";
import { getLevelProgress, todayKey } from "@/utils/storage";

export type Mistake = { item: Item; bin: BinDef };

/** Schrift auf der Creme-Karte (auch im dunklen Design). */
const INK = "#33303F";
const SOFT = "#6F6B7D";
const LINK = "#1B6FE0";

const SHARE_BOX: Record<HitResult, string> = { perfect: "⭐", correct: "🟩", wrong: "🟥" };

/** Eigener Platz in der Rangliste nach der Runde (null = offline/keiner).
 *  Kurz warten: das Ergebnis wird gerade erst eingereicht. */
function useBoardPlace(board: Board | undefined, score: number): number | null {
  const [place, setPlace] = useState<number | null>(null);
  useEffect(() => {
    if (!board || !leaderboardReady || score <= 0) return;
    let active = true;
    const timer = setTimeout(() => {
      fetchBoard(board, 1)
        .then((r) => active && setPlace(r.me?.rank ?? null))
        .catch(() => undefined);
    }, 900);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [board, score]);
  return place;
}

export function EndScreen({
  title,
  stats,
  startXp,
  xpEarned,
  missionsDone = 0,
  chestEarned = false,
  rewardText,
  newBest,
  mistakes,
  daily,
  station,
  results,
  onAgain,
  onNext,
  onMenu,
  board,
  newBins = [],
  newItems = [],
  online,
}: {
  title: string;
  stats: Stats;
  /** XP vor der Runde (für die Level-Leiste). */
  startXp: number;
  xpEarned: number;
  /** In dieser Runde geschaffte Tagesmissionen (je MISSION_XP, schon in xpEarned). */
  missionsDone?: number;
  /** In dieser Runde eine Truhe verdient (öffnen im Pfad). */
  chestEarned?: boolean;
  /** Neu freigeschaltete Belohnung (z. B. „🎁 Neue Wurfspur: Gold!“). */
  rewardText?: string;
  newBest: boolean;
  mistakes: Mistake[];
  /** Tagesaufgabe: eigener Titel + Teilen. */
  daily: boolean;
  /** Kampagnen-Station: Sterne nach deren Ziel, Weiter zur nächsten. */
  station?: Station;
  /** Ergebnis pro Wurf (für die Teilen-Kästchen). */
  results: HitResult[];
  onAgain: () => void;
  /** Nächste Station (nur mit `station`, wenn es eine gibt). */
  onNext?: () => void;
  onMenu: () => void;
  /** Rangliste dieser Runde: zeigt den eigenen Platz (falls online). */
  board?: Board;
  /** Gerade freigeschaltete Tonnen (erster Boss-Sieg öffnet die nächste Welt). */
  newBins?: BinDef[];
  /** Zum ersten Mal richtig sortiert → neu im Sammelbuch. */
  newItems?: Item[];
  /** Solo „Gegen die Zeit“/„Ohne Fehler“: Online-Variante mit Rangliste anbieten. */
  online?: "sprint" | "survival";
}) {
  const { colors } = useAppTheme();
  const { t, formatNumber, itemName, itemFact, itemReason } = useI18n();
  const { reduceMotion } = useAppSettings();
  const place = useBoardPlace(board, stats.score);

  const [counter] = useState(
    () => new Animated.Value(reduceMotion ? stats.score : 0),
  );
  const [shown, setShown] = useState(reduceMotion ? stats.score : 0);
  const [open, setOpen] = useState<string | null>(null);
  /** Mehr als 4 Fehler: erst die ersten 4, auf Wunsch alle. */
  const [showAll, setShowAll] = useState(false);

  // Level-Leiste: von vorher nach nachher (bei Aufstieg bis zum Ende füllen)
  const before = getLevelProgress(startXp);
  const after = getLevelProgress(startXp + xpEarned);
  const leveledUp = after.level > before.level;
  const target = leveledUp ? 1 : after.progress;
  const [bar] = useState(() => new Animated.Value(reduceMotion ? target : before.progress));

  useEffect(() => {
    if (reduceMotion) return;
    // Punkte zählen hoch – kleiner Spannungsmoment
    const id = counter.addListener(({ value }) => setShown(Math.round(value)));
    Animated.timing(counter, {
      toValue: stats.score,
      duration: Math.min(1400, 400 + stats.score * 2),
      delay: 250,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    Animated.timing(bar, {
      toValue: target,
      duration: 900,
      delay: 500,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    return () => counter.removeListener(id);
  }, [counter, bar, target, stats.score, reduceMotion]);

  const share = () => {
    const values = { correct: stats.correct, total: stats.throws, score: stats.score };
    // Tagesaufgabe: mit Kästchen je Wurf
    const message =
      daily && results.length > 0
        ? t("game.end.shareText", { ...values, date: todayKey(), boxes: results.map((r) => SHARE_BOX[r]).join("") })
        : t("result.shareText", values);
    Share.share({ message }).catch(() => undefined);
  };

  const accuracy =
    stats.throws > 0 ? Math.round((stats.correct / stats.throws) * 100) : 0;
  // Sterne-Bewertung wie bei den Trickwürfen: 90 % → ★★★, 70 % → ★★, sonst ★.
  // Emoji und Überschrift folgen denselben Stufen, damit alles zusammenpasst.
  // Station: Sterne nach deren Ziel (wie gespeichert), 0 = noch nicht geschafft.
  const rating = station
    ? stationStars(station, stats)
    : stats.throws === 0 ? 0 : accuracy >= 90 ? 3 : accuracy >= 70 ? 2 : 1;
  const canGoOn = !!station && rating >= 1 && !!onNext;
  // Boss: es zählt die beste Serie; „Ohne Fehler“ endet beim ersten Fehler (richtig = Serie)
  const reached = station?.kind === "boss" ? stats.maxStreak : stats.correct;

  // Überschrift: nie strafend – ein Stern ist „Gut gemacht!“
  const heading = station
    ? t(
        rating >= 1
          ? "campaign.end.done"
          : reached >= station.goal - 2
            ? "campaign.end.almost"
            : "campaign.end.practice",
      )
    : daily
    ? t("game.end.dailyTitle")
    : rating >= 2 || newBest
      ? t("game.end.great")
      : rating === 1
        ? t("game.end.good")
        : title;

  // Jedes falsch sortierte Item nur einmal
  const unique = mistakes.filter(
    (m, i) => mistakes.findIndex((x) => x.item.name === m.item.name) === i,
  );

  // Erstes Häkchen: Ziel der Station bzw. wie viele richtig waren
  const goalRow = !station
    ? { done: stats.correct > 0, text: t("result.sorted", { n: stats.correct, total: stats.throws }) }
    : {
        done: rating >= 1,
        text:
          rating >= 1
            ? t(
                station.kind === "time"
                  ? "campaign.end.goalTime"
                  : station.kind === "survival" || station.kind === "boss"
                    ? "campaign.end.goalSurvival"
                    : "campaign.end.goal",
                { goal: station.goal, total: station.total },
              ).replace(" ✓", "")
            : t(
                station.kind === "survival" || station.kind === "boss"
                  ? "campaign.end.missingStreak"
                  : "campaign.end.missing",
                { n: station.goal - reached, best: reached },
              ),
      };
  const found =
    newItems.length === 1
      ? t("result.newItem", { name: itemName(newItems[0]) })
      : newItems.length > 1
        ? t("result.newItems", { n: newItems.length })
        : null;

  return (
    <ResultScreen
      title={heading}
      stars={station && rating === 0 ? null : rating}
      scoreLabel={t("result.yourPoints")}
      score={formatNumber(shown)}
      // zählt schon selbst hoch (shown)
      countUp={false}
      rows={[
        goalRow,
        { done: stats.maxStreak >= 2, text: t("result.streak", { n: stats.maxStreak }) },
        { done: stats.perfects > 0, text: t("result.perfects", { n: stats.perfects }) },
      ]}
      pill={[`+${xpEarned} ${t("common.xp")}`, found].filter(Boolean).join("  ·  ")}
      onHome={onMenu}
      homeLabel={t(station ? "campaign.end.path" : "game.end.menu")}
      onShare={stats.throws > 0 ? share : undefined}
      nextLabel={t(canGoOn ? "result.next" : "result.again")}
      nextIcon={canGoOn ? "play" : "rotate-ccw"}
      onNext={canGoOn ? onNext : onAgain}
    >
      {station?.kind === "boss" && rating === 0 && stats.throws < station.total && (
        // Boss vorzeitig beendet: sagen, warum – nicht strafend
        <AppText variant="label" color={SOFT} center>
          {t("campaign.end.bossEarly", { goal: station.goal })}
        </AppText>
      )}

      {newBest && (
        <View style={[styles.pill, { backgroundColor: colors.goldSoft }]}>
          <AppText variant="label" tone="onGoldSoft">
            🏆 {t("game.end.newBest")}
          </AppText>
        </View>
      )}

      {/* Platz in der Rangliste (antippen öffnet sie) */}
      {place !== null && (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t("game.end.rankA11y", { rank: place })}
          onPress={() => {
            tapHaptic();
            router.push("/rangliste");
          }}
          style={({ pressed }) => [styles.pill, styles.pillTap, { backgroundColor: colors.primarySoft }, pressed && press.pressed]}
        >
          <AppText variant="label" tone="onPrimarySoft">
            {place <= 3 ? ["🥇", "🥈", "🥉"][place - 1] : "📊"} {t("rank.place", { rank: place })} ›
          </AppText>
        </Pressable>
      )}

      {/* Level-Fortschritt */}
      <View
        style={styles.levelBox}
        accessible
        accessibilityLabel={`${t("game.end.level", { level: after.level })}${leveledUp ? `, ${t("game.end.levelUp")}` : ""}`}
      >
        <View style={styles.levelRow}>
          <AppText variant="label" color={INK}>
            {t("game.end.level", { level: after.level })}
          </AppText>
          {leveledUp && (
            <View style={[styles.levelUp, { backgroundColor: colors.goldSoft }]}>
              <AppText variant="caption" tone="onGoldSoft">
                ⬆ {t("game.end.levelUp")}
              </AppText>
            </View>
          )}
        </View>
        <View style={styles.levelTrack}>
          <Animated.View
            style={[
              styles.levelFill,
              {
                backgroundColor: leveledUp ? "#FFB300" : "#56C23F",
                width: bar.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }),
              },
            ]}
          />
        </View>
      </View>

      {missionsDone > 0 && (
        <AppText variant="label" color={INK} center>
          {missionsDone === 1
            ? t("mission.endDone", { xp: MISSION_XP })
            : t("mission.endDoneMany", { n: missionsDone, xp: missionsDone * MISSION_XP })}
        </AppText>
      )}
      {newBins.length > 0 && <NewBinCard bins={newBins} calm={reduceMotion} />}
      {chestEarned && (
        <AppText variant="label" color={INK} center>
          {t("chest.end")}
        </AppText>
      )}
      {rewardText && (
        <AppText variant="label" color={INK} center accessibilityLiveRegion="polite">
          {rewardText}
        </AppText>
      )}

      {unique.length > 0 && (
        <View style={styles.learned}>
          <AppText variant="bodyStrong" color={INK}>
            💡 {t("game.end.learned")}
          </AppText>
          <AppText variant="caption" color={SOFT}>
            {t("game.end.tapToLearn")}
          </AppText>
          {(showAll ? unique : unique.slice(0, 4)).map((m) => {
            const expanded = open === m.item.name;
            return (
              <Pressable
                key={m.item.name}
                style={({ pressed }) => [styles.learnItem, pressed && press.pressedLarge]}
                onPress={() => {
                  tapHaptic();
                  setOpen(expanded ? null : m.item.name);
                }}
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                accessibilityLabel={`${itemName(m.item)} → ${t(m.bin.labelKey)}`}
              >
                <View style={styles.learnRow}>
                  <AppText style={styles.rowEmoji}>{m.item.emoji}</AppText>
                  <AppText color={INK} style={styles.flex} numberOfLines={2}>
                    {itemName(m.item)}
                  </AppText>
                  <View style={[styles.binPill, { backgroundColor: m.bin.color }]}>
                    <AppText variant="caption" color={m.bin.onColor}>
                      {m.bin.icon} {t(m.bin.labelKey)}
                    </AppText>
                  </View>
                  <Feather name={expanded ? "chevron-up" : "chevron-down"} size={18} color={SOFT} />
                </View>
                {expanded && (
                  <AppText color={SOFT} style={styles.factText}>
                    {/* ohne Fakt: die kurze Begründung (sonst stünde hier nur die Zeile nochmal) */}
                    {itemFact(m.item) ?? itemReason(m.item) ?? `${itemName(m.item)} → ${m.bin.icon} ${t(m.bin.labelKey)}`}
                  </AppText>
                )}
              </Pressable>
            );
          })}
          {!showAll && unique.length > 4 && (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                tapHaptic();
                setShowAll(true);
              }}
              style={({ pressed }) => [styles.link, pressed && press.pressed]}
            >
              <AppText variant="label" color={LINK}>
                {t("game.end.moreMistakes", { n: unique.length - 4 })}
              </AppText>
            </Pressable>
          )}
        </View>
      )}

      {/* „Weiter“ führt zur nächsten Station – wiederholen geht hier */}
      {canGoOn && (
        <Pressable accessibilityRole="button" onPress={() => { tapHaptic(); onAgain(); }} style={({ pressed }) => [styles.link, pressed && press.pressed]}>
          <AppText variant="label" color={LINK}>
            ↻ {t("game.end.again")}
          </AppText>
        </Pressable>
      )}
      {online && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            tapHaptic();
            router.replace({ pathname: "/runde", params: { mode: online } });
          }}
          style={({ pressed }) => [styles.link, pressed && press.pressed]}
        >
          <AppText variant="label" color={LINK}>
            🌐 {t(online === "sprint" ? "game.end.onlineSprint" : "game.end.onlineSurvival")}
          </AppText>
        </Pressable>
      )}
    </ResultScreen>
  );
}

/** „Neue Tonne frei!“ – springt kurz auf (bei weniger Bewegung ruhig). */
function NewBinCard({ bins, calm }: { bins: BinDef[]; calm: boolean }) {
  const { t, itemName } = useI18n();
  const { colors } = useAppTheme();
  const [pop] = useState(() => new Animated.Value(calm ? 1 : 0.6));
  // Vor dem Zeichnen klein setzen – sonst blitzt die Karte einen Frame groß auf
  useLayoutEffect(() => {
    if (calm) return;
    Animated.spring(pop, { toValue: 1, friction: 4, delay: 1100, useNativeDriver: true }).start();
  }, [calm, pop]);
  // Kurzer Erfolgston, wenn die Karte aufspringt – erst nach den Sternen (wie TrickResult)
  useEffect(() => {
    const timer = setTimeout(() => sfx("unlock"), 1100);
    return () => clearTimeout(timer);
  }, []);
  const names = bins.map((b) => t(b.labelKey)).join(", ");
  // Was gehört rein? Dieselben 3 typischen Beispiele wie auf der Lernkarte (game/campaign.ts)
  const examples = bins.map((b) => introExamples(b.key));
  const exampleNames = examples
    .flat()
    .map((i) => itemName(i))
    .join(", ");
  return (
    <Animated.View
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={`${t("campaign.newBinTitle")} ${names}. ${t("campaign.newBinExamples", { items: exampleNames })}. ${t("campaign.newBinHint")}`}
      style={[styles.newBin, { backgroundColor: colors.goldSoft, transform: [{ scale: pop }] }]}
    >
      <AppText variant="label" tone="onGoldSoft" center>
        🎉 {t("campaign.newBinTitle")}
      </AppText>
      <View style={styles.newBinRow}>
        {bins.map((b) => (
          <View key={b.key} style={[styles.newBinTag, { backgroundColor: b.color }]}>
            <AppText variant="bodyStrong" color={b.onColor}>
              {b.icon} {t(b.labelKey)}
            </AppText>
          </View>
        ))}
      </View>
      {examples.some((e) => e.length > 0) && (
        <AppText variant="body" tone="onGoldSoft" center>
          {t("campaign.newBinExamples", { items: examples.flat().map((i) => i.emoji).join(" ") })}
        </AppText>
      )}
      <AppText variant="caption" tone="onGoldSoft" center>
        {t("campaign.newBinHint")}
      </AppText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  newBin: { alignSelf: "stretch", alignItems: "center", gap: Spacing.xs, padding: Spacing.md, borderRadius: Radius.lg },
  newBinRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: Spacing.sm },
  newBinTag: { borderRadius: Radius.pill, paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs },
  link: { alignSelf: "stretch", minHeight: 44, alignItems: "center", justifyContent: "center" },
  // Antippbare Pille: mindestens 44 pt hoch
  pillTap: { minHeight: 44, justifyContent: "center" },
  pill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  learned: { alignSelf: "stretch", gap: Spacing.sm, marginTop: Spacing.sm },
  learnItem: { borderTopWidth: 1, borderColor: "#EAD6A4", paddingTop: Spacing.sm, gap: 6 },
  learnRow: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  factText: { paddingLeft: 32 },
  levelBox: { alignSelf: "stretch", gap: 6 },
  levelRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  levelUp: { paddingHorizontal: Spacing.sm, paddingVertical: 2, borderRadius: Radius.pill },
  levelTrack: { height: 10, borderRadius: 5, overflow: "hidden", backgroundColor: "#EFE2BE" },
  levelFill: { height: "100%", borderRadius: 5 },
  rowEmoji: { fontSize: 24, lineHeight: 30 },
  flex: { flex: 1 },
  binPill: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radius.sm,
  },
});
