// Datei: app/buch.tsx — Sammelbuch im neuen Entwurf (testweise über „Regal“ auf dem Startschirm)
//
// Aufgeschlagenes Buch: links 12 Gegenstände je Seite, rechts der angetippte mit
// Tonne und Fakt; Blättern per Pfeil, oder das Blatt mit dem Finger ziehen. Unten ein Fun Fact je Besuch. Alle Werte
// kommen aus dem echten Spielstand. Maße in Punkten des Entwurfs (390 × 844).

import { Feather } from "@expo/vector-icons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { type ReactNode, useCallback, useRef, useState } from "react";
import { Animated, Easing, type ImageStyle, Pressable, StyleSheet, Text, useWindowDimensions, View, type ViewStyle } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";

import { tapHaptic } from "@/components/ui/press";
import { ItemPreview3D } from "@/components/game/item-preview";
import { BOOK_IMAGES } from "@/constants/book-images";
import { ITEM_IMAGE_BG, ITEM_IMAGES } from "@/constants/item-images";
import { type Category, type Item, ITEMS } from "@/constants/items";
import { BinColors } from "@/constants/theme";
import { MEDAL_ICON, medalFor } from "@/game/mastery";
import { type TranslationKey } from "@/i18n";
import { BOOK_FACTS, FUN_FACTS, nextFunFact } from "@/i18n/book-facts";
import { useAppSettings, useI18n } from "@/providers/app-settings";
import { sfx } from "@/utils/sfx";
import { getCampaignStars, getItemStats, type ItemStats } from "@/utils/storage";

import { CATEGORY_BIN, masteryOf } from "./sammelbuch";

const BACKGROUND = require("../assets/book/hintergrund.png");
const WIDTH = 390;
const HEIGHT = 844;
const PER_PAGE = 12;

/** Reihenfolge der Kapitel: erst die drei Grund-Tonnen wie im Spiel, dann die freischaltbaren. */
const CATEGORY_ORDER: Category[] = ["Biomüll", "Gelber Sack", "Restmüll", "Papier", "Glas", "Sondermüll"];

/** Jede Doppelseite gehört genau einer Tonne. Hat eine Tonne mehr als 12 Gegenstände,
 *  wird sie gleichmäßig auf mehrere Seiten verteilt (nicht 12 + 3). */
type BookPage = { category: Category; items: Item[]; part: number; parts: number };
const BOOK_PAGES: BookPage[] = CATEGORY_ORDER.flatMap((category) => {
  const all = ITEMS.filter((i) => i.category === category);
  const parts = Math.max(1, Math.ceil(all.length / PER_PAGE));
  const size = Math.ceil(all.length / parts);
  return Array.from({ length: parts }, (_, part) => ({ category, items: all.slice(part * size, (part + 1) * size), part, parts }));
}).filter((p) => p.items.length > 0);
const PAGES = BOOK_PAGES.length;

const NAVY = "#3E4D72";
const NAVY_DARK = "#232E4B";
const CREAM = "#FFF8E6";
const SAND = "#F2E2B8";
const SAND_DARK = "#C9AE74";
const INK = "#33313F";
const GREEN = "#56C23F";
const WOOD = "#8B5D33";

const TITLE = "Fredoka_700Bold";
const BODY = "Fredoka_600SemiBold";

type Box = [x: number, y: number, width: number, height: number];

/** Ecke des Buchbereichs und die beiden Seiten (Entwurfs-Maße). */
const BOOK: [number, number] = [0, 194];
const LEFT: Box = [16, 204, 178, 314];
const RIGHT: Box = [196, 204, 178, 314];

/** Eigene Seite (Knopf „Regal“ auf dem Startschirm): ganzer Bildschirm mit Garten und Kopf. */
export default function BookScreen() {
  return <Book />;
}

/** Im Regal (untere Leiste): nur das Buch – ohne Kopf, Garten und Zurück-Knopf, eingepasst in die Breite. */
export function BookInShelf() {
  return <Book embedded />;
}

/** Ausschnitt des Entwurfs im Regal: vom Fortschrittsbalken bis unter den Wissens-Kasten. */
const SHELF_TOP = 118;
const SHELF_HEIGHT = 636;
/** Rand links und rechts im Regal (wie HubScreen: Spacing.md + 4). */
const SHELF_MARGIN = 20;

