// Datei: components/game/hud.tsx
// Alles, was über der 3D-Szene liegt – bewusst zurückhaltend, damit die
// Szene im Vordergrund bleibt: kompakte Punkte-Leiste, Tonnen als Tipp-Ziel
// für Screenreader (Beschriftung ist auf die 3D-Tonnen gedruckt), dezenter Item-Name unter
// dem Gegenstand, schmale Hinweiszeile bei Fehlern, Lob und „+10“.

import { Feather } from "@expo/vector-icons";
import { type ReactNode, useEffect, useState } from "react";
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { JUICE_FLY_POINTS } from "@/game/juice";
import { AppText } from "@/components/ui/app-text";
import { Button } from "@/components/ui/button";
import { press, tapHaptic } from "@/components/ui/press";
import { type Item } from "@/constants/items";
import { FontFamily, Radius, Spacing } from "@/constants/theme";
import { type BinDef } from "@/game/bins";
import { type ScreenRect } from "@/game/layout";
import { type Mass } from "@/game/item-mass";
import { type Medal, MEDAL_ICON } from "@/game/mastery";
import { ghostPointsAt, type ParcoursRun } from "@/game/parcours";
import { type TrickBonus } from "@/game/trick-levels";
import { useAppSettings, useAppTheme, useI18n } from "@/providers/app-settings";
import { sfx } from "@/utils/sfx";

/* ── Hilfen ────────────────────────────────────────────────── */

/** Startet beim Mount (bzw. bei neuem key) eine Animation 0 → 1. */

function useEnter(duration = 320, easing = Easing.out(Easing.back(1.8)), delay = 0) {
  const { reduceMotion } = useAppSettings();
  const [v] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  useEffect(() => {
    if (reduceMotion) return;
    Animated.timing(v, { toValue: 1, duration, easing, delay, useNativeDriver: true }).start();
  }, [v, duration, easing, delay, reduceMotion]);
  return v;
}

/** Kurzer Puls, wenn sich `value` ändert. */
/** Zahl zählt sichtbar hoch statt zu springen (≈ 0,35 s; nur der Text der
 *  Punkte rendert neu – die 3D-Szene bleibt unberührt). */
function useCountUp(target: number) {
  const { reduceMotion } = useAppSettings();
  const [shown, setShown] = useState(target);
  const [value] = useState(() => new Animated.Value(target));
  useEffect(() => {
    const id = value.addListener(({ value: v }) => setShown(Math.round(v)));
    return () => value.removeListener(id);
  }, [value]);
  useEffect(() => {
    if (reduceMotion) {
      value.setValue(target);
      return;
    }
    const run = Animated.timing(value, {
      toValue: target,
      duration: 350,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    });
    run.start();
    return () => run.stop();
  }, [target, reduceMotion, value]);
  return shown;
}

/** `value`, aber erst nach `ms` (ohne Bewegung sofort). */
function useArrived(value: number, ms: number) {
  const { reduceMotion } = useAppSettings();
  const [late, setLate] = useState(value);
  const wait = reduceMotion ? 0 : ms;
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setLate(value), wait);
    return () => clearTimeout(timer);
  }, [value, wait]);
  return wait ? late : value;
}

function usePulse(value: unknown, amount = 0.18) {
  const { reduceMotion } = useAppSettings();
  const [v] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reduceMotion) return;
    v.setValue(1 + amount);
    Animated.spring(v, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }).start();
  }, [value, v, amount, reduceMotion]);
  return v;
}

/** Holz-Look (Nutzer, 14.12.): Pergament mit Holzrand wie die Karten im Menü. */
const HUD_INK = "#5A3517";
/** Einheitlicher Spiel-Look (Feedback 23.12.): Einblendungen wie Banner/Fieber/Namensschilder in
 *  Pergament mit Holzrand und dunkelbrauner Fredoka – wie Startkarten und Kopfzeile. */
const GAME_INK = "#3E220C";
const GAME_PARCHMENT = "#FBEBCB";
const GAME_WOOD = "#7A4A24";

function HudSurface({ children, style }: { children: ReactNode; style?: object }) {
  return (
    <View style={[styles.surface, styles.wood, style]}>
      {children}
    </View>
  );
}

/* ── Punkte + Serie ────────────────────────────────────────── */

