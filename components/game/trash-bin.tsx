// Datei: components/game/trash-bin.tsx — Low-Poly-Tonne
//
// Schlichte, realistische 240-Liter-Tonne im Low-Poly-Stil (facettierte
// Kanten, flache Schattierung). Ruhige, klare Rückmeldung:
//  - Zielen: Tonne hebt sich leicht, Deckel öffnet sich, Ring am Boden leuchtet
//  - Treffer: federt kurz, Deckel klappt einmal auf/zu
//  - Fehler: kurzes Kopfschütteln, Deckel bleibt zu
//  - Einladen (Menü): Deckel lupft kurz, Tonne hüpft leicht
//
// Zustand kommt über den SceneBus (kein Re-Render pro Wurf).

import { useFrame } from "@react-three/fiber/native";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

import { type BinDef } from "@/game/bins";
import { JUICE_ALL } from "@/game/juice";
import { BIN_WIDEN, flapAngle, type LidFlap } from "@/game/physics";

import { BinFrontDecor, BinGroundDecor, BIN_LOOKS, lookColor } from "./bin-look";
import { type FxRef } from "./fx";
import { lowpoly, lowpolyOwn, roundedFrame, roundedFrustum, roundedSlab } from "./materials";
import { type BusRef, isBinActive, setLid, takeBinEvent } from "./scene-bus";

const LID_OPEN = 1.0;
/** Zielwurf: Deckel weit nach hinten geklappt – steht wie ein Brett hinter der Öffnung. */
const LID_AIM = 1.85;
const BODY_Y = 0.08;
const BODY_H = 1.42;
const BOTTOM = { w: 0.9, d: 0.84 };
const TOP = { w: 1.06, d: 1.0 };

function frontZ(y: number) {
  const k = (y - BODY_Y) / BODY_H;
  return (BOTTOM.d + (TOP.d - BOTTOM.d) * k) / 2;
}
const TAPER = Math.atan((TOP.d - BOTTOM.d) / 2 / BODY_H);

// seg = 1 → abgeschrägte statt runde Ecken: typischer Low-Poly-Look
const GEO = {
  body: roundedFrustum(BOTTOM, TOP, BODY_H, 0.12, 1),
  inset: roundedSlab(0.68, 0.9, 0.014, 0.08, 1),
  // Rand als Rahmen mit Loch: man sieht (und wirft) ins Offene
  rim: roundedFrame(1.12, 1.06, 0.92, 0.84, 0.07, 0.12, 1),
  // Innenwände + Boden (von innen gesehen), oben etwas breiter als das Loch
  liner: roundedFrustum({ w: 0.84, d: 0.76 }, { w: 0.94, d: 0.86 }, 1.2, 0.1, 1),
  lid: roundedSlab(1.16, 1.1, 0.06, 0.13, 1),
  // Verstärkungsband unter dem Rand (wie bei echten Tonnen) + Deckel-Vorderkante
  band: roundedFrame(1.07, 1.01, 0.99, 0.93, 0.04, 0.12, 1),
  lip: roundedSlab(0.96, 0.04, 0.05, 0.02, 1),
  grip: new THREE.BoxGeometry(0.5, 0.05, 0.06),
  wheel: new THREE.CylinderGeometry(0.17, 0.17, 0.11, 8),
  hub: new THREE.CylinderGeometry(0.07, 0.07, 0.12, 6),
  axle: new THREE.CylinderGeometry(0.03, 0.03, 1.0, 6),
  pad: new THREE.CircleGeometry(0.8, 8),
  blob: new THREE.CircleGeometry(0.62, 16),
  ring: new THREE.RingGeometry(0.72, 0.86, 8),
  // Breiter als früher (0.6): alle Namen in gleicher, großer Schrift (Textur 648×256)
  label: new THREE.PlaneGeometry(0.76, 0.3),
};

