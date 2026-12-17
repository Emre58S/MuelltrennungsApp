# Juice-Tests (testweise, rückgängig machbar)

Alles hier ist ungebucht/uncommittet und rein optisch. Punkte, Sterne, Physik bleiben unverändert.
Zurücksetzen: in `game/juice.ts` den jeweiligen Schalter auf `false` – oder die genannten Stellen entfernen.

## 1. Trefferstufen im Hinterhof-Level
- **Neu:** `components/game/hit-juice.tsx` (Ringe, Sterne, Stufen-Schild), `game/juice.ts` (Schalter).
- **Geändert:** `components/game/trick-round.tsx`
  - Imports von `HitRings`, `hitTier`, `JUICE_HIT_TIERS`
  - State `tier`
  - `succeed(clean, banked, via)` setzt die Stufe (nur wenn `backyard`)
  - Anzeige: `HitRings` statt `HitSign`, wenn Schalter an
- **Texte:** `juice.hit/clean/swish/wow` in `i18n/de.ts` und `i18n/en.ts`.
- **Stufen:** Treffer (mit Berührung) · Sauber (Rand/Deckel, rein) · Swish (ohne Berührung) · Krass (Swish + Kurve/Bande).
- **Rückgängig:** `JUICE_HIT_TIERS = false` → altes grünes „Treffer!“-Schild. Komplett: Datei `hit-juice.tsx` + obige Stellen löschen.

## 2. Wurfgefühl + freundlicher Fehlwurf (gleicher Schalter `JUICE_HIT_TIERS`, nur Hinterhof)
- **Tonne federt stärker bei „Krass“:** `components/game/scene-bus.ts` (Event-Typ `"wow"` ergänzt), `components/game/trash-bin.tsx`
  (`anim.big`, Faktor `k` bei der Feder-Skalierung; ohne `"wow"` verhält sich alles wie vorher).
- **Ton wird mit der Stufe höher:** `trick-round.tsx`, `succeed()` – `sfx("perfect", { rate })`. Ohne Schalter: Rate 1 wie vorher.
- **Fehlwurf:** `MissRing` in `hit-juice.tsx` (grauer, sich verkleinernder Ring; „knapp“ heller und größer),
  State `miss` und zwei `setMiss`-Aufrufe in `handleLand()` (`trick-round.tsx`). Texte „Knapp!“/„Daneben“ gab es schon.
- **Schon vorhanden (nicht geändert):** Streck-/Stauch-Animation des Gegenstands im Flug (`items.tsx`), Deckelschwung der Tonne.
- **Rückgängig:** Schalter `false`, oder `"wow"`-Zweig in `trash-bin.tsx`/`scene-bus.ts` und `MissRing`-Stellen entfernen.

## 3. Zielring beim Wischen (Schalter `JUICE_AIM_RING` in `game/juice.ts`, nur Hinterhof)
- **Neu:** `AimRing` / `AimGrade` in `components/game/hit-juice.tsx`.
- **Geändert:** `components/game/trick-round.tsx` – Imports (`adaptiveIdeal`, `flickShot`, `AimRing`), State `aimRing`,
  Funktion `updateAimRing` (rechnet mit `flickShot` aus der aktuellen Wischbewegung, **ohne** das Lernen in `input.flicks` zu verändern),
  Aufruf in `move`, Zurücksetzen in `drop`, Anzeige neben `MissRing`.
- **Stufen:** grau = ginge in eine andere Tonne / an den Rand · weiß = Zieltonne · gold dick = Mitte (Swish-Linie).
- **Rückgängig:** `JUICE_AIM_RING = false` (Wurf selbst bleibt unverändert, es ist nur eine Anzeige).

## 4. Test-Level 2 „Hinterhof · Serie“ (Level-ID 98)
10 Würfe hintereinander, jeder Gegenstand in „seine“ Tonne (grün/blau/gelb), Serien-Anzeige ab 2 Treffern in Folge,
Trefferstufen + Zielring wie im Test-Level 1. Ergebnis: Treffer / 10, Sterne ab 5 / 7 / 9 (nur Anzeige, nichts wird gespeichert).
- **Neu:** `BACKYARD_SERIES` in `game/trick-levels.ts`, Feld `series` im Typ `TrickLevel`; Karte „Hinterhof · Serie“ in `app/trickmodus.tsx`.
- **Geändert:** `app/runde.tsx` (Level 98 auffindbar), `components/game/backyard-hud.tsx` (Props `total`, `streak`),
  `components/game/trick-round.tsx` (`series`, `seriesRef`, `targetIdx` statt `level.target`, `seriesHit`, `endOrNext`,
  Ergebnis-Zeilen), i18n `juice.series.*`, `juice.throws`, `juice.streak`, `world.backyardSeries` (de/en).
