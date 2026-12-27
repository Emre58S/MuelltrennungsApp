// Datei: game/juice.ts
// Schalter für die „Juice“-Tests (siehe JUICE.md). false = altes Verhalten.

/** Trefferstufen mit Ringen/Sternen im Hinterhof-Level (components/game/hit-juice.tsx). */
export const JUICE_HIT_TIERS = true;

/** Mehr Wumms beim Abwurf und im Flug (Hinterhof): Staubwölkchen, Kamera-Ruck, Strecken, dickere Spur. Rein optisch. */
export const JUICE_THROW_FX = true;

/** Knackiger (Hinterhof): Anfassen poppt, Rand-Treffer mit Mini-Stopp und Funken, nach Fehlwurf sofort weiter. */
export const JUICE_CRISP = true;

/** Gutmütiger Hinterrand (Hinterhof): Treffer am Rand unter dem Deckel fallen fast immer hinein. */
export const JUICE_SOFT_RIM = true;

/** Zielring an der Tonne, während man den Gegenstand wischt (Hinterhof-Level). */
export const JUICE_AIM_RING = true;

/** Neuer Look im Bereich „Online“ (components/online/online-look.tsx). false = alter Look. */
export const NEW_ONLINE_LOOK = true;

/** Drall = echter Bogen: Der Ball startet seitlich versetzt und biegt in die Tonne hinein (statt daneben). */
export const JUICE_CURVE_ARC = true;

/** Wurf vom Finger aus parallel zur Wischrichtung (Hinterhof): seitlich gezogen heißt seitlich landen, nicht zur Mitte gelenkt. */
export const JUICE_PARALLEL_THROW = true;

/** Bogen-Wurf feiner: Ausbuchtung nach Flugzeit, am Ziel wieder gerade (game/curve-throw.ts, bowAccel). false = Bogen aus 6/6c. */
export const JUICE_CURVE_BELL = false;

/** Drall lenkt wirklich: Der Ball zielt auf den Wischpunkt und wird vom Drall seitlich versetzt (rechts daneben + Linksdrall = rein). Zielring rechnet den Drall mit. false = Bogen landet immer am Wischpunkt. */
export const JUICE_SPIN_STEERS = true;

/** Bogen nach Wischlänge (weiter) und -tempo (früher), game/curve-throw.ts bendOf. Kurze, ruhige Würfe unverändert. */
export const JUICE_CURVE_SNAP = true;

/** Nur zum Einstellen: Tempo und Länge jedes Drall-Wurfs kurz einblenden. Vor dem Release auf false. */
export const JUICE_CURVE_DEBUG = false;

/** Haken: schnell UND lang gewischter Drall-Wurf dreht in die Tonne herum (Landung wandert in Drallrichtung). Normale Würfe unverändert. */
export const JUICE_CURVE_HOOK = true;

/** Juice in allen Modi (JUICE.md, 22): Abwurf-Staub, Schlucken, Mitfiebern, Rand-Funken. */
export const JUICE_ALL = true;
/** Punkte fliegen oben in die Anzeige, der Zähler zählt beim Einschlag (JUICE.md, 23). */
export const JUICE_FLY_POINTS = true;
/** Seltener großer Moment: kurze Zeitlupe mit Kamera-Zoom (JUICE.md, 25). */
export const JUICE_BIG_MOMENT = true;
/** Werfen und Kulisse wie im Hinterhof-Testlevel auch in den Spielrunden (JUICE.md, 26). */
export const GRAB_EVERYWHERE = true;
/** Pfad (Test): Sternen-Leiste mit Stern-Moment und Klick, wenn der Zielring golden wird (JUICE.md, 28). */
export const JUICE_PATH = true;
