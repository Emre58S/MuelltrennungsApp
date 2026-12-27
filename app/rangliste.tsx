// Datei: app/rangliste.tsx — Rangliste
//
// Anonyme Bestenlisten (utils/leaderboard.ts): Zeit-Sprint und Survival
// (Online-Bereich, diese Woche oder Allzeit), Gegen die Zeit, Ohne Fehler und
// die heutigen Tages-Bretter (Tagesaufgabe, Tages-Trick – für alle gleich).
// Oben der eigene Spitzname (änderbar), unten der eigene Platz, falls man
// nicht unter den Besten steht.

import { Feather } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { Avatar, Podium } from "@/components/areas/people";
import { PlaquePage } from "@/components/ui/plaque-page";
import { WOOD_COLORS, WoodButton, WoodCard, woodDivider, WoodTabs, woodText } from "@/components/ui/wood";
import { dailyParcoursId } from "@/game/parcours";
import { DAILY_PARCOURS_IDS, PARCOURS } from "@/game/trick-levels";
import { type TranslationKey } from "@/i18n";
import { useI18n } from "@/providers/app-settings";
import {
  type Board,
  type BoardResult,
  decodeTrickScore,
  fetchBoard,
  fetchOnlineBoard,
  fetchParcoursBoard,
  getPlayer,
  isMissingOnServer,
  leaderboardReady,
  type OnlineMode,
  reportName,
  setPlayerName,
} from "@/utils/leaderboard";
import { sfx } from "@/utils/sfx";
import { todayKey } from "@/utils/storage";

type Tab = {
  key: string;
  label: TranslationKey;
  board?: () => Board;
  /** Online-Modus: Liste aus den Läufen (supabase/online.sql), Woche oder Allzeit */
  online?: OnlineMode;
  daily?: boolean;
  trick?: boolean;
  /** Parcours des Tages: Punkte von heute (supabase/parcours.sql) */
  parcours?: boolean;
};
type Span = "week" | "all";

const TABS: Tab[] = [
  { key: "sprint", label: "sprint.title", online: "sprint" },
  { key: "survival", label: "survival.title", online: "survival" },
  { key: "parcours", label: "hub.parcours.title", parcours: true },
  // Tagesaufgabe und Tages-Trick stehen nicht mehr in der Rangliste (Nutzer, 6.11.): nur noch die drei Online-Modi
];

const MEDAL = ["🥇", "🥈", "🥉"];