/** Startschirm im Stil der gemalten Kulissen (Nutzer, 13.12.): gleiche Maße, aber weich gerundete Kanten
 *  (mehr Segmente, größerer Radius) – nur Optik, die Physik hat eigene Formen. */
const GEO_SOFT = {
  ...GEO,
  body: roundedFrustum(BOTTOM, TOP, BODY_H, 0.2, 3),
  inset: roundedSlab(0.68, 0.9, 0.014, 0.14, 3),
  rim: roundedFrame(1.12, 1.06, 0.92, 0.84, 0.07, 0.2, 3),
  liner: roundedFrustum({ w: 0.84, d: 0.76 }, { w: 0.94, d: 0.86 }, 1.2, 0.16, 3),
  lid: roundedSlab(1.16, 1.1, 0.07, 0.21, 3),
  band: roundedFrame(1.07, 1.01, 0.99, 0.93, 0.04, 0.2, 3),
  wheel: new THREE.CylinderGeometry(0.17, 0.17, 0.11, 12),
};


/* ── Tonnen-Sticker (Belohnung, nur Optik) ─────────────────── */
function starShape(r: number, inner: number) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : inner;
    if (i === 0) shape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else shape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  shape.closePath();
  return shape;
}
function heartShape(r: number) {
  const shape = new THREE.Shape();
  shape.moveTo(0, -r);
  shape.bezierCurveTo(-r * 0.2, -r * 0.6, -r * 1.1, -r * 0.2, -r * 0.9, r * 0.35);
  shape.bezierCurveTo(-r * 0.7, r * 0.9, -r * 0.1, r * 0.85, 0, r * 0.45);
  shape.bezierCurveTo(r * 0.1, r * 0.85, r * 0.7, r * 0.9, r * 0.9, r * 0.35);
  shape.bezierCurveTo(r * 1.1, -r * 0.2, r * 0.2, -r * 0.6, 0, -r);
  return shape;
}
const STICKER = {
  star: new THREE.ShapeGeometry(starShape(0.1, 0.045)),
  heart: new THREE.ShapeGeometry(heartShape(0.09), 6),
  dot: new THREE.CircleGeometry(0.035, 10),
  /** Dunkler Ring hinter den Punkten: auch auf der gelben Tonne gut sichtbar. */
  backDot: new THREE.CircleGeometry(0.046, 10),
  /** Weißer Rand hinter Stern/Herz: wirkt wie ein aufgeklebter Sticker. */
  backStar: new THREE.ShapeGeometry(starShape(0.125, 0.065)),
  backHeart: new THREE.ShapeGeometry(heartShape(0.11), 6),
};
const STICKER_Y = 0.48;

/** Höhe des Verstärkungsbands (knapp unter dem Rand). */
const BAND_Y = 1.22;

/** Beschriftung: oberer Teil der eingelassenen Front, folgt deren Neigung. */
const LABEL_Y = 0.93;

const SHARED = {
  // Günstiger Boden-Schatten statt Echtzeit-Schatten (flüssiger auf Handys)
  blob: new THREE.MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.22, depthWrite: false }),
  wheel: lowpoly("#2E3238"),
  stickerBack: lowpoly("#FFFFFF"),
  stickerRing: lowpoly("#2E3238"),
  stickerStar: lowpoly("#FFC93C"),
  stickerHeart: lowpoly("#FF5C8A"),
  hub: lowpoly("#A7ADB3"),
};

function shade(hex: string, amount: number) {
  return `#${new THREE.Color(hex).offsetHSL(0, 0, amount).getHexString()}`;
}