- **Zielring in der Serie:** verrät nicht, welche Tonne richtig ist (weiß = irgendeine Tonne, gold = Mitte, grau = daneben).
- **Rückgängig:** Karte in `trickmodus.tsx` und `BACKYARD_SERIES`-Zeile in `runde.tsx` entfernen → Level ist nicht mehr erreichbar;
  der Rest ist ohne `series` im Level wirkungslos (Level 1 und alle anderen verhalten sich wie vorher).

## 5. Neuer Look für „Online“ (Schalter `NEW_ONLINE_LOOK` in `game/juice.ts`)
Wiese als Hintergrund (`assets/book/hintergrund.png`), Holzschild als Überschrift (`assets/pfad/sign-plaque.png`), dicke Reiter
(gewählt = Gold) und dicke Creme-Karten mit Kante unten und farbigem Symbol-Feld. Keine neuen Bilder.
- **Neu:** `components/online/online-look.tsx` (`OnlineFrame`, `OnlineTabs`, `OnlinePanel`, `ModeCard`),
  `components/ui/outlined-text.tsx` (Schrift mit Kontur; `app/kampagne.tsx` hat noch eine eigene Kopie, unverändert).
- **Geändert:** `app/online.tsx` – Funktion `Frame` (neuer Rahmen oder bisheriger `HubScreen`), `Row` = `ModeCard`/`ModeRow`,
  Reiter `OnlineTabs`/`Segmented`, Freunde/Rangliste in `OnlinePanel`. Das Auswahlblatt („Zufallsgegner · Freund“) ist unverändert.
- **Rückgängig:** `NEW_ONLINE_LOOK = false` → alter Look, nichts sonst betroffen.

## 6. Drall als echter Bogen (Schalter `JUICE_CURVE_ARC` in `game/juice.ts`)
Vorher: Wurf gerade aufs Ziel + seitliche Beschleunigung → Ball landete bis zu eine Tonnenbreite **daneben**.
Jetzt: Der Ball startet seitlich versetzt (`items.tsx`, bei `spec.curve`) und biegt am Ende genau ins Ziel – ein sichtbarer Bogen,
Zielring und Trefferpunkt stimmen. Außerdem hält der Drall länger (zurückgenommen: `SPIN_HOLD`/`SPIN_FADE` wieder 300/300 ms, damit normale Würfe unverändert bleiben).
Rückgängig: `JUICE_CURVE_ARC = false` (alte Kurve); Zeiten zurück auf 300/300.

### 6c. Spin stufenlos
Drall wächst jetzt von 0,75 bis 3 Umdrehungen (vorher bis 1,5; `FULL_TURNS`). Mit `JUICE_CURVE_ARC` buchtet die Bahn doppelt so weit aus (`CURVE_ARC_REACH` 2,6 statt `CURVE_REACH` 1,28); die Landung bleibt am Ziel.
Rückgängig: `FULL_TURNS` 1,5; ohne Flag gilt die alte Reichweite.

### 6d. Spin-Anzeiger (`SpinMeter` in `components/game/hit-juice.tsx`, nur Hinterhof)
Beim Kreisen erscheint über dem Gegenstand ein Pfeil (↻/↺) mit drei Feldern: Stufe 1 ab ¾ Kreis (hellgelb), Stufe 2 ab 2 Kreisen (gold), Stufe 3 = voll bei 3 Kreisen (orange).
Jede Stufe „poppt“; ab Stufe 2 gibt es Vibration (leicht, bei 3 stark). Er verschwindet beim Loslassen oder wenn der Spin verfliegt.
Rückgängig: in `trick-round.tsx` den Block `<SpinMeter …/>` und `showSpin` entfernen.