/** Inhalt „Rangliste“ – ohne Kopf, damit er auch als Reiter im Online-Bereich stehen kann. */
export function RankingPanel({ startTab }: { startTab?: string }) {
  const { t, formatNumber } = useI18n();
  const [tab, setTab] = useState(() => TABS.find((x) => x.key === startTab) ?? TABS[0]);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [result, setResult] = useState<BoardResult | null>(null);
  // „setup“: Verbindung steht, aber die Online-Liste ist auf dem Server noch nicht eingerichtet
  const [state, setState] = useState<"idle" | "loading" | "error" | "setup">("idle");
  const [span, setSpan] = useState<Span>("week");
  // Parcours des Tages (wie auf der Online-Karte) – beim Öffnen gewählt
  const [today] = useState(() => {
    const day = todayKey();
    const id = dailyParcoursId(day, DAILY_PARCOURS_IDS);
    return { day, level: PARCOURS.find((p) => p.id === id) ?? PARCOURS[0] };
  });

  /** Gerade gewählte Liste – späte Antworten anderer Listen werden verworfen. */
  const shown = useRef(tab);
  const shownSpan = useRef(span);

  /** Liste laden (Ergebnis kommt asynchron; „lädt“ = noch kein Ergebnis). */
  const load = useCallback((which: Tab, when: Span) => {
    if (!leaderboardReady) return;
    const current = () => shown.current === which && (!which.online || shownSpan.current === when);
    (which.online
      ? fetchOnlineBoard(which.online, when)
      : which.parcours
        ? fetchParcoursBoard(today.level.id, today.day)
        : fetchBoard(which.board!())
    )
      .then((r) => {
        if (!current()) return;
        setResult(r);
        setState("idle");
      })
      .catch((e: unknown) => {
        if (current()) setState(isMissingOnServer(e) ? "setup" : "error");
      });
  }, [today]);

  // Beim Öffnen: Spitzname und die gewählte Liste (neu) laden
  useFocusEffect(
    useCallback(() => {
      getPlayer()
        .then((p) => setName(p.name))
        .catch(() => undefined);
      load(shown.current, shownSpan.current);
    }, [load]),
  );

  function choose(next: Tab) {
    shown.current = next;
    setTab(next);
    setResult(null);
    setState("idle");
    load(next, span);
  }

  function chooseSpan(next: Span) {
    if (next === span) return;
    shownSpan.current = next;
    setSpan(next);
    setResult(null);
    setState("idle");
    load(tab, next);
  }

  function refresh() {
    setState("loading");
    load(tab, span);
  }


  async function saveName() {
    const saved = await setPlayerName(draft);
    if (!saved) {
      setInvalid(true);
      return;
    }
    sfx("tap");
    setName(saved);
    setEditing(false);
    setInvalid(false);
    load(tab, span);
  }

  /** Punkte je Brett: Online-Modi als „N richtig“, Tages-Trick als Sterne + Versuche. */
  const scoreText = (score: number) => {
    if (tab.online) return t("rank.correct", { n: formatNumber(score) });
    if (tab.parcours) return t("parcours.points", { n: formatNumber(score) });
    if (!tab.trick) return formatNumber(score);
    const { stars, attempts } = decodeTrickScore(score);
    return `${"★".repeat(stars)} · ${attempts <= 1 ? t("trick.attemptsOne") : t("trick.attempts", { n: attempts })}`;
  };

  const meVisible = result?.rows.some((r) => r.isMe) ?? false;

  /** Gedrückt halten auf einem fremden Namen: nachfragen, dann melden (landet in „reports“, supabase/datenschutz.sql). */
  const askReport = (who: string) => {
    Alert.alert(t("report.title", { name: who }), t("report.confirm"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("report.send"),
        style: "destructive",
        onPress: async () => {
          const ok = await reportName(who, tab.key);
          Alert.alert(ok ? t("report.done") : t("report.fail"));
        },
      },
    ]);
  };

  return (
    <View style={styles.panel}>
      {/* Welche Liste: drei gleich breite Holz-Reiter */}
      <WoodTabs<string>
        value={tab.key}
        onChange={(k) => choose(TABS.find((x) => x.key === k) ?? TABS[0])}
        options={TABS.map((x) => ({ value: x.key, label: x.key === "parcours" ? t("rank.parcoursShort") : t(x.label) }))}
      />

      {/* Eine ruhige Zeile: Woche/Allzeit links, Aktualisieren rechts */}
      <View style={styles.subRow}>
        {tab.online ? (
          <WoodTabs<Span>
            small
            value={span}
            onChange={chooseSpan}
            options={(["week", "all"] as const).map((item) => ({ value: item, label: t(item === "week" ? "rank.week" : "rank.allTime") }))}
          />
        ) : (
          <View style={styles.flex} />
        )}
        {leaderboardReady && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("rank.refresh")}
            hitSlop={6}
            onPress={() => {
              sfx("tap");
              refresh();
            }}
            style={({ pressed }) => [styles.refresh, state === "loading" && styles.faded, pressed && styles.pressed]}
          >
            <Feather name="refresh-cw" size={20} color="#FFF1D6" />
          </Pressable>
        )}
      </View>

      {/* Parcours des Tages: welcher heute dran ist (eine kleine Zeile) */}
      {tab.parcours && <Text style={[woodText.onGrass, styles.hint]}>{t("rank.parcoursHint", { task: t(today.level.task) })}</Text>}

      {/* Eigener Platz, falls nicht unter den Besten – gleich oben sichtbar */}
      {leaderboardReady && result?.me && !meVisible && (
        <View style={styles.myPlace}>
          <Text style={styles.myPlaceText}>
            🏅 {t("rank.myPlace", { rank: result.me.rank })} · {scoreText(result.me.score)}
          </Text>
        </View>
      )}

      {!leaderboardReady ? (
        <WoodCard>
          <Text style={[woodText.body, styles.center]}>{t("rank.offline")}</Text>
        </WoodCard>
      ) : state === "setup" || state === "error" ? (
        <WoodCard style={styles.errorBox}>
          <Text style={[woodText.body, styles.center]}>{t(state === "setup" ? "rank.setup" : "rank.error")}</Text>
          {/* Ziehen zum Aktualisieren kennt kaum jemand – daher ein Knopf */}
          <WoodButton title={t("common.retry")} onPress={refresh} icon={<Feather name="refresh-cw" size={18} color="#FFFFFF" />} />
        </WoodCard>
      ) : !result ? (
        <ActivityIndicator style={styles.note} color="#FFFFFF" />
      ) : result.rows.length === 0 ? (
        <WoodCard>
          <Text style={[woodText.body, styles.center]}>{t("rank.empty")}</Text>
        </WoodCard>
      ) : (
        <>
          <WoodCard style={styles.podium}>
            <Podium rows={result.rows} scoreText={scoreText} youLabel={t("rank.meTag")} onReport={askReport} reportLabel={t("report.send")} />
          </WoodCard>
          {result.rows.length > 3 && (
            <WoodCard style={styles.list}>
              {result.rows.slice(3, 10).map((row, i) => (
                <Pressable
                  key={`${row.rank}-${row.name}-${i}`}
                  onLongPress={row.isMe ? undefined : () => askReport(row.name)}
                  delayLongPress={450}
                  accessibilityActions={row.isMe ? undefined : [{ name: "report", label: t("report.send") }]}
                  onAccessibilityAction={() => askReport(row.name)}
                  style={[styles.entry, i > 0 && woodDivider, row.isMe && styles.entryMe]}
                >
                  <Text style={[woodText.title, styles.rank]}>{MEDAL[row.rank - 1] ?? `${row.rank}.`}</Text>
                  <Avatar name={row.name} size={28} />
                  <Text style={[woodText.title, styles.flex]} numberOfLines={1}>
                    {row.name}
                  </Text>
                  <Text style={woodText.title}>{scoreText(row.score)}</Text>
                </Pressable>
              ))}
            </WoodCard>
          )}
          <Text style={woodText.onGrass}>{t("rank.reportHint")}</Text>
        </>
      )}

      {/* Ganz unten: eigener Name (ändert man selten) */}
      {!editing && name ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t("rank.you")}: ${name}. ${t("rank.change")}`}
          hitSlop={6}
          onPress={() => {
            sfx("tap");
            setDraft(name);
            setEditing(true);
          }}
          style={({ pressed }) => [styles.nameLine, pressed && styles.pressed]}
        >
          <Avatar name={name} size={24} />
          <Text style={[woodText.title, styles.nameText]} numberOfLines={1}>
            {t("rank.you")} {name}
          </Text>
          <Feather name="edit-2" size={14} color={WOOD_COLORS.ink} />
        </Pressable>
      ) : null}
      {editing && (
        <WoodCard style={styles.card}>
          <TextInput
            value={draft}
            onChangeText={(v) => {
              setDraft(v);
              setInvalid(false);
            }}
            maxLength={16}
            autoFocus
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={saveName}
            placeholder={t("rank.namePlaceholder")}
            placeholderTextColor={WOOD_COLORS.inkSoft}
            keyboardAppearance="light"
            accessibilityLabel={t("rank.you")}
            style={[styles.input, invalid && styles.inputInvalid]}
          />
          {invalid && <Text style={[woodText.muted, styles.warn]}>{t("rank.nameInvalid")}</Text>}
          <View style={styles.row}>
            <WoodButton title={t("rank.save")} onPress={saveName} />
            <WoodButton
              plain
              title={t("common.cancel")}
              onPress={() => {
                setEditing(false);
                setInvalid(false);
              }}
            />
          </View>
        </WoodCard>
      )}
    </View>
  );
}

export default function LeaderboardScreen() {
  const { t } = useI18n();
  // ?tab=sprint|survival: aus dem Endbildschirm direkt zur passenden Liste
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  return (
    <PlaquePage title={t("rank.title")}>
      <RankingPanel startTab={tab} />
    </PlaquePage>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 12 },
  flex: { flex: 1 },
  center: { textAlign: "center" },
  card: { gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  input: {
    borderWidth: 2,
    borderColor: WOOD_COLORS.wood,
    borderRadius: 12,
    backgroundColor: "#FFF8EA",
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 17,
    fontFamily: "Fredoka_600SemiBold",
    color: WOOD_COLORS.ink,
  },
  inputInvalid: { borderColor: "#D9822B" },
  warn: { color: "#B5641C" },
  hint: { paddingHorizontal: 8 },
  note: { marginTop: 16 },
  myPlace: {
    alignItems: "center",
    padding: 10,
    borderRadius: 14,
    backgroundColor: WOOD_COLORS.blue,
    borderWidth: 2,
    borderColor: "#1D4E85",
    borderBottomWidth: 5,
  },
  myPlaceText: { fontFamily: "Fredoka_700Bold", fontSize: 16, color: "#FFFFFF" },
  errorBox: { alignItems: "center", gap: 10 },
  podium: { paddingTop: 16 },
  list: { paddingVertical: 2, paddingHorizontal: 8 },
  entry: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 8, paddingVertical: 10, minHeight: 48 },
  entryMe: { backgroundColor: "rgba(62,134,214,0.18)", borderRadius: 10 },
  rank: { width: 36 },
  subRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  nameText: { flexShrink: 1, fontSize: 16 },
  nameLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    backgroundColor: WOOD_COLORS.parchment,
    borderWidth: 3,
    borderColor: WOOD_COLORS.wood,
    borderBottomWidth: 5,
    marginTop: 4,
  },
  refresh: {
    width: 44,
    height: 44,
    borderRadius: 14,
    marginLeft: "auto",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: WOOD_COLORS.wood,
    borderWidth: 2,
    borderColor: WOOD_COLORS.ink,
    borderBottomWidth: 5,
  },
  faded: { opacity: 0.5 },
  pressed: { transform: [{ scale: 0.95 }] },
});