export function ScoreBadge({
  score,
  streak,
  multiplier,
  feverProgress,
  fever,
}: {
  score: number;
  streak: number;
  multiplier: number;
  /** 0…1: wie nah die Serie am nächsten Combo-Schritt ist (ganz oben: am Fieber). */
  feverProgress: number;
  fever: boolean;
}) {
  const { t, formatNumber } = useI18n();
  // Zählt erst, wenn die fliegenden Punkte oben ankommen
  const arrived = useArrived(score, JUICE_FLY_POINTS ? FLY_MS - 60 : 0);
  const pulse = usePulse(arrived, JUICE_FLY_POINTS ? 0.22 : 0.1);
  const shown = useCountUp(arrived);
  // Multiplikator als eigenes Abzeichen: hüpft, wenn er steigt
  const multPulse = usePulse(multiplier, 0.35);

  return (
    <Animated.View
      accessible
      accessibilityLabel={`${t("common.points")}: ${score}${streak >= 2 ? `, ${streak}` : ""}${multiplier > 1 ? `, ×${formatNumber(multiplier)}` : ""}`}
      style={{ transform: [{ scale: pulse }] }}
    >
      <HudSurface style={styles.scorePill}>
        <View style={styles.scoreRow}>
          <AppText variant="heading" color={HUD_INK} style={styles.tabular}>
            {formatNumber(shown)}
          </AppText>
          {streak >= 2 && (
            <AppText variant="label" tone="gold" style={styles.tabular}>
              🔥{streak}
            </AppText>
          )}
          {multiplier > 1 && (
            <Animated.View
              style={[
                styles.multChip,
                { backgroundColor: fever ? "#FF8A2B" : "#F5B800", transform: [{ scale: multPulse }] },
              ]}
            >
              <AppText variant="label" color="#3A2600" style={styles.tabular}>
                ×{formatNumber(multiplier)}
              </AppText>
            </Animated.View>
          )}
        </View>
        {/* Serie → nächster Combo-Schritt: füllt sich mit jedem Treffer, golden im Fieber */}
        <View style={[styles.feverMeter, styles.meterTrack]}>
          <View
            style={[
              styles.feverMeterFill,
              {
                width: `${Math.round((fever ? 1 : feverProgress) * 100)}%`,
                backgroundColor: fever ? "#FFB300" : "#56C23F",
              },
            ]}
          />
        </View>
      </HudSurface>
    </Animated.View>
  );
}

/* ── Fieber ────────────────────────────────────────────────── */

export function FeverBanner({ seconds, paused = false }: { seconds: number; paused?: boolean }) {
  const { t } = useI18n();
  const enter = useEnter();
  const [bar] = useState(() => new Animated.Value(1));
  useEffect(() => {
    // Rückfrage „Beenden?“ offen: Balken steht still (die Fever-Zeit auch)
    if (paused) return;
    // Nativ animiert (scaleX statt width): belastet nicht den JS-Thread,
    // auf dem auch die 3D-Szene gezeichnet wird. Nach einer Pause läuft er
    // vom aktuellen Stand mit der Restzeit weiter.
    let anim: Animated.CompositeAnimation | null = null;
    // Der Callback von stopAnimation kommt bei nativen Werten asynchron –
    // nach dem Aufräumen nichts mehr starten
    let live = true;
    bar.stopAnimation((value) => {
      if (!live) return;
      anim = Animated.timing(bar, {
        toValue: 0,
        duration: value * seconds * 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      });
      anim.start();
    });
    return () => {
      live = false;
      anim?.stop();
      bar.stopAnimation();
    };
  }, [bar, seconds, paused]);

  return (
    <Animated.View style={[styles.fever, { transform: [{ scale: enter }] }]}>
      <AppText variant="caption" color={GAME_INK} center style={styles.bold}>
        🔥 {t("game.fever")}
      </AppText>
      <View style={styles.feverTrack}>
        <Animated.View style={[styles.feverFill, { transform: [{ scaleX: bar }] }]} />
      </View>
    </Animated.View>
  );
}

/* ── Zeit ──────────────────────────────────────────────────── */

export function TimerBar({ timeLeft, total }: { timeLeft: number; total: number }) {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const warn = timeLeft <= 10;
  const pulse = usePulse(warn ? timeLeft : 0, 0.25);
  // Zum Ende hin: grün → orange (ab 20 s) → rot (ab 10 s)
  const barColor = warn ? "#E5484D" : timeLeft <= 20 ? "#F59E0B" : colors.primary;
  return (
    <View
      style={styles.timerRow}
      accessible
      accessibilityLabel={`${t("game.time")}: ${timeLeft}`}
    >
      <View style={[styles.timerTrack, { backgroundColor: colors.hud }]}>
        <View
          style={[
            styles.timerFill,
            {
              backgroundColor: barColor,
              width: `${Math.max(0, Math.min(100, (timeLeft / total) * 100))}%`,
            },
          ]}
        />
      </View>
      <Animated.View style={{ transform: [{ scale: pulse }] }}>
        <AppText variant="label" tone={warn ? "warning" : "text"} style={styles.timerText}>
          {timeLeft}s
        </AppText>
      </Animated.View>
    </View>
  );
}

/* ── Tonnen als Tipp-Ziel für Screenreader ─────────────────── */

/** Namen der Tonnen als echte Schrift auf der Tonnenfront (Feedback 23.12.: die aufgedruckte Textur war
 *  auf dem Handy nur ~8 pt hoch und verwischt). Blendet nach dem Kamera-Einflug ein. Die Szene zeigt dann
 *  kein aufgedrucktes Schild (GameScene `nameTags`). */
