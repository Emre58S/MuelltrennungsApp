// Datei: app/einstellung.tsx — Einstellungen im neuen Entwurfs-Look
//
// Wie die Figma-Frames „60 Einstellungen“ und „61 Online-Daten löschen?“:
// unscharfes Dorf, große Schalter; Rückfragen als eigenes Fenster. Holz-Look wie Regal und Pfad (Nutzer, 13.12.):
// Holzschild mit Titel, blauer Zurück-Knopf, Karten auf hellen Holzbrettern (wie Trickmodus),
// Holz-Schalter, Symbole in Holzfarbe, gewählte Sprache auf dem blauen Knopf.
// Sprachen werden in ihrer eigenen Schrift gezeigt.

import { Feather } from "@expo/vector-icons";
import Constants from "expo-constants";
import { Image } from "expo-image";
import { router } from "expo-router";
import { type ComponentProps, type ReactNode, useEffect, useState } from "react";
import * as WebBrowser from "expo-web-browser";
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { tapHaptic } from "@/components/ui/press";
import { legalUrl } from "@/constants/legal";
import { LANGUAGES } from "@/i18n";
import { useAppSettings, useI18n } from "@/providers/app-settings";
import { deleteOnlineData } from "@/utils/leaderboard";
import { setMusicEnabled } from "@/utils/music";
import { goHome } from "@/utils/nav";
import { setSfxEnabled, sfx } from "@/utils/sfx";
import { getBoolean, removeItems, resetProgress, resetSeenTips, setBoolean, StorageKeys } from "@/utils/storage";

const BACKGROUND = require("../assets/book/hintergrund.png");
const PLANK = require("../assets/online/entwurf/brett.png");
const PLANK_WIDE = require("../assets/online/entwurf/brett-breit.png");
const BLUE_BUTTON = require("../assets/online/entwurf/knopf.png");

type IconName = ComponentProps<typeof Feather>["name"];

const NAVY_DARK = "#4A2B14"; // dunkles Holz (Holz-Look, Nutzer 13.12.)
const SAND = "#E9CFA2";
/** Pergament und Holzrand (wie im Regal und im Online-Bereich). */
const PARCHMENT = "#FBE7C6";
const WOOD = "#A0683A";
const WOOD_INK = "#5A3517";
const GREEN = "#56C23F";
const RED = "#E5453A";

const HIGHSCORE_KEYS = [StorageKeys.HIGHSCORE_RUNDEN, StorageKeys.HIGHSCORE_ZEIT, StorageKeys.HIGHSCORE_ENDLOS, StorageKeys.HIGHSCORE_ZIELWURF, StorageKeys.ARENA_BEST];

/** Rückfrage (mit `confirm`) oder Meldung (ohne). */
type Dialog = { icon: string; title: string; message?: string; confirm?: { label: string; run: () => Promise<Dialog | null> } };

/** Weiße Schrift mit dunkelblauem Rand: dieselbe Zeile ringsum versetzt, darüber weiß. */
const OUTLINE = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => [Math.cos((deg * Math.PI) / 180) * 4, Math.sin((deg * Math.PI) / 180) * 4]);

const tap = (action: () => void) => () => {
  sfx("tap");
  tapHaptic();
  action();
};

