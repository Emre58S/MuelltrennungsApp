// Datei: app/online.tsx — Bereich „Online“ (Mehrspieler)
//
// Aussehen nach dem Entwurf des Nutzers (13.12., components/online/online-board.tsx): Tafel „Parcours des
// Tages“, Brett „Wettkampf“ (Zeit-Sprint, Survival, 10er-Rennen im Blatt), Bretter Freunde und Rangliste.
//
// Ein Bildschirm mit drei Reitern statt einer langen Kartenliste:
//  · Duell     – Zeit-Sprint (R4a), Survival (R4b), Parcours des Tages (R4c) und das
//                Ghost-Rennen gegen den Besten von heute
//  · Freunde   – eigener Code, Freunde, „Code eingeben“ (Freundes-Code oder
//                Herausforderung in einem Feld), offene Herausforderungen (R4e)
//  · Rangliste – je Modus (R4f)
// „Zu zweit an einem Handy“ gibt es nicht mehr (Nutzer, 4.11.).

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { Avatar } from "@/components/areas/people";
import { useShell } from "@/components/nav/shell-context";
import { Button } from "@/components/ui/button";
import { cardEdge } from "@/components/ui/chunky";
import { ModeRow } from "@/components/areas/mode-cards";
import { Art, BOARD_ART, BoardHeader, INK, Label, Push, useBoardLayout } from "@/components/online/online-board";
import { Idle, Shine } from "@/components/ui/idle";
import { CompeteBoard } from "@/components/online/compete-board";
import { ONLINE_ICONS, OnlineScene, OptionRow, RuleRow } from "@/components/online/online-look";
import { GHOST_ITEMS, parseRun } from "@/game/ghost";
import { NEW_ONLINE_LOOK } from "@/game/juice";
import { HubScreen } from "@/components/ui/hub";
import { press, tapHaptic } from "@/components/ui/press";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { AREAS } from "@/constants/areas";
import { Radius, Spacing } from "@/constants/theme";
import { dailyParcoursId } from "@/game/parcours";
import { DAILY_PARCOURS_IDS, PARCOURS } from "@/game/trick-levels";
import { useAppTheme, useI18n } from "@/providers/app-settings";
import { type Friend, fetchFriends, fetchOpenChallenges, fetchParcoursBoard, getPlayer, leaderboardReady, setPlayerName } from "@/utils/leaderboard";
import { parseSprint } from "@/game/sprint";
import { goHome } from "@/utils/nav";
import {
  getCampaignStars,
  getGhostBest,
  getLevelProgress,
  getNumber,
  getParcoursBest,
  getSprintBest,
  getSurvivalBest,
  getRunRecord,
  StorageKeys,
  todayKey,
} from "@/utils/storage";

import { FriendsPanel } from "./freunde";
import { RankingPanel } from "./rangliste";

/** Parcours des Tages zu einem Tag (für alle gleich). */
function parcoursOfDay(day: string) {
  const id = dailyParcoursId(day, DAILY_PARCOURS_IDS);
  return PARCOURS.find((p) => p.id === id) ?? PARCOURS[0];
}

type Tab = "duel" | "compete" | "friends" | "rank";
/** Modi, die man gegen einen Zufallsgegner oder einen Freund spielen kann. */
type Versus = "sprint" | "survival" | "parcours" | "ghost";