### 6e. Drall endet am Ziel
Die Seitenkraft wirkte bisher, bis der Ball irgendwo anstieß – verfehlte Würfe wurden danach immer schneller zur Seite aus dem Bild geschoben.
Jetzt wirkt sie nur noch bis zur Flugzeit (`items.tsx`, `stepPhysics`, Schalter `JUICE_CURVE_ARC`); danach fliegt der Ball geradeaus weiter.

### 7. Wurf parallel statt zur Mitte (Schalter `JUICE_PARALLEL_THROW`, nur Hinterhof)
Zog man den Gegenstand weit nach links/rechts, landete der Wurf trotzdem an der Stelle, die der Wischwinkel von der Mitte aus ergibt – er wurde zur Mitte hin gelenkt.
Jetzt wandert das Ziel um denselben Abstand mit (`items.tsx`, bei `spec.from`): von links geworfen landet er links vom normalen Treffpunkt, von rechts rechts.
Rückgängig: `JUICE_PARALLEL_THROW = false`.

### 8. Bogen nach Flugzeit + sauberes Auslaufen (Schalter `JUICE_CURVE_BELL`)
Der Bogen (`bowAccel`/`bowSize`/`bowStartVx` in `game/curve-throw.ts`) ist bei kurzen Flügen kleiner (Faktor 0,4) und bei langen größer (bis 1,3); bei vollem Drall ≈ 0,8 Einheiten Ausbuchtung.
Er startet leicht seitlich (35 % „Banane“), buchtet aus und läuft am Ziel wieder fast gerade aus – der Ball fällt sauber in die Tonne statt schräg anzukommen. Nach der Flugzeit wirkt keine Seitenkraft mehr.
Rückgängig: `JUICE_CURVE_BELL = false` (Bogen wie 6/6c/6e).

### 9. Seitliche/kurze Würfe (Bogen wie 6, `JUICE_CURVE_BELL = false` ist jetzt der Standard)
Ursache fürs Wegfliegen: Der Ball kam am Ziel mit hohem Seitentempo an (Reichweite ÷ Flugzeit, bei kurzen Flügen ≈ 6/s) und flog danach seitlich aus dem Bild.
Fix in `items.tsx`: Ausbuchtung höchstens `CURVE_ARRIVE_SPEED` (3,5/s) × Flugzeit (lange Würfe unverändert, kurze weniger Bogen) und nach der Ankunft klingt das Seitentempo ab (`CURVE_AFTER_DAMP`).
Bogen 8 (`JUICE_CURVE_BELL = true`) bleibt als Alternative im Code.

### 10. Mehr Drall in Wischrichtung + Timing-Balken
`spinBoost` (`game/curve-throw.ts`, benutzt in `trick-round.tsx` beim Loslassen): Wer seitlich in Drallrichtung schnippt, bekommt bis ×1,5 Drall (ab Neigung 0,6 voll); dagegen oder gerade: unverändert. Ankunftstempo bleibt gedeckelt (`CURVE_ARRIVE_SPEED`).
Timing-Balken unter den Spin-Feldern (`SpinMeter`, Prop `left`): zeigt, wie viel vom Drall noch da ist; schrumpft, sobald man aufhört zu kreisen.
Rückgängig: `spinBoost(...)` im Wurfaufruf durch `curveOf(...)` ersetzen; Balken-Block in `SpinMeter` entfernen.

### 11. Drall lenkt wirklich (Schalter `JUICE_SPIN_STEERS`)
Vorher (6) landete der Bogen immer genau am Wischpunkt – der Drall änderte das Ziel nicht. Jetzt zielt der Ball auf den Wischpunkt, und der Drall versetzt die Landung seitlich
(`CURVE_STEER_REACH` 1,45 bei vollem Drall, in Drallrichtung; Ankunftstempo weiter gedeckelt). Wer rechts neben die Tonne wischt und gegen den Uhrzeigersinn dreht, landet links drin.
Der Zielring (`updateAimRing`) rechnet den aktuellen Drall mit (`driftShot` in `game/logic.ts`). Die „Mitte-Hilfe“ (`center`) ist bei Drall aus.
Rückgängig: `JUICE_SPIN_STEERS = false` (Bogen landet am Wischpunkt, Ring ohne Drall).

Stand: `JUICE_SPIN_STEERS = false` (Nutzer wollte den Bogen wie vor Abschnitt 11 zurück).