export function BinNameTags({
  bins,
  fronts,
  width,
  skip,
  instant,
}: {
  bins: BinDef[];
  fronts: { x: number; y: number }[];
  /** Breite der Frontplatte auf Schildhöhe (layout.binFrontW) – Schild liegt auf der Tonne, ragt nicht heraus. */
  width: number;
  /** Rollende Tonnen (Trick/Parcours) behalten ihr aufgedrucktes Schild – dort kein Text-Schild. */
  skip?: (i: number) => boolean;
  /** Runde mit Vorhang (useSkyCover): Schilder sofort da – sie erscheinen mit allem anderen zugleich. */
  instant?: boolean;
}) {
  const { t } = useI18n();
  const { reduceMotion } = useAppSettings();
  // Erst nach dem Kamera-Einflug (~1,1 s, game-scene.tsx CameraRig) – ohne Einflug (weniger Bewegung) sofort
  const [fade] = useState(() => new Animated.Value(reduceMotion || instant ? 1 : 0));
  useEffect(() => {
    if (reduceMotion || instant) return;
    const anim = Animated.timing(fade, { toValue: 1, duration: 250, delay: 1150, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [fade, reduceMotion, instant]);
  const tagW = Math.max(40, width);
  // Immer EINE Zeile, nie getrennt („Sondermüll“, nicht „Sonder- / müll“; Nutzer 24.12.) und eine Schriftgröße für
  // alle Schilder (gleich hoch): passend für den längsten Namen. Fredoka Bold ~0,52 em je Zeichen (nachgemessen);
  // 2 × 1 px Innenrand + Rahmen. Bei vielen schmalen Tonnen verkleinert iOS notfalls weiter (adjustsFontSizeToFit).
  const avail = tagW - 5;
  const names = bins.map((b) => t(b.labelKey));
  const longest = Math.max(...names.map((n) => n.length), 4);
  const fontSize = Math.max(7, Math.min(16, avail / (0.52 * longest)));
  const lineHeight = Math.round(fontSize * 1.2);
  const tagH = lineHeight + 6;
  return (
    <>
      {names.map((name, i) => {
        const p = fronts[i];
        if (!p || skip?.(i)) return null;
        return (
          <Animated.View
            key={`tag-${bins[i].key}`}
            pointerEvents="none"
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={[styles.binTagWrap, { left: p.x - tagW / 2, top: p.y - tagH / 2, width: tagW, opacity: fade }]}
          >
            <View style={[styles.binTag, { height: tagH, borderRadius: 8 }]}>
              <Text
                allowFontScaling={false}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
                style={[styles.binTagText, { fontSize, lineHeight }]}
              >
                {name}
              </Text>
            </View>
          </Animated.View>
        );
      })}
    </>
  );
}

/** Unsichtbare Flächen über den Tonnen: Screenreader können damit werfen (sichtbar: BinNameTags). */
export function BinLabels({
  bins,
  rects,
  onActivate,
}: {
  bins: BinDef[];
  rects: ScreenRect[];
  onActivate: (index: number) => void;
}) {
  const { t } = useI18n();
  return (
    <>
      {bins.map((bin, i) => {
        const r = rects[i];
        if (!r) return null;
        return (
          <View
            key={bin.key}
            accessible
            accessibilityRole="button"
            accessibilityLabel={t("game.throwTo", { bin: t(bin.labelKey) })}
            accessibilityActions={[{ name: "activate" }]}
            onAccessibilityAction={() => onActivate(i)}
            pointerEvents="none"
            style={[styles.binTarget, { left: r.x, top: r.y, width: r.w, height: r.h }]}
          />
        );
      })}
    </>
  );
}

/* ── Name des Gegenstands (dezent unter dem schwebenden Item) ── */

export function ItemCard({
  item,
  showHint,
  hint,
  mass,
  medal,
}: {
  item: Item;
  showHint: boolean;
  /** Eigener Hinweis beim ersten Wurf (sonst Wischen/Tippen). */
  hint?: string;
  /** Zielwurf/Trickwürfe: Gewicht des Gegenstands (normal = keine Angabe). */
  mass?: Mass;
  /** Medaille aus dem Sammelbuch (verrät die Tonne nicht). */
  medal?: Medal | null;
}) {
  const { t, itemName } = useI18n();
  const enter = useEnter(260, Easing.out(Easing.quad));
  const { reduceMotion } = useAppSettings();
  const [hand] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!showHint || reduceMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(hand, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.delay(250),
        Animated.timing(hand, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [showHint, hand, reduceMotion]);

  return (
    <Animated.View
      style={[
        styles.itemWrap,
        {
          opacity: enter,
          transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }],
        },
      ]}
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={`${t("game.whereTo")} ${itemName(item)}`}
    >
      <HudSurface style={styles.itemTag}>
        {/* Symbol in neutraler Blase – Farbe oder Material würden die Tonne verraten */}
        <View style={[styles.itemBubble, styles.itemBubbleWood]}>
          <AppText style={styles.itemEmoji}>{item.emoji}</AppText>
        </View>
        <View style={styles.itemText}>
          {/* Ganzer Name (Web kürzte „Kronkorken“ zu „Kronkor…“); sehr lange Namen brechen um */}
          <AppText variant="label" color={HUD_INK} numberOfLines={2}>
            {itemName(item)}
            {medal ? ` ${MEDAL_ICON[medal]}` : ""}
          </AppText>
          {/* Nur das Gewicht (Zielwurf/Trick): schwer fliegt flach, leicht hoch und
              treibt im Wind. Kein Material – das würde die Tonne verraten. */}
          {mass && mass !== "normal" && (
            <AppText variant="caption" color="#8A6440" numberOfLines={1}>
              {mass === "schwer" ? "🪨" : "🪶"} {t(`item.mass.${mass}`)}
            </AppText>
          )}
        </View>
      </HudSurface>
      {showHint && (
        <View style={styles.hint}>
          <Animated.Text
            style={[
              styles.hand,
              {
                opacity: hand.interpolate({ inputRange: [0, 0.2, 0.8, 1], outputRange: [0, 1, 1, 0] }),
                transform: [
                  {
                    translateY: hand.interpolate({
                      inputRange: [0, 1],
                      outputRange: [6, -24],
                    }),
                  },
                ],
              },
            ]}
          >
            👆
          </Animated.Text>
          <AppText variant="caption" color="#FFFFFF" center style={styles.hintText}>
            {hint ?? `${t("game.hintSwipe")} · ${t("game.hintTap")}`}
          </AppText>
        </View>
      )}
    </Animated.View>
  );
}

/* ── Hinweis bei Fehler (schmale Zeile, die richtige Tonne hüpft dazu) ── */

export function LearnCard({ item, bin, reason }: { item: Item; bin: BinDef; reason?: string }) {
  const { t, itemName } = useI18n();
  const { colors } = useAppTheme();
  const enter = useEnter(260, Easing.out(Easing.quad));

  return (
    <Animated.View
      style={[
        styles.learnWrap,
        {
          opacity: enter,
          transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] }) }],
        },
      ]}
      accessible
      accessibilityLiveRegion="assertive"
      accessibilityLabel={`${t("game.almost")} ${itemName(item)} ${t("game.belongsIn")} ${t(bin.labelKey)}${reason ? `. ${reason}` : ""}`}
    >
      <HudSurface style={[styles.learnPill, { borderColor: colors.warning }]}>
        <AppText variant="caption" color={HUD_INK} numberOfLines={1} style={styles.flexShrink}>
          {item.emoji} {itemName(item)} →
        </AppText>
        <View style={[styles.learnBin, { backgroundColor: bin.color }]}>
          <AppText variant="caption" color={bin.onColor} style={styles.bold}>
            {t(bin.labelKey)}
          </AppText>
        </View>
      </HudSurface>
      {/* kurze Begründung (Einstellung „Begründung nach Fehlern“) */}
      {reason && (
        <HudSurface style={styles.learnReason}>
          <AppText variant="caption" color={HUD_INK} numberOfLines={1} center>
            💡 {reason}
          </AppText>
        </HudSurface>
      )}
    </Animated.View>
  );
}