/** Rahmen des Bereichs: neuer Look (Wiese, Holzschild) oder der bisherige Hub. */
function Frame({
  title,
  subtitle,
  tab,
  header,
  height,
  onHeight,
  children,
}: {
  title: string;
  subtitle: string;
  tab: string;
  header: ReactNode;
  height: number | null;
  onHeight: (h: number) => void;
  children: ReactNode;
}) {
  const { scene, headerBottom } = useBoardLayout(height);
  return NEW_ONLINE_LOOK ? (
    <View style={styles.flex} onLayout={(e) => onHeight(e.nativeEvent.layout.height)}>
      {tab === "duel" || tab === "compete" ? (
        <View style={styles.board}>
          {/* Kulisse mit Himmel oben und Wiese unten – deckt den ganzen Bildschirm, liegt genau unter den Karten */}
          {/* „Wettkampf“ nutzt dieselbe Kulisse; die Tafel deckt genau die Stellen der Karten ab */}
          <Image source={BOARD_ART.scene} contentFit="fill" style={scene} accessibilityIgnoresInvertColors />
          {children}
        </View>
      ) : (
        <OnlineScene scrollKey={tab} area="online" padTop={headerBottom + 8}>
          {children}
        </OnlineScene>
      )}
      {header}
    </View>
  ) : (
    <HubScreen title={title} subtitle={subtitle} emoji="🌍" area={AREAS.online} scrollKey={tab}>
      {children}
    </HubScreen>
  );
}