function Book({ embedded = false }: { embedded?: boolean }) {
  const window = useWindowDimensions();
  const s = embedded ? (window.width - SHELF_MARGIN * 2) / WIDTH : Math.min(window.width / WIDTH, window.height / HEIGHT);
  /** Lage im Entwurf → Style. `inside` = Ecke des umgebenden Teils. */
  const at = ([x, y, width, height]: Box, inside: [number, number] = [0, 0]): ViewStyle => ({
    position: "absolute",
    left: (x - inside[0]) * s,
    top: (y - inside[1]) * s,
    width: width * s,
    height: height * s,
  });
  const font = (size: number, family = BODY, color = INK) => ({ fontFamily: family, fontSize: size * s, color });

  const { t, lang, itemName, itemFact } = useI18n();
  const [stats, setStats] = useState<ItemStats>({});
  const [stars, setStars] = useState(0);
  const [page, setPage] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      getItemStats()
        .then((v) => active && setStats(v))
        .catch(() => undefined);
      getCampaignStars()
        .then((all) => active && setStars(Object.values(all).reduce((a, b) => a + b, 0)))
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  const { reduceMotion } = useAppSettings();
  // Ein Fun Fact je Besuch des Buchs
  const [funFact] = useState(nextFunFact);
  // Umblättern: Zielseite und Richtung, solange das Blatt unterwegs ist
  // `committed` = die Seite wird sicher gewechselt (beim Ziehen erst nach dem Loslassen)
  const [flip, setFlip] = useState<{ to: number; dir: 1 | -1; committed: boolean } | null>(null);
  const drag = useRef<{ to: number; dir: 1 | -1; progress: number } | null>(null);
  const [turned] = useState(() => new Animated.Value(0));

  const known = (item: Item) => (stats[item.name]?.correct ?? 0) > 0;
  const found = ITEMS.filter(known).length;
  const itemsOf = (p: number) => BOOK_PAGES[p].items;
  /** Ohne Auswahl: der erste entdeckte Gegenstand der Seite. */
  const selectedOf = (p: number) => {
    const items = itemsOf(p);
    return items.find((i) => i.name === picked) ?? items.find(known) ?? items[0];
  };
  /** Fakt aus dem Spiel, sonst der eigene fürs Sammelbuch. */
  const factOf = (item: Item) => itemFact(item) ?? BOOK_FACTS[item.name]?.[lang];

  const press = (action: () => void) => () => {
    sfx("tap");
    tapHaptic();
    action();
  };
  const neighbour = (dir: 1 | -1) => (page + dir + PAGES) % PAGES;
  const rustle = () => sfx("swish", { volume: 0.25, rate: 1.5 });
  /** Blatt von `from` (0…1) zu Ende fallen lassen: weiter auf die neue Seite oder zurück. */
  const settle = (to: number, commit: boolean, from: number) => {
    // Papier beschleunigt, schwingt über die Mitte und setzt sanft auf; zurückfallen geht schneller
    Animated.timing(turned, {
      toValue: commit ? 1 : 0,
      duration: commit ? 140 + 480 * (1 - from) : 80 + 260 * from,
      easing: commit ? Easing.inOut(Easing.cubic) : Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start(() => {
      if (commit) {
        setPage(to);
        // leises Aufsetzen des Blatts
        sfx("tap", { volume: 0.18, rate: 0.8 });
      }
      setFlip(null);
    });
  };
  const turn = (dir: 1 | -1) => {
    if (flip) return;
    const to = neighbour(dir);
    setPicked(null);
    rustle();
    if (reduceMotion) {
      setPage(to);
      return;
    }
    turned.setValue(0);
    setFlip({ to, dir, committed: true });
    settle(to, true, 0);
  };
  /** Loslassen: über die Mitte gezogen oder mit Schwung → umblättern, sonst zurück. */
  const release = (velocityX: number) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const commit = d.progress > 0.5 || -velocityX * d.dir > 500;
    if (commit) {
      setPicked(null);
      rustle();
      setFlip({ to: d.to, dir: d.dir, committed: true });
    }
    settle(d.to, commit, d.progress);
  };
  // Das Blatt hängt am Finger: nach links = weiter, nach rechts = zurück
  // (die Refs werden nur in den Gesten-Rückrufen gelesen, nicht beim Rendern)
  /* eslint-disable react-hooks/refs */
  const swipe = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-10, 10])
    .onUpdate((e) => {
      if (reduceMotion) return;
      if (!drag.current) {
        if (flip || e.translationX === 0) return;
        const dir = e.translationX < 0 ? 1 : -1;
        drag.current = { to: neighbour(dir), dir, progress: 0 };
        turned.setValue(0);
        setFlip({ to: drag.current.to, dir, committed: false });
      }
      const d = drag.current;
      // Eine Buchbreite Weg = ganz umgeblättert
      d.progress = Math.min(Math.max((-e.translationX * d.dir) / (300 * s), 0), 1);
      turned.setValue(d.progress);
    })
    .onEnd((e) => {
      if (!reduceMotion) release(e.velocityX);
      else if (Math.abs(e.translationX) > 40) turn(e.translationX < 0 ? 1 : -1);
    })
    // abgebrochen (z. B. Anruf)
    .onFinalize(() => release(0));
  /* eslint-enable react-hooks/refs */
  /** Creme-Knopf mit Pfeil (Zurück und Blättern). */
  const arrow = (box: Box, icon: "chevron-left" | "chevron-right", label: string, action: () => void, inside?: [number, number]) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={press(action)}
      style={({ pressed }) => [at(box, inside), styles.cream, { borderRadius: 14 * s, borderBottomWidth: 5 * s }, pressed && styles.down]}
    >
      <Feather name={icon} size={26 * s} color={NAVY} />
    </Pressable>
  );
  const image = (item: Item, box: Box, inside: [number, number] | undefined, radius: number) =>
    ITEM_IMAGES[item.name] ? (
      <View style={[at(box, inside), { borderRadius: radius * s, overflow: "hidden", backgroundColor: ITEM_IMAGE_BG }]}>
        <Image source={ITEM_IMAGES[item.name]} contentFit="cover" style={StyleSheet.absoluteFill as ImageStyle} />
      </View>
    ) : (
      <View style={[at(box, inside), styles.center]}>
        <Text allowFontScaling={false} style={{ fontSize: box[2] * 0.6 * s }}>
          {item.emoji}
        </Text>
      </View>
    );

  const leftPage = (p: number) => {
    const selected = selectedOf(p);
    const origin: [number, number] = [LEFT[0], LEFT[1]];
    return (
      <>
        {itemsOf(p).map((item, i) => {
          const box: Box = [23 + (i % 3) * 57, 218 + Math.floor(i / 3) * 62, 50, 52];
          const isOpen = known(item);
          const stat = stats[item.name];
          const mastery = isOpen && stat ? masteryOf(stat) : null;
          const medal = isOpen && stat ? medalFor(stat.correct) : null;
          return (
            <Pressable
              key={item.name}
              accessibilityRole="button"
              accessibilityState={{ selected: item.name === selected.name }}
              accessibilityLabel={isOpen ? itemName(item) : t("book.lockedItem")}
              onPress={press(() => setPicked(item.name))}
              style={({ pressed }) => [
                at(box, origin),
                styles.tile,
                { borderRadius: 11 * s, borderWidth: 3 * s },
                item.name === selected.name && styles.tileOn,
                pressed && styles.down,
              ]}
            >
              {isOpen ? (
                image(item, [0, 0, 44, 46], undefined, 8)
              ) : (
                <View style={[styles.unknown, { width: 36 * s, height: 36 * s, borderRadius: 11 * s }]}>
                  <Text allowFontScaling={false} style={font(17, TITLE, "#FFFFFF")}>
                    ?
                  </Text>
                </View>
              )}
              {(mastery === "mastered" || mastery === "practice") && (
                <Text allowFontScaling={false} style={[styles.badge, { fontSize: 11 * s }]}>
                  {mastery === "mastered" ? "⭐" : "💡"}
                </Text>
              )}
              {medal && (
                <Text allowFontScaling={false} style={[styles.medal, { fontSize: 11 * s }]}>
                  {MEDAL_ICON[medal]}
                </Text>
              )}
            </Pressable>
          );
        })}
        {/* Kapitel: diese Doppelseite gehört einer Tonne – Farbe, Name, wie viele entdeckt */}
        {(() => {
          const page = BOOK_PAGES[p];
          const binKey = CATEGORY_BIN[page.category];
          const bin = BinColors[binKey];
          const total = ITEMS.filter((i) => i.category === page.category);
          const got = total.filter(known).length;
          const name = t(`bin.${binKey}` as TranslationKey);
          return (
            <View
              accessible
              accessibilityLabel={`${name}, ${got} / ${total.length}`}
              style={[at([23, 462, 164, 30], origin), styles.center, styles.row, { borderRadius: 10 * s, backgroundColor: bin.fill, gap: 6 * s }]}
            >
              <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={[font(12, TITLE, bin.on), styles.upper, { flexShrink: 1 }]}>
                {name}
              </Text>
              <Text allowFontScaling={false} style={font(12, TITLE, bin.on)}>
                {got}/{total.length}
              </Text>
              {page.parts > 1 && (
                <Text allowFontScaling={false} style={[font(10.5, BODY, bin.on), { opacity: 0.85 }]}>
                  · {page.part + 1}/{page.parts}
                </Text>
              )}
            </View>
          );
        })()}
        <Text allowFontScaling={false} style={[font(11, BODY, SAND_DARK), at([25, 498, 60, 16], origin)]}>
          {p * 2 + 1}
        </Text>
      </>
    );
  };

  /** `live` = ruhende Seite: nur sie bekommt die 3D-Ansicht (`turning`: kurz unsichtbar). */
  const rightPage = (p: number, live = false, turning = false) => {
    const selected = selectedOf(p);
    const open = known(selected);
    const binKey = CATEGORY_BIN[selected.category];
    const bin = BinColors[binKey];
    const origin: [number, number] = [RIGHT[0], RIGHT[1]];
    return (
      <>
        <View style={[at([206, 216, 158, 28], origin), styles.center, { borderRadius: 9 * s, backgroundColor: open ? bin.fill : "#9EA3B0" }]}>
          <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={[font(12.5, TITLE, open ? bin.on : "#FFFFFF"), styles.upper]}>
            {open ? t(`bin.${binKey}` as TranslationKey) : "?"}
          </Text>
        </View>
        {open ? (
          <View pointerEvents="none" style={at([235, 246, 100, 96], origin)}>
            {/* Standbild, bis das Modell gezeichnet ist – und auf dem blätternden Blatt */}
            <Image source={BOOK_IMAGES[selected.name]} contentFit="contain" style={[StyleSheet.absoluteFill as ImageStyle, { margin: 17 * s }]} />
            {live && (
              <View style={[styles.center, turning && styles.unseen]}>
                <ItemPreview3D item={selected} size={96 * s} background={CREAM} calm={reduceMotion} label={itemName(selected)} />
              </View>
            )}
          </View>
        ) : (
          <View style={[at([244, 252, 82, 82], origin), styles.unknown, { borderRadius: 18 * s }]}>
            <Text allowFontScaling={false} style={font(40, TITLE, "#FFFFFF")}>
              ?
            </Text>
          </View>
        )}
        <View style={[at([204, 342, 162, 150], origin), { alignItems: "center" }]}>
          <Text allowFontScaling={false} numberOfLines={2} adjustsFontSizeToFit style={[font(18, TITLE), styles.middle]}>
            {open ? itemName(selected) : t("book.locked")}
          </Text>
          <Text allowFontScaling={false} numberOfLines={6} adjustsFontSizeToFit style={[font(12.5), styles.middle, { marginTop: 8 * s }]}>
            {open ? factOf(selected) : t("book.lockedHint")}
          </Text>
        </View>
        <Text allowFontScaling={false} style={[font(11, BODY, SAND_DARK), at([286, 498, 60, 16], origin), { textAlign: "right" }]}>
          {p * 2 + 2}
        </Text>
        {/* Eselsohr unten rechts */}
        <View style={[at([346, 490, 28, 28], origin), { backgroundColor: SAND, borderTopLeftRadius: 28 * s, borderBottomRightRadius: 14 * s }]} />
      </>
    );
  };

  /** Das Blatt beim Umblättern: dreht um die Kante am Falz; `half` = erste oder zweite Hälfte. */
  const leaf = (box: Box, content: ReactNode, rotate: [string, string], origin: "left" | "right", half: 0 | 1) => {
    const input = half ? [0.5, 1] : [0, 0.5];
    // 0 = liegt flach … 1 = steht senkrecht am Falz (Licht, Wölbung und Schatten hängen daran)
    const sweep = turned.interpolate({ inputRange: input, outputRange: half ? [1, 0] : [0, 1], extrapolate: "clamp" });
    // Das freie Ende hängt nach, solange das Blatt steht: leicht geneigt und gestaucht
    const lean = origin === "left" ? "-2.2deg" : "2.2deg";
    return (
      <Animated.View
        pointerEvents="none"
        style={[
          at(box, BOOK),
          styles.page,
          {
            borderRadius: 14 * s,
            transformOrigin: origin,
            opacity: turned.interpolate({ inputRange: [0, 0.499, 0.5, 1], outputRange: half ? [0, 0, 1, 1] : [1, 1, 0, 0] }),
            transform: [
              { perspective: 1000 },
              { rotateY: turned.interpolate({ inputRange: input, outputRange: rotate, extrapolate: "clamp" }) },
              { rotateZ: sweep.interpolate({ inputRange: [0, 1], outputRange: ["0deg", lean] }) },
              { scaleY: sweep.interpolate({ inputRange: [0, 1], outputRange: [1, 0.965] }) },
            ],
          },
        ]}
      >
        {content}
        {/* Licht und Schatten: zum Falz hin dunkel, zum freien Rand heller – am stärksten, wenn das Blatt steht */}
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: sweep }]}>
          <LinearGradient
            colors={origin === "left" ? ["rgba(90,56,24,0.55)", "rgba(90,56,24,0.12)", "rgba(255,255,255,0.35)"] : ["rgba(255,255,255,0.35)", "rgba(90,56,24,0.12)", "rgba(90,56,24,0.55)"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={[StyleSheet.absoluteFill, { borderRadius: 14 * s }]}
          />
        </Animated.View>
      </Animated.View>
    );
  };
  /** Schatten, den das blätternde Blatt auf die Seiten darunter wirft (am Falz entlang). */
  const castShadow = (side: "left" | "right") => {
    const width = LEFT[2] * 0.55;
    // links: die Hälfte zum Falz hin (rechter Teil der linken Seite); rechts: gleich hinter dem Falz
    const x = side === "left" ? LEFT[0] + LEFT[2] - width : RIGHT[0];
    return (
      <Animated.View
        pointerEvents="none"
        style={[at([x, LEFT[1], width, LEFT[3]], BOOK), { opacity: turned.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0.7, 0] }) }]}
      >
        <LinearGradient
          colors={side === "left" ? ["rgba(60,36,12,0)", "rgba(60,36,12,0.4)"] : ["rgba(60,36,12,0.4)", "rgba(60,36,12,0)"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    );
  };

  const stage = (
      <View style={[styles.stage, { width: WIDTH * s, height: HEIGHT * s }, embedded && { marginTop: -SHELF_TOP * s }]}>
        {!embedded && <Image source={BACKGROUND} contentFit="fill" style={StyleSheet.absoluteFill as ImageStyle} />}

        {/* Kopf (im Regal gibt es die Kopfzeile der Hülle) */}
        {!embedded && arrow([16, 56, 54, 59], "chevron-left", t("common.back"), () => (router.canGoBack() ? router.back() : router.replace("/start")))}
        {!embedded && (
          <View style={[at([88, 59, 183, 51]), styles.navy, { borderRadius: 24 * s, borderBottomWidth: 5 * s }]}>
            <Text accessibilityRole="header" allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={font(23, TITLE, "#FFFFFF")}>
              {t("book.title")}
            </Text>
          </View>
        )}
        {!embedded && (
          <View
            accessible
            accessibilityLabel={`${t("common.stars")}: ${stars}`}
            style={[at([279, 60, 95, 47]), styles.navy, styles.row, { borderRadius: 23 * s, borderBottomWidth: 5 * s, gap: 8 * s }]}
          >
            <Text allowFontScaling={false} style={font(24, TITLE, "#FFC93C")}>
              ★
            </Text>
            <Text allowFontScaling={false} numberOfLines={1} style={font(21, TITLE, "#FFFFFF")}>
              {stars}
            </Text>
          </View>
        )}

        {/* Fortschritt */}
        <View
          accessible
          accessibilityLabel={t("book.progress", { n: found, total: ITEMS.length })}
          style={[at([85, 128, 220, 54]), styles.sand, { borderRadius: 18 * s, borderBottomWidth: 6 * s }]}
        >
          <Text allowFontScaling={false} style={[font(17), { position: "absolute", top: 6 * s, alignSelf: "center" }]}>
            {found} / {ITEMS.length}
          </Text>
          <View style={[styles.track, { position: "absolute", left: 18 * s, right: 18 * s, top: 31 * s, height: 12 * s, borderRadius: 6 * s }]}>
            <View style={{ height: "100%", width: `${(found / ITEMS.length) * 100}%`, backgroundColor: GREEN, borderRadius: 6 * s }} />
          </View>
        </View>

        {/* Buch: Einband mit Ecken, Seitenstapel, zwei Seiten, Falz */}
        <GestureDetector gesture={swipe}>
          <View style={at([0, 194, 390, 340])} collapsable={false}>
            <View style={[at([9, 196, 372, 332], BOOK), styles.cover, { borderRadius: 20 * s, borderBottomWidth: 6 * s }]} />
            {[
              [17, 12, "#D9C79C"],
              [15, 8, "#EADBB4"],
              [13, 4, "#F6ECD0"],
            ].map(([x, down, color]) => (
              <View key={color} style={[at([Number(x), 206 + Number(down) / 2, 375 - Number(x) * 1, 314], BOOK), { borderRadius: 14 * s, backgroundColor: String(color) }]} />
            ))}
            {[
              [9, 196],
              [357, 196],
              [9, 498],
              [357, 498],
            ].map(([x, y]) => (
              <View key={`${x}-${y}`} style={[at([x, y, 24, 24], BOOK), styles.corner, { borderRadius: 9 * s, borderWidth: 2 * s }]} />
            ))}

            {/* Darunter liegt schon die Seite, die beim Blättern zum Vorschein kommt */}
            <View style={[at(LEFT, BOOK), styles.page, { borderRadius: 14 * s }]}>{leftPage(flip && flip.dir < 0 ? flip.to : page)}</View>
            <View style={[at(RIGHT, BOOK), styles.page, { borderRadius: 14 * s }]}>{rightPage(flip && flip.dir > 0 ? flip.to : page, true, !!flip)}</View>

            {/* Das blätternde Blatt: erst klappt die eine Seite zur Mitte, dann die neue auf der anderen auf */}
            {flip &&
              (flip.dir > 0 ? (
                <>
                  {leaf(RIGHT, rightPage(page), ["0deg", "-90deg"], "left", 0)}
                  {leaf(LEFT, leftPage(flip.to), ["90deg", "0deg"], "right", 1)}
                </>
              ) : (
                <>
                  {leaf(LEFT, leftPage(page), ["0deg", "90deg"], "right", 0)}
                  {leaf(RIGHT, rightPage(flip.to), ["-90deg", "0deg"], "left", 1)}
                </>
              ))}

            {/* Schatten des Blatts auf den Seiten darunter und die Papierkante, wenn es senkrecht steht */}
            {flip && (
              <>
                {castShadow("left")}
                {castShadow("right")}
                <Animated.View
                  pointerEvents="none"
                  style={[
                    at([192, 204, 4, 314], BOOK),
                    styles.edge,
                    { opacity: turned.interpolate({ inputRange: [0, 0.38, 0.5, 0.62, 1], outputRange: [0, 0, 1, 0, 0] }) },
                  ]}
                />
              </>
            )}

            {/* Falz in der Mitte: weicher Schatten zu beiden Seiten */}
            {[
              [183, 24, 0.04],
              [187, 16, 0.06],
              [191, 8, 0.12],
              [194, 2, 0.35],
            ].map(([x, width, opacity]) => (
              <View key={x} pointerEvents="none" style={[at([x, 204, width, 314], BOOK), { backgroundColor: "#5A3818", opacity }]} />
            ))}
            {/* Lesebändchen */}
            <View pointerEvents="none" style={[at([338, 192, 15, 22], BOOK), styles.ribbon]} />
          </View>
        </GestureDetector>

        {/* Blättern */}
        <View style={[at([113, 547, 165, 56]), styles.navy, { borderRadius: 28 * s, borderBottomWidth: 6 * s }]}>
          <Text allowFontScaling={false} style={font(22, TITLE, "#FFFFFF")}>
            {(flip?.committed ? flip.to : page) + 1} / {PAGES}
          </Text>
        </View>
        {arrow([118, 551, 40, 46], "chevron-left", t("book.prevPage"), () => turn(-1))}
        {arrow([233, 551, 40, 46], "chevron-right", t("book.nextPage"), () => turn(1))}

        {/* Wissen zum gewählten Gegenstand */}
        <View style={[at([21, 628, 348, 116]), styles.note, { borderRadius: 18 * s, borderWidth: 2 * s, padding: 14 * s }]}>
          <Text allowFontScaling={false} style={[font(15, TITLE, NAVY), styles.upper]}>
            {t("book.didYouKnow")}
          </Text>
          <Text allowFontScaling={false} numberOfLines={3} adjustsFontSizeToFit style={[font(13), { flex: 1, marginTop: 4 * s }]}>
            {FUN_FACTS[funFact][lang]}
          </Text>
          <View style={styles.noteFoot}>
            <Text allowFontScaling={false} style={font(11.5, TITLE, GREEN)}>
              {t("book.knowledge")}
            </Text>
            <Text allowFontScaling={false} style={font(11.5, TITLE, NAVY)}>
              {t("book.facts", { n: funFact + 1, total: FUN_FACTS.length })}
            </Text>
          </View>
        </View>
      </View>
  );
  if (embedded)
    return (
      <View style={{ width: WIDTH * s, height: SHELF_HEIGHT * s, overflow: "hidden", alignSelf: "center" }}>{stage}</View>
    );
  return <View style={styles.root}>{stage}</View>;
}