/* ── Lob + fliegende Punkte + Banner ───────────────────────── */

/** Lob nach Treffer: kurz, mittelgroß, mit weichem Leuchten. */
export function Praise({ text, gold }: { text: string; gold: boolean }) {
  const enter = useEnter(300);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.praise,
        {
          opacity: enter.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 1] }),
          transform: [
            { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) },
            { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) },
          ],
        },
      ]}
    >
      <AppText
        variant="title"
        color={gold ? "#FFE082" : "#FFFFFF"}
        style={[styles.praiseText, { textShadowColor: gold ? "rgba(255,170,0,0.8)" : "rgba(0,0,0,0.45)" }]}
      >
        {text}
      </AppText>
    </Animated.View>
  );
}

export type FloatText = {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  /** Fliegt dorthin (Punkte → Anzeige oben) statt nur aufzusteigen. */
  to?: { x: number; y: number };
};

/** Flugdauer bis zur Punkte-Anzeige; so lange wartet auch der Zähler. */
const FLY_MS = 750;

export function FloatingText({ item, onDone }: { item: FloatText; onDone: (id: number) => void }) {
  const [v] = useState(() => new Animated.Value(0));
  const { reduceMotion } = useAppSettings();
  const to = reduceMotion ? undefined : item.to;
  const flies = !!to;
  useEffect(() => {
    Animated.timing(v, {
      toValue: 1,
      duration: flies ? FLY_MS : 800,
      easing: flies ? Easing.linear : Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => onDone(item.id));
  }, [v, item.id, onDone, flies]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.float,
        {
          left: item.x - 50,
          top: item.y - 16,
          opacity: v.interpolate({ inputRange: [0, 0.15, to ? 0.9 : 0.7, 1], outputRange: [0, 1, 1, to ? 0.4 : 0] }),
          transform: to
            ? [
                // erst aus der Tonne hüpfen, kurz stehen, dann beschleunigt nach oben fliegen
                { translateX: v.interpolate({ inputRange: [0, 0.4, 0.65, 1], outputRange: [0, 0, (to.x - item.x) * 0.3, to.x - item.x] }) },
                { translateY: v.interpolate({ inputRange: [0, 0.2, 0.4, 0.65, 1], outputRange: [0, -34, -30, -30 + (to.y - item.y) * 0.3, to.y - item.y] }) },
                { scale: v.interpolate({ inputRange: [0, 0.2, 0.4, 1], outputRange: [0.6, 1.45, 1.25, 0.65] }) },
              ]
            : [
                { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -50] }) },
                { scale: v.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0.6, 1.1, 1] }) },
              ],
        },
      ]}
    >
      <AppText variant="heading" color={item.color} center style={styles.floatText}>
        {item.text}
      </AppText>
    </Animated.View>
  );
}

