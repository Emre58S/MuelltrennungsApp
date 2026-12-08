// Datei: app/start.tsx — neuer Startschirm nach Entwurf (testweise der Einstieg)
//
// Hintergrund und Knöpfe sind einzelne Bilder aus dem Entwurf
// (tools/start-sprites.mjs). Die Knöpfe fliegen nacheinander ein, leuchten unter
// Finger oder Maus auf, öffnen ihren Bereich mit einer Farbwelle und tragen die echten Werte (Level, XP, Sterne, Tagesmission). Alle
// Maße unten sind Pixel im Entwurf (357 × 773).

import { Image } from "expo-image";
import { type Href, router, useFocusEffect } from "expo-router";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Animated, Easing, type ImageStyle, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { tapHaptic } from "@/components/ui/press";
import { type Mission, type MissionDay, missionProgress } from "@/game/missions";
import { useAppSettings, useI18n } from "@/providers/app-settings";
import { playMusic, refreshMusicSetting } from "@/utils/music";
import { refreshSfxSetting, sfx } from "@/utils/sfx";
import { getCampaignStars, getLevelProgress, getMissionDay, getNumber, StorageKeys } from "@/utils/storage";

const BACKGROUND = require("../assets/start/hintergrund.png");
const WIDTH = 357;
const HEIGHT = 773;

const NAVY = "#3E4D72";
const CREAM = "#FFF8E6";
const INK = "#33313F";

type Box = [x: number, y: number, width: number, height: number];

/** Die ausgeschnittenen Teile mit ihrer Lage im Entwurf (wie in tools/start-sprites.mjs). */
const PARTS = {
  spieler: { image: require("../assets/start/spieler.png"), box: [14, 47, 193, 70] as Box },
  sterne: { image: require("../assets/start/sterne.png"), box: [197, 53, 90, 46] as Box },
  zahnrad: { image: require("../assets/start/zahnrad.png"), box: [294, 50, 53, 58] as Box },
  pfad: { image: require("../assets/start/pfad.png"), box: [15, 383, 306, 85] as Box },
  online: { image: require("../assets/start/online.png"), box: [15, 477, 306, 88] as Box },
  regal: { image: require("../assets/start/regal.png"), box: [15, 572, 306, 85] as Box },
  mission: { image: require("../assets/start/mission.png"), box: [124, 670, 223, 89] as Box },
};