export const TrashBin = memo(function TrashBin({
  bin,
  x,
  z,
  index,
  fx,
  bus,
  label,
  openLid = false,
  flap,
  emblem = false,
  soft = false,
  look,
}: {
  bin: BinDef;
  x: number;
  z: number;
  index: number;
  fx: FxRef;
  bus: BusRef;
  /** Aufgedruckte Beschriftung (fehlt z. B. im Menü). */
  label?: THREE.Texture | null;
  /** Zielwurf: Deckel steht offen, klappt nach einem Treffer kurz zu. */
  openLid?: boolean;
  /** Trickwürfe: Deckel klappt von selbst auf und zu (nach der Szenen-Uhr,
   *  genau wie die Physik). */
  flap?: LidFlap;
  /** Neuer Entwurf (Hinterhof): glatte Front mit großem Recycling-Zeichen, Name darunter. */
  emblem?: boolean;
  /** Startschirm: weich gerundet und etwas heller, wärmer (gemalter Stil). */
  soft?: boolean;
  /** Pfad: Tonnen passend zur gemalten Welt (Index der Welt, nur Optik). */
  look?: number;
}) {
  const G = soft ? GEO_SOFT : GEO;
  /** Gemalter Stil: Farbe etwas heller und weniger grell. */
  const theme = look === undefined ? undefined : BIN_LOOKS[look];
  const base = lookColor(soft ? `#${new THREE.Color(bin.color).offsetHSL(0, -0.06, 0.05).getHexString()}` : bin.color, theme);
  const rootRef = useRef<THREE.Group>(null);
  const lidRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const labelRef = useRef<THREE.Mesh>(null);
  const starRef = useRef<THREE.Group>(null);
  const heartRef = useRef<THREE.Group>(null);
  const dotsRef = useRef<THREE.Group>(null);
  const anim = useRef({ hit: 0, reject: 0, lift: 0, peek: 0, shut: 0, bump: 0, big: 0, gulp: 0, eager: 0 });
  // Platzwechsel (Boss: Tonnen tauschen): gleitet von `from` nach `to`, p = 0…1
  const placeRef = useRef<THREE.Group>(null);
  const move = useRef({ from: x, to: x, p: 1 });
  const [start] = useState<[number, number, number]>(() => [x, 0, z]);

  const mats = useMemo(
    () => ({
      body: lowpolyOwn(base),
      inset: lowpoly(shade(base, -0.06)),
      lid: lowpoly(shade(base, 0.06)),
      rim: lowpoly(shade(base, -0.03)),
      band: lowpoly(shade(base, -0.07)),
      // Innen dunkler (Schatten im Inneren), von innen sichtbar
      liner: new THREE.MeshLambertMaterial({
        color: shade(base, -0.32),
        flatShading: true,
        side: THREE.BackSide,
      }),
      pad: new THREE.MeshBasicMaterial({
        color: bin.colorLight,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      }),
      ring: new THREE.MeshBasicMaterial({
        color: "#FFFFFF",
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    }),
    [bin, base],
  );
  // Lambert: die Schrift bekommt dasselbe Licht wie die Tonne (wirkt aufgedruckt);
  // ein Hauch Eigenleuchten hält sie auch im Schatten gut lesbar
  const labelMat = useMemo(
    () =>
      label
        ? new THREE.MeshLambertMaterial({
            map: label,
            emissive: "#FFFFFF",
            emissiveMap: label,
            emissiveIntensity: 0.3,
            transparent: true,
            alphaTest: 0.02,
            polygonOffset: true,
            polygonOffsetFactor: -2,
          })
        : null,
    [label],
  );
  useEffect(() => () => labelMat?.dispose(), [labelMat]);
  useEffect(
    () => () => {
      mats.body.dispose();
      mats.liner.dispose();
      mats.pad.dispose();
      mats.ring.dispose();
    },
    [mats],
  );

  useFrame((state, rawDelta) => {
    const root = rootRef.current;
    const lid = lidRef.current;
    if (!root || !lid) return;

    const f = fx.current;
    const delta = Math.min(rawDelta, 0.05) * f.timeScale;
    const t = state.clock.elapsedTime;
    const a = anim.current;

    // Neuer Platz? In ~0,7 s hingleiten; nach rechts hinten, nach links vorn
    // herum – so laufen zwei tauschende Tonnen aneinander vorbei
    const place = placeRef.current;
    const m = move.current;
    if (place) {
      if (m.to !== x) {
        m.from = place.position.x;
        m.to = x;
        m.p = f.calm ? 1 : 0;
      }
      if (m.p < 1) m.p = Math.min(1, m.p + Math.min(rawDelta, 0.05) / 0.7);
      const e = m.p * m.p * (3 - 2 * m.p);
      const arc = Math.sin(Math.PI * m.p);
      const span = m.to - m.from;
      place.position.x = m.from + span * e;
      place.position.y = arc * 0.12;
      place.position.z = z - Math.sign(span) * Math.min(0.6, Math.abs(span) * 0.5) * arc;
    }

    const event = takeBinEvent(bus.current, index);
    if (event === "reject") a.reject = 1;
    else if (event === "peek") a.peek = f.calm ? 0 : 1;
    else if (event === "bump") a.bump = f.calm ? 0 : 1;
    else if (event) {
      a.hit = event === "hit" ? 1 : 1.3;
      a.gulp = (JUICE_ALL || event === "gulp" || event === "gulpWow") && !f.calm ? 1 : 0;
      a.big = event === "wow" || event === "gulpWow" ? 1 : 0; // Krass-Treffer (Juice-Test): Tonne federt stärker
      if (openLid || a.gulp) a.shut = 1;
    }

    const aimed = isBinActive(bus.current, index);
    a.lift = THREE.MathUtils.damp(a.lift, aimed ? 1 : 0, 12, delta);
    a.hit = Math.max(0, a.hit - delta * 2.8);
    a.reject = Math.max(0, a.reject - delta * 2.2);
    a.peek = Math.max(0, a.peek - delta * 1.6);
    a.shut = Math.max(0, a.shut - delta * 1.7);
    a.bump = Math.max(0, a.bump - delta * 3);
    a.gulp = Math.max(0, a.gulp - delta * 3.5);
    // Mitfiebern: kommt ein fliegender Gegenstand nah, streckt sich die Tonne ihm entgegen
    const near =
      JUICE_ALL && !f.calm && f.flying > 0
        ? Math.max(0, 1 - Math.hypot(f.lookAt.x - (place?.position.x ?? x), f.lookAt.z - z) / 1.8)
        : 0;
    a.eager = THREE.MathUtils.damp(a.eager, near, 14, delta);

    // Einladen: kleiner Hüpfer (Sinusbogen über die Dauer des Lupfens)
    const hop = a.peek > 0 ? Math.sin((1 - a.peek) * Math.PI) * 0.12 : 0;
    root.position.y = a.lift * 0.07 + hop;

    // Treffer: einmal weich federn
    const wave = a.hit > 0 ? Math.sin((1 - a.hit / 1.3) * Math.PI * 2) * a.hit : 0;
    const k = 1 + a.big * 1.2;
    root.scale.set(1 + wave * 0.04 * k, 1 - wave * 0.06 * k, 1 + wave * 0.04 * k);
    // Schlucken: kurz kräftig zusammengedrückt (breiter und flacher), dann federt sie zurück
    if (a.gulp > 0) {
      const g = Math.sin((1 - a.gulp) * Math.PI);
      root.scale.x *= 1 + 0.14 * g;
      root.scale.y *= 1 - 0.2 * g;
      root.scale.z *= 1 + 0.14 * g;
    }
    root.scale.x *= 1 - 0.04 * a.eager;
    root.scale.y *= 1 + 0.1 * a.eager;
    root.scale.z *= 1 - 0.04 * a.eager;
    // Fehler: kurzes Kopfschütteln
    root.rotation.z = a.reject > 0 && !f.calm ? Math.sin(t * 28) * 0.1 * a.reject : 0;
    // Angestoßen (Zielwurf): kurzes Wackeln
    if (a.bump > 0) root.rotation.z += Math.sin(t * 36) * 0.035 * a.bump;
    // Fehler: kurz ducken (zusätzlich zum Kopfschütteln)
    if (a.reject > 0) root.scale.y *= 1 - Math.sin(a.reject * Math.PI) * 0.05;

    // Deckel: offen beim Zielen, einmal auf/zu beim Treffer, zu bei Fehler
    let lidTarget = aimed ? LID_OPEN : 0;
    if (openLid) {
      // Zielwurf: offen – nach einem Treffer kurz zu („geschluckt“), dann wieder auf
      lidTarget = a.shut > 0.08 ? 0 : LID_AIM;
    } else {
      if (a.hit > 0.3) lidTarget = LID_OPEN * 0.7;
      if (a.peek > 0.15 && !aimed) lidTarget = LID_OPEN * 0.55 * Math.sin((1 - a.peek) * Math.PI);
    }
    // Deckel weiter auf – nur wo er die Physik nicht berührt (nicht beim Zielwurf/Trickwurf)
    if (!openLid && a.eager > 0.05 && a.hit === 0) lidTarget = Math.max(lidTarget, LID_OPEN * (aimed ? 1 : 0.4) + 0.4 * a.eager);
    if (a.reject > 0.2) lidTarget = 0;
    lid.rotation.x = flap
      ? -flapAngle(flap, bus.current.clock)
      : -THREE.MathUtils.damp(-lid.rotation.x, lidTarget, a.gulp > 0 ? 28 : openLid ? 11 : 16, delta);
    setLid(bus.current, index, -lid.rotation.x);

    if (ringRef.current) {
      ringRef.current.visible = a.lift > 0.02;
      ringRef.current.scale.setScalar(0.92 + a.lift * 0.12);
      mats.ring.opacity = a.lift * 0.7;
    }
    // Sticker: Auswahl kommt nach dem Laden über den Bus – nur Sichtbarkeit
    const skin = bus.current.binSkin;
    if (starRef.current) starRef.current.visible = skin === "stern";
    if (heartRef.current) heartRef.current.visible = skin === "herz";
    if (dotsRef.current) dotsRef.current.visible = skin === "punkte";
    // Erst zeigen, wenn das Bild geladen ist (sonst kurz ein dunkles Rechteck)
    if (labelRef.current) labelRef.current.visible = !!label?.image;
    mats.body.emissive.set(bin.color);
    mats.body.emissiveIntensity = a.lift * 0.14 + a.hit * 0.22;
  });

  const zInset = frontZ(0.68) + 0.004;
  // Vor der Front-Platte: ihre Vorderseite liegt (mit Fase) ~0.018 vor zInset
  // und kippt mit der Neigung nach vorn – der Aufkleber sitzt knapp davor.
  const labelY = emblem ? 0.55 : LABEL_Y;
  const labelZ = zInset + 0.024 + (labelY - 0.68) * Math.tan(TAPER);
  const stickerZ = zInset + 0.026 + (STICKER_Y - 0.68) * Math.tan(TAPER);
  const decorZ = (y: number) => zInset + 0.022 + (y - 0.68) * Math.tan(TAPER);

  return (
    <group ref={placeRef} position={start} scale={[BIN_WIDEN, 1, 1]}>
      <mesh geometry={GEO.pad} material={mats.pad} position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 8]} />
      <mesh geometry={GEO.blob} material={SHARED.blob} position={[0.06, 0.016, -0.04]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 0.9, 1]} />
      <mesh
        ref={ringRef}
        geometry={GEO.ring}
        material={mats.ring}
        position={[0, 0.02, 0]}
        rotation={[-Math.PI / 2, 0, Math.PI / 8]}
        visible={false}
      />
      {theme && <BinGroundDecor look={theme} flip={index % 2 === 1} />}

      <group ref={rootRef}>
        <mesh geometry={G.body} material={mats.body} position={[0, BODY_Y, 0]} castShadow receiveShadow />

        {/* Eingelassene Front + Griffleiste */}
        <group position={[0, 0.68, zInset]} rotation={[Math.PI / 2 + TAPER, 0, 0]}>
          <mesh geometry={G.inset} material={emblem ? mats.body : mats.inset} />
        </group>
        <mesh geometry={GEO.grip} material={mats.rim} position={[0, 1.36, frontZ(1.36) + 0.02]} />
        {labelMat && (
          <mesh
            ref={labelRef}
            geometry={GEO.label}
            material={labelMat}
            position={[0, labelY, labelZ]}
            rotation={[TAPER, 0, 0]}
            // Holzschild füllt die Textur fast ganz (Nutzer, 14.12.) – 1,15 hält es auf der Frontplatte (0,68 breit), auch weiter oben (bis 1,1 < 1,13)
            scale={1.15}
            visible={false}
          />
        )}

        <mesh geometry={G.band} material={mats.band} position={[0, BAND_Y, 0]} />
        {theme && <BinFrontDecor look={theme} z={decorZ} tilt={TAPER} />}
        {/* Recycling-Zeichen auf der Front entfernt (Nutzer, 13.12.) */}

        {/* Sticker unten rechts auf der Front */}
        <group position={[0.2, STICKER_Y, stickerZ]} rotation={[TAPER, 0, 0.2]}>
          <group ref={starRef} visible={false}>
            <mesh geometry={STICKER.backStar} material={SHARED.stickerBack} />
            <mesh geometry={STICKER.star} material={SHARED.stickerStar} position={[0, 0, 0.004]} />
          </group>
          <group ref={heartRef} visible={false}>
            <mesh geometry={STICKER.backHeart} material={SHARED.stickerBack} />
            <mesh geometry={STICKER.heart} material={SHARED.stickerHeart} position={[0, 0, 0.004]} />
          </group>
          <group ref={dotsRef} visible={false}>
            {[
              [-0.06, 0.05],
              [0.05, 0.02],
              [-0.01, -0.06],
            ].map(([dx, dy]) => (
              <group key={dx} position={[dx, dy, 0]}>
                <mesh geometry={STICKER.backDot} material={SHARED.stickerRing} />
                <mesh geometry={STICKER.dot} material={SHARED.stickerBack} position={[0, 0, 0.004]} />
              </group>
            ))}
          </group>
        </group>

        {/* Innenraum + Rand (Rahmen mit Öffnung) */}
        <mesh geometry={G.liner} material={mats.liner} position={[0, BODY_Y + BODY_H - 1.2, 0]} />
        <group position={[0, BODY_Y + BODY_H - 0.02, 0]}>
          <mesh geometry={G.rim} material={mats.rim} castShadow />
        </group>

        {/* Deckel – Scharnier hinten */}
        <group ref={lidRef} position={[0, BODY_Y + BODY_H + 0.04, -TOP.d / 2 - 0.03]}>
          <group position={[0, 0, 0.55]}>
            <mesh geometry={G.lid} material={mats.lid} castShadow />
            <mesh geometry={GEO.grip} material={mats.rim} position={[0, 0.03, 0.57]} />
            <mesh geometry={GEO.lip} material={mats.band} position={[0, -0.03, 0.545]} />
          </group>
        </group>

        {/* Räder + Achse */}
        <mesh geometry={GEO.axle} material={SHARED.wheel} position={[0, 0.17, -0.36]} rotation={[0, 0, Math.PI / 2]} />
        {[-0.48, 0.48].map((wx) => (
          <group key={wx} position={[wx, 0.17, -0.36]} rotation={[0, 0, Math.PI / 2]}>
            <mesh geometry={G.wheel} material={SHARED.wheel} castShadow />
            <mesh geometry={GEO.hub} material={SHARED.hub} />
          </group>
        ))}
      </group>
    </group>
  );
});