export default function EinstellungenScreen() {
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const { lang, setLanguage, reduceMotionSetting, setReduceMotion, learnReason, setLearnReason } = useAppSettings();
  const privacyUrl = legalUrl("privacy", lang);
  const imprintUrl = legalUrl("imprint", lang);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [musicEnabled, setMusicEnabledState] = useState(true);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    getBoolean(StorageKeys.SOUND_ENABLED, true).then((sound) => {
      if (active) setSoundEnabled(sound);
    });
    getBoolean(StorageKeys.MUSIC_ENABLED, true).then((music) => {
      if (active) setMusicEnabledState(music);
    });
    return () => {
      active = false;
    };
  }, []);

  const toggleSound = (value: boolean) => {
    setSoundEnabled(value);
    setSfxEnabled(value);
    setBoolean(StorageKeys.SOUND_ENABLED, value);
  };

  const toggleMusic = (value: boolean) => {
    setMusicEnabledState(value);
    setMusicEnabled(value);
    setBoolean(StorageKeys.MUSIC_ENABLED, value);
  };

  const done: Dialog = { icon: "✅", title: t("settings.done") };
  const askDelete = (icon: string, title: string, message: string, remove: () => Promise<Dialog>) =>
    setDialog({ icon, title: `${title}?`, message, confirm: { label: t("settings.reset.button"), run: remove } });

  const confirm = async (run: () => Promise<Dialog | null>) => {
    if (busy) return;
    setBusy(true);
    try {
      setDialog(await run());
    } catch {
      setDialog({ icon: "⚠️", title: t("settings.deleteOnline.fail") });
    } finally {
      setBusy(false);
    }
  };

  const goBack = () => (router.canGoBack() ? router.back() : goHome());

  return (
    <View style={styles.screen}>
      <Image source={BACKGROUND} contentFit="cover" blurRadius={8} style={StyleSheet.absoluteFill} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.header}>
          <View style={styles.plaque}>
            <Image source={require("../assets/regal/schild.png")} contentFit="contain" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
            <View style={styles.plaqueText}>
              <Outlined text={t("settings.title").toUpperCase()} />
            </View>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t("common.back")} hitSlop={8} onPress={tap(goBack)} style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
            <Image source={require("../assets/regal/zurueck.png")} contentFit="contain" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
          </Pressable>
        </View>

        <Card>
          <SwitchRow icon="volume-2" title={t("settings.sound")} value={soundEnabled} onChange={toggleSound} />
          <SwitchRow icon="music" title={t("settings.music")} value={musicEnabled} onChange={toggleMusic} divider />
          <SwitchRow icon="wind" title={t("settings.reduceMotion")} hint={t("settings.reduceMotion.desc")} value={reduceMotionSetting} onChange={setReduceMotion} divider />
          <SwitchRow icon="message-circle" title={t("settings.learnReason")} hint={t("settings.learnReason.desc")} value={learnReason} onChange={setLearnReason} divider />
        </Card>

        <Card>
          <Choice icon="globe" label={t("settings.language")} value={lang} onChange={setLanguage} options={LANGUAGES.map((l) => ({ value: l.code, label: l.nativeName }))} />
        </Card>

        <Card>
          <LinkRow
            icon="trash-2"
            title={t("settings.deleteOnline")}
            danger
            onPress={() =>
              askDelete("🗑️", t("settings.deleteOnline"), t("settings.deleteOnline.short"), async () => {
                const ok = await deleteOnlineData();
                return ok ? { icon: "✅", title: t("settings.deleteOnline.done") } : { icon: "⚠️", title: t("settings.deleteOnline.fail") };
              })
            }
          />
          <LinkRow
            icon="refresh-ccw"
            title={t("settings.resetAll")}
            danger
            divider
            onPress={() =>
              askDelete("🔄", t("settings.resetAll"), t("settings.resetAll.confirm"), async () => {
                await resetProgress();
                return done;
              })
            }
          />
          <LinkRow
            icon="award"
            title={t("settings.resetScores")}
            divider
            onPress={() =>
              askDelete("🏆", t("settings.resetScores"), t("settings.resetScores.confirm"), async () => {
                await removeItems(HIGHSCORE_KEYS);
                return done;
              })
            }
          />
        </Card>

        <Card>
          {/* Harmlos, daher ohne Rückfrage: Tipps erscheinen im Spiel erneut */}
          <LinkRow
            icon="help-circle"
            title={t("settings.showTips")}
            onPress={async () => {
              await resetSeenTips();
              setDialog(done);
            }}
          />
          {/* Rechtliches muss in der App erreichbar sein (Apple, Impressumspflicht);
              die Zeilen erscheinen, sobald die Adressen in constants/legal.ts stehen */}
          <LinkRow icon="file-text" title={t("settings.licenses.short")} divider onPress={() => router.push("/lizenzen")} />
          {privacyUrl ? <LinkRow icon="lock" title={t("settings.privacy")} divider onPress={() => void WebBrowser.openBrowserAsync(privacyUrl)} /> : null}
          {imprintUrl ? <LinkRow icon="info" title={t("settings.imprint")} divider onPress={() => void WebBrowser.openBrowserAsync(imprintUrl)} /> : null}
        </Card>

        <Text style={styles.version}>{t("settings.version", { v: Constants.expoConfig?.version ?? "1.0.0" })}</Text>
      </ScrollView>

      <Modal visible={dialog !== null} transparent animationType="fade" onRequestClose={() => {
        if (!busy) setDialog(null);
      }}>
        {dialog && (
          <View style={styles.scrim}>
            <View style={styles.dialog} accessibilityViewIsModal>
              <View style={[styles.circle, !dialog.confirm && styles.circleCalm]}>
                <Text allowFontScaling={false} style={styles.circleIcon}>
                  {dialog.icon}
                </Text>
              </View>
              <ScrollView style={styles.dialogScroll} contentContainerStyle={styles.dialogText} bounces={false}>
                <Text accessibilityRole="header" style={styles.dialogTitle}>
                  {dialog.title}
                </Text>
                {dialog.message ? <Text style={styles.dialogMessage}>{dialog.message}</Text> : null}
              </ScrollView>
              {dialog.confirm ? (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: busy, busy }}
                    onPress={tap(() => confirm(dialog.confirm!.run))}
                    style={({ pressed }) => [styles.button, styles.danger, busy && styles.faded, pressed && styles.pressed]}
                  >
                    <Text style={styles.buttonText}>{dialog.confirm.label}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" disabled={busy} onPress={tap(() => setDialog(null))} style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}>
                    <Text style={styles.cancelText}>{t("common.cancel")}</Text>
                  </Pressable>
                </>
              ) : (
                <Pressable accessibilityRole="button" onPress={tap(() => setDialog(null))} style={({ pressed }) => [styles.button, styles.ok, pressed && styles.pressed]}>
                  <Text style={styles.buttonText}>{t("settings.ok")}</Text>
                </Pressable>
              )}
            </View>
          </View>
        )}
      </Modal>
    </View>
  );
}