/** Ein Teil des Entwurfs als Knopf: fliegt ein, leuchtet auf, federt beim Drücken. */
function Part({
  part,
  s,
  label,
  onPress,
  delay,
  from,
  breathe,
  children,
}: {
  part: keyof typeof PARTS;
  s: number;
  label: string;
  onPress: () => void;
  delay: number;
  /** Woher der Knopf kommt: von oben oder von links. */
  from: "top" | "left";
  /** Sanftes Atmen – lenkt den Blick auf den wichtigsten Knopf. */
  breathe?: boolean;
  /** Werte auf dem Knopf, in Entwurfs-Koordinaten relativ zum Teil. */
  children?: ReactNode;
}) {
  const { reduceMotion } = useAppSettings();
  const [enter] = useState(() => new Animated.Value(0));
  const [down] = useState(() => new Animated.Value(1));
  const [pulse] = useState(() => new Animated.Value(1));
  /** Hervorhebung: 0 = normal, 1 = Finger oder Maus auf dem Knopf. */
  const [lift] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduceMotion) {
      enter.setValue(1);
      return;
    }
    Animated.spring(enter, { toValue: 1, delay, speed: 11, bounciness: 9, useNativeDriver: true }).start();
  }, [enter, delay, reduceMotion]);
  useEffect(() => {
    if (!breathe || reduceMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(1600),
        Animated.timing(pulse, { toValue: 1.035, duration: 420, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 420, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, breathe, reduceMotion]);

  const { image, box } = PARTS[part];
  const [x, y, width, height] = box;
  const offset = enter.interpolate({ inputRange: [0, 1], outputRange: [from === "top" ? -140 * s : -WIDTH * s, 0] });
  const spring = (toValue: number) =>
    Animated.spring(down, { toValue, speed: 40, bounciness: toValue === 1 ? 14 : 0, useNativeDriver: true }).start();
  const highlight = (toValue: number) =>
    Animated.timing(lift, { toValue, duration: toValue ? 110 : 220, useNativeDriver: true }).start();
  const grow = lift.interpolate({ inputRange: [0, 1], outputRange: [1, reduceMotion ? 1 : 1.045] });
  return (
    <Animated.View
      style={{
        position: "absolute",
        left: x * s,
        top: y * s,
        width: width * s,
        height: height * s,
        transform: [
          from === "top" ? { translateY: offset } : { translateX: offset },
          { scale: Animated.multiply(Animated.multiply(down, pulse), grow) },
        ],
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onHoverIn={() => highlight(1)}
        onHoverOut={() => highlight(0)}
        onPressIn={() => {
          highlight(1);
          spring(0.93);
        }}
        onPressOut={() => {
          highlight(0);
          spring(1);
        }}
        onPress={() => {
          sfx("tap");
          tapHaptic();
          onPress();
        }}
        style={StyleSheet.absoluteFill}
      >
        <Image source={image} contentFit="fill" style={StyleSheet.absoluteFill as ImageStyle} />
        {children}
        {/* Aufhellen genau in der Form des Knopfs */}
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: Animated.multiply(lift, 0.18) }]}>
          <Image source={image} tintColor="#FFFFFF" contentFit="fill" style={StyleSheet.absoluteFill as ImageStyle} />
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

export default function StartScreen() {
  const window = useWindowDimensions();
  const { t, lang } = useI18n();
  // Auf iPhones füllt der Entwurf genau den Schirm; breite Fenster zeigen ihn mittig
  const s = Math.min(window.width / WIDTH, window.height / HEIGHT);
  /** Lage eines Werts innerhalb eines Teils (Angaben als Entwurfs-Koordinaten). */
  const on = (part: keyof typeof PARTS, [x, y, width, height]: Box) => ({
    position: "absolute" as const,
    left: (x - PARTS[part].box[0]) * s,
    top: (y - PARTS[part].box[1]) * s,
    width: width * s,
    height: height * s,
  });

  // Farbwelle: wächst vom angetippten Knopf über den Schirm, dann blendet der Bereich ein
  const { reduceMotion } = useAppSettings();
  const [wave] = useState(() => new Animated.Value(0));
  const [waveFrom, setWaveFrom] = useState<{ part: keyof typeof PARTS; color: string } | null>(null);
  const leaving = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const open = (part: keyof typeof PARTS, color: string, href: Href) => {
    if (leaving.current) return; // zweiter Finger während der Welle
    if (reduceMotion) {
      router.push(href);
      return;
    }
    leaving.current = true;
    wave.setValue(0);
    setWaveFrom({ part, color });
    Animated.timing(wave, { toValue: 1, duration: 340, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => {
      router.push(href);
      // erst wegräumen, wenn der neue Schirm darüber liegt (sonst blitzt der Start auf)
      timer.current = setTimeout(() => {
        setWaveFrom(null);
        leaving.current = false;
      }, 450);
    });
  };
  /** Kreis um die linke Bildkachel des Knopfs, groß genug für den ganzen Schirm. */
  const circle = () => {
    if (!waveFrom) return null;
    const [x, y, , height] = PARTS[waveFrom.part].box;
    const radius = Math.hypot(WIDTH, HEIGHT) * s;
    return (
      <Animated.View
        style={{
          position: "absolute",
          left: (x + 50) * s - radius,
          top: (y + height / 2) * s - radius,
          width: radius * 2,
          height: radius * 2,
          borderRadius: radius,
          backgroundColor: waveFrom.color,
          opacity: wave.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 0.9, 1] }),
          transform: [{ scale: wave.interpolate({ inputRange: [0, 1], outputRange: [0.04, 1] }) }],
        }}
      />
    );
  };

  const [xp, setXp] = useState(0);
  const [stars, setStars] = useState(0);
  const [day, setDay] = useState<MissionDay | null>(null);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      refreshSfxSetting();
      refreshMusicSetting().then(() => playMusic("menu"));
      getNumber(StorageKeys.TOTAL_XP)
        .then((v) => active && setXp(v))
        .catch(() => undefined);
      getCampaignStars()
        .then((all) => active && setStars(Object.values(all).reduce((a, b) => a + b, 0)))
        .catch(() => undefined);
      getMissionDay()
        .then((d) => active && setDay(d))
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  const { level, xpIntoLevel, nextLevelXP, levelStartXP } = getLevelProgress(xp);
  const number = (n: number) => n.toLocaleString(lang === "de" ? "de-DE" : "en-US");

  const missionText = (m: Mission) => {
    if (m.kind === "bin" && m.bin) return t("mission.bin", { bin: t(`bin.${m.bin}`), n: m.goal });
    if (m.kind === "streak") return t("mission.streak", { n: m.goal });
    if (m.kind === "correct") return t("mission.correct", { n: m.goal });
    if (m.kind === "online") return t("mission.online");
    return t("mission.station");
  };
  const mission = day?.missions.find((m) => !day.done.includes(m.id));
  const done = mission && day ? missionProgress(mission, day.counts) : 0;

  /** Englischer Knopftext: deckt das gemalte deutsche Wort mit der Knopffarbe ab. */
  const word = (part: keyof typeof PARTS, y: number, text: string, color: string) =>
    lang === "de" ? null : (
      <View style={[on(part, [166, y - 18, 108, 36]), styles.center, { backgroundColor: color }]}>
        <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={[styles.buttonText, { fontSize: 25 * s }]}>
          {text}
        </Text>
      </View>
    );

  return (
    <View style={styles.root}>
      <View style={[styles.stage, { width: WIDTH * s, height: HEIGHT * s }]}>
        <Image source={BACKGROUND} contentFit="fill" style={StyleSheet.absoluteFill as ImageStyle} />

        <Part part="spieler" s={s} from="top" delay={0} label={t("header.level.title", { n: level })} onPress={() => router.push("/belohnungen")}>
          <View style={[on("spieler", [82, 58, 108, 22]), styles.center, { backgroundColor: NAVY }]}>
            <Text allowFontScaling={false} style={[styles.level, { fontSize: 18.5 * s }]}>
              {t("header.level.title", { n: level })}
            </Text>
          </View>
          <View style={[on("spieler", [82, 83, 109, 20]), styles.xp, { borderRadius: 10 * s }]}>
            <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={[styles.xpText, { fontSize: 11.5 * s }]}>
              {number(xpIntoLevel)} / {number(nextLevelXP - levelStartXP)} XP
            </Text>
          </View>
        </Part>

        <Part part="sterne" s={s} from="top" delay={60} label={`${t("common.stars")}: ${stars}`} onPress={() => router.push("/belohnungen")}>
          <View style={[on("sterne", [237, 64, 38, 22]), styles.center, { backgroundColor: NAVY }]}>
            <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={[styles.level, { fontSize: 18 * s }]}>
              {number(stars)}
            </Text>
          </View>
        </Part>

        <Part part="zahnrad" s={s} from="top" delay={120} label={t("home.settings")} onPress={() => router.push("/einstellung")} />

        <Part part="pfad" s={s} from="left" delay={120} breathe label={t("nav.pfad")} onPress={() => open("pfad", "#56C23F", "/bereiche?start=pfad")}>
          {word("pfad", 424, t("nav.pfad"), "#56C23F")}
        </Part>
        <Part part="online" s={s} from="left" delay={210} label={t("nav.online")} onPress={() => open("online", "#FFC12E", "/bereiche?start=online")}>
          {word("online", 520, t("nav.online"), "#FFC12E")}
        </Part>
        <Part part="regal" s={s} from="left" delay={300} label={t("nav.regal")} onPress={() => open("regal", "#9A6BE3", "/buch")}>
          {word("regal", 617, t("nav.regal"), "#9A6BE3")}
        </Part>

        <Part part="mission" s={s} from="left" delay={420} label={t("mission.title")} onPress={() => open("mission", CREAM, "/bereiche?start=regal&tab=today")}>
          {/* rechts neben dem gemalten Geschenk */}
          <View style={[on("mission", [184, 678, 152, 62]), styles.mission, { backgroundColor: CREAM }]}>
            <Text allowFontScaling={false} style={[styles.missionTitle, { fontSize: 13.5 * s }]}>
              {t("mission.one")}
            </Text>
            <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={[styles.missionText, { fontSize: 11 * s }]}>
              {mission ? missionText(mission) : t("mission.allDone")}
            </Text>
            <View style={[styles.progressRow, { gap: 7 * s }]}>
              <View style={[styles.track, { height: 9 * s, borderRadius: 5 * s }]}>
                <View style={[styles.fill, { width: `${mission ? Math.max((done / mission.goal) * 100, 5) : 100}%` }]} />
              </View>
              {mission && (
                <Text allowFontScaling={false} style={[styles.count, { fontSize: 11 * s }]}>
                  {done} / {mission.goal}
                </Text>
              )}
            </View>
          </View>
        </Part>

        {/* Nur zum Testen: Beispiel-Level im neuen Entwurf (links neben der Tagesmission) */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("start.test")}
          onPress={() => {
            sfx("tap");
            tapHaptic();
            router.push("/runde?mode=trick&level=99");
          }}
          style={({ pressed }) => [
            styles.test,
            { left: 14 * s, top: 690 * s, width: 100 * s, height: 50 * s, borderRadius: 16 * s },
            pressed && styles.testDown,
          ]}
        >
          <Text allowFontScaling={false} style={[styles.testText, { fontSize: 13 * s }]}>
            {t("start.test")}
          </Text>
        </Pressable>

        {circle()}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#1C2740" },
  stage: { overflow: "hidden" },
  test: { position: "absolute", alignItems: "center", justifyContent: "center", backgroundColor: NAVY, borderBottomWidth: 4, borderColor: "#232E4B" },
  testDown: { transform: [{ scale: 0.94 }] },
  testText: { fontFamily: "Fredoka_600SemiBold", color: "#FFFFFF", textAlign: "center" },
  center: { justifyContent: "center" },
  level: { fontFamily: "Fredoka_600SemiBold", color: "#FFFFFF" },
  xp: { backgroundColor: "#56C23F", alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  xpText: { fontFamily: "Fredoka_600SemiBold", color: "#FFFFFF" },
  buttonText: {
    fontFamily: "Fredoka_700Bold",
    color: "#FFFFFF",
    textShadowColor: "rgba(0, 0, 0, 0.28)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 1,
  },
  mission: { justifyContent: "center", paddingLeft: 6 },
  missionTitle: { fontFamily: "Fredoka_700Bold", color: INK },
  missionText: { fontFamily: "Fredoka_600SemiBold", color: INK },
  progressRow: { flexDirection: "row", alignItems: "center", marginTop: 3 },
  track: { flex: 1, backgroundColor: "#D4D7DE", overflow: "hidden" },
  fill: { height: "100%", backgroundColor: "#56C23F" },
  count: { fontFamily: "Fredoka_600SemiBold", color: INK },
});
