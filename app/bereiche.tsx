// Datei: app/bereiche.tsx — Hülle der vier Hauptseiten: Pfad · Trickwurf · Online · Regal
//
// Nach dem Entwurf des Nutzers (13.12.): oben auf allen vier Seiten dieselbe Holz-Kopfleiste (Level + XP links,
// Sterne, Flamme, Zahnrad rechts), unten die feste Holz-Reiterleiste. Kein Zurück-Pfeil auf den Hauptseiten –
// der gehört nur in Unteransichten (Einstellungen, Runden …), die darüber öffnen und mit „Zurück“ hierher führen.
// Der Pfad ist der Einstieg beim App-Start; „Trickwurf“ zeigt direkt die Auswahl der Trick-Orte (app/trickmodus.tsx).
// Wechseln: Reiter antippen oder nach links/rechts wischen (Nutzer, 14.12.) – die Seiten liegen nebeneinander
// (AreaPager).

import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AreaPager } from "@/components/nav/area-pager";
import { type Shell, ShellContext } from "@/components/nav/shell-context";
import { MAIN_TABS, type MainTab, woodTabBarHeight, WoodTabBar } from "@/components/nav/wood-tab-bar";
import { WOOD_TOP_BAR, WoodTopBar } from "@/components/nav/wood-top-bar";
import { type AreaKey } from "@/constants/areas";
import { useAppSettings } from "@/providers/app-settings";
import { fetchOpenChallenges, leaderboardReady } from "@/utils/leaderboard";
import { playMusic, refreshMusicSetting } from "@/utils/music";
import { refreshSfxSetting } from "@/utils/sfx";
import { flushThrowRecords, getChests } from "@/utils/storage";

import BookScreen from "./buch";
import KampagneScreen from "./kampagne";
import OnlineScreen from "./online";
import TrickModeScreen from "./trickmodus";

const asTab = (value: string | undefined): MainTab => (MAIN_TABS as readonly string[]).includes(value ?? "") ? (value as MainTab) : "pfad";

export default function BereicheScreen() {
  const { start, tab } = useLocalSearchParams<{ start?: string; tab?: string }>();
  const { reduceMotion } = useAppSettings();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [active, setActive] = useState<MainTab>(() => asTab(start));
  /** Jeder Wechsel (auch Antippen des schon gewählten Reiters) lässt die Seite oben beginnen. */
  const [tops, setTops] = useState<Record<AreaKey, number>>({ pfad: 0, online: 0, regal: 0 });
  const [tabs, setTabs] = useState<Shell["tabs"]>(() => (start && tab ? { [start]: { tab, n: 1 } } : {}));
  const [chestWaiting, setChestWaiting] = useState(false);
  const [duels, setDuels] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      refreshSfxSetting();
      // Ruhige Menü-Musik (blendet sanft von der Runde herüber)
      refreshMusicSetting().then(() => playMusic("menu"));
      // Gesammelte Würfe der letzten Runde schreiben (Kopfleiste und Seiten lesen danach frisch)
      flushThrowRecords().catch(() => undefined);
      getChests()
        .then((c) => active && setChestWaiting(c.earned - c.opened > 0))
        .catch(() => undefined);
      // Offene Herausforderungen → roter Punkt am Reiter „Online“ (still, falls offline)
      if (leaderboardReady)
        fetchOpenChallenges(60_000)
          .then((open) => active && setDuels(open.length))
          .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  const select = useCallback((key: MainTab) => {
    setActive(key);
    if (key !== "trick") setTops((n) => ({ ...n, [key]: n[key] + 1 }));
  }, []);
  const goArea = useCallback(
    (key: AreaKey, wish?: string) => {
      if (wish) setTabs((old) => ({ ...old, [key]: { tab: wish, n: (old[key]?.n ?? 0) + 1 } }));
      select(key);
    },
    [select],
  );

  const shell = useMemo<Shell>(
    () => ({
      inShell: true,
      bottomInset: woodTabBarHeight(width, insets.bottom),
      topBar: WOOD_TOP_BAR,
      goArea,
      tabs,
      topSignal: tops,
      chestWaiting,
      setChestWaiting,
    }),
    [width, insets.bottom, goArea, tabs, tops, chestWaiting],
  );

  return (
    <ShellContext.Provider value={shell}>
      <View style={styles.root}>
        <AreaPager index={MAIN_TABS.indexOf(active)} onIndexChange={(i) => select(MAIN_TABS[i])} reduceMotion={reduceMotion}>
          {[
            () => <KampagneScreen />,
            () => <TrickModeScreen />,
            () => <OnlineScreen />,
            () => <BookScreen />,
          ]}
        </AreaPager>
        <WoodTopBar />
        <WoodTabBar active={active} dots={{ online: duels > 0, regal: chestWaiting }} onSelect={select} />
      </View>
    </ShellContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#6B4321" },
});