function Outlined({ text }: { text: string }) {
  const line = (color: string, x: number, y: number, key?: number) => (
    <Text
      key={key}
      numberOfLines={1}
      adjustsFontSizeToFit
      accessible={false}
      importantForAccessibility="no"
      style={[styles.title, styles.titleLayer, { color, transform: [{ translateX: x }, { translateY: y }] }]}
    >
      {text}
    </Text>
  );
  return (
    <View style={styles.titleBox} accessible accessibilityRole="header" accessibilityLabel={text}>
      {line(WOOD_INK, 0, 4)}
      {OUTLINE.map(([x, y], i) => line(WOOD_INK, x, y, i))}
      {line("#FFF1D6", 0, 0)}
    </View>
  );
}

/** Karte auf hellem Holzbrett; flache Karten nehmen das breite Brett, damit die Kanten nicht verzerren. */
function Card({ children }: { children: ReactNode }) {
  const [wide, setWide] = useState(false);
  return (
    <View style={styles.card} onLayout={(e) => setWide(e.nativeEvent.layout.width > 2.4 * e.nativeEvent.layout.height)}>
      <Image source={wide ? PLANK_WIDE : PLANK} contentFit="fill" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
      {children}
    </View>
  );
}

function RowIcon({ name }: { name: IconName }) {
  return (
    <View style={styles.iconBox}>
      <Feather name={name} size={20} color="#FFF1D6" />
    </View>
  );
}

function SwitchRow({
  icon,
  title,
  hint,
  value,
  onChange,
  divider,
}: {
  icon: IconName;
  title: string;
  hint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  divider?: boolean;
}) {
  const { reduceMotion } = useAppSettings();
  const [slide] = useState(() => new Animated.Value(value ? 1 : 0));
  useEffect(() => {
    Animated.timing(slide, { toValue: value ? 1 : 0, duration: reduceMotion ? 0 : 160, useNativeDriver: true }).start();
  }, [slide, value, reduceMotion]);
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityHint={hint}
      accessibilityState={{ checked: value }}
      aria-checked={value}
      onPress={tap(() => onChange(!value))}
      style={[styles.row, divider && styles.divider]}
    >
      <RowIcon name={icon} />
      <Text style={styles.label}>{title}</Text>
      <View style={[styles.track, value && styles.trackOn]}>
        <Animated.View style={[styles.knob, { transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [0, 22] }) }] }]} />
      </View>
    </Pressable>
  );
}