export function Banner({ text }: { text: string }) {
  const enter = useEnter(320, Easing.out(Easing.quad));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.banner,
        {
          opacity: enter,
          transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) }],
        },
      ]}
    >
      <AppText variant="label" color={GAME_INK} center>
        {text}
      </AppText>
    </Animated.View>
  );
}

/* ── Einführung: Tipp (einmalig, Tippen schließt) ─────────────── */

export function TipCard({
  text,
  onClose,
  delay = 0,
}: {
  text: string;
  onClose: () => void;
  /** Später „ploppen“ (ms), z. B. bis eine andere Karte ausgeblendet ist. */
  delay?: number;
}) {
  const { t } = useI18n();
  const enter = useEnter(300, Easing.out(Easing.back(1.6)), delay);
  return (
    <Animated.View
      style={{
        opacity: enter,
        transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }],
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLiveRegion="polite"
        accessibilityLabel={text}
        accessibilityHint={t("common.tapToClose")}
        onPress={onClose}
        style={[styles.tip, styles.wood]}
      >
        <AppText style={styles.tipIcon}>💡</AppText>
        <AppText variant="caption" color={HUD_INK} style={styles.tipText}>
          {text}
        </AppText>
        {/* Zeigt, dass man die Karte wegtippen kann */}
        <Feather name="x" size={16} color="#8A6440" />
      </Pressable>
    </Animated.View>
  );
}

/* ── Trickwürfe: Kopfzeile und Ergebnis ───────────────────── */

/** Bonus-Ziel (dritter Stern) als Text. */
function bonusText(t: ReturnType<typeof useI18n>["t"], bonus: TrickBonus) {
  return bonus === "swish" ? t("trick.goal.swish") : bonus === "bank" ? t("trick.goal.bank") : t("trick.goal.firstTry");
}

/** Kopfzeile einer Trick-Runde: Level, Versuch, Aufgabe und die Sterne-Ziele. */
export function TrickHud({
  title,
  attempt,
  task,
  bonus,
}: {
  title: string;
  attempt: number;
  task: string;
  bonus: TrickBonus;
}) {
  const { t } = useI18n();
  return (
    <HudSurface style={styles.trickHud}>
      <AppText variant="caption" tone="textMuted" center>
        {title} · {t("trick.attempt", { n: Math.max(attempt, 1) })}
      </AppText>
      <AppText variant="label" center numberOfLines={2}>
        {task}
      </AppText>
      <AppText variant="caption" tone="gold" center numberOfLines={1}>
        ★ {t("trick.goal.tries")} · ★ {bonusText(t, bonus)}
      </AppText>
    </HudSurface>
  );
}

/** Kopf der Parcours-Runde: Restzeit, Aufgabe, Punkte. Die Uhr zählt selbst
 *  (eigene kleine Anzeige, damit nicht die ganze Runde neu zeichnet). */
