// Datei: app/kampagne.tsx — Bereich „Kampagne“ (Einzelspieler): der Lernpfad
//
// Die Gipfel-Karte über alle sechs Welten (components/pfad/path-map.tsx) mit einem Stein je
// Level. Oben hängt ein Holzschild mit der Welt, in der man gerade scrollt. Beim Öffnen springt
// die Ansicht zur aktuellen Station. Scrollt man in eine andere Welt, schwingt das Schild und der Name der Welt
// erscheint groß in der Mitte; wird eine neue Welt frei, ziehen die Wolken über ihr weg (Nutzer, 13.12.).

import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type ComponentRef, useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";

import { CLOUD_FILL, PathMap, pathReveal, pathScale, stationY, worldTop } from "@/components/pfad/path-map";
import { AppText } from "@/components/ui/app-text";
import { useShell } from "@/components/nav/shell-context";
import { ALL_BINS } from "@/game/bins";
import { type CampaignStars, currentStation, type Station, WORLDS } from "@/game/campaign";
import { useAppSettings, useI18n } from "@/providers/app-settings";
import { sfx } from "@/utils/sfx";
import { getCampaignStars, grantCampaignHeadStart } from "@/utils/storage";

/** Schrift mit dunkler Kontur (wie auf den Holzschildern der Vorlage). */
function Outlined({ text, style, width }: { text: string; style: object; width: number }) {
  const offsets: [number, number][] = [
    [-width, 0], [width, 0], [0, -width], [0, width],
    [-width, -width], [width, -width], [-width, width], [width, width],
  ];
  return (
    <View>
      {offsets.map(([x, y], i) => (
        <AppText
          key={i}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={[style, styles.outline, { transform: [{ translateX: x }, { translateY: y }] }]}
          accessibilityElementsHidden
          importantForAccessibility="no"
        >
          {text}
        </AppText>
      ))}
      <AppText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={style}>
        {text}
      </AppText>
    </View>
  );
}

function startStation(station: Station) {
  router.push({ pathname: "/runde", params: { mode: "endless", station: station.id } });
}