function Choice<T extends string>({
  icon,
  label,
  value,
  onChange,
  options,
}: {
  icon: IconName;
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <RowIcon name={icon} />
      <View style={styles.segments}>
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityLabel={o.label}
              accessibilityState={{ selected, checked: selected }}
              aria-checked={selected}
              onPress={tap(() => onChange(o.value))}
              style={styles.segment}
            >
              {selected ? <Image source={BLUE_BUTTON} contentFit="fill" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors /> : null}
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.segmentText, selected && styles.segmentTextOn]}>
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function LinkRow({ icon, title, danger, divider, onPress }: { icon: IconName; title: string; danger?: boolean; divider?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={tap(onPress)}
      style={({ pressed }) => [styles.row, styles.linkRow, divider && styles.divider, pressed && styles.faded]}
    >
      <RowIcon name={icon} />
      <Text style={[styles.label, danger && styles.dangerText]}>{title}</Text>
      <Feather name="chevron-right" size={24} color={WOOD} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#4F8FCB" },
  content: { width: "100%", maxWidth: 430, alignSelf: "center", paddingHorizontal: 20, gap: 12 },
  header: { alignItems: "center", justifyContent: "center", minHeight: 94, marginBottom: 4 },
  // Schild aus dem Regal (334 × 120), Schrift genau auf dem Brett
  plaque: { width: 262, height: 94 },
  plaqueText: { position: "absolute", left: "16%", right: "17%", top: "14%", height: "52%", justifyContent: "center" },
  back: { position: "absolute", left: -8, top: 10, width: 60, height: 62 },
  titleBox: { height: 40, justifyContent: "center" },
  titleLayer: { position: "absolute", left: 0, right: 0 },
  title: { fontFamily: "Fredoka_700Bold", fontSize: 22, lineHeight: 30, textAlign: "center" },
  // Brett-Bild (Fase ringsum ca. 4 %): Inhalt innerhalb der Fläche halten
  card: { paddingHorizontal: 24, paddingTop: 14, paddingBottom: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56 },
  linkRow: { minHeight: 52 },
  // eingeritzte Fuge zwischen den Zeilen
  divider: { borderTopWidth: 2, borderTopColor: "rgba(122,74,36,0.28)" },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: WOOD,
    borderBottomWidth: 3,
    borderBottomColor: WOOD_INK,
  },
  label: { flex: 1, fontFamily: "Fredoka_700Bold", fontSize: 18, color: WOOD_INK },
  dangerText: { color: "#C8352B" },
  // Holz-Schalter: dunkle Rille, aus = Holz, an = Grün; Knauf hell wie Pergament
  track: { width: 56, height: 32, padding: 3, borderRadius: 16, backgroundColor: "#B88A5C", borderWidth: 2, borderColor: WOOD_INK },
  trackOn: { backgroundColor: GREEN, borderColor: "#2F7A22" },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: PARCHMENT, borderWidth: 2, borderColor: WOOD_INK },
  segments: { flex: 1, flexDirection: "row", gap: 6, padding: 4, borderRadius: 14, backgroundColor: "rgba(122,74,36,0.22)" },
  segment: { flex: 1, minHeight: 40, justifyContent: "center", paddingHorizontal: 6 },
  segmentText: { fontFamily: "Fredoka_700Bold", fontSize: 16, color: WOOD_INK, textAlign: "center" },
  segmentTextOn: { color: "#FFFFFF" },
  version: { marginTop: 8, fontFamily: "Fredoka_600SemiBold", fontSize: 13, color: "#FFFFFF", textAlign: "center", textShadowColor: NAVY_DARK, textShadowRadius: 4 },
  pressed: { transform: [{ scale: 0.95 }] },
  faded: { opacity: 0.6 },
  scrim: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, backgroundColor: "rgba(40,26,12,0.6)" },
  dialog: {
    width: "100%",
    maxWidth: 340,
    maxHeight: "100%",
    alignItems: "center",
    gap: 12,
    padding: 24,
    borderRadius: 20,
    backgroundColor: PARCHMENT,
    borderWidth: 4,
    borderBottomWidth: 7,
    borderColor: WOOD,
  },
  circle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: RED,
    borderWidth: 5,
    borderBottomWidth: 9,
    borderColor: "#FFFFFF",
    borderBottomColor: NAVY_DARK,
  },
  circleCalm: { backgroundColor: SAND },
  circleIcon: { fontSize: 44, color: "#FFFFFF" },
  dialogScroll: { alignSelf: "stretch", flexGrow: 0, flexShrink: 1 },
  dialogText: { gap: 6 },
  dialogTitle: { fontFamily: "Fredoka_700Bold", fontSize: 22, color: NAVY_DARK, textAlign: "center" },
  dialogMessage: { fontFamily: "Fredoka_600SemiBold", fontSize: 15, color: "#6F6B7D", textAlign: "center" },
  button: { alignSelf: "stretch", minHeight: 52, alignItems: "center", justifyContent: "center", borderRadius: 26, borderBottomWidth: 7, marginTop: 4 },
  danger: { backgroundColor: RED, borderColor: NAVY_DARK },
  ok: { backgroundColor: GREEN, borderColor: "#2F8F2A" },
  buttonText: { fontFamily: "Fredoka_700Bold", fontSize: 19, color: "#FFFFFF" },
  cancel: { alignSelf: "stretch", minHeight: 44, alignItems: "center", justifyContent: "center" },
  cancelText: { fontFamily: "Fredoka_700Bold", fontSize: 17, color: "#6F6B7D" },
});