export default function OnlineScreen() {
  const { t } = useI18n();
  const shell = useShell();
  const { colors } = useAppTheme();
  const [tab, setTab] = useState<Tab>("duel");
  /** Gewählter Modus – öffnet das Blatt „Zufallsgegner · Freund herausfordern“. */
  const [picked, setPicked] = useState<Versus | null>(null);
  /** Zuletzt gewählter Modus – bleibt für Titel und Anzeige, solange das Blatt hinausgleitet. */
  const [lastMode, setLastMode] = useState<Versus>("sprint");
  const openSheet = (mode: Versus) => {
    setLastMode(mode);
    setPicked(mode);
  };
  /** null: lädt noch · "error": nicht ladbar (kein Netz) – etwas anderes als „keine Freunde“. */
  const [friends, setFriends] = useState<Friend[] | "error" | null>(null);
  const [tries, setTries] = useState(0);
  // Freunde bei jedem Öffnen des Blatts frisch laden (man kann dazwischen welche hinzugefügt haben)
  useEffect(() => {
    if (!picked || !leaderboardReady) return;
    let active = true;
    fetchFriends()
      .then((list) => active && setFriends(list))
      .catch(() => active && setFriends("error"));
    return () => {
      active = false;
    };
  }, [picked, tries]);
  // Sperre gegen Doppeltippen (das Blatt gleitet noch hinaus, sonst zwei Runden übereinander)
  const lockUntil = useRef(0);
  // Parcours des Tages: Tag beim Öffnen und bei jeder Rückkehr neu (über Mitternacht offen → neuer Parcours)
  const [day, setDay] = useState(todayKey);
  const today = parcoursOfDay(day);
  const [parcoursBest, setParcoursBest] = useState(0);
  /** Wie lange der heutige Parcours noch gilt (bis Mitternacht), mindestens 1 Stunde. */
  const [hoursLeft, setHoursLeft] = useState(24);
  /** Richtige Treffer im besten Lauf von heute (null = heute noch nicht gespielt). */
  const [sprintToday, setSprintToday] = useState<number | null>(null);
  const [survivalToday, setSurvivalToday] = useState<number | null>(null);
  /** Allzeit-Rekorde (0 = noch keiner). */
  const [sprintRecord, setSprintRecord] = useState(0);
  const [survivalRecord, setSurvivalRecord] = useState(0);
  /** 10er-Rennen: richtige im besten Lauf von heute. */
  const [ghostToday, setGhostToday] = useState<number | null>(null);
  /** Spitzname für die Pille in der Kopfleiste. */
  const [playerName, setPlayerNameState] = useState<string | null>(null);
  const [nameOpen, setNameOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [nameInvalid, setNameInvalid] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  /** Offene Duelle (Freunde waren heute besser) → roter Punkt an „Freunde“. */
  const [openDuels, setOpenDuels] = useState(0);
  /** Level und Sterne für die Chips oben rechts, Platz im heutigen Parcours (Brett „Rangliste“). */
  const [xp, setXp] = useState(0);
  const [stars, setStars] = useState(0);
  const [place, setPlace] = useState<number | null>(null);
  /** Gemessene Höhe der Seite (für die Anordnung nach Entwurf). */
  const [areaH, setAreaH] = useState<number | null>(null);
  const { k, at } = useBoardLayout(areaH);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const now = todayKey();
      setDay(now);
      setHoursLeft(Math.max(1, Math.ceil((new Date().setHours(24, 0, 0, 0) - Date.now()) / 3_600_000)));
      getParcoursBest()
        .then((best) => active && setParcoursBest(best[parcoursOfDay(now).id] ?? 0))
        .catch(() => undefined);
      getSprintBest()
        .then((raw) => active && setSprintToday(parseSprint(raw, now)?.correct ?? null))
        .catch(() => undefined);
      getSurvivalBest()
        .then((raw) => active && setSurvivalToday(parseSprint(raw, now)?.correct ?? null))
        .catch(() => undefined);
      getRunRecord("sprint")
        .then((n) => active && setSprintRecord(n))
        .catch(() => undefined);
      getRunRecord("survival")
        .then((n) => active && setSurvivalRecord(n))
        .catch(() => undefined);
      getGhostBest()
        .then((raw) => active && setGhostToday(parseRun(raw, now)?.correct ?? null))
        .catch(() => undefined);
      getPlayer()
        .then((p) => active && setPlayerNameState(p.name))
        .catch(() => undefined);
      getNumber(StorageKeys.TOTAL_XP)
        .then((n) => active && setXp(n))
        .catch(() => undefined);
      getCampaignStars()
        .then((all) => active && setStars(Object.values(all).reduce((a, b) => a + b, 0)))
        .catch(() => undefined);
      if (leaderboardReady) {
        fetchOpenChallenges()
          .then((list) => active && setOpenDuels(list.length))
          .catch(() => undefined);
        fetchParcoursBoard(parcoursOfDay(now).id, now, 1)
          .then((board) => active && setPlace(board.me?.rank ?? null))
          .catch(() => undefined);
      }
      return () => {
        active = false;
      };
    }, []),
  );

  /** Parcours des Tages hat eine feste Stufe, die anderen Modi nicht. */
  const startParams = (mode: Versus, friend?: string) => ({
    mode,
    ...(mode === "parcours" ? { level: String(today.id) } : {}),
    ...(friend ? { friend } : {}),
  });
  const start = (mode: Versus, friend?: string) => {
    if (Date.now() < lockUntil.current) return;
    lockUntil.current = Date.now() + 900;
    setPicked(null);
    router.push({ pathname: "/runde", params: startParams(mode, friend) });
  };
  const pickedTitle =
    lastMode === "sprint"
      ? t("sprint.title")
      : lastMode === "survival"
        ? t("survival.title")
        : lastMode === "ghost"
          ? t("home.ghostShort")
          : t("hub.parcours.title");
  /** Wer ist der Gegner? Steht im Blatt, damit man es vor dem Start weiß. */
  const versus = {
    sprint: t("duel.vs.sprint"),
    survival: t("duel.vs.survival"),
    parcours: t("duel.vs.parcours"),
    ghost: t("duel.vs.ghost"),
  }[lastMode];
  const randomTitle = lastMode === "ghost" ? t("duel.ghostTitle") : t("duel.random");
  const randomDesc = lastMode === "ghost" ? t("duel.randomGhost") : t("duel.randomDesc");
  const best = (n: number | null) => (n == null ? "–" : String(n));
  const saveName = async () => {
    const saved = await setPlayerName(nameDraft);
    if (!saved) {
      setNameInvalid(true);
      return;
    }
    setPlayerNameState(saved);
    setNameOpen(false);
  };
  /** Symbol je Modus (Startblatt). */
  const modeIcon = { sprint: ONLINE_ICONS.uhr, survival: ONLINE_ICONS.schild, parcours: ONLINE_ICONS.ziel, ghost: ONLINE_ICONS.geist }[lastMode];
  const todayText = (n: number | null) => (n === null ? t("online.todayNone") : t("online.today", { n }));
  // Rekord mindestens so hoch wie der beste Lauf von heute (ältere Stände kannten noch keinen Rekord)
  const recordOf = (rec: number, today: number | null) => {
    const n = Math.max(rec, today ?? 0);
    return n > 0 ? t("survival.recordShort", { n }) : null;
  };
  const standOf = (rec: number, today: number | null) =>
    [today === null ? null : t("online.today", { n: today }), recordOf(rec, today)].filter(Boolean).join(" · ") || null;
  const headerTitle = (tab === "duel" || tab === "compete" ? t("hub.online.title") : tab === "friends" ? t("friends.title") : t("home.rank")).toUpperCase();
  // Bisheriger Look: Zeilen wie im übrigen Hub
  const Row = ModeRow;
  const tabOptions: { value: Tab; label: string }[] = [
    { value: "duel", label: `⚔️ ${t("online.tab.duel")}` },
    { value: "friends", label: `👥 ${t("friends.title")}` },
    { value: "rank", label: `🏆 ${t("home.rank")}` },
  ];

  const header = NEW_ONLINE_LOOK ? (
    <BoardHeader
      height={areaH}
      title={headerTitle}
      onBack={tab !== "duel" ? () => setTab("duel") : shell.inShell ? null : goHome}
      backLabel={tab === "duel" ? t("home.start") : t("common.back")}
      level={t("header.level.title", { n: getLevelProgress(xp).level })}
      playerLabel={`${t("header.level.title", { n: getLevelProgress(xp).level })}. ${t("online.nameEdit")}${playerName ? `: ${playerName}` : ""}`}
      // Auf der Hauptseite kein Spieler-Chip (Level steht oben in der Holzleiste); in „Freunde“ ändert er den Spitznamen
      onPlayer={shell.inShell && (tab === "duel" || tab === "compete") ? null : () => {
        setNameDraft(playerName ?? "");
        setNameInvalid(false);
        setNameOpen(true);
      }}
      stars={stars}
      starsLabel={t("common.stars")}
      onStars={() => router.push("/belohnungen")}
    />
  ) : null;

  return (
    <Frame title={t("hub.online.title")} subtitle={t("hub.online.subtitle")} tab={tab} header={header} height={areaH} onHeight={setAreaH}>
      {NEW_ONLINE_LOOK ? null : (
      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        color={AREAS.online.fill}
        onColor={AREAS.online.on}
        options={tabOptions}
      />
      )}

      {NEW_ONLINE_LOOK && tab === "duel" && (
        <>
          {/* Tafel „Parcours des Tages“ */}
          <View pointerEvents="none" style={at([50, 258, 660, 546])}>
            <Art source={BOARD_ART.board} />
          </View>
          <View style={at([150, 278, 456, 62])}>
            <Label text={t("hub.parcours.title").toUpperCase()} size={38} k={k} header />
          </View>
          <View pointerEvents="none" style={at([118, 380, 232, 240])}>
            <Idle kind="bob" amp={3 * k} period={3000}>
              <Art source={BOARD_ART.target} />
            </Idle>
          </View>
          <View style={[at([392, 412, 246, 46]), { borderRadius: 10 * k, backgroundColor: "#F8B54A" }]}>
            <Label text={t("online.tag.left", { h: hoursLeft })} size={27} k={k} align="left" left={42 * k} boxW={246} />
          </View>
          <View style={[at([392, 476, 246, 48]), { borderRadius: 10 * k, backgroundColor: "#ECD0A8" }]}>
            <Label text={parcoursBest > 0 ? t("online.bestPoints", { n: parcoursBest }) : t("online.bestNone")} size={27} k={k} bold={false} align="left" left={42 * k} boxW={246} />
          </View>
          <View style={[at([392, 538, 246, 80]), { borderRadius: 10 * k, backgroundColor: "#ECD0A8" }]}>
            <Label text={t(today.task)} size={21} k={k} bold={false} align="left" left={42 * k} lines={3} boxW={246} />
          </View>
          <View pointerEvents="none" style={at([370, 402, 58, 64])}>
            <Idle kind="sway" amp={7} period={1600}>
              <Art source={BOARD_ART.clock} />
            </Idle>
          </View>
          <View pointerEvents="none" style={at([370, 470, 58, 62])}>
            <Art source={BOARD_ART.cup} />
          </View>
          <View pointerEvents="none" style={at([372, 534, 54, 64])}>
            <Art source={BOARD_ART.list} />
          </View>
          <Push box={[220, 640, 316, 108]} at={at} label={`${t("online.play")}: ${t("hub.parcours.title")}`} onPress={() => start("parcours")} enter={80}>
            <Idle kind="breathe" amp={0.04} period={2200}>
            <Art source={BOARD_ART.bigButton} />
            <View style={[StyleSheet.absoluteFill, { left: 10 * k, right: 10 * k, top: 8 * k, bottom: 16 * k }]}>
              <Shine width={296 * k} radius={20 * k} />
            </View>
            <View style={[StyleSheet.absoluteFill, styles.row, { gap: 14 * k, paddingBottom: 6 * k }]}>
              <MaterialCommunityIcons name="play" size={46 * k} color="#FFFFFF" />
              <Text allowFontScaling={false} numberOfLines={1} style={[styles.btnText, { fontSize: 44 * k }]}>
                {t("online.play").toUpperCase()}
              </Text>
            </View>
            </Idle>
          </Push>
          <Push box={[628, 372, 44, 44]} at={at} label={t("online.info")} onPress={() => setInfoOpen(true)}>
            <View style={[StyleSheet.absoluteFill, styles.info, { borderRadius: 22 * k }]}>
              <MaterialCommunityIcons name="information-variant" size={30 * k} color={INK} />
            </View>
          </Push>

          {/* Brett „Wettkampf“ */}
          <Push box={[46, 822, 664, 176]} at={at} label={`${t("online.compete")}. ${t("online.competeSub")}`} onPress={() => setTab("compete")} enter={160}>
            <Art source={BOARD_ART.plankWide} />
            <View pointerEvents="none" style={[styles.abs, { left: 26 * k, top: 24 * k, width: 154 * k, height: 126 * k }]}>
              <Idle kind="sway" amp={4} period={2600}>
                <Art source={BOARD_ART.flags} />
              </Idle>
            </View>
            <View style={[styles.abs, { left: 192 * k, top: 40 * k, width: 270 * k, height: 48 * k }]}>
              <Label text={t("online.compete").toUpperCase()} size={34} k={k} align="left" />
            </View>
            <View style={[styles.abs, { left: 192 * k, top: 90 * k, width: 270 * k, height: 38 * k }]}>
              <Label text={t("online.competeSub")} size={25} k={k} bold={false} align="left" color="#5B4330" />
            </View>
            <View style={[styles.abs, { left: 462 * k, top: 40 * k, width: 174 * k, height: 94 * k }]}>
              <Art source={BOARD_ART.button} />
              <View style={[StyleSheet.absoluteFill, { left: 6 * k, right: 6 * k, top: 6 * k, bottom: 14 * k }]}>
                <Shine width={162 * k} radius={16 * k} every={5200} delay={2200} />
              </View>
              <View style={[StyleSheet.absoluteFill, { bottom: 6 * k }]}>
                <Text allowFontScaling={false} numberOfLines={1} style={[styles.btnText, styles.btnCenter, { fontSize: 34 * k, lineHeight: 88 * k }]}>
                  {t("online.start")}
                </Text>
              </View>
            </View>
          </Push>

          {/* Bretter „Freunde“ und „Rangliste“ */}
          <Push
            box={[50, 1016, 320, 212]}
            at={at}
            enter={240}
            label={openDuels > 0 ? `${t("friends.title")}, ${t("online.openDuels", { n: openDuels })}` : t("friends.title")}
            onPress={() => setTab("friends")}
          >
            <Art source={BOARD_ART.plank} />
            <View style={[styles.abs, { left: 20 * k, right: 20 * k, top: 28 * k, height: 50 * k }]}>
              <Label text={t("friends.title").toUpperCase()} size={34} k={k} />
            </View>
            {/* ohne Knopf (Nutzer, 14.12.): das ganze Brett ist antippbar, die Freunde stehen mittig */}
            <View pointerEvents="none" style={[styles.abs, { left: 78 * k, top: 84 * k, width: 164 * k, height: 124 * k }]}>
              <Idle kind="bob" amp={2.5 * k} period={2800} delay={400}>
                <Art source={BOARD_ART.friends} />
              </Idle>
            </View>
          </Push>
          {openDuels > 0 && (
            <View pointerEvents="none" style={[at([334, 1018, 40, 40]), styles.badge, { borderRadius: 20 * k, borderWidth: 3 * k }]}>
              <Text allowFontScaling={false} style={[styles.badgeText, { fontSize: 20 * k }]}>
                {openDuels}
              </Text>
            </View>
          )}
          <Push box={[386, 1016, 320, 212]} at={at} label={place ? `${t("home.rank")}, ${t("online.place", { n: place })}` : t("home.rank")} onPress={() => setTab("rank")} enter={300}>
            <Art source={BOARD_ART.plank} />
            <View style={[styles.abs, { left: 20 * k, right: 20 * k, top: 28 * k, height: 50 * k }]}>
              <Label text={t("home.rank").toUpperCase()} size={34} k={k} />
            </View>
            <View pointerEvents="none" style={[styles.abs, { left: 34 * k, top: 80 * k, width: 110 * k, height: 122 * k }]}>
              <Idle kind="sway" amp={3} period={3200} delay={800}>
                <Art source={BOARD_ART.trophy} />
              </Idle>
            </View>
            <View style={[styles.abs, { left: 148 * k, top: 116 * k, width: 156 * k, height: 50 * k }]}>
              <Label text={place ? t("online.place", { n: place }) : t("online.placeNone")} size={30} k={k} bold={false} boxW={156} />
            </View>
          </Push>
        </>
      )}

      {NEW_ONLINE_LOOK && tab === "compete" && (
        <CompeteBoard
          height={areaH}
          title={t("online.compete")}
          vsTitle={t("online.vsTitle")}
          vsDesc={t("online.vsDesc")}
          friendsLabel={t("friends.title")}
          onFriends={() => setTab("friends")}
          rows={[
            { title: t("sprint.title"), desc: [todayText(sprintToday), recordOf(sprintRecord, sprintToday)].filter(Boolean).join(" · "), onPress: () => start("sprint") },
            { title: t("survival.title"), desc: [todayText(survivalToday), recordOf(survivalRecord, survivalToday)].filter(Boolean).join(" · "), onPress: () => start("survival") },
            {
              title: t("home.ghostShort"),
              desc: ghostToday === null ? t("online.ghostShort") : t("online.bestOf", { n: ghostToday, total: GHOST_ITEMS }),
              onPress: () => start("ghost"),
            },
            // Eindeutig vom „Parcours des Tages“ abgesetzt: hier gegen einen Freund
            { title: t("online.parcoursDuel"), desc: t("online.pickFriend"), onPress: () => openSheet("parcours") },
          ]}
        />
      )}

      {!NEW_ONLINE_LOOK && tab === "duel" && (
        <>
          {/* Vier gleiche Zeilen: Farbe nur im Symbol, der Stand von heute rechts */}
          <Row
            index={0}
            emphasize
            emoji="🎯"
            accent="#7C4BD8"
            title={t("hub.parcours.title")}
            desc={t(today.task)}
            stand={
              parcoursBest > 0
                ? `${t("parcours.best", { n: parcoursBest })} · ${t("online.tag.left", { h: hoursLeft })}`
                : t("online.tag.left", { h: hoursLeft })
            }
            onPress={() => openSheet("parcours")}
          />
          <Row
            index={1}
            emoji="⏱️"
            accent="#1E8A57"
            title={t("sprint.title")}
            desc={t("online.tag.sprint")}
            stand={standOf(sprintRecord, sprintToday)}
            onPress={() => openSheet("sprint")}
          />
          <Row
            index={2}
            emoji="🛡️"
            accent="#C9433A"
            title={t("survival.title")}
            desc={t("online.tag.survival")}
            stand={standOf(survivalRecord, survivalToday)}
            onPress={() => openSheet("survival")}
          />
          <Row
            index={3}
            emoji="👻"
            accent="#2C70C4"
            title={t("home.ghostShort")}
            desc={t("online.ghostShort")}
            onPress={() => openSheet("ghost")}
          />
        </>
      )}

      {tab === "friends" && <FriendsPanel />}

      {tab === "rank" && <RankingPanel />}

      <Sheet visible={picked !== null} title={NEW_ONLINE_LOOK && lastMode === "parcours" ? t("online.parcoursDuel") : pickedTitle} onClose={() => setPicked(null)}>
        {/* „Parcours · Freundesduell“ fragt nur nach dem Freund; Zufallsgegner gibt es oben bei „Spielen“ */}
        {NEW_ONLINE_LOOK ? null : (
          <AppText variant="caption" tone="textSecondary">
            {versus}
          </AppText>
        )}
        {NEW_ONLINE_LOOK && lastMode === "parcours" ? null : NEW_ONLINE_LOOK ? (
          <OptionRow icon={modeIcon} title={randomTitle} desc={randomDesc} onPress={() => picked && start(picked)} />
        ) : (
          <ModeRow
            emphasize
            emoji="🌍"
            accent="#1E8A57"
            title={randomTitle}
            desc={randomDesc}
            onPress={() => picked && start(picked)}
          />
        )}
        <AppText variant="overline" tone="textSecondary" style={[styles.group, NEW_ONLINE_LOOK && lastMode === "parcours" && styles.hidden]} accessibilityRole="header">
          {(NEW_ONLINE_LOOK ? t("duel.friend") : `👥 ${t("duel.friend")}`).toUpperCase()}
        </AppText>
        {lastMode === "ghost" ? (
          // Ghost-Rennen gegen einen Freund geht per Code (Lauf teilen, Freund gibt ihn ein)
          <>
            <AppText tone="textSecondary">{t("duel.ghostFriendInfo")}</AppText>
            <Button
              title={t("duel.toFriends")}
              icon="users"
              variant="secondary"
              onPress={() => {
                setPicked(null);
                setTab("friends");
              }}
            />
          </>
        ) : !leaderboardReady ? (
          <AppText tone="textSecondary">{t("friends.offline")}</AppText>
        ) : friends === null ? (
          <ActivityIndicator color={colors.primary} />
        ) : friends === "error" ? (
          <>
            <AppText tone="textSecondary">{t("rank.error")}</AppText>
            <Button
              title={t("common.retry")}
              icon="refresh-cw"
              variant="secondary"
              onPress={() => {
                setFriends(null);
                setTries((n) => n + 1);
              }}
            />
          </>
        ) : friends.length === 0 ? (
          <>
            <AppText tone="textSecondary">{t("duel.noFriends")}</AppText>
            <Button
              title={t("duel.toFriends")}
              icon="users"
              variant="secondary"
              onPress={() => {
                setPicked(null);
                setTab("friends");
              }}
            />
          </>
        ) : (
          <ScrollView style={styles.friendList} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.friendCards}>
            {friends.map((f) => (
              <Pressable
                key={f.code}
                accessibilityRole="button"
                accessibilityLabel={t("friends.challenge", { name: f.name })}
                onPress={() => {
                  tapHaptic();
                  if (picked) start(picked, f.code);
                }}
                style={({ pressed }) => [
                  styles.friendRow,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                  cardEdge(colors.border),
                  pressed && press.pressedLarge,
                ]}
              >
                <Avatar name={f.name} size={40} />
                <View style={styles.friendName}>
                  <AppText variant="label" numberOfLines={1}>
                    {f.name}
                  </AppText>
                  {lastMode !== "parcours" && (
                    <AppText variant="caption" tone="textSecondary">
                      {lastMode === "sprint" ? `⏱️ ${best(f.sprint)}` : `🛡️ ${best(f.survival)}`}
                    </AppText>
                  )}
                </View>
                <View style={[styles.go, { backgroundColor: colors.primary }]}>
                  <AppText variant="label" tone="onPrimary">
                    ▶
                  </AppText>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        )}
      </Sheet>


      <Sheet visible={nameOpen} title={t("online.nameEdit")} onClose={() => setNameOpen(false)}>
        <TextInput
          value={nameDraft}
          onChangeText={(v) => {
            setNameDraft(v);
            setNameInvalid(false);
          }}
          maxLength={16}
          autoFocus
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={saveName}
          placeholder={t("rank.namePlaceholder")}
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={t("rank.you")}
          style={[styles.input, { color: colors.text, borderColor: nameInvalid ? colors.warning : colors.border }]}
        />
        <AppText variant="caption" tone={nameInvalid ? "warning" : "textSecondary"}>
          {t("rank.nameInvalid")}
        </AppText>
        <Button title={t("rank.save")} onPress={saveName} />
      </Sheet>

      <Sheet visible={infoOpen} title={t("online.info")} onClose={() => setInfoOpen(false)}>
        <AppText>{t("online.infoDaily")}</AppText>
        <RuleRow points="1" text={t("online.infoHit")} />
        <RuleRow points="3" text={t("online.infoTrick")} />
        <RuleRow points="+1" text={t("online.infoClean")} />
        <AppText>{t("online.infoGhost")}</AppText>
      </Sheet>
    </Frame>
  );
}

const styles = StyleSheet.create({
  board: { flex: 1, overflow: "hidden", backgroundColor: "#8FD0F0" },
  abs: { position: "absolute" },
  pill: { paddingRight: 8 },
  info: { alignItems: "center", justifyContent: "center", backgroundColor: "#ECD0A8", borderWidth: 2, borderColor: "#B98A55" },
  btnText: { fontFamily: "Fredoka_700Bold", color: "#FFFFFF", textShadowColor: "#1D4470", textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  btnCenter: { textAlign: "center" },
  badge: { alignItems: "center", justifyContent: "center", backgroundColor: "#E2483D", borderColor: "#FFFFFF" },
  badgeText: { fontFamily: "Fredoka_700Bold", color: "#FFFFFF" },
  // Überschrift einer Gruppe: wenige, klare Abschnitte statt vieler gleicher Karten
  hidden: { display: "none" },
  group: { marginTop: Spacing.sm },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
  friendList: { maxHeight: 300 },
  friendCards: { gap: Spacing.sm, paddingBottom: Spacing.xs },
  friendRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    minHeight: 60,
    padding: Spacing.sm,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  go: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  flex: { flex: 1 },
  friendName: { flex: 1 },
  input: { minHeight: 48, borderWidth: 2, borderRadius: Radius.md, paddingHorizontal: Spacing.md, fontSize: 17 },
});