export function ParcoursHud({
  title,
  task,
  points,
  endsAt,
  total,
  ghost,
  ghostName,
}: {
  title: string;
  task: string;
  points: number;
  /** Ghost (bester Lauf von heute): seine Punkte zur selben Rundenzeit. */
  ghost?: ParcoursRun | null;
  /** Name in der Ghost-Zeile (eigener Lauf: „Ghost“, sonst der Gegner). */
  ghostName: string;
  /** Ende der Runde (Date.now()-Zeit); null = noch nicht gestartet. */
  endsAt: number | null;
  /** Rundenzeit (s), angezeigt vor dem Start. */
  total: number;
}) {
  const { t } = useI18n();
  const [now, setNow] = useState(() => Date.now());
  const left = endsAt === null ? total : Math.max(0, Math.ceil((endsAt - now) / 1000));
  const running = endsAt !== null && left > 0;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, [running]);
  const pulse = usePulse(points);
  // Zeit um → ganzer Ghost-Lauf (auch Landungen nach Ablauf; die Uhr steht dann, `now` kann zurückliegen)
  const ghostMs = endsAt === null ? 0 : left <= 0 ? Infinity : total * 1000 - Math.max(0, endsAt - now);
  const ghostPoints = ghost && endsAt !== null ? ghostPointsAt(ghost, ghostMs) : 0;
  // Nur ein Vorsprung wird genannt – Rückstand nie (nicht strafend)
  const lead = points - ghostPoints;
  const ghostText =
    lead > 0
      ? t("parcours.ghostLead", { name: ghostName, n: ghostPoints, d: lead })
      : t("parcours.ghost", { name: ghostName, n: ghostPoints });
  return (
    <HudSurface style={styles.trickHud}>
      <AppText
        variant="caption"
        tone={endsAt !== null && left <= 5 ? "warning" : "textMuted"}
        center
        accessibilityLabel={`${title}, ${t("parcours.timeLeft", { n: left })}`}
      >
        {title} · ⏱ {left} s
      </AppText>
      <AppText variant="label" center numberOfLines={2}>
        {task}
      </AppText>
      <Animated.View style={{ transform: [{ scale: pulse }] }}>
        <AppText variant="label" tone="gold" center style={styles.tabular}>
          {t("parcours.points", { n: points })}
        </AppText>
      </Animated.View>
      {ghost && (
        <AppText
          variant="caption"
          tone="textSecondary"
          center
          style={styles.tabular}
          // Screenreader: derselbe Text ohne Emoji
          numberOfLines={1}
          accessibilityLabel={ghostText.replace("👻", "").trim()}
        >
          {/* Lange Namen kürzen, damit der Vorsprung sichtbar bleibt */}
          {t("parcours.ghost", {
            name: ghostName.length > 12 ? `${ghostName.slice(0, 11)}…` : ghostName,
            n: ghostPoints,
          })}
          {/* Vorsprung in Gold – als Lob erkennbar */}
          {lead > 0 && (
            <AppText variant="caption" tone="gold">
              {` · ${t("parcours.lead", { d: lead })}`}
            </AppText>
          )}
        </AppText>
      )}
    </HudSurface>
  );
}

/** Regeln einer Startkarte: je Zeile Symbol + Text, Symbole untereinander, Text
 *  linksbündig (Zeilen „🎯 Text“, durch \n getrennt). Der Block steht mittig. */
export function RuleLines({ text }: { text: string }) {
  return (
    <View style={styles.rules}>
      {text.split("\n").map((line, i) => {
        const space = line.indexOf(" ");
        const icon = space > 0 && space <= 4 ? line.slice(0, space) : "";
        const rest = icon ? line.slice(space + 1) : line;
        // Eine Zeile = ein VoiceOver-Schritt, ohne Symbol vorgelesen
        return (
          <View key={i} style={styles.ruleRow} accessible accessibilityLabel={rest}>
            <AppText variant="body" style={styles.ruleIcon}>
              {icon}
            </AppText>
            <AppText variant="body" tone="textSecondary" style={styles.ruleText}>
              {rest}
            </AppText>
          </View>
        );
      })}
    </View>
  );
}

/** Ein Stern, der nacheinander „aufploppt“. */
export function Star({ filled, delay, n }: { filled: boolean; delay: number; n: 1 | 2 | 3 }) {
  const pop = useEnter(380, Easing.out(Easing.back(2.4)), delay);
  // Jeder verdiente Stern „ploppt“ mit eigenem, höherem Ton
  useEffect(() => {
    if (!filled) return;
    const timer = setTimeout(() => sfx(`star${n}`), delay);
    return () => clearTimeout(timer);
  }, [filled, delay, n]);
  return (
    <Animated.View style={{ transform: [{ scale: pop }], opacity: pop }}>
      <AppText style={[styles.star, { opacity: filled ? 1 : 0.25 }]}>{filled ? "★" : "☆"}</AppText>
    </Animated.View>
  );
}

/** Eine Zeile der Sterne-Ziele im Ergebnis: geschafft ✓ oder offen. */
function GoalRow({ done, text }: { done: boolean; text: string }) {
  return (
    <AppText tone={done ? "text" : "textMuted"} style={styles.goalRow}>
      {done ? "★" : "☆"} {text}
    </AppText>
  );
}

/** Ergebnis eines geschafften Levels: Sterne, welche Ziele erreicht sind,
 *  weiter / nochmal / alle Level. */
