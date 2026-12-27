// Datei: app/buch.tsx — Sammelbuch als „Regal“, 1:1 nach dem Entwurf des Nutzers (13.12.)
//
// Kulisse, Pergament-Schild, Holzregal, Titel-Schild, Reiter, Kacheln und Zurück-Knopf sind aus dem Entwurf
// ausgeschnitten (tools/regal-bilder.ps1 → assets/regal). Darauf liegen nur die echten Inhalte: der gewählte
// Gegenstand schwebt als Bild seines Spielmodells über dem Schild, darunter Name, Fakt und „Gefunden“; im Regal
// ein Reiter je Tonne und alle Gegenstände dieser Tonne als Modell (noch nicht entdeckte blass mit Schloss).
// Alle Maße sind Bildpunkte im Entwurf (756 × 1344), k = Punkte je Bildpunkt; die Kulisse steht unten bündig,
// darüber geht der Himmel weiter.

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Animated, Easing, type ImageStyle, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useShell } from "@/components/nav/shell-context";
import { tapHaptic } from "@/components/ui/press";
import { BOOK_IMAGES } from "@/constants/book-images";
import { type Category, type Item, ITEMS } from "@/constants/items";
import { BinColors } from "@/constants/theme";
import { MEDAL_ICON, medalFor } from "@/game/mastery";
import { type TranslationKey } from "@/i18n";
import { BOOK_FACTS } from "@/i18n/book-facts";
import { useAppSettings, useI18n } from "@/providers/app-settings";
import { goHome } from "@/utils/nav";
import { sfx } from "@/utils/sfx";
import { getItemStats, type ItemStats } from "@/utils/storage";

import { CATEGORY_BIN } from "./sammelbuch";

const ART = {
  scene: require("../assets/regal/kulisse.jpg"),
  back: require("../assets/regal/zurueck.png"),
  banner: require("../assets/regal/schild.png"),
  tabOn: require("../assets/regal/reiter-an.png"),
  tabOff: require("../assets/regal/reiter-aus.png"),
  tile: require("../assets/regal/kachel.png"),
};
/** Entwurf in Bildpunkten. */
const W = 756;
const H = 1344;
/** Himmel oben im Entwurf (links → rechts), für den Streifen über der Kulisse. */
const SKY = ["#B8E1F5", "#9CD8F0", "#91D2F0"] as const;

/** Reiter: erst die drei Grund-Tonnen wie im Spiel, dann die freischaltbaren. */
const CATEGORY_ORDER: Category[] = ["Biomüll", "Gelber Sack", "Restmüll", "Papier", "Glas", "Sondermüll"];
const TAB_ICON: Record<Category, keyof typeof MaterialCommunityIcons.glyphMap> = {
  Biomüll: "sprout",
  "Gelber Sack": "recycle",
  Restmüll: "delete",
  Papier: "newspaper-variant",
  Glas: "bottle-wine",
  Sondermüll: "battery",
};

/** Lage im Entwurf: Reiter (Bildbreite 85), Regal-Inneres, Kacheln (127 inkl. Rand), Abstände. */
const TAB = { x: 96, y: 797, w: 85, h: 52, step: 93 };
const INSIDE = { x: 73, y: 870, w: 610, h: 403 };
const TILE = 127;
const TILE_GAP_X = 15;
const TILE_GAP_Y = 8;
/** Breite des Holzrahmens (Schild und Regal) im Entwurf. */
const FRAME_W = 660;

const INK = "#4A2F1E";
const TITLE = "Fredoka_700Bold";
/** In der Hülle (Reiter „Regal“): sichtbarer Ausschnitt des Entwurfs zwischen Kopf- und Reiterleiste
 *  (ab dem schwebenden Gegenstand bis unters Regal; Titel-Schild und Zurück-Knopf entfallen). */
const SHELL_TOP = 180;
const SHELL_BOTTOM = 1290;
const BODY = "Fredoka_600SemiBold";

/** Eigene Seite (Knopf „Regal“ auf dem Startschirm). */
export default function BookScreen() {
  return <Shelf />;
}

/** In der Sammlung (Reiter „Sammelbuch“): ohne Kopf, Ausschnitt ab dem Schild. */
export function BookInShelf() {
  return <Shelf embedded />;
}

