// Datei: app/freunde.tsx — Freunde (Online-Bereich, ROADMAP R4e)
//
// Eigener Freundes-Code (teilen), Freund per Code hinzufügen und die Liste der
// Freunde mit ihrem besten Zeit-Sprint und Survival-Lauf dieser Woche.
// Server: supabase/freunde.sql (über utils/leaderboard.ts).

import { Feather } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, Share, StyleSheet, Text, TextInput, View } from "react-native";

import { Avatar } from "@/components/areas/people";
import { PlaquePage } from "@/components/ui/plaque-page";
import { press, tapHaptic } from "@/components/ui/press";
import { Sheet } from "@/components/ui/sheet";
import { WOOD_COLORS, WoodButton, WoodCard, woodDivider, woodText } from "@/components/ui/wood";
import { dailyParcoursId } from "@/game/parcours";
import { readCode } from "@/game/ghost-track";
import { DAILY_PARCOURS_IDS } from "@/game/trick-levels";
import { type TranslationKey } from "@/i18n";
import { useI18n } from "@/providers/app-settings";
import {
  addFriend,
  fetchFriends,
  fetchOpenChallenges,
  type Friend,
  type FriendError,
  type OpenChallenge,
  formatFriendCode,
  getFriendCode,
  isMissingOnServer,
  leaderboardReady,
  removeFriend,
} from "@/utils/leaderboard";
import { sfx } from "@/utils/sfx";
import { todayKey } from "@/utils/storage";

const ERROR_TEXT: Record<FriendError, TranslationKey> = {
  invalid: "friends.err.invalid",
  unknown: "friends.err.unknown",
  self: "friends.err.self",
  full: "friends.err.full",
  friendFull: "friends.err.friendFull",
  setup: "rank.setup",
  network: "rank.error",
};