export function TrickResult({
  title,
  stars,
  attempts,
  bonus,
  bonusDone,
  unlocked,
  fact,
  isLast,
  nextLabel,
  onNext,
  onRetry,
  onLevels,
}: {
  title: string;
  stars: number;
  attempts: number;
  bonus: TrickBonus;
  bonusDone: boolean;
  /** Fertige Meldung zu einer neu freigeschalteten Belohnung (Spur/Sticker). */
  unlocked?: string;
  /** „Wusstest du?“ zum geworfenen Gegenstand. */
  fact?: { name: string; text: string };
  isLast: boolean;
  /** Eigener Text für „Weiter“ (z. B. Zufalls-Trick: „Neuer Trick“). */
  nextLabel?: string;
  onNext: () => void;
  onRetry: () => void;
  onLevels: () => void;
}) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const enter = useEnter(300, Easing.out(Easing.quad));
  // Neue Wurfspur: kleine Fanfare, nachdem die Sterne aufgeploppt sind
  useEffect(() => {
    if (!unlocked) return;
    const timer = setTimeout(() => sfx("unlock"), 1100);
    return () => clearTimeout(timer);
  }, [unlocked]);
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        styles.resultWrap,
        {
          backgroundColor: colors.overlay,
          opacity: enter,
          paddingTop: insets.top + Spacing.md,
          paddingBottom: insets.bottom + Spacing.md,
        },
      ]}
    >
      <View style={[styles.resultCard, { backgroundColor: colors.surface }]}>
        {/* Kleine Handys / große Schrift: Inhalt scrollt, Knöpfe bleiben erreichbar */}
        <ScrollView contentContainerStyle={styles.resultInner} bounces={false} showsVerticalScrollIndicator={false}>
          <AppText variant="title" center accessibilityRole="header">
            {title}
          </AppText>
          <View style={styles.stars} accessible accessibilityLabel={t("common.starsOf", { n: stars })}>
            {[1, 2, 3].map((n) => (
              <Star key={n} n={n as 1 | 2 | 3} filled={n <= stars} delay={250 + n * 180} />
            ))}
          </View>
          <AppText tone="textSecondary" center>
            {attempts <= 1 ? t("trick.attemptsOne") : t("trick.attempts", { n: attempts })}
          </AppText>
          <View style={styles.goals}>
            <GoalRow done text={t("trick.goal.done")} />
            <GoalRow done={attempts <= 3} text={t("trick.goal.tries")} />
            <GoalRow done={bonusDone} text={bonusText(t, bonus)} />
          </View>
          {fact && (
            <View style={[styles.fact, { backgroundColor: colors.surfaceAlt }]}>
              <AppText variant="caption" tone="textSecondary">
                💡 {t("trick.factTitle")} · {fact.name}
              </AppText>
              <AppText variant="caption">{fact.text}</AppText>
            </View>
          )}
          {unlocked && (
            <AppText variant="label" tone="gold" center>
              🎁 {unlocked}
            </AppText>
          )}
        </ScrollView>
        {/* Knöpfe immer sichtbar unten in der Karte */}
        <View style={[styles.resultButtons, styles.resultFooter]}>
          <Button title={isLast ? t("trick.levels") : (nextLabel ?? t("trick.next"))} icon="arrow-right" iconPosition="end" onPress={isLast ? onLevels : onNext} />
          <Button title={t("trick.retry")} variant="secondary" icon="rotate-ccw" onPress={onRetry} />
          {!isLast && <Button title={t("trick.levels")} variant="ghost" onPress={onLevels} />}
        </View>
      </View>
    </Animated.View>
  );
}

/* ── Kleiner Knopf oben (Fertig) ───────────────────────────── */

export function HudButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        tapHaptic();
        onPress();
      }}
      hitSlop={8}
      style={({ pressed }) => [styles.hudButton, styles.wood, pressed && press.pressed]}
    >
      <AppText variant="label" color={HUD_INK}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** Wie HudButton, aber nur Anzeige (z. B. Fortschritt einer Station). */
export function HudPill({ label, sub }: { label: string; /** Kleine zweite Zeile. */ sub?: string }) {
  return (
    <View
      accessible
      accessibilityLabel={sub ? `${label}, ${sub}` : label}
      style={[styles.hudButton, styles.hudPill, styles.wood]}
    >
      <AppText variant="label" color={HUD_INK} numberOfLines={1}>
        {label}
      </AppText>
      {sub ? (
        <AppText variant="caption" color="#8A6440" numberOfLines={1}>
          {sub}
        </AppText>
      ) : null}
    </View>
  );
}

const shadow = {
  shadowColor: "#000",
  shadowOpacity: 0.12,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 3 },
  elevation: 3,
};