export default function KampagneScreen() {
  const { t } = useI18n();
  const { reduceMotion } = useAppSettings();
  const [stars, setStars] = useState<CampaignStars | null>(null);
  /** Welt im Holzschild oben (null = die der aktuellen Station). */
  const [shownWorld, setShownWorld] = useState<number | null>(null);
  const shell = useShell();
  const insets = useSafeAreaInsets();
  /** Oberkante unter der Holz-Kopfleiste der Hülle (außerhalb: unter dem Sicherheitsabstand). */
  const headTop = insets.top + shell.topBar;
  const { width, height } = useWindowDimensions();
  const plaqueW = Math.min(width * 0.84, 340);
  /** Himmel über der Karte, damit das Holzschild oben das Schloss nicht verdeckt. */
  const sky = headTop + 6 + plaqueW * (250 / 760);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // Bereich wieder gewählt (Leiste/Wischen): zur aktuellen Station – nicht beim ersten Aufbau
  const lastTop = useRef(shell.topSignal.pfad);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      // Bestandsspieler: einmalig Welten nach Level vorab freischalten
      grantCampaignHeadStart()
        .catch(() => undefined)
        .then(getCampaignStars)
        .then((s) => active && setStars(s))
        .catch(() => active && setStars({}));
      return () => {
        active = false;
      };
    }, []),
  );

  const current = stars ? currentStation(stars) : null;
  const currentWorld = current ? WORLDS.find((w) => w.stations.some((st) => st.id === current.id)) : undefined;
  const currentId = current?.id;
  const reveal = stars ? pathReveal(stars) : null;
  const cut = reveal?.cut ?? 0;
  const openWorld = reveal?.world ?? WORLDS[0].index;

  /** Höhe der Station im Scroll-Inhalt (Karte beginnt bei `cut`, darüber nur Wolken). */
  const scrollToCurrent = useCallback(() => {
    if (!currentId) return;
    const y = stationY(currentId);
    if (y === undefined) return;
    scroll.current?.scrollTo({ y: Math.max(0, sky + (y - cut) * pathScale(width) - height * 0.55), animated: false });
  }, [currentId, width, height, sky, cut]);

  // Einmal zur aktuellen Station scrollen, sobald der Stand da ist
  const scrolledTo = useRef(false);
  useEffect(() => {
    if (scrolledTo.current || !currentId) return;
    scrolledTo.current = true;
    scrollToCurrent();
  }, [currentId, scrollToCurrent]);
  // Neue Welt frei (zurück aus dem Boss): Karte wächst oben – zur neuen Station springen
  const lastCut = useRef(cut);
  useEffect(() => {
    if (lastCut.current === cut) return;
    lastCut.current = cut;
    scrollToCurrent();
  }, [cut, scrollToCurrent]);
  useEffect(() => {
    if (shell.topSignal.pfad === lastTop.current) return;
    lastTop.current = shell.topSignal.pfad;
    scrollToCurrent();
  }, [shell.topSignal.pfad, scrollToCurrent]);

  const shownIndex = Math.min(shownWorld ?? currentWorld?.index ?? WORLDS[0].index, openWorld);

  // Welt-Wechsel: Schild schwingt, der Name erscheint groß (bei neuer Welt mit „Neue Welt!“)
  const [banner, setBanner] = useState<{ world: number; fresh: boolean; n: number } | null>(null);
  const [seenOpen, setSeenOpen] = useState<number | null>(null);
  if (reveal && seenOpen !== reveal.world) {
    setSeenOpen(reveal.world);
    if (seenOpen !== null && reveal.world > seenOpen) {
      setShownWorld(reveal.world);
      setBanner((b) => ({ world: reveal.world, fresh: true, n: (b?.n ?? 0) + 1 }));
    }
  }
  const [swing] = useState(() => new Animated.Value(0));
  const [show] = useState(() => new Animated.Value(0));
  const bannerN = banner?.n ?? 0;
  const fresh = banner?.fresh ?? false;
  useEffect(() => {
    if (bannerN === 0) return;
    sfx(fresh ? "unlock" : "swish", { volume: fresh ? 1 : 0.5 });
    const step = (v: number, d: number) => Animated.timing(swing, { toValue: v, duration: d, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    swing.setValue(0);
    const sw = reduceMotion ? null : Animated.sequence([step(1, 160), step(-0.7, 260), step(0.4, 220), step(-0.15, 180), step(0, 160)]);
    sw?.start();
    show.setValue(0);
    const sh = Animated.sequence([
      Animated.delay(fresh ? 1100 : 0),
      Animated.spring(show, { toValue: 1, friction: 6, tension: 90, useNativeDriver: true }),
      Animated.delay(fresh ? 1500 : 700),
      Animated.timing(show, { toValue: 0, duration: 380, useNativeDriver: true }),
    ]);
    sh.start();
    return () => {
      sw?.stop();
      sh.stop();
    };
  }, [bannerN, fresh, swing, show, reduceMotion]);
  const plaqueWorld = WORLDS.find((w) => w.index === shownIndex) ?? WORLDS[0];
  /** Das Schild zeigt die Welt, in der man gerade scrollt (Welt 6 liegt oben, Welt 1 unten). */
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    // Messpunkt wandert mit: ganz oben nahe am Schild, ganz unten nahe am unteren Rand
    const p = Math.min(1, Math.max(0, contentOffset.y / Math.max(1, contentSize.height - layoutMeasurement.height)));
    const y = (contentOffset.y + sky + p * (height * 0.8 - sky) - sky) / pathScale(width) + cut;
    let idx = WORLDS[WORLDS.length - 1].index;
    let best = -1;
    for (const w of WORLDS) {
      const top = worldTop(w);
      if (top <= y && top > best) {
        best = top;
        idx = w.index;
      }
    }
    idx = Math.min(idx, openWorld);
    if (idx !== shownIndex) {
      setShownWorld(idx);
      setBanner((b) => ({ world: idx, fresh: false, n: (b?.n ?? 0) + 1 }));
    }
  };

  const tricky = plaqueWorld.newBins.length === 0;
  const title = `${t("campaign.world", { n: plaqueWorld.index })}: ${t(`path.land${plaqueWorld.index}` as "path.land1")}`;
  const sub = tricky
    ? t("path.sub6")
    : plaqueWorld.bins
        .map((k) => ALL_BINS.find((b) => b.key === k))
        .filter((b) => !!b)
        .map((b) => t(b.labelKey))
        .join(" & ");

  return (
    <View style={styles.screen}>
      <ScrollView
        ref={scroll}
        onScroll={onScroll}
        scrollEventThrottle={64}
        bounces={false}
        overScrollMode="never"
        contentContainerStyle={{ paddingBottom: shell.bottomInset }}
      >
        <View style={[styles.sky, { height: sky }, cut > 0 && { backgroundColor: CLOUD_FILL }]} />
        {stars && current && reveal && (
          <PathMap
            stars={stars}
            current={current}
            reveal={reveal}
            width={width}
            onStation={startStation}
          />
        )}
      </ScrollView>
      <View pointerEvents="none" style={[styles.plaqueWrap, { top: headTop + 6 }]}>
        <Animated.View
          style={{
            width: plaqueW,
            height: plaqueW * (250 / 760),
            // Drehpunkt oben (an den Seilen)
            transform: [
              { translateY: -plaqueW * (125 / 760) },
              { rotate: swing.interpolate({ inputRange: [-1, 1], outputRange: ["-5deg", "5deg"] }) },
              { translateY: plaqueW * (125 / 760) },
            ],
          }}
          accessible
          accessibilityRole="header"
          accessibilityLabel={`${title}. ${sub}`}
        >
          {/* Holzbrett im Stil der Level-Schilder (tools/pfad-schilder.ps1), hängt an zwei Seilen */}
          {[0.2, 0.8].map((at) => (
            <View key={at} style={[styles.rope, { left: plaqueW * at - 3, top: -(headTop + 6), height: headTop + 6 + plaqueW * 0.05 }]} />
          ))}
          <Image source={require("@/assets/pfad/welt-schild.png")} contentFit="fill" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
          <View style={styles.plaqueText}>
            <Outlined text={title} style={styles.plaqueTitle} width={2.5} />
            <Outlined text={sub} style={styles.plaqueSub} width={1.5} />
          </View>
        </Animated.View>
      </View>
      {banner && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.banner,
            { top: height * 0.36, opacity: show, transform: [{ scale: show.interpolate({ inputRange: [0, 1], outputRange: [reduceMotion ? 1 : 0.6, 1] }) }] },
          ]}
        >
          {banner.fresh && <Outlined text={t("path.newWorld")} style={styles.bannerNew} width={2} />}
          <Outlined text={t("campaign.world", { n: banner.world })} style={styles.bannerTitle} width={3} />
          <Outlined text={t(`path.land${banner.world}` as "path.land1")} style={styles.bannerSub} width={2} />
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#B26E46" },
  sky: { backgroundColor: "#3C9AE0" },
  outline: { position: "absolute", left: 0, right: 0, color: "#3A2210", textShadowColor: "transparent", textAlign: "center" },
  plaqueWrap: { position: "absolute", top: 0, left: 0, right: 0, alignItems: "center" },
  plaqueText: { position: "absolute", left: "7%", right: "7%", top: "8%", height: "84%", alignItems: "center", justifyContent: "center" },
  rope: { position: "absolute", width: 6, borderRadius: 3, backgroundColor: "#C9A36B", borderLeftWidth: 1.5, borderRightWidth: 1.5, borderColor: "#7A5530" },
  plaqueTitle: { color: "#FFF3D6", fontSize: 19, lineHeight: 24, fontFamily: "Fredoka_700Bold", textAlign: "center" },
  banner: { position: "absolute", left: 24, right: 24, alignItems: "center" },
  bannerNew: { color: "#FFD23E", fontSize: 22, lineHeight: 28, fontFamily: "Fredoka_700Bold", textAlign: "center" },
  bannerTitle: { color: "#FFF3D6", fontSize: 44, lineHeight: 52, fontFamily: "Fredoka_700Bold", textAlign: "center" },
  bannerSub: { color: "#FFD98A", fontSize: 20, lineHeight: 26, fontFamily: "Fredoka_700Bold", textAlign: "center" },
  plaqueSub: { color: "#FFD98A", fontSize: 13, lineHeight: 17, fontFamily: "Fredoka_700Bold", textAlign: "center" },
});