/** Inhalt „Freunde“ – ohne Kopf, damit er auch als Reiter im Online-Bereich stehen kann. */
export function FriendsPanel() {
  const { t } = useI18n();
  const [code, setCode] = useState<string | null>(null);
  const [friends, setFriends] = useState<Friend[] | null>(null);
  /** Freunde, die heute mehr (oder gleich viel) geschafft haben als ich. */
  const [open, setOpen] = useState<OpenChallenge[]>([]);
  const [state, setState] = useState<"idle" | "error" | "setup">("idle");
  const [draft, setDraft] = useState("");
  /** Blatt „Freund hinzufügen“ (eigener Code, Teilen, Code eingeben). */
  const [inviteOpen, setInviteOpen] = useState(false);
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  const [adding, setAdding] = useState(false);
  const busy = useRef(false);

  /** Laden; `quiet`: Fehler nur als Hinweis (die Seite bleibt stehen). */
  const load = useCallback((quiet = false) => {
    if (!leaderboardReady) return;
    fetchOpenChallenges().then(setOpen, () => undefined);
    Promise.all([getFriendCode(), fetchFriends()])
      .then(([mine, list]) => {
        setCode(mine);
        setFriends(list);
        setState("idle");
      })
      .catch((e: unknown) => {
        // Leise: einen grünen Hinweis („hinzugefügt“) stehen lassen
        if (quiet) setNote((old) => (old?.ok ? old : { text: t("rank.error"), ok: false }));
        else setState(isMissingOnServer(e) ? "setup" : "error");
      });
  }, [t]);

  useFocusEffect(useCallback(() => load(), [load]));

  const add = async () => {
    // Sperre gegen Doppeltippen
    if (busy.current) return;
    // Ein Feld für beides: Nachricht mit Herausforderung (Ghost-Code) oder Freundes-Code
    const challenge = readCode(draft);
    if (typeof challenge !== "string") {
      // Sperre gegen Doppeltippen (sonst zwei Rennen übereinander)
      busy.current = true;
      setTimeout(() => {
        busy.current = false;
      }, 900);
      sfx("tap");
      const code = draft.trim();
      setDraft("");
      setNote(null);
      router.push({ pathname: "/runde", params: { mode: "ghost", code } });
      return;
    }
    if (challenge === "update") {
      setNote({ text: t("ghost.code.update"), ok: false });
      return;
    }
    busy.current = true;
    setAdding(true);
    const result = await addFriend(draft);
    busy.current = false;
    setAdding(false);
    if ("error" in result) {
      setNote({ text: t(ERROR_TEXT[result.error]), ok: false });
      return;
    }
    sfx("tap");
    setDraft("");
    setNote({ text: t("friends.added", { name: result.name }), ok: true });
    load(true);
  };

  /** Gegen den Lauf eines Freundes von heute antreten. */
  const race = (mode: "sprint" | "survival", friendCode: string) =>
    router.push({ pathname: "/runde", params: { mode, friend: friendCode } });

  /** Offene Herausforderung annehmen (Zeile oder Knopf „Antreten“). */
  const takeOn = (c: OpenChallenge) =>
    c.mode === "parcours"
      ? router.push({ pathname: "/runde", params: { mode: "parcours", level: String(c.level), friend: c.code } })
      : race(c.mode, c.code);

  /** Herausfordern: Modus wählen, dann gegen den Lauf des Freundes von heute. */
  const challenge = (friend: Friend) => {
    const go = (mode: "sprint" | "survival") => race(mode, friend.code);
    Alert.alert(t("friends.challenge", { name: friend.name }), t("friends.challengeInfo", { name: friend.name }), [
      { text: `⏱️ ${t("sprint.title")}`, onPress: () => go("sprint") },
      { text: `🛡️ ${t("survival.title")}`, onPress: () => go("survival") },
      {
        text: `🎯 ${t("hub.parcours.title")}`,
        onPress: () =>
          router.push({
            pathname: "/runde",
            params: { mode: "parcours", level: String(dailyParcoursId(todayKey(), DAILY_PARCOURS_IDS)), friend: friend.code },
          }),
      },
      { text: t("common.cancel"), style: "cancel" },
    ]);
  };

  const askRemove = (friend: Friend) => {
    Alert.alert(t("friends.remove", { name: friend.name }), t("friends.removeInfo", { name: friend.name }), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("friends.removeYes"),
        style: "destructive",
        onPress: () => {
          removeFriend(friend.code)
            .then(() => load(true))
            .catch(() => setNote({ text: t("rank.error"), ok: false }));
        },
      },
    ]);
  };

  const share = () => {
    if (!code) return;
    Share.share({ message: t("friends.shareText", { code: formatFriendCode(code) }) }).catch(() => undefined);
  };

  const best = (n: number | null) => (n == null ? "–" : String(n));

  return (
    <View style={styles.panel}>
      {!leaderboardReady ? (
        <WoodCard>
          <Text style={[woodText.body, styles.centerText]}>{t("friends.offline")}</Text>
        </WoodCard>
      ) : state !== "idle" ? (
        <WoodCard style={styles.center}>
          <Text style={[woodText.body, styles.centerText]}>{t(state === "setup" ? "rank.setup" : "rank.error")}</Text>
          <WoodButton title={t("common.retry")} onPress={() => load()} icon={<Feather name="refresh-cw" size={18} color="#FFFFFF" />} />
        </WoodCard>
      ) : !code || !friends ? (
        <ActivityIndicator color="#FFFFFF" />
      ) : (
        <>
          {/* Offene Herausforderungen: Freunde, die heute vorgelegt haben */}
          {open.length > 0 && (
            <WoodCard style={[styles.card, styles.openCard]}>
              <Text style={woodText.title}>⚔️ {t("friends.open")}</Text>
              {open.map((c, i) => (
                // Ganze Zeile antippbar (für VoiceOver bleibt der Knopf das eine Ziel)
                <Pressable
                  key={`${c.code}-${c.mode}`}
                  accessible={false}
                  onPress={() => {
                    tapHaptic();
                    takeOn(c);
                  }}
                  style={({ pressed }) => [styles.row, styles.openRow, i > 0 && woodDivider, pressed && press.pressedLarge]}
                >
                  <View style={styles.flex}>
                    <Text style={woodText.body} numberOfLines={1}>
                      {c.mode === "sprint" ? "⏱️" : c.mode === "survival" ? "🛡️" : "🎯"}{" "}
                      {t(c.mode === "parcours" ? "friends.openRowPoints" : "friends.openRow", { name: c.name, n: c.correct })}
                    </Text>
                    {/* Gleichstand: kurze eigene Zeile, damit nichts abgeschnitten wird */}
                    {c.tie && (
                      <Text style={woodText.muted} numberOfLines={2}>
                        {t("friends.openRowTie")}
                      </Text>
                    )}
                    {/* Ziel vor Augen: so viele mehr als mein Bestes von heute gewinnen */}
                    {c.need !== undefined && (
                      <Text style={woodText.muted} numberOfLines={2}>
                        {t(
                          c.mode === "parcours"
                            ? c.need === 1
                              ? "friends.openNeedPointsOne"
                              : "friends.openNeedPoints"
                            : c.need === 1
                              ? "friends.openNeedOne"
                              : "friends.openNeed",
                          { n: c.need },
                        )}
                      </Text>
                    )}
                  </View>
                  <WoodButton title={t("friends.go")} onPress={() => takeOn(c)} icon={<Feather name="play" size={16} color="#FFFFFF" />} style={styles.goButton} />
                </Pressable>
              ))}
            </WoodCard>
          )}

          {/* Liste */}
          {friends.length > 0 && (
            <Text style={[woodText.onGrass, styles.overline]} accessibilityRole="header">
              {t("friends.week").toUpperCase()}
            </Text>
          )}
          {friends.length === 0 ? (
            <WoodCard style={styles.emptyCard}>
              <Text style={styles.emptyEmoji}>👋</Text>
              <Text style={[woodText.body, styles.centerText]}>{t("friends.empty")}</Text>
            </WoodCard>
          ) : (
            <View style={styles.friendCards}>
              {friends.map((f) => (
                <WoodCard key={f.code} style={styles.friendCard}>
                  <Avatar name={f.name} size={44} />
                  <View style={styles.flex}>
                    <Text style={woodText.title} numberOfLines={1}>
                      {f.name}
                    </Text>
                    {/* Bestwerte als kleine Pillen */}
                    <View
                      style={styles.pills}
                      accessible
                      accessibilityLabel={`${t("sprint.title")} ${best(f.sprint)}, ${t("survival.title")} ${best(f.survival)}`}
                    >
                      <View style={styles.pill}>
                        <Text style={styles.pillText}>⏱️ {best(f.sprint)}</Text>
                      </View>
                      <View style={styles.pill}>
                        <Text style={styles.pillText}>🛡️ {best(f.survival)}</Text>
                      </View>
                    </View>
                  </View>
                  {/* Antreten: der Hauptknopf der Karte */}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("friends.challenge", { name: f.name })}
                    onPress={() => {
                      sfx("tap");
                      tapHaptic();
                      challenge(f);
                    }}
                    style={({ pressed }) => [styles.play, pressed && press.pressed]}
                  >
                    <Feather name="play" size={20} color="#FFFFFF" />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("friends.remove", { name: f.name })}
                    hitSlop={6}
                    onPress={() => askRemove(f)}
                    style={({ pressed }) => [styles.remove, pressed && press.pressed]}
                  >
                    <Feather name="x" size={18} color={WOOD_COLORS.ink} />
                  </Pressable>
                </WoodCard>
              ))}
            </View>
          )}
          {/* Hinzufügen: ein Knopf – Code, Teilen und Eingabe wohnen im Blatt */}
          <WoodButton
            title={t("friends.addTitle")}
            icon={<Feather name="user-plus" size={18} color="#FFFFFF" />}
            onPress={() => {
              setNote(null);
              setInviteOpen(true);
            }}
          />
          {/* Meldungen (z. B. Fehler beim Entfernen) auch außerhalb des Blatts zeigen */}
          {!inviteOpen && note && <Text style={woodText.onGrass}>{note.text}</Text>}
          <Sheet visible={inviteOpen} title={t("friends.addTitle")} onClose={() => setInviteOpen(false)}>
            <Text style={woodText.muted}>{t("friends.myCode")}</Text>
            <Text selectable accessibilityLabel={code.split("").join(" ")} style={styles.codeText}>
              {formatFriendCode(code)}
            </Text>
            <WoodButton title={t("friends.share")} onPress={share} icon={<Feather name="share" size={18} color="#FFFFFF" />} />
            <Text style={[woodText.muted, styles.sheetGap]} accessibilityRole="header">
              {t("friends.add").toUpperCase()}
            </Text>
            <TextInput
              value={draft}
              onChangeText={(v) => {
                setDraft(v);
                setNote(null);
              }}
              autoCorrect={false}
              autoCapitalize="none"
              maxLength={600}
              returnKeyType="done"
              onSubmitEditing={add}
              placeholder={t("friends.placeholder")}
              placeholderTextColor={WOOD_COLORS.inkSoft}
              keyboardAppearance="light"
              accessibilityLabel={t("friends.add")}
              style={[styles.input, note && !note.ok && styles.inputWarn]}
            />
            {note && <Text style={[woodText.muted, note.ok ? styles.ok : styles.warn]}>{note.text}</Text>}
            <View style={styles.row}>
              <WoodButton
                title={t("friends.addGo")}
                icon={<Feather name="user-plus" size={18} color="#FFFFFF" />}
                onPress={() => {
                  if (!adding && draft.trim()) add();
                }}
                style={[styles.flex, (adding || !draft.trim()) && styles.faded]}
              />
              <ActivityIndicator color={WOOD_COLORS.wood} animating={adding} hidesWhenStopped={false} style={{ opacity: adding ? 1 : 0 }} />
            </View>
          </Sheet>
        </>
      )}
    </View>
  );
}

