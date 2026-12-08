// Datei: components/game/models-extra.tsx
// Einfache, gut erkennbare Modelle für Papier, Glas und Sondermüll
// (diese Kategorien werden im Spiel freigeschaltet). Größe ≈ 0.5 wie die
// übrigen Modelle. Regeln laufen VOR den Basis-Regeln in models.tsx.

import { type ReactElement } from "react";
import * as THREE from "three";

import { G, Part } from "./models/shared";

type V3 = [number, number, number];

/** Spezifische Muster – nichts, was Restmüll/Gelber Sack „stehlen“ würde. */
export const EXTRA_MODEL_RULES: [RegExp, string][] = [
  // Papier
  [/zeitung|prospekt|zeitschrift/, "newspaper"],
  [/sauberer karton|schuhkarton/, "box"],
  [/eierkarton/, "eggbox"],
  [/briefumschlag|schreibpapier|notizblock|visitenkarte/, "paper"],
  [/buch/, "book"],
  [/toilettenpapier/, "papertube"],
  // Glas
  [/weinflasche|bierflasche|olivenoelflasche/, "glassbottle"],
  [/saftflasche/, "juicebottle"],
  // Restmüll-Irrtümer mit eigenem Modell (laufen vor den Basis-Regeln)
  [/trinkglas/, "tumbler"],
  [/backpapier/, "bakingpaper"],
  [/kerzenreste/, "candle"],
  [/obstnetz/, "fruitnet"],
  [/kronkorken/, "bottlecap"],
  [/marmeladenglas|gurkenglas|honigglas|senfglas/, "jar"],
  [/parfuemflasche/, "perfume"],
  [/kaugummi/, "gum"],
  [/kaffeekapsel/, "capsule"],
  [/spraydose/, "spraycan"],
  [/teelicht/, "tealight"],
  [/broetchentuete/, "breadbag"],
  [/blister/, "blister"],
  // Sondermüll
  [/batterie/, "battery"],
  [/smartphone/, "phone"],
  [/laptop/, "laptop"],
  [/druckerpatronen/, "cartridge"],
  [/nagellackentferner/, "remover"],
  [/medikamente/, "pills"],
  [/farbreste/, "paintcan"],
  [/ladekabel/, "cable"],
  [/thermometer/, "thermo"],
  [/energiesparlampe/, "ecobulb"],
];

function Box({
  size,
  pos,
  rot,
  color,
}: {
  size: V3;
  pos?: V3;
  rot?: V3;
  color: string;
  roughness?: number;
  metalness?: number;
}) {
  return (
    <mesh position={pos} rotation={rot} castShadow>
      <boxGeometry args={size} />
      <meshLambertMaterial
        color={color}
        flatShading
      />
    </mesh>
  );
}

function Cyl({
  r,
  rTop,
  h,
  pos,
  rot,
  color,
  opacity = 1,
  open = false,
}: {
  r: number;
  rTop?: number;
  /** Ohne Deckel/Boden (z. B. Trinkglas) – innen sichtbar. */
  open?: boolean;
  h: number;
  pos?: V3;
  rot?: V3;
  color: string;
  roughness?: number;
  metalness?: number;
  opacity?: number;
}) {
  return (
    <mesh position={pos} rotation={rot} castShadow>
      <cylinderGeometry args={[rTop ?? r, r, h, 20, 1, open]} />
      <meshLambertMaterial
        color={color}
        flatShading
        transparent={opacity < 1}
        opacity={opacity}
        side={open ? THREE.DoubleSide : THREE.FrontSide}
      />
    </mesh>
  );
}

/** Ein Material für alle Glanzstreifen – beim Backen wird daraus ein Zeichenaufruf. */
const SHINE_MAT = new THREE.MeshBasicMaterial({ color: "#FFFFFF", transparent: true, opacity: 0.55, depthWrite: false });

/** Glanzstreifen: lässt Glas glänzen (Lambert kennt keine Spiegelung). */
function Shine({ size, pos, rot }: { size: V3; pos: V3; rot?: V3 }) {
  return (
    <mesh position={pos} rotation={rot} material={SHINE_MAT}>
      <boxGeometry args={size} />
    </mesh>
  );
}