/** Text mit dunkelbraunem Rand wie im Entwurf (vier versetzte Kopien darunter). */
function Outlined({ text, size, color, edge, k }: { text: string; size: number; color: string; edge: string; k: number }) {
  const d = Math.max(1.5, 3 * k);
  return (
    <View>
      {[
        [-d, 0],
        [d, 0],
        [0, -d],
        [0, d],
        [0, d * 2],
      ].map(([x, y]) => (
        <Text key={`${x},${y}`} allowFontScaling={false} numberOfLines={1} style={[styles.outlined, { fontSize: size, color: edge, transform: [{ translateX: x }, { translateY: y }] }]}>
          {text}
        </Text>
      ))}
      <Text accessibilityRole="header" allowFontScaling={false} numberOfLines={1} style={{ fontFamily: TITLE, fontSize: size, color }}>
        {text}
      </Text>
    </View>
  );
}

function Shelf({ embedded = false }: { embedded?: boolean }) {
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // So groß, dass der Holzrahmen (660 Bildpunkte) gerade in die Breite passt – der Garten links und rechts
  // darf abgeschnitten werden – und nie höher als der Schirm. In der Sammlung: Rand wie HubScreen (Spacing.md + 4).
  const shell = useShell();
  const framed = shell.inShell && !embedded;
  const headTop = insets.top + shell.topBar;
  const avail = embedded ? window.width - 40 : window.width;
  const widthK = (Math.min(avail, 560) - 12) / FRAME_W;
  const k = embedded
    ? (avail - 4) / FRAME_W
    : framed
      ? Math.min(widthK, (window.height - shell.bottomInset - headTop) / (SHELL_BOTTOM - SHELL_TOP))
      : Math.min(window.height / H, widthK);
  const left0 = (avail - W * k) / 2;
  const { t, lang, itemName, itemFact } = useI18n();
  const { reduceMotion } = useAppSettings();

  const [stats, setStats] = useState<ItemStats>({});
  const [tab, setTab] = useState<Category>(CATEGORY_ORDER[0]);
  const [picked, setPicked] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      getItemStats()
        .then((v) => active && setStats(v))
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  const known = (item: Item) => (stats[item.name]?.correct ?? 0) > 0;
  const items = ITEMS.filter((i) => i.category === tab);
  const selected = items.find((i) => i.name === picked) ?? items.find(known) ?? items[0];
  const open = known(selected);
  const medal = open ? medalFor(stats[selected.name]?.correct ?? 0) : null;
  const factOf = (item: Item) => itemFact(item) ?? BOOK_FACTS[item.name]?.[lang];
  const binKey = CATEGORY_BIN[selected.category];

  // Gegenstand schwebt sanft; beim Wechsel springt er kurz auf
  const [float] = useState(() => new Animated.Value(0));
  const [pop] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(float, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(float, { toValue: 0, duration: 1500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [float, reduceMotion]);
  const choose = (item: Item) => {
    sfx("tap");
    tapHaptic();
    setPicked(item.name);
    if (reduceMotion) return;
    pop.setValue(0.82);
    Animated.spring(pop, { toValue: 1, speed: 18, bounciness: 12, useNativeDriver: true }).start();
  };
  const chooseTab = (category: Category) => {
    sfx("tap");
    tapHaptic();
    setTab(category);
    setPicked(null);
  };

  // Kulisse unten bündig (eigene Seite) bzw. ab dem Schild (in der Sammlung)
  const cropTop = embedded ? 190 : 0;
  const sceneH = (H - cropTop - (embedded ? 50 : 0)) * k;
  const top = embedded ? -cropTop * k : framed ? window.height - shell.bottomInset - SHELL_BOTTOM * k : window.height - H * k;
  /** Lage im Entwurf → Style (relativ zur Kulisse). */
  const at = (x: number, y: number, w: number, h: number): ViewStyle => ({ position: "absolute", left: left0 + x * k, top: top + y * k, width: w * k, height: h * k });

  const model = 236;
  const scene = (
    <>
      <Image source={ART.scene} contentFit="fill" style={at(0, 0, W, H) as ImageStyle} />

      {/* Schatten und Funkeln wie im Entwurf */}
      <View pointerEvents="none" style={[at(326, 458, 108, 16), styles.shadow, { borderRadius: 54 * k, opacity: open ? 1 : 0.5, boxShadow: `0px 0px ${10 * k}px ${6 * k}px rgba(120,86,40,0.10)` }]} />
      {(
        [
          [289, 246, 30],
          [264, 276, 20],
          [466, 220, 24],
          [452, 390, 22],
        ] as const
      ).map(([x, y, size]) => (
        <Text key={x} pointerEvents="none" allowFontScaling={false} style={[styles.sparkle, { left: left0 + x * k, top: top + y * k, fontSize: size * k, opacity: open ? 1 : 0.45 }]}>
          ✦
        </Text>
      ))}
      {/* Gegenstand: Bild seines Spielmodells, schwebt über der Oberkante des Schilds */}
      <Animated.View
        pointerEvents="none"
        accessible
        accessibilityRole="image"
        accessibilityLabel={open ? itemName(selected) : t("book.lockedItem")}
        style={[
          at(380 - model / 2, 220, model, model),
          { opacity: open ? 1 : 0.5, transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -8 * k] }) }, { scale: pop }] },
        ]}
      >
        <Image source={BOOK_IMAGES[selected.name]} contentFit="contain" style={StyleSheet.absoluteFill as ImageStyle} />
      </Animated.View>

      {/* Name, Fakt, Gefunden */}
      <View style={[at(110, 500, 536, 140), styles.center]}>
        <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: TITLE, fontSize: 40 * k, color: INK }}>
          {open ? itemName(selected) : t("book.locked")}
        </Text>
        <View style={[styles.row, { gap: 8 * k, marginTop: 10 * k }]}>
          <MaterialCommunityIcons name="recycle" size={30 * k} color="#3BA53A" />
          <Text allowFontScaling={false} numberOfLines={2} adjustsFontSizeToFit style={{ flexShrink: 1, fontFamily: BODY, fontSize: 25 * k, color: "#3A2A20", textAlign: "center" }}>
            {open ? factOf(selected) : t("book.lockedHint")}
          </Text>
        </View>
      </View>
      <View style={[at(150, 642, 456, 60), styles.row, { justifyContent: "center", gap: 12 * k }]}>
        <View style={[styles.pill, open ? styles.found : styles.locked, { borderRadius: 14 * k, borderWidth: 3 * k, paddingHorizontal: 20 * k, gap: 9 * k }]}>
          <MaterialCommunityIcons name={open ? "check-circle" : "lock"} size={30 * k} color={open ? "#3E9A3C" : "#8C8F99"} />
          <Text allowFontScaling={false} numberOfLines={1} style={{ fontFamily: BODY, fontSize: 27 * k, color: open ? "#3E8E3E" : "#6E717B" }}>
            {open ? t("book.found") : t("book.notFound")}
          </Text>
          {medal && (
            <Text allowFontScaling={false} style={{ fontSize: 24 * k }}>
              {MEDAL_ICON[medal]}
            </Text>
          )}
        </View>
        <View style={[styles.pill, { borderRadius: 14 * k, paddingHorizontal: 18 * k, backgroundColor: BinColors[binKey].fill }]}>
          <Text allowFontScaling={false} numberOfLines={1} style={{ fontFamily: TITLE, fontSize: 24 * k, color: BinColors[binKey].on }}>
            {t(`bin.${binKey}` as TranslationKey)}
          </Text>
        </View>
      </View>

      {/* Reiter: einer je Tonne */}
      {CATEGORY_ORDER.map((category, i) => {
        const on = category === tab;
        const key = CATEGORY_BIN[category];
        const all = ITEMS.filter((it) => it.category === category);
        const got = all.filter(known).length;
        return (
          <Pressable
            key={category}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${t(`bin.${key}` as TranslationKey)}, ${got} / ${all.length}`}
            onPress={() => chooseTab(category)}
            style={({ pressed }) => [at(TAB.x + i * TAB.step, TAB.y + (on ? 0 : 4), TAB.w, TAB.h - (on ? 0 : 4)), styles.center, pressed && styles.down]}
          >
            <Image source={on ? ART.tabOn : ART.tabOff} contentFit="fill" style={StyleSheet.absoluteFill as ImageStyle} />
            <MaterialCommunityIcons name={TAB_ICON[category]} size={(on ? 34 : 30) * k} color={on ? "#5B3A1F" : "#6B4527"} style={{ marginTop: 4 * k }} />
          </Pressable>
        );
      })}

      {/* Regal-Inneres: alle Gegenstände der Tonne */}
      <View style={at(INSIDE.x, INSIDE.y, INSIDE.w, INSIDE.h)}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.grid,
            { paddingHorizontal: ((INSIDE.w - 4 * TILE - 3 * TILE_GAP_X) / 2) * k, paddingVertical: 12 * k, columnGap: TILE_GAP_X * k, rowGap: TILE_GAP_Y * k },
          ]}
        >
          {items.map((item) => {
            const isOpen = known(item);
            const on = item.name === selected.name;
            return (
              <Pressable
                key={item.name}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={isOpen ? itemName(item) : t("book.lockedItem")}
                onPress={() => choose(item)}
                style={({ pressed }) => [{ width: TILE * k, height: TILE * k }, styles.center, pressed && styles.down]}
              >
                {/* Kachel: entdeckt hell, sonst durchscheinend auf dem Holz (wie im Entwurf) */}
                <Image source={ART.tile} contentFit="fill" style={[StyleSheet.absoluteFill as ImageStyle, !isOpen && styles.ghost]} />
                {on && <View pointerEvents="none" style={[styles.picked, { left: 5 * k, right: 5 * k, top: 5 * k, bottom: 5 * k, borderRadius: 16 * k, borderWidth: 4 * k }]} />}
                <Image source={BOOK_IMAGES[item.name]} contentFit="contain" style={[{ width: 92 * k, height: 92 * k } as ImageStyle, !isOpen && styles.faded]} />
                {!isOpen && <MaterialCommunityIcons name="lock" size={40 * k} color="#F4B82E" style={[styles.lock, { right: 10 * k, bottom: 10 * k, textShadowRadius: 4 * k }]} />}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </>
  );

  if (embedded) return <View style={{ width: avail, height: sceneH, overflow: "hidden", alignSelf: "center" }}>{scene}</View>;
  return (
    <View style={styles.root}>
      {/* Himmel über der Kulisse (hohe Bildschirme) */}
      <LinearGradient colors={SKY} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
      {scene}
      {/* Kopf: Zurück-Knopf und Titel-Schild genau in der Mitte (nicht in der Hülle: dort Holz-Kopfleiste) */}
      {!framed && (
      <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("common.back")}
        hitSlop={8}
        onPress={() => {
          sfx("tap");
          tapHaptic();
          if (router.canGoBack()) router.back();
          else goHome();
        }}
        style={({ pressed }) => [{ position: "absolute", left: Math.max(12, left0 + 40 * k), top: insets.top + 6, width: 94 * k, height: 97 * k }, pressed && styles.down]}
      >
        <Image source={ART.back} contentFit="contain" style={StyleSheet.absoluteFill as ImageStyle} />
      </Pressable>
      <View pointerEvents="none" style={[styles.center, { position: "absolute", left: window.width / 2 - 167 * k, top: insets.top + 6 + (97 - 120) * k * 0.5, width: 334 * k, height: 120 * k }]}>
        <Image source={ART.banner} contentFit="contain" style={StyleSheet.absoluteFill as ImageStyle} />
        <View style={{ marginTop: -14 * k }}>
          <Outlined text={t("nav.regal").toUpperCase()} size={50 * k} color="#FFF1D6" edge="#5A3517" k={k} />
        </View>
      </View>
      </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: SKY[1] },
  row: { flexDirection: "row", alignItems: "center" },
  center: { alignItems: "center", justifyContent: "center" },
  down: { transform: [{ scale: 0.93 }] },
  outlined: { position: "absolute", fontFamily: TITLE },
  shadow: { backgroundColor: "rgba(120,86,40,0.10)" },
  sparkle: { position: "absolute", color: "#FFFFFF", textShadowColor: "rgba(150,120,60,0.45)", textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 4 },
  pill: { flexDirection: "row", alignItems: "center", justifyContent: "center", height: "100%" },
  found: { backgroundColor: "#E3EFD0", borderColor: "#A9CF8E" },
  locked: { backgroundColor: "#ECE6DA", borderColor: "#C9C1B2" },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  ghost: { opacity: 0.32 },
  faded: { opacity: 0.5 },
  picked: { position: "absolute", borderColor: "#FFC93C" },
  lock: { position: "absolute", textShadowColor: "rgba(60,30,0,0.55)", textShadowOffset: { width: 0, height: 1 } },
});