export default function FriendsScreen() {
  const { t } = useI18n();
  return (
    <PlaquePage title={t("friends.title")}>
      <FriendsPanel />
    </PlaquePage>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 12 },
  flex: { flex: 1 },
  center: { alignItems: "center", gap: 10 },
  centerText: { textAlign: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  card: { gap: 6 },
  openCard: { backgroundColor: "#FFE9A8" },
  openRow: { paddingVertical: 8 },
  goButton: { minHeight: 42, paddingHorizontal: 14 },
  overline: { textAlign: "left", fontFamily: "Fredoka_700Bold", letterSpacing: 1, paddingHorizontal: 4 },
  codeText: { fontFamily: "Fredoka_700Bold", fontSize: 30, lineHeight: 38, letterSpacing: 3, color: WOOD_COLORS.ink },
  sheetGap: { marginTop: 8 },
  emptyCard: { alignItems: "center", gap: 8, paddingVertical: 20 },
  emptyEmoji: { fontSize: 44, lineHeight: 54 },
  friendCards: { gap: 10 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 },
  pill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: "rgba(122,74,36,0.16)" },
  pillText: { fontFamily: "Fredoka_700Bold", fontSize: 13, color: WOOD_COLORS.ink },
  friendCard: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, paddingHorizontal: 12 },
  play: {
    minWidth: 56,
    minHeight: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: WOOD_COLORS.green,
    borderWidth: 2,
    borderColor: "#2F7A22",
    borderBottomWidth: 5,
  },
  remove: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(122,74,36,0.16)",
  },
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
  inputWarn: { borderColor: "#D9822B" },
  ok: { color: "#2F7A22" },
  warn: { color: "#B5641C" },
  faded: { opacity: 0.55 },
});