const styles = StyleSheet.create({
  unseen: { opacity: 0 },
  root: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#1C2740" },
  stage: { overflow: "hidden" },
  center: { alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row" },
  middle: { textAlign: "center" },
  upper: { textTransform: "uppercase" },
  down: { transform: [{ scale: 0.93 }] },
  navy: { backgroundColor: NAVY, borderColor: NAVY_DARK, alignItems: "center", justifyContent: "center" },
  cream: { backgroundColor: CREAM, borderColor: SAND_DARK, alignItems: "center", justifyContent: "center" },
  sand: { backgroundColor: SAND, borderColor: SAND_DARK },
  track: { backgroundColor: CREAM, overflow: "hidden" },
  page: { backgroundColor: CREAM, overflow: "hidden" },
  edge: { backgroundColor: "#F6ECD0", borderLeftWidth: 1, borderRightWidth: 1, borderColor: "#C9AE74" },
  cover: { backgroundColor: WOOD, borderColor: "#5F3D1E" },
  corner: { backgroundColor: "#E8B64A", borderColor: "#B98521" },
  ribbon: { backgroundColor: "#D9503F", borderBottomLeftRadius: 7, borderBottomRightRadius: 7 },
  tile: { backgroundColor: SAND, borderColor: SAND, alignItems: "center", justifyContent: "center", outlineWidth: 0 },
  tileOn: { borderColor: "#FFC12E" },
  unknown: { backgroundColor: "#9EA3B0", alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", top: -2, right: 0 },
  medal: { position: "absolute", bottom: -2, left: 0 },
  note: { backgroundColor: CREAM, borderColor: "#D8BC80" },
  noteFoot: { flexDirection: "row", justifyContent: "space-between" },
});