### 12. Bogen nach Wischlänge und -tempo (Schalter `JUICE_CURVE_SNAP`)
`bendOf`/`bendAccel` in `game/curve-throw.ts`: Länge (220 → 520 px) macht den Bogen weiter (bis ×1,8), Tempo (1200 → 2600 px/s) lenkt früher ein (und etwas weiter, +0,5); zusammen höchstens ×2,3.
Randschutz: die Ausbuchtung bleibt höchstens 0,5 neben den äußeren Tonnen. Landung bleibt am Wischpunkt; kurze, ruhige Würfe wie zuvor.
`JUICE_CURVE_DEBUG` blendet Tempo/Länge jedes Drall-Wurfs ein (nur zum Einstellen, vor Release aus).
Rückgängig: `JUICE_CURVE_SNAP = false`.

### 13. Gegendrall biegt sauber ab (Schalter `JUICE_CURVE_HOOK`)
Zur einen Seite gewischt, zur anderen gedreht: Der Ball fliegt in Wischrichtung los und biegt gleichmäßig in Drehrichtung ab; die Landung wird bis 90 % der seitlichen Zielweite zurückgeholt (höchstens 2,2; mehr Kreise = mehr; ruhig 75 %, schnell+lang 100 % davon).
Vorher wurde dieser Fall dreifach gebremst (kein Zusatz-Drall, Randschutz, nur bei kräftigen Würfen). Drall zur Wischseite, gerader Wisch und Würfe ohne Drall: unverändert. Zielring rechnet es mit.
Rückgängig: `JUICE_CURVE_HOOK = false`.

### 14. Einheitlicher Drall (`JUICE_SPIN_STEERS = true`, aktueller Stand)
Wisch = Abwurfrichtung, Drall = immer gleiche Seitenkraft (voller Drall versetzt die Landung um 1,45), unabhängig von Wischrichtung, -länge und -tempo; kein Zusatz-Drall (`spinBoost`) in diesem Modus.
Abschnitte 12 und 13 (Bogen nach Länge/Tempo, Gegendrall) sind damit außer Kraft, solange der Schalter an ist. Folge: Wer gerade auf die Tonne wischt und dreht, dreht daran vorbei.
Rückgängig: `JUICE_SPIN_STEERS = false` (Stand von Abschnitt 13).

### 15. Wumms beim Abwurf (Schalter `JUICE_THROW_FX`, nur Hinterhof)
Staubwölkchen am Abwurfpunkt, kurzer Kamera-Ruck, kräftigere Vibration, der Gegenstand streckt sich kurz, die Spur ist dicker.
Mit Drall wird alles stärker: Stufe 1–2 goldene Spur, Stufe 3 Feuerspur. Flugbahn und Treffer unverändert; „weniger Bewegung“ lässt Staub, Ruck und Strecken weg.
Rückgängig: `JUICE_THROW_FX = false`.

### 16. Knackiger (Schalter `JUICE_CRISP`, nur Hinterhof)
Anfassen: kurzes Aufpoppen + Vibration. Rand-Treffer: 40 ms Stopp, Ruck, Funken an der Kontaktstelle. Fehlwurf: wird gemeldet, sobald der Ball
fallend unter der Tonnenkante ist; nächster Gegenstand nach 150 ms statt 350 ms, der alte rollt nebenbei aus.
Rückgängig: `JUICE_CRISP = false`.

### 17. Gutmütiger Hinterrand (Schalter `JUICE_SOFT_RIM`, nur Hinterhof)
Treffer am Rand unter dem Deckel (und ganz unten am Deckel) bekommen einen kleinen Hopser in die Öffnung (`catchBack` in `game/physics.ts`,
nur wenn `ball.softRim`). Probe am Innenrand: vorher 12/57 drin, jetzt 57/57. Test: `game/__tests__/soft-rim.test.ts`. Alle anderen Level unverändert.
Rückgängig: `JUICE_SOFT_RIM = false`.

### 18. Belohnungen-Seite neu (`app/belohnungen.tsx`)
Wiese + Holzschild, Fortschritts-Chips, Vorschau (gewählte Spur fliegt in die Tonne), Spuren und Sticker als schwebende Kugeln.
Gesperrte zeigen Zeichen + Zahl (★, Lv, 🥇, 🎁); Antippen erklärt, was fehlt. Gilt auch für den Reiter im Regal.
Rückgängig: `git checkout app/belohnungen.tsx`.