/** Liefert null für Schlüssel, die das Basis-Modul selbst kennt. */
/** `name` = normalisierter Gegenstandsname – für Varianten (z. B. Bier- vs. Weinflasche). */
export function renderExtraModel(key: string, name = ""): ReactElement | null {
  switch (key) {
    case "newspaper":
      // Drei Papier-Drucksachen, drei Formen (vorher alle gleich):
      if (name.includes("zeitschrift")) {
        // Zeitschrift: dick, Hochformat, buntes Hochglanz-Cover mit Titel und
        // Foto, weiße Seitenkanten
        return (
          <group rotation={[0.75, 0.25, 0.1]}>
            <Box size={[0.42, 0.08, 0.56]} color="#F8FAFC" />
            <Box size={[0.43, 0.012, 0.57]} pos={[0, 0.042, 0]} color="#DB2777" />
            <Box size={[0.36, 0.014, 0.09]} pos={[0, 0.043, -0.21]} color="#FFFFFF" />
            <Cyl r={0.1} h={0.014} pos={[0.04, 0.044, 0.04]} color="#F5C9A0" />
            <Box size={[0.2, 0.018, 0.07]} pos={[0.04, 0.046, -0.08]} color="#7C2D12" />
            {[0.16, 0.2].map((z) => (
              <Box key={z} size={[0.14, 0.014, 0.02]} pos={[-0.11, 0.044, z]} color="#FDE047" />
            ))}
            <Shine size={[0.03, 0.004, 0.26]} pos={[0.13, 0.05, 0.1]} rot={[0, 0.3, 0]} />
          </group>
        );
      }
      if (name === "prospekt") {
        // Prospekt: dreifach gefaltetes Faltblatt (Zickzack) in Türkis – anders als der gelbe Werbeprospekt
        return (
          <group rotation={[0.85, -0.25, 0.05]}>
            {/* Auflagen liegen 1 mm über dem Blatt (kein Flackern durch gleiche Flächen); die Seitenteile
                knicken um die lange Achse (Zickzack), statt sich mit dem Mittelteil zu überlappen */}
            <group position={[-0.095, 0, 0]} rotation={[0, 0, -0.4]}>
              <Box size={[0.17, 0.012, 0.58]} pos={[-0.085, 0, 0]} color="#F8FAFC" />
              {[-0.16, -0.08, 0, 0.08].map((z) => (
                <Box key={z} size={[0.12, 0.004, 0.025]} pos={[-0.085, 0.009, z]} color="#94A3B8" />
              ))}
            </group>
            <Box size={[0.19, 0.012, 0.58]} color="#0F766E" />
            <Cyl r={0.055} h={0.004} pos={[0, 0.009, -0.14]} color="#FDE047" />
            <Box size={[0.13, 0.004, 0.03]} pos={[0, 0.009, 0.08]} color="#CCFBF1" />
            <Box size={[0.13, 0.004, 0.03]} pos={[0, 0.009, 0.15]} color="#CCFBF1" />
            <group position={[0.095, 0, 0]} rotation={[0, 0, -0.4]}>
              <Box size={[0.17, 0.012, 0.58]} pos={[0.085, 0, 0]} color="#CCFBF1" />
              <Box size={[0.12, 0.004, 0.15]} pos={[0.085, 0.009, -0.17]} color="#0F766E" />
              {[0, 0.08, 0.16].map((z) => (
                <Box key={z} size={[0.12, 0.004, 0.025]} pos={[0.085, 0.009, z]} color="#5EAFA6" />
              ))}
            </group>
          </group>
        );
      }
      if (name.includes("prospekt")) {
        // Werbeprospekt wie vom Supermarkt: roter Kopf, volle Angebotsseite mit
        // Preisschildern, unten links rollt sich die Ecke auf
        const products = ["#B91C1C", "#F3F4F6", "#16A34A", "#EA580C", "#CA8A04", "#7C3AED", "#0284C7", "#DC2626", "#92400E"];
        return (
          <group rotation={[-0.45, -0.18, 0.14]} scale={1.32}>
            {/* restliche Seiten darunter */}
            <Part geo={G.box(0.44, 0.6, 0.018, 0.004)} pos={[0.004, -0.004, -0.017]} color="#F8FAFC" />
            <Part geo={G.box(0.13, 0.1, 0.004, 0.001)} pos={[-0.14, -0.22, -0.007]} basic color="#FDE047" />
            {/* Titelblatt: vorn Papier, Rückseite blau bedruckt */}
            <Part geo={G.flyer(-0.22, 0.22, -0.3, 0.3, 0)} color="#E5E7EB" />
            <Part geo={G.flyer(-0.22, 0.22, -0.3, 0.3, -0.004)} double color="#60A5FA" />
            <Part geo={G.flyer(-0.22, 0.22, 0.185, 0.3, 0.004)} basic color="#DC2626" />
            <Part geo={G.flyer(-0.2, -0.11, 0.2, 0.285, 0.007)} basic color="#FFFFFF" />
            <Part geo={G.flyer(-0.18, -0.13, 0.222, 0.263, 0.01)} basic color="#DC2626" />
            <Part geo={G.flyer(-0.07, 0.19, 0.245, 0.275, 0.007)} basic color="#FFFFFF" />
            <Part geo={G.flyer(-0.07, 0.11, 0.205, 0.228, 0.007)} basic color="#FDE047" />
            {products.map((col, i) => {
              const x = -0.21 + (i % 3) * 0.142;
              const y = 0.03 - Math.floor(i / 3) * 0.16;
              return (
                <group key={col}>
                  <Part geo={G.flyer(x, x + 0.136, y, y + 0.148, 0.004)} basic color="#FFFFFF" />
                  <Part geo={G.flyer(x + 0.025, x + 0.095, y + 0.055, y + 0.135, 0.007)} basic color={col === "#F3F4F6" ? "#FBCFE8" : col} />
                  <Part geo={G.flyer(x + 0.025, x + 0.095, y + 0.08, y + 0.105, 0.0085)} basic color="#FEF3C7" />
                  <Part geo={G.flyer(x + 0.06, x + 0.13, y + 0.008, y + 0.058, 0.01)} basic color={i % 2 ? "#FDE047" : "#DC2626"} />
                  <Part geo={G.flyer(x + 0.072, x + 0.118, y + 0.025, y + 0.041, 0.013)} basic color={i % 2 ? "#DC2626" : "#FFFFFF"} />
                </group>
              );
            })}
          </group>
        );
      }
      // Tageszeitung: einmal gefaltet (runde Knickkante), schwarzer Titelkopf,
      // großes Foto und breite graue Textbalken
      return (
        <group rotation={[0.75, 0.3, 0.1]}>
          <Box size={[0.62, 0.05, 0.46]} color="#F1EEE6" roughness={0.95} />
          <Cyl r={0.03} h={0.63} pos={[0, 0, 0.23]} rot={[0, 0, Math.PI / 2]} color="#E7E3D8" />
          <Box size={[0.56, 0.052, 0.07]} pos={[0, 0.002, -0.17]} color="#1F2937" />
          <Box size={[0.1, 0.054, 0.05]} pos={[0.2, 0.003, -0.17]} color="#C0392B" />
          <Box size={[0.22, 0.054, 0.16]} pos={[-0.16, 0.003, -0.02]} color="#6B7280" />
          {[0.09, 0.15].map((z) => (
            <Box key={z} size={[0.56, 0.052, 0.035]} pos={[0, 0.002, z]} color="#9AA1AB" />
          ))}
          <Box size={[0.26, 0.052, 0.035]} pos={[0.13, 0.002, -0.05]} color="#9AA1AB" />
        </group>
      );

    case "box":
      if (name.includes("schuhkarton")) {
        // Schuhkarton: flach und breit, oranger Unterteil mit Größen-Etikett,
        // schräg aufgelegter Stülpdeckel mit Streifen, weißes Seidenpapier
        // schaut vorn heraus (der saubere Versandkarton ist braun mit Klebeband)
        return (
          <group rotation={[0.45, 0.55, 0]}>
            {/* Unterteil mit Größen-Etikett vorn */}
            <Box size={[0.6, 0.2, 0.36]} color="#F97316" />
            <Box size={[0.13, 0.08, 0.004]} pos={[0.17, -0.02, 0.182]} color="#FFFFFF" />
            {[-0.035, -0.015, 0.005].map((y) => (
              <Box key={y} size={[0.09, 0.008, 0.005]} pos={[0.17, y, 0.183]} color="#374151" />
            ))}
            {/* Stülpdeckel: liegt auf, ragt ringsum etwas über, mit weißem Streifen und Marke */}
            <Box size={[0.64, 0.09, 0.4]} pos={[0, 0.145, 0]} color="#EA580C" />
            <Box size={[0.64, 0.024, 0.404]} pos={[0, 0.145, 0]} color="#FFFFFF" />
            <Box size={[0.26, 0.006, 0.12]} pos={[-0.06, 0.193, 0]} color="#FFFFFF" />
            <Box size={[0.16, 0.008, 0.03]} pos={[-0.06, 0.196, 0]} color="#EA580C" />
          </group>
        );
      }
      return (
        <group rotation={[0.25, 0.6, 0]}>
          <Box size={[0.52, 0.36, 0.42]} color="#C79A63" roughness={0.95} />
          <Box size={[0.36, 0.02, 0.43]} pos={[0, 0.18, 0]} rot={[0, 0, 0]} color="#D9B07C" />
          {/* Klebeband über dem Deckel und vorn herunter (lag vorher genau in
              der Höhe der Klappe und verschwand) */}
          <Box size={[0.07, 0.012, 0.43]} pos={[0, 0.196, 0]} color="#A97C48" />
          <Box size={[0.07, 0.032, 0.004]} pos={[0, 0.186, 0.217]} color="#A97C48" />
          <Box size={[0.07, 0.11, 0.004]} pos={[0, 0.115, 0.212]} color="#A97C48" />
          {/* weißes Versandetikett vorn */}
          <Box size={[0.16, 0.1, 0.004]} pos={[-0.13, -0.03, 0.212]} color="#FFFFFF" />
          {(
            [
              [-0.01, 0.12],
              [-0.03, 0.09],
              [-0.05, 0.06],
            ] as [number, number][]
          ).map(([y, w]) => (
            <Box key={y} size={[w, 0.008, 0.003]} pos={[-0.19 + w / 2, y, 0.2145]} color="#94A3B8" />
          ))}
        </group>
      );

    case "eggbox":
      // Eierkarton aus grauem Pappguss: dünner Boden + Wände (keine volle
      // Kiste), 2×3 offene Mulden, ein Ei liegt noch drin, Deckel hochgeklappt
      return (
        <group rotation={[0.75, 0.3, 0]}>
          <Box size={[0.5, 0.02, 0.34]} pos={[0, -0.07, 0]} color="#B8B2A6" />
          {(
            [
              [0, -0.17, 0.5, 0.02],
              [0, 0.17, 0.5, 0.02],
            ] as [number, number, number, number][]
          ).map(([x, z, w, d]) => (
            <Box key={z} size={[w, 0.12, d]} pos={[x, -0.01, z]} color="#B8B2A6" />
          ))}
          {[-0.25, 0.25].map((x) => (
            <Box key={x} size={[0.02, 0.12, 0.34]} pos={[x, -0.01, 0]} color="#B8B2A6" />
          ))}
          {[-0.15, 0, 0.15].map((x) =>
            [-0.08, 0.08].map((z) => (
              <mesh key={`${x}${z}`} position={[x, 0.05, z]} rotation={[Math.PI, 0, 0]} castShadow>
                <sphereGeometry args={[0.07, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2]} />
                <meshLambertMaterial color="#A39D91" flatShading side={THREE.DoubleSide} />
              </mesh>
            )),
          )}
          {/* Ein Ei in der Mulde */}
          <mesh position={[0.15, 0.06, 0.08]} scale={[1, 1.25, 1]} castShadow>
            <sphereGeometry args={[0.055, 10, 8]} />
            <meshLambertMaterial color="#FAF7F0" flatShading />
          </mesh>
          {[-0.075, 0.075].map((x) => (
            <mesh key={x} position={[x, 0.07, 0]} castShadow>
              <coneGeometry args={[0.025, 0.06, 5]} />
              <meshLambertMaterial color="#B8B2A6" flatShading />
            </mesh>
          ))}
          {/* Deckel hinten hochgeklappt */}
          <group position={[0, 0.05, -0.17]} rotation={[-1.9, 0, 0]}>
            <Box size={[0.5, 0.04, 0.34]} pos={[0, 0, 0.17]} color="#C2BCB0" />
          </group>
        </group>
      );

    case "paper":
      // Vier Papier-Dinge, vier Formen (vorher alle dasselbe linierte Blatt):
      if (name.includes("briefumschlag")) {
        // Briefumschlag: Klappe als V, Briefmarke, Adresszeilen
        return (
          <group rotation={[0.9, 0.2, 0.15]}>
            <Box size={[0.52, 0.02, 0.34]} color="#FAF6EC" />
            {[-1, 1].map((sg) => (
              <Box
                key={sg}
                size={[0.32, 0.022, 0.018]}
                pos={[sg * 0.13, 0.002, -0.08]}
                rot={[0, sg * 0.6, 0]}
                color="#C9B994"
              />
            ))}
            <Box size={[0.08, 0.024, 0.1]} pos={[0.19, 0.003, 0.09]} color="#C0392B" />
            {[0.06, 0.1].map((z) => (
              <Box key={z} size={[0.18, 0.023, 0.014]} pos={[-0.08, 0.002, z]} color="#8A94A3" />
            ))}
          </group>
        );
      }
      if (name.includes("visitenkarte")) {
        // Visitenkarten: drei kleine, dicke Karten aufgefächert, Logo-Punkt
        return (
          <group rotation={[0.9, 0.3, 0.1]}>
            {[-0.06, 0, 0.06].map((dx, i) => (
              <group key={dx} position={[dx, i * 0.014, dx * 0.6]} rotation={[0, (i - 1) * 0.35, 0]}>
                <Box size={[0.3, 0.014, 0.18]} color="#FFFFFF" />
                <Cyl r={0.025} h={0.016} pos={[-0.1, 0.002, -0.04]} color="#2563EB" />
                {[-0.03, 0.02].map((z) => (
                  <Box key={z} size={[0.12, 0.016, 0.012]} pos={[0.04, 0.002, z]} color="#475569" />
                ))}
              </group>
            ))}
          </group>
        );
      }
      if (name.includes("notizblock")) {
        // Notizblock: dicker Stapel, gelbes Deckblatt, Spirale oben
        return (
          <group rotation={[0.8, 0.25, 0.1]}>
            <Box size={[0.34, 0.08, 0.44]} color="#F5F5F0" />
            <Box size={[0.34, 0.01, 0.44]} pos={[0, 0.045, 0]} color="#FDE68A" />
            {[-0.12, -0.06, 0, 0.06, 0.12].map((x) => (
              <mesh key={x} position={[x, 0.03, -0.22]} rotation={[0, Math.PI / 2, 0]} castShadow>
                <torusGeometry args={[0.035, 0.007, 4, 10]} />
                <meshLambertMaterial color="#9CA3AF" flatShading />
              </mesh>
            ))}
            {[-0.08, -0.02, 0.04, 0.1].map((z) => (
              <Box key={z} size={[0.26, 0.012, 0.01]} pos={[0, 0.047, z]} color="#C9A227" />
            ))}
          </group>
        );
      }
      // Schreibpapier: liniertes Blatt
      return (
        <group rotation={[0.9, 0.2, 0.15]}>
          <Box size={[0.42, 0.02, 0.56]} color="#FFFFFF" roughness={0.9} />
          {[-0.18, -0.1, -0.02, 0.06, 0.14].map((z) => (
            <Box key={z} size={[0.32, 0.022, 0.015]} pos={[0, 0.001, z]} color="#A7C4E0" />
          ))}
        </group>
      );

    case "book":
      // Altes Buch: zwei Deckel + Rücken, cremefarbene Seiten an drei Seiten
      // sichtbar, Lesebändchen (vorher steckten die Seiten unsichtbar im Klotz)
      return (
        <group rotation={[0.4, 0.5, 0.1]}>
          <Box size={[0.42, 0.016, 0.56]} pos={[0, 0.048, 0]} color="#7B2D26" />
          <Box size={[0.42, 0.016, 0.56]} pos={[0, -0.048, 0]} color="#7B2D26" />
          <Box size={[0.03, 0.112, 0.56]} pos={[-0.2, 0, 0]} color="#5C1F1A" />
          <Box size={[0.39, 0.08, 0.53]} pos={[0.005, 0, 0]} color="#F3EBD8" />
          <Box size={[0.025, 0.004, 0.1]} pos={[0.08, 0, 0.3]} color="#C0392B" />
        </group>
      );

    case "glassbottle":
      // Drei Flaschen, drei Formen (vorher alle gleich grün):
      if (name.includes("bier")) {
        // Bierflasche: braun, kurz und bauchig, Kronkorken
        return (
          <group rotation={[0.1, 0, -0.15]}>
            <Cyl r={0.17} h={0.36} pos={[0, -0.05, 0]} color="#7A4A1E" />
            <Cyl r={0.17} rTop={0.065} h={0.14} pos={[0, 0.2, 0]} color="#7A4A1E" />
            <Cyl r={0.06} h={0.12} pos={[0, 0.33, 0]} color="#7A4A1E" />
            <Cyl r={0.068} h={0.03} pos={[0, 0.4, 0]} color="#C9A227" />
            <Cyl r={0.173} h={0.14} pos={[0, -0.06, 0]} color="#F2E3B3" />
            <Cyl r={0.174} h={0.03} pos={[0, -0.06, 0]} color="#C0392B" />
            <Shine size={[0.03, 0.14, 0.01]} pos={[-0.085, 0.08, 0.145]} rot={[0, -0.5, 0]} />
          </group>
        );
      }
      if (name.includes("olivenoel")) {
        // Olivenölflasche: schlank und hoch, gelbgrünes Öl, silberner Ausgießer
        return (
          <group rotation={[0.1, 0, 0.15]}>
            <Cyl r={0.11} h={0.5} pos={[0, -0.05, 0]} color="#D9EDE0" opacity={0.5} />
            <Cyl r={0.1} h={0.36} pos={[0, -0.11, 0]} color="#B5A12A" />
            <Cyl r={0.11} rTop={0.045} h={0.1} pos={[0, 0.25, 0]} color="#D9EDE0" opacity={0.5} />
            <Cyl r={0.04} h={0.1} pos={[0, 0.34, 0]} color="#D9EDE0" opacity={0.5} />
            <Cyl r={0.045} rTop={0.02} h={0.08} pos={[0, 0.42, 0]} color="#C0C8D4" />
            <Cyl r={0.113} h={0.14} pos={[0, -0.08, 0]} color="#3F6B3A" />
            <Shine size={[0.025, 0.3, 0.01]} pos={[-0.06, 0.02, 0.095]} rot={[0, -0.6, 0]} />
          </group>
        );
      }
      // Weinflasche: hoch, dunkelgrün, langer Hals, goldene Kapsel, Etikett
      return (
        <group rotation={[0.1, 0, -0.15]}>
          <Cyl r={0.15} h={0.46} color="#1F5C3A" roughness={0.15} opacity={0.88} />
          <Cyl r={0.15} rTop={0.06} h={0.12} pos={[0, 0.29, 0]} color="#1F5C3A" roughness={0.15} opacity={0.88} />
          <Cyl r={0.055} h={0.2} pos={[0, 0.45, 0]} color="#1F5C3A" roughness={0.15} opacity={0.88} />
          <Cyl r={0.06} h={0.1} pos={[0, 0.52, 0]} color="#D4AF37" metalness={0.6} roughness={0.3} />
          <Cyl r={0.153} h={0.16} pos={[0, -0.02, 0]} color="#F5E9C8" roughness={0.9} />
          <Shine size={[0.03, 0.16, 0.01]} pos={[-0.075, 0.15, 0.13]} rot={[0, -0.5, 0]} />
          <Shine size={[0.02, 0.1, 0.01]} pos={[-0.03, 0.42, 0.05]} rot={[0, -0.5, 0]} />
        </group>
      );

    case "juicebottle":
      // Klare Glasflasche mit orangem Saft – anders als die grüne Weinflasche
      return (
        <group rotation={[0.1, 0, 0.15]}>
          <Cyl r={0.13} h={0.4} color="#E6F4F1" opacity={0.55} />
          <Cyl r={0.12} h={0.3} pos={[0, -0.04, 0]} color="#F59E0B" />
          <Cyl r={0.13} rTop={0.06} h={0.1} pos={[0, 0.25, 0]} color="#E6F4F1" opacity={0.55} />
          {/* Metall-Schraubdeckel (PET-Flaschen haben Plastikdeckel) und dicker Glasboden */}
          <Cyl r={0.068} h={0.06} pos={[0, 0.33, 0]} color="#C0C8D4" />
          <Cyl r={0.132} h={0.04} pos={[0, -0.19, 0]} color="#CDE6E0" />
          <Shine size={[0.03, 0.22, 0.01]} pos={[-0.065, 0.02, 0.115]} rot={[0, -0.5, 0]} />
        </group>
      );

    case "tumbler":
      // Trinkglas: oben offen (man sieht hinein), dünne Wand, dicker Boden,
      // heller Rand oben
      return (
        <group rotation={[0.45, 0.3, -0.1]}>
          {/* Boden zuerst: so bleibt er auch durch die Glaswand sichtbar */}
          <Cyl r={0.17} h={0.06} pos={[0, -0.17, 0]} color="#C4E3EC" opacity={0.85} />
          <Cyl r={0.17} rTop={0.2} h={0.4} color="#DCEFF5" opacity={0.45} open />
          <Cyl r={0.204} h={0.022} pos={[0, 0.2, 0]} color="#F5FBFD" opacity={0.9} open />
          <Shine size={[0.03, 0.3, 0.01]} pos={[-0.09, 0.02, 0.16]} rot={[0, -0.5, 0]} />
        </group>
      );

    case "bakingpaper":
      // Benutztes Backpapier (Vorlage: Foto): flaches, überall zerknittertes
      // Blatt mit ausgefransten Kanten und Fettflecken (kein Knäuel – das wäre
      // das Küchentuch aus dem Bio)
      return (
        <group rotation={[-0.75, 0.1, 0.16]} scale={1.18}>
          <Part geo={G.bakingSheet(false)} double color="#EBB286" emissive="#2C1B10" />
          <Part geo={G.bakingSheet(true)} double color="#C68A58" emissive="#2C1B10" />
        </group>
      );

    case "candle":
      return (
        <group rotation={[0.35, 0.3, -0.2]}>
          {/* Stummel mit gelblicher Oberseite, Brandmulde, verkohltem Docht
              und Wachsnasen an der Seite (vorher ein glatter Zylinder) */}
          <Cyl r={0.13} rTop={0.12} h={0.15} color="#FFF4D6" />
          <Cyl r={0.12} h={0.02} pos={[0, 0.08, 0]} color="#F6E3A1" />
          <Cyl r={0.07} h={0.006} pos={[0, 0.092, 0]} color="#E2C46A" />
          <Cyl r={0.012} h={0.07} pos={[0, 0.12, 0]} color="#1F2937" />
          <Cyl r={0.014} h={0.02} pos={[0, 0.16, 0]} color="#000000" />
          {(
            [
              [0, 0.055, 0.06],
              [0.6, 0.055, 0.09],
              [-0.7, 0.055, 0.05],
            ] as V3[]
          ).map(([a, y, len]) => (
            <Box
              key={a}
              size={[0.035, len, 0.02]}
              pos={[Math.sin(a) * 0.127, y - len / 2 + 0.03, Math.cos(a) * 0.127]}
              rot={[0, a, 0]}
              color="#FBEFC8"
            />
          ))}
          <Cyl r={0.04} rTop={0.032} h={0.08} pos={[-0.17, -0.035, 0.08]} color="#FFF4D6" />
          <Cyl r={0.008} h={0.03} pos={[-0.17, 0.018, 0.08]} color="#1F2937" />
        </group>
      );

    case "fruitnet":
      // Leeres, schlaffes Zitronennetz: gelbe Fäden, zusammengerafft mit Band
      // und bedrucktem Papieretikett
      return (
        <group rotation={[0.2, -0.2, 0.06]} position={[-0.01, -0.03, 0]} scale={1.05}>
          <Part geo={G.net()} double color="#F5D60A" emissive="#8A7500" />
          <Part geo={G.cyl(0.032, 0.032, 0.035, 10)} pos={[0.2, 0.004, 0]} rot={[0, 0, Math.PI / 2]} color="#B45309" />
          <Part geo={G.tube(0.014, [0.2, 0.004, 0, 0.245, 0.012, 0.012, 0.275, 0.055, 0.01, 0.29, 0.09, 0])} color="#FFFFFF" emissive="#444444" />
          <group position={[0.34, 0.18, 0]} rotation={[0, 0, -0.55]}>
            <Part geo={G.box(0.1, 0.23, 0.008, 0.002)} color="#1D74C4" />
            <Part geo={G.box(0.102, 0.075, 0.006, 0.001)} pos={[0, 0.045, 0.004]} basic color="#4D9A2A" />
            <Part geo={G.box(0.045, 0.15, 0.004, 0.001)} pos={[0, -0.02, 0.01]} basic color="#FDE047" />
          </group>
        </group>
      );

    case "bottlecap":
      // Kronkorken: einfarbige Metallkappe mit gewelltem Zackenrand
      return (
        <group rotation={[0.7, 0.2, 0.15]} scale={1.3}>
          <Part geo={G.crown()} double color="#D4AF37" metalness={0.6} />
        </group>
      );

    case "jar":
      // Vier Gläser, vier Inhalte (vorher alle rot gefüllt):
      if (name.includes("gurken")) {
        // Gurkenglas (Vorlage: Foto) mit vergammelten Gurken: schrumpelig, braune
        // Faulstellen und Schimmel, trübe Brühe; grüner Deckel, Etikett ohne Marke
        return (
          <group rotation={[0.12, 0.2, 0.03]} scale={1.1}>
            {/* Gurken: [x, y, z, Neigung, Länge] */}
            {(
              [
                [-0.075, 0.095, 0.08, 0.22, 2.1],
                [0.04, 0.115, 0.095, -0.3, 1.8],
                [0.11, 0.07, 0.02, 0.1, 2.2],
                [-0.03, 0.07, -0.08, 1.1, 2],
                [-0.1, -0.12, 0.06, -0.12, 2.1],
                [0.015, -0.17, 0.095, 1.45, 1.9],
                [0.1, -0.11, 0.06, 0.25, 2.2],
                [0.0, -0.07, -0.08, -0.4, 2.1],
              ] as const
            ).map(([x, y, z, tilt, length], i) => (
              <group key={i} position={[x, y, z]} rotation={[0, 0, tilt]}>
                <Part geo={G.crumple(0.05, 0.2, i + 2, 3)} scale={[1, length, 1]} color={["#737224", "#857A2A", "#5C5A1C"][i % 3]} emissive="#101004" />
              </group>
            ))}
            {/* Faulstellen (braun) und Schimmel (hell) vorn auf den Gurken: [x, y, z, Größe, Schimmel] */}
            {(
              [
                [-0.085, 0.13, 0.126, 0.026, 0],
                [0.055, 0.075, 0.14, 0.022, 0],
                [-0.095, -0.14, 0.108, 0.024, 0],
                [0.04, -0.17, 0.14, 0.022, 0],
                [-0.065, 0.075, 0.136, 0.03, 1],
                [0.03, 0.15, 0.138, 0.022, 1],
                [0.09, -0.135, 0.11, 0.028, 1],
                [-0.02, -0.15, 0.142, 0.018, 1],
              ] as const
            ).map(([x, y, z, r, mold], i) => (
              <Part key={i} geo={G.crumple(r, 0.45, i + 21, 1)} pos={[x, y, z]} scale={[1, 1, 0.35]} flat color={mold ? "#DCE2D2" : "#4A3410"} emissive={mold ? "#2A3026" : undefined} />
            ))}
            {/* Senfkörner unten, Dill zwischen den Gurken */}
            {[-0.11, -0.06, -0.01, 0.04, 0.09].map((x, i) => (
              <Part key={x} geo={G.ball(0.013, 6, 4)} pos={[x, -0.225 + (i % 2) * 0.016, 0.12]} color="#E4C65A" />
            ))}
            {[-0.5, 0, 0.55].map((a) => (
              <Part key={a} geo={G.cyl(0.004, 0.004, 0.13, 4)} pos={[0.02 + a * 0.05, 0.135, 0.145]} rot={[0, 0, a]} color="#3F6B1C" />
            ))}
            <Part geo={G.lathe(36, [0.001, -0.25, 0.15, -0.25, 0.19, -0.23, 0.208, -0.18, 0.21, 0.08, 0.198, 0.15, 0.158, 0.2, 0.145, 0.215, 0.145, 0.245])} double noDepthWrite color="#CFC27C" opacity={0.34} />
            <Part geo={G.cyl(0.16, 0.16, 0.056, 36)} pos={[0, 0.265, 0]} color="#27913F" emissive="#04180A" />
            <Part geo={G.torus(0.158, 0.006, 6, 36)} pos={[0, 0.24, 0]} rot={[Math.PI / 2, 0, 0]} color="#1C6E2E" />
            <Part geo={G.cyl(0.085, 0.085, 0.005, 28)} pos={[0, 0.296, 0]} color="#F2D84A" />
            {/* Etikett vorn: hell mit grünem Namensfeld */}
            <Part geo={G.cyl(0.214, 0.214, 0.13, 28, true, -0.9, 1.8)} pos={[0, -0.04, 0]} double color="#E9E36A" emissive="#2A280A" />
            <Part geo={G.cyl(0.217, 0.217, 0.05, 20, true, -0.55, 1.1)} pos={[0, -0.025, 0]} double color="#2C6B2A" />
            <Part geo={G.cyl(0.219, 0.219, 0.012, 16, true, -0.35, 0.7)} pos={[0, -0.025, 0]} double color="#F4F1C8" />
            <Part geo={G.cyl(0.217, 0.217, 0.014, 16, true, -0.4, 0.8)} pos={[0, -0.075, 0]} double color="#C7502E" />
            <Shine size={[0.024, 0.32, 0.004]} pos={[-0.14, -0.01, 0.162]} rot={[0, -0.71, 0]} />
          </group>
        );
      }
      if (name.includes("honig")) {
        // Honigglas: breit, bernsteinfarbener Honig, Waben-Zeichen, Golddeckel
        return (
          <group rotation={[0.15, 0.3, 0.05]}>
            <Cyl r={0.21} h={0.3} color="#F7E7C0" opacity={0.5} />
            <Cyl r={0.19} h={0.24} pos={[0, -0.02, 0]} color="#D99A1E" />
            <Cyl r={0.215} h={0.06} pos={[0, 0.18, 0]} color="#E2B33C" />
            {[-0.06, 0, 0.06].map((x, i) => (
              <mesh key={x} position={[x, i === 1 ? 0.04 : -0.01, 0.22]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.035, 0.035, 0.01, 6]} />
                <meshLambertMaterial color="#F5C542" flatShading />
              </mesh>
            ))}
            <Shine size={[0.035, 0.22, 0.01]} pos={[-0.115, 0, 0.175]} rot={[0, -0.55, 0]} />
          </group>
        );
      }
      if (name.includes("senf")) {
        // Senfglas: klein und schmal, hellgelber Senf
        // (Honig ist bernstein und glatt), dunkelblauer Deckel
        return (
          <group rotation={[0.15, 0.3, 0.05]} scale={0.85}>
            <Cyl r={0.15} rTop={0.16} h={0.36} color="#F1F5E8" opacity={0.5} />
            <Cyl r={0.135} h={0.28} pos={[0, -0.03, 0]} color="#EED04A" />
            <Cyl r={0.165} h={0.06} pos={[0, 0.21, 0]} color="#1E3A8A" />
            <Cyl r={0.162} h={0.1} pos={[0, 0.02, 0]} color="#FFFFFF" />
            <Shine size={[0.03, 0.26, 0.01]} pos={[-0.09, 0, 0.14]} rot={[0, -0.55, 0]} />
          </group>
        );
      }
      // Marmeladenglas: rote Marmelade, karierter Stoffdeckel mit Rüsche
      return (
        <group rotation={[0.15, 0.3, 0.05]}>
          <Cyl r={0.2} h={0.36} color="#D9F0F5" roughness={0.1} opacity={0.6} />
          <Cyl r={0.16} h={0.26} pos={[0, -0.04, 0]} color="#C0392B" roughness={0.7} />
          <Cyl r={0.23} h={0.05} pos={[0, 0.21, 0]} color="#D94B4B" />
          <Cyl r={0.24} rTop={0.2} h={0.04} pos={[0, 0.165, 0]} color="#F5F5F5" />
          {/* weiße Karos flach auf dem Stoffdeckel */}
          {(
            [
              [-0.1, -0.1],
              [0.1, -0.1],
              [0, 0],
              [-0.1, 0.1],
              [0.1, 0.1],
            ] as [number, number][]
          ).map(([x, z]) => (
            <Box key={`${x}${z}`} size={[0.08, 0.01, 0.08]} pos={[x, 0.24, z]} color="#FFFFFF" />
          ))}
          <Cyl r={0.203} h={0.12} pos={[0, 0.02, 0]} color="#FFFFFF" roughness={0.9} />
          <Shine size={[0.035, 0.26, 0.01]} pos={[-0.11, 0, 0.17]} rot={[0, -0.55, 0]} />
        </group>
      );

    case "perfume":
      return (
        <group rotation={[0.1, 0.4, 0]}>
          {/* Flakon: getöntes Glas, darin deckendes rosa Parfüm (nie Durchsichtiges
              in Durchsichtigem), goldener Hals mit Sprühkopf; die schwarze
              Kappe liegt daneben (vorher ein deckender Würfel wie Seife) */}
          <Part geo={G.box(0.34, 0.34, 0.16, 0.01)} color="#FCE7F3" opacity={0.45} />
          <Box size={[0.3, 0.22, 0.12]} pos={[0, -0.05, 0]} color="#EC4899" />
          <Shine size={[0.035, 0.26, 0.005]} pos={[-0.1, 0, 0.083]} />
          <Cyl r={0.05} h={0.08} pos={[0, 0.21, 0]} color="#D4AF37" metalness={0.7} roughness={0.25} />
          <Cyl r={0.03} h={0.04} pos={[0, 0.27, 0]} color="#F8FAFC" />
          <Cyl r={0.012} h={0.02} pos={[0, 0.275, 0.03]} rot={[Math.PI / 2, 0, 0]} color="#111827" />
          <Cyl r={0.06} h={0.1} pos={[0.26, -0.11, 0.04]} rot={[0, 0.4, Math.PI / 2]} color="#2B2B2B" />
        </group>
      );

    case "battery":
      return (
        <group rotation={[0.3, 0, Math.PI / 2.4]}>
          <Cyl r={0.12} h={0.5} color="#1F2937" roughness={0.4} metalness={0.3} />
          <Cyl r={0.122} h={0.18} pos={[0, 0.16, 0]} color="#F59E0B" roughness={0.4} />
          <Cyl r={0.04} h={0.04} pos={[0, 0.27, 0]} color="#C0C8D4" metalness={0.8} roughness={0.2} />
        </group>
      );

    case "phone":
      // Altes Smartphone: dunkler, abgerundeter Körper, Display mit sechs großen
      // bunten App-Kacheln (Kleinteile wie Hörer und Sprünge weggelassen –
      // auf dem Handy nur Rauschen)
      return (
        <group rotation={[0.6, 0.2, 0.1]}>
          <Part geo={G.box(0.32, 0.04, 0.6, 0.015)} color="#1F2937" roughness={0.3} />
          <Box size={[0.28, 0.004, 0.48]} pos={[0, 0.02, 0.01]} color="#0F172A" />
          {["#F59E0B", "#10B981", "#3B82F6", "#EF4444", "#8B5CF6", "#F472B6"].map((col, i) => (
            <Box
              key={col}
              size={[0.09, 0.004, 0.09]}
              pos={[-0.06 + (i % 2) * 0.12, 0.023, -0.13 + Math.floor(i / 2) * 0.12]}
              color={col}
            />
          ))}
        </group>
      );

    case "laptop":
      return (
        <group rotation={[0.45, 0.5, 0]}>
          <Box size={[0.62, 0.035, 0.42]} color="#9CA3AF" />
          <Box size={[0.5, 0.037, 0.2]} pos={[0, 0.001, 0.06]} color="#4B5563" />
          {/* Aufgeklappter Bildschirm */}
          <group position={[0, 0.02, -0.2]} rotation={[-1.9, 0, 0]}>
            <Box size={[0.62, 0.03, 0.4]} pos={[0, 0, 0.2]} color="#9CA3AF" />
            {/* Bildschirm als dünne Platte auf der Innenseite (lag vorher in
                derselben Ebene wie der Deckel und flimmerte) */}
            <Box size={[0.54, 0.004, 0.32]} pos={[0, -0.017, 0.2]} color="#1E3A5F" />
          </group>
        </group>
      );

    case "remover":
      // Nagellackentferner: kleine Kunststoffflasche mit orangem Etikett und
      // mittiger Warnraute; daneben ein rotes Nagellack-Fläschchen, damit man
      // es nicht für Shampoo hält
      return (
        <group rotation={[0.1, 0.35, -0.1]}>
          <group position={[-0.06, 0, 0]}>
            <Cyl r={0.112} h={0.32} color="#F1F5F9" />
            <Cyl r={0.114} h={0.16} pos={[0, -0.02, 0]} color="#F97316" />
            <Box size={[0.08, 0.08, 0.03]} pos={[0, -0.02, 0.112]} rot={[0, 0, Math.PI / 4]} color="#DC2626" />
            <Box size={[0.056, 0.056, 0.032]} pos={[0, -0.02, 0.113]} rot={[0, 0, Math.PI / 4]} color="#FFFFFF" />
            <Box size={[0.01, 0.03, 0.034]} pos={[0, -0.016, 0.113]} color="#111827" />
            <Box size={[0.01, 0.01, 0.034]} pos={[0, -0.042, 0.113]} color="#111827" />
            <Cyl r={0.05} h={0.08} pos={[0, 0.2, 0]} color="#7C3AED" />
          </group>
          {/* Nagellack: rotes Glasfläschchen (deckend) mit schwarzem Pinseldeckel */}
          <group position={[0.17, -0.1, 0.06]}>
            <Cyl r={0.06} rTop={0.05} h={0.12} color="#DC2626" />
            <Cyl r={0.022} h={0.13} pos={[0, 0.125, 0]} color="#111827" />
            <Shine size={[0.012, 0.08, 0.004]} pos={[-0.03, 0, 0.046]} rot={[-0.08, -0.55, 0]} />
          </group>
        </group>
      );

    case "cartridge":
      // Druckerpatrone: flacher schwarzer Körper, Etikett, kupferne Kontakte,
      // drei Farbpunkte (Cyan/Magenta/Gelb), Düse unten
      return (
        <group rotation={[-0.3, 0.6, 0.1]}>
          <Box size={[0.36, 0.26, 0.14]} color="#1F2937" />
          <Box size={[0.24, 0.1, 0.004]} pos={[-0.03, 0.04, 0.072]} color="#F8FAFC" />
          {(
            [
              [-0.1, "#06B6D4"],
              [-0.03, "#EC4899"],
              [0.04, "#FACC15"],
            ] as [number, string][]
          ).map(([x, col]) => (
            <Cyl key={x} r={0.022} h={0.006} pos={[x, 0.04, 0.076]} rot={[Math.PI / 2, 0, 0]} color={col} />
          ))}
          {/* Kontaktfeld (Kupfer) */}
          <Box size={[0.08, 0.12, 0.004]} pos={[0.13, -0.05, 0.072]} color="#B87333" />
          {[-0.09, -0.05, -0.01].map((y) => (
            <Box key={y} size={[0.06, 0.012, 0.006]} pos={[0.13, y, 0.073]} color="#E0A76A" />
          ))}
          <Box size={[0.12, 0.04, 0.1]} pos={[-0.08, -0.15, 0]} color="#374151" />
        </group>
      );

    case "ecobulb":
      // Energiesparlampe: gewendelte Röhre (gestapelte, leicht schräge Ringe
      // wirken wie eine Spirale), weißer Sockel, Schraubgewinde
      return (
        <group rotation={[0.15, 0.3, -0.25]}>
          {[0.04, 0.11, 0.18, 0.25].map((y) => (
            <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2 + 0.18, 0, 0]} castShadow>
              <torusGeometry args={[0.1, 0.035, 6, 16]} />
              <meshLambertMaterial color="#EFE9D8" flatShading />
            </mesh>
          ))}
          <Cyl r={0.12} rTop={0.15} h={0.12} pos={[0, -0.06, 0]} color="#FFFFFF" />
          <Cyl r={0.08} h={0.12} pos={[0, -0.18, 0]} color="#C0C8D4" />
          {[-0.21, -0.18, -0.15].map((y) => (
            <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.082, 0.008, 4, 14]} />
              <meshLambertMaterial color="#9CA3AF" flatShading />
            </mesh>
          ))}
          <Cyl r={0.04} h={0.04} pos={[0, -0.26, 0]} color="#4B5563" />
        </group>
      );

    case "pills":
      // Abgelaufene Medikamente: braune Tablettendose mit weißem Deckel und
      // Etikett mit großem rotem Kreuz
      // (vorher ein Blister mit Tabletten – sah aus wie der leere Blister,
      // der aber in den Gelben Sack gehört)
      return (
        <group rotation={[0.3, 0.3, 0]}>
          <Cyl r={0.11} h={0.26} pos={[-0.08, 0, 0]} color="#B45309" />
          <Cyl r={0.12} h={0.07} pos={[-0.08, 0.165, 0]} color="#F8FAFC" />
          <Cyl r={0.113} h={0.1} pos={[-0.08, -0.01, 0]} color="#FFFFFF" />
          <Box size={[0.06, 0.018, 0.006]} pos={[-0.08, -0.01, 0.113]} color="#DC2626" />
          <Box size={[0.018, 0.06, 0.006]} pos={[-0.08, -0.01, 0.113]} color="#DC2626" />
        </group>
      );

    case "paintcan":
      // Farbeimer (nicht Konservendose): breiter als hoch, Drahtbügel, Farbe
      // oben sichtbar und über den Rand gelaufen, Deckel lehnt daneben
      return (
        <group rotation={[0.45, 0.3, 0]}>
          <Cyl r={0.24} rTop={0.25} h={0.3} color="#C0C8D4" />
          <Cyl r={0.22} h={0.02} pos={[0, 0.15, 0]} color="#8B5CF6" />
          {(
            [
              [0.0, 0.08],
              [-0.12, 0.11],
              [0.11, 0.06],
            ] as [number, number][]
          ).map(([x, h]) => (
            <Box key={x} size={[0.05, h, 0.02]} pos={[x, 0.15 - h / 2, Math.sqrt(0.0625 - x * x)]} color="#8B5CF6" />
          ))}
          {/* Drahtbügel */}
          <mesh position={[0, 0.15, 0]} castShadow>
            <torusGeometry args={[0.24, 0.012, 5, 18, Math.PI]} />
            <meshLambertMaterial color="#6B7280" flatShading />
          </mesh>
          {/* Deckel schräg an den Eimer gelehnt */}
          <Cyl r={0.23} h={0.025} pos={[0.3, 0.04, -0.04]} rot={[0, 0, -1.25]} color="#9CA3AF" />
        </group>
      );

    case "gum":
      // Zerkauter, blassrosa Kaugummi (Vorlage: Foto)
      return (
        <group rotation={[0.3, 0.45, 0.08]} scale={1.1}>
          <Part geo={G.gumLump()} color="#FFCBD6" emissive="#53262F" />
        </group>
      );

    case "capsule":
      // Alu-Kaffeekapsel wie im Handel: aufrechter Kegelstumpf mit Silberrand,
      // abgeschrägter Schulter und Wellenmuster
      return (
        <group rotation={[0.28, 0.1, -0.12]} scale={1.35}>
          <Part
            geo={G.lathe(40, [0.001, -0.152, 0.2, -0.152, 0.2, -0.138, 0.17, -0.134, 0.165, -0.13, 0.133, 0.11, 0.095, 0.155, 0.05, 0.168, 0.001, 0.168])}
            color="#C9A056"
            metalness={0.5}
          />
          <Part geo={G.capsuleWave()} double color="#E6CF9A" metalness={0.5} />
          <Part geo={G.torus(0.2, 0.009, 8, 40)} pos={[0, -0.146, 0]} rot={[Math.PI / 2, 0, 0]} color="#E5E7EB" metalness={0.6} />
          <Part geo={G.cyl(0.045, 0.048, 0.008, 24)} pos={[0, 0.17, 0]} color="#DDBE7A" metalness={0.5} />
        </group>
      );

    case "spraycan":
      // Leere Spraydose: hohe Metalldose mit buntem Aufdruck, gewölbter
      // Schulter und Sprühkopf mit Düse
      return (
        <group rotation={[0.15, 0.3, -0.12]}>
          <Cyl r={0.1} h={0.44} color="#CBD5E1" metalness={0.5} />
          <Cyl r={0.102} h={0.24} pos={[0, -0.04, 0]} color="#2563EB" />
          <Cyl r={0.106} h={0.03} pos={[0, 0.03, 0]} color="#F8FAFC" />
          <mesh position={[0, 0.22, 0]} scale={[1, 0.45, 1]} castShadow>
            <sphereGeometry args={[0.1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshLambertMaterial color="#CBD5E1" flatShading />
          </mesh>
          <Cyl r={0.04} h={0.06} pos={[0, 0.29, 0]} color="#F8FAFC" />
          <Cyl r={0.01} h={0.012} pos={[0, 0.3, 0.04]} rot={[Math.PI / 2, 0, 0]} color="#111827" />
          <Shine size={[0.02, 0.36, 0.004]} pos={[-0.05, 0, 0.088]} rot={[0, -0.5, 0]} />
        </group>
      );

    case "tealight":
      // Eine leere Teelicht-Hülle: Alu-Schälchen mit Wachsresten und Dochthalter
      return (
        <group rotation={[0.72, 0.25, 0.06]} scale={1.25}>
          <Part geo={G.lathe(40, [0.001, -0.065, 0.185, -0.065, 0.198, -0.052, 0.204, 0.06, 0.214, 0.066])} double color="#C8D0DA" metalness={0.6} />
          <Part geo={G.torus(0.212, 0.008, 6, 40)} pos={[0, 0.066, 0]} rot={[Math.PI / 2, 0, 0]} color="#EEF2F7" metalness={0.6} />
          {/* Wachsreste am Boden und an der Wand */}
          <Part geo={G.circle(0.183, 36)} pos={[0, -0.06, 0]} rot={[-Math.PI / 2, 0, 0]} color="#F4E9CF" />
          <Part geo={G.circle(0.075, 9)} pos={[-0.075, -0.056, 0.04]} rot={[-Math.PI / 2, 0, 0]} color="#E58A7E" />
          <Part geo={G.cyl(0.196, 0.193, 0.022, 14, true, 4.5, 1.1)} pos={[0, -0.042, 0]} double color="#F4E9CF" />
          {/* Dochthalter */}
          <Part geo={G.cyl(0.05, 0.056, 0.016, 20)} pos={[0, -0.05, 0]} color="#AEB8C4" metalness={0.6} />
          <Part geo={G.torus(0.03, 0.007, 6, 20)} pos={[0, -0.04, 0]} rot={[Math.PI / 2, 0, 0]} color="#E5E9EF" metalness={0.6} />
          <Part geo={G.cyl(0.012, 0.015, 0.07, 8)} pos={[0.004, -0.008, 0]} rot={[0, 0, -0.2]} color="#171310" />
        </group>
      );

    case "breadbag":
      // Brötchentüte aus braunem Papier: unten eckig, Seiten eingefaltet, oben
      // zweimal umgerollt (Vorlage: Foto)
      return (
        <group rotation={[0.2, -0.62, 0]} scale={1.2}>
          <Part geo={G.paperBag()} double color="#D9AB75" />
          <group position={[0, 0.222, 0.008]} rotation={[0, 0, Math.PI / 2]}>
            <Part geo={G.cyl(0.036, 0.036, 0.298, 14)} scale={[1, 1, 0.9]} color="#E2B782" />
            {/* Lagen an beiden Enden der Rolle */}
            {[-0.1505, 0.1505].map((y) => (
              <group key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <Part geo={G.ring(0.017, 0.022, 16)} basic double color="#96693C" />
              </group>
            ))}
          </group>
          {/* Schattenkante unter der Rolle */}
          <Part geo={G.box(0.29, 0.008, 0.058, 0.002)} pos={[0, 0.186, 0.004]} color="#A97C4C" />
        </group>
      );

    case "blister":
      // Leerer Tablettenblister: silberne Folie mit blauem Aufdruck, darauf
      // 2×4 eingedrückte, leere Näpfchen (deckend hellblau mit dunklem Rand –
      // halbdurchsichtig verschwanden sie fast auf der Folie)
      return (
        <group rotation={[0.55, 0.3, 0.08]}>
          <Box size={[0.44, 0.26, 0.012]} color="#D1D5DB" />
          <Box size={[0.4, 0.022, 0.004]} pos={[0, -0.118, 0.007]} color="#2563EB" />
          {[-0.15, -0.05, 0.05, 0.15].map((x) =>
            [-0.06, 0.06].map((y) => (
              <group key={`${x}${y}`} position={[x, y, 0.006]}>
                {/* eingedrückter, zerknitterter Napf – man sieht die leere Folie */}
                <Part
                  geo={G.crumple(0.036, 0.3, Math.round((x + y) * 100) + 50, 0)}
                  scale={[1, 1, 0.3]}
                  flat
                  color="#EEF4FF"
                />
                <Part geo={G.ring(0.03, 0.044, 16)} pos={[0, 0, 0.0008]} basic color="#94A3B8" />
              </group>
            )),
          )}
        </group>
      );

    case "cable":
      // Aufgewickeltes Ladekabel: drei Windungen zur Kamera hin; die Stecker
      // hängen radial am Ring (Tülle zeigt zur Mitte): USB-Stecker
      // mit Metallkopf an einem Ende, kleiner Handystecker am anderen
      return (
        <group rotation={[0.3, 0.2, 0]}>
          {(
            [
              [0, 0, 0.17],
              [-0.03, 0.25, 0.16],
              [0.03, -0.25, 0.18],
            ] as V3[]
          ).map(([z, ry, rr]) => (
            <mesh key={ry} position={[0, 0, z]} rotation={[0, ry, 0]} castShadow>
              <torusGeometry args={[rr, 0.022, 6, 28]} />
              <meshLambertMaterial color="#F3F4F6" flatShading />
            </mesh>
          ))}
          <group position={[0.193, -0.23, 0]} rotation={[0, 0, 0.698]}>
            <Cyl r={0.022} h={0.08} pos={[0, 0.1, 0]} color="#E5E7EB" />
            <Box size={[0.09, 0.15, 0.07]} color="#E5E7EB" />
            <Box size={[0.07, 0.08, 0.03]} pos={[0, -0.11, 0]} color="#D6DCE4" />
            {[-0.015, 0.015].map((x) => (
              <Box key={x} size={[0.018, 0.02, 0.034]} pos={[x, -0.125, 0]} color="#1F2937" />
            ))}
          </group>
          <group position={[-0.177, -0.211, 0]} rotation={[0, 0, -0.698]}>
            <Cyl r={0.02} h={0.06} pos={[0, 0.07, 0]} color="#E5E7EB" />
            <Box size={[0.06, 0.1, 0.045]} color="#E5E7EB" />
            <Box size={[0.045, 0.05, 0.018]} pos={[0, -0.075, 0]} color="#D6DCE4" />
          </group>
        </group>
      );

    case "thermo":
      // Quecksilber-Fieberthermometer: dickes Glasrohr, darin weißer
      // Skalenstreifen und davor die dunkle
      // Quecksilbersäule (deckend – nie Durchsichtiges im Glas), Kugel unten
      return (
        <group rotation={[0.3, 0, Math.PI / 3]}>
          <Cyl r={0.06} h={0.6} color="#E0F2FE" roughness={0.1} opacity={0.6} />
          <Box size={[0.08, 0.5, 0.004]} pos={[0, 0.02, -0.03]} color="#FFFFFF" />
          <Cyl r={0.016} h={0.45} pos={[0, -0.02, 0]} color="#6B7280" />
          <mesh position={[0, -0.32, 0]} castShadow>
            <sphereGeometry args={[0.075, 12, 10]} />
            <meshLambertMaterial color="#7B8494" flatShading />
          </mesh>
          <Shine size={[0.014, 0.42, 0.004]} pos={[-0.028, 0, 0.054]} rot={[0, -0.47, 0]} />
        </group>
      );

    case "papertube":
      // Leere Papprolle (das ist das Altpapier an der Toilettenpapier-Rolle)
      return (
        <group rotation={[0.35, 0.5, Math.PI / 2.2]} scale={[1, 1, 0.82]}>
          <Cyl r={0.12} h={0.42} color="#B08B5B" open />
          <Cyl r={0.118} h={0.43} color="#8C6A43" open />
          {/* Schräge Naht um die Rolle herum (typisch für Pappe) */}
          <mesh rotation={[Math.PI / 2 + 0.4, 0, 0]}>
            <torusGeometry args={[0.121, 0.004, 4, 20]} />
            <meshLambertMaterial color="#8C6A43" flatShading />
          </mesh>
        </group>
      );

    default:
      return null;
  }
}