const styles = StyleSheet.create({
  rules: { alignSelf: "center", maxWidth: "100%", gap: 2 },
  ruleRow: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.sm },
  ruleIcon: { width: 26, textAlign: "center" },
  ruleText: { flexShrink: 1 },
  flexShrink: { flexShrink: 1 },
  bold: { fontFamily: FontFamily.bold },
  tabular: { fontVariant: ["tabular-nums"] },
  surface: { borderRadius: Radius.pill, borderWidth: 1, ...shadow },
  // Dezent (Nutzer, 14.12.): leicht durchscheinendes Pergament, dünner Holzrand – die Szene bleibt sichtbar
  wood: { backgroundColor: "rgba(251,231,198,0.8)", borderColor: "rgba(122,74,36,0.5)", borderWidth: 1.5, shadowOpacity: 0.06 },
  meterTrack: { backgroundColor: "rgba(122,74,36,0.22)" },

  scorePill: { alignItems: "center", paddingHorizontal: Spacing.md, paddingTop: 2, paddingBottom: 4, minWidth: 72 },
  scoreRow: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  multChip: { paddingHorizontal: 7, paddingVertical: 1, borderRadius: 999 },
  feverMeter: { alignSelf: "stretch", height: 3, borderRadius: 2, overflow: "hidden", marginTop: 2 },
  feverMeterFill: { height: "100%", borderRadius: 2 },

  fever: {
    alignSelf: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    backgroundColor: GAME_PARCHMENT,
    borderWidth: 2,
    borderColor: GAME_WOOD,
    gap: 3,
    ...shadow,
  },
  feverTrack: { height: 3, borderRadius: 2, backgroundColor: "rgba(58,37,0,0.2)", overflow: "hidden" },
  feverFill: { height: 3, width: "100%", backgroundColor: "#E65100", transformOrigin: "left" },

  timerRow: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  timerTrack: { flex: 1, height: 6, borderRadius: 3, overflow: "hidden" },
  timerFill: { height: "100%", borderRadius: 3 },
  timerText: { minWidth: 36, textAlign: "right", fontVariant: ["tabular-nums"] },

  binTarget: { position: "absolute" },
  // Tonnen-Namen: gleiche Holz-/Pergament-Sprache wie die übrige Spielanzeige, aber deckend (Lesbarkeit)
  binTagWrap: { position: "absolute", alignItems: "center" },
  binTag: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    // Alle Schilder gleich breit (Abstand der Tonnen) – wirkt ruhiger als Inhaltsbreite
    alignSelf: "stretch",
    paddingHorizontal: 1,
    backgroundColor: GAME_PARCHMENT,
    borderWidth: 1.5,
    borderColor: GAME_WOOD,
  },
  binTagText: { flexShrink: 1, fontFamily: "Fredoka_700Bold", color: GAME_INK, textAlign: "center" },

  itemWrap: { alignItems: "center", gap: 6 },
  // Plastischer: Blase links, dicker Rand unten wie ein Knopf
  itemTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingLeft: 6,
    paddingRight: Spacing.md,
    paddingVertical: 5,
    maxWidth: "92%",
    borderBottomWidth: 3,
  },
  itemBubble: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  itemBubbleWood: { backgroundColor: "#F0D6A8" },
  itemEmoji: { fontSize: 22, lineHeight: 28 },
  // Web: ohne feste Grenze bricht der Name mitten im Wort um („Kronkork|en“)
  itemText: { flexShrink: 0, maxWidth: 230 },

  hint: { alignItems: "center" },
  hand: { fontSize: 24, marginBottom: -2 },
  hintText: {
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },

  learnWrap: { alignItems: "center" },
  learnPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingLeft: Spacing.md,
    paddingRight: 4,
    paddingVertical: 4,
    maxWidth: "92%",
  },
  learnBin: { paddingHorizontal: Spacing.sm, paddingVertical: 2, borderRadius: Radius.pill },
  learnReason: { marginTop: 4, paddingHorizontal: Spacing.md, paddingVertical: 2, maxWidth: "92%" },

  praise: { position: "absolute", left: 0, right: 0, alignItems: "center", justifyContent: "center", height: 80 },
  praiseText: { textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 10 },

  float: { position: "absolute", width: 100 },
  floatText: {
    textShadowColor: "rgba(0,0,0,0.35)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },

  banner: {
    alignSelf: "center",
    maxWidth: "92%",
    paddingVertical: 6,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.pill,
    backgroundColor: GAME_PARCHMENT,
    borderWidth: 2,
    borderColor: GAME_WOOD,
    ...shadow,
  },

  trickHud: { paddingHorizontal: Spacing.md, paddingVertical: 6, borderRadius: Radius.lg, flexShrink: 1, maxWidth: 260 },
  resultWrap: { alignItems: "center", justifyContent: "center", padding: Spacing.lg },
  resultCard: { width: "100%", maxWidth: 360, maxHeight: "100%", borderRadius: Radius.xl, overflow: "hidden" },
  resultInner: { padding: Spacing.lg, paddingBottom: Spacing.sm, gap: Spacing.md },
  resultFooter: { marginTop: 0, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.lg },
  stars: { flexDirection: "row", justifyContent: "center", gap: Spacing.sm },
  star: { fontSize: 48, lineHeight: 56, color: "#F5B800" },
  resultButtons: { gap: Spacing.sm, marginTop: Spacing.sm },
  goals: { gap: 2, alignSelf: "center" },
  fact: { gap: 2, padding: Spacing.sm, borderRadius: Radius.md },
  tip: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    maxWidth: 340,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 2,
  },
  tipIcon: { fontSize: 20 },
  tipText: { flexShrink: 1, fontSize: 14 },
  goalRow: { fontSize: 15 },

  hudButton: {
    minHeight: 40,
    paddingHorizontal: Spacing.md,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  hudPill: { alignItems: "center", flexShrink: 1 },
});