### 19. Weiter knackiger (`JUICE_CRISP`)
Treffer-Feier wegtippen (ab 250 ms); Tonne „schluckt“ (kurz zusammengedrückt, Deckel klappt zu, neues Ereignis `gulp`);
in der Serie klingt jeder Treffer in Folge einen Halbton höher (bis +7).
Rückgängig: `JUICE_CRISP = false`.

### 20. Tagesmissionen neu mit 3D-Truhe (`components/areas/today-panel.tsx`, `components/ui/chest-3d.tsx`)
Wiese, violette Truhen-Bühne mit drei Edelsteinen, Missions-Karten fliegen ein, Balken füllen sich, Stempel knallt auf Fertiges.
Öffnen-Fenster (`chest-opening.tsx`) nutzt dieselbe 3D-Truhe (rütteln, Deckel springt auf, Münzen, Strahlen, Funken).
Rückgängig: `git checkout components/areas/today-panel.tsx components/ui/chest-opening.tsx`.

17b. Fangbereich am Deckel vergrößert (untere Hälfte, volle Deckelbreite): Probe mit echten Spielpositionen, alle Treffer hinten gehen rein.

### 21. Aufgeräumt: eigene Seiten, Icons statt Emojis
Tagesmissionen (`app/missionen.tsx`) und Belohnungen öffnen ohne die Reiter der Sammlung (`components/ui/plaque-page.tsx`).
Icons aus MaterialCommunityIcons, ruhigere Karten mit weichem Schatten. Wege: Startschirm-Mission, Pfad-Leiste, Sterne oben.

### 22. Juice in allen Modi (`JUICE_ALL`)
Abwurf-Staub und Ruck, dickere Spur, Funken beim Rand-Treffer, die Tonne schluckt jeden Treffer und streckt sich
einem nahen Wurf entgegen (Deckel weiter auf nur ohne Zielwurf/Trickwurf – dort lenkt der Deckel den Ball).
Nicht übernommen: frühes Melden von Fehlwürfen (Trampolin-Level) und der gutmütige Hinterrand.

### 23. Punkte fliegen nach oben (`JUICE_FLY_POINTS`)
„+20“ hüpft aus der Tonne und fliegt in die Punkte-Anzeige; der Zähler zählt erst beim Ankommen.

### 24. Material-Treffer
Metall sprüht Funken (neuer Stil `sparks`); die Trick-Level zeigen jetzt auch die Material-Effekte.

### 25. Großer Moment (`JUICE_BIG_MOMENT`)
Kurze Zeitlupe mit Kamera-Zoom: letzter Wurf der Runde/Serie, Boss geschafft, Trick-Level ohne Berührung bzw. mit Kurve oder Bande, „Krass“.

### 26. Werfen wie im Testlevel in der Hauptrunde (`GRAB_EVERYWHERE`)
Üben, Gegen die Zeit, Ohne Fehler, Tagesaufgabe und alle Pfad-Stationen: Hinterhof, Greifen und Schnippen mit Drall,
Zielring, Deckel erst beim Anfassen, ein Wurf zur Zeit (`components/game/grab-throw.tsx`). Daneben zählt nicht, derselbe
Gegenstand kommt wieder. Antippen einer Tonne wirft nicht mehr (VoiceOver-Aktivieren schon).
Noch alt: Sprint, Duell, Ghost, Parcours, Trick-Level 1 bis n.

### 27. Pfad: ohne negative Meldungen, nächster Gegenstand früher, sanftere Töne
Daneben: keine Meldung (Abpraller von einer Tonne: dieselbe Einblendung, ohne Wertung). Falsche Tonne: nur kurz der Name über der richtigen (`components/game/bin-hint.tsx`).
Nächster Gegenstand 300 ms nach dem Abwurf; ein verfehlter kommt danach noch einmal.
Beim Laden: Gegenstand erst mit fertigem Modell, Szene erst nach 24 Bildern aufgedeckt, Namensschild gleichzeitig.

### 28. Pfad (Test): Sternen-Leiste, Stern-Moment, Ziel-Klick
`components/game/star-meter.tsx`. Neuer Stern: springt auf, Konfetti aus den Tonnen, Ton, Vibration.
Zielring wird golden: kurzer Klick. Aus: `JUICE_PATH = false` (game/juice.ts).
