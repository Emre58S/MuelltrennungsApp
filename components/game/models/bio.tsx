// Datei: components/game/models/bio.tsx
// Modelle: Biomüll

import * as B from "./bio-shapes";
import { G, Part } from "./shared";
import { type V3 } from "./shared";

/** Umriss einer Kaffeefiltertüte (unten schmal, oben breit). */
// Umriss einer Brotscheibe (oben breit gewölbt)
const BREAD_SLICE = [
  -0.18, -0.18, 0.18, -0.18, 0.19, 0.04, 0.24, 0.09, 0.23, 0.15, 0.16, 0.2,
  0.06, 0.22, -0.06, 0.22, -0.16, 0.2, -0.23, 0.15, -0.24, 0.09, -0.19, 0.04,
];

// Umriss eines Ahornblatts (fünf Spitzen, kurzer Stiel)
const MAPLE = [
  0, 0.11, 0.024, 0.05, 0.06, 0.068, 0.05, 0.022, 0.105, 0.03, 0.078, -0.012,
  0.09, -0.045, 0.026, -0.036, 0.008, -0.05, 0.008, -0.1, -0.008, -0.1,
  -0.008, -0.05, -0.026, -0.036, -0.09, -0.045, -0.078, -0.012, -0.105, 0.03,
  -0.05, 0.022, -0.06, 0.068, -0.024, 0.05,
];

const FILTER =[-0.08, -0.21, 0.08, -0.21, 0.22, 0.21, -0.22, 0.21];

export function renderBioModel(key: string, name: string) {
  switch (key) {
    case "banana": {
      // Bananenschale: Stiel oben, vier Lappen liegen unregelmäßig am Boden;
      // außen reifes Gelb mit braunen Sprenkeln, innen hell
      const WIDTH = [0.058, 0.07, 0.062, 0.043, 0.012];
      const dots = (i: number, j: number) => (i * 13 + j * 7) % 41 === 0 || i > 28;
      const flaps: [string, number[], [number, number, number]][] = [
        ["back-l", [0, 0.07, -0.02, -0.08, -0.05, -0.07, -0.17, -0.13, -0.09, -0.28, -0.1, -0.08, -0.33, -0.05, -0.05], [0, 0.6, 1]],
        ["back-r", [0, 0.07, -0.02, 0.07, -0.07, -0.06, 0.17, -0.14, -0.08, 0.29, -0.13, -0.05], [0, 0.6, 1]],
        ["front-l", [-0.008, 0.08, 0.02, -0.065, -0.06, 0.09, -0.15, -0.2, 0.12, -0.27, -0.23, 0.15, -0.37, -0.19, 0.13], [-0.4, 0.6, 1]],
        ["front-r", [0.012, 0.08, 0.02, 0.05, -0.09, 0.09, 0.1, -0.22, 0.13, 0.22, -0.26, 0.15, 0.32, -0.23, 0.1], [0.4, 0.6, 1]],
      ];
      return (
        <group rotation={[0.14, 0.12, 0]} scale={1.05}>
          <Part geo={B.strip("stem", [0, 0.04, 0, 0.006, 0.14, 0, 0.022, 0.22, 0, 0.055, 0.275, 0], [0, 0, 1], [0.07, 0.045, 0.03, 0.027], 0.036)} double color="#F2CF3A" emissive="#2E2606" />
          <Part geo={B.strip("stem-tip", [0.046, 0.263, 0, 0.062, 0.287, 0, 0.082, 0.303, 0], [0, 0, 1], [0.029, 0.024, 0.02], 0.026)} double color="#5C4318" />
          {flaps.map(([id, path, face]) => (
            <group key={id}>
              <Part geo={B.strip(`${id}-a`, path, face, WIDTH, 0.024, 1, (i, j) => !dots(i, j))} double color="#FFDF45" emissive="#33290A" />
              <Part geo={B.strip(`${id}-b`, path, face, WIDTH, 0.024, 1, dots)} double color="#A9741C" />
              <Part geo={B.strip(`${id}-c`, path, face, WIDTH, 0.024, -1)} double color="#FFF0B8" emissive="#2E2812" />
            </group>
          ))}
        </group>
      );
    }

    case "coffee":
      if (name.includes("kaffeesatz")) {
        // Kaffeesatz: festgepresster Espresso-Puck (dunkel, mit Riss und
        // hellerem Rand) mit losen Krümeln und zwei Kaffeebohnen daneben
        return (
          <group rotation={[0.95, 0.3, 0]}>
            {/* Gebrauchtes Filterpapier, darauf ein Haufen feuchter Kaffeesatz mit losen Krümeln */}
            <Part geo={G.box(0.78, 0.012, 0.62, 0.004)} pos={[0, -0.04, 0]} color="#F3E8C8" roughness={1} />
            <Part geo={G.crumple(0.2, 0.5, 7, 2)} pos={[0, -0.01, 0]} scale={[1.3, 0.4, 1.1]} flat color="#5A3A26" roughness={1} />
            <Part geo={G.crumple(0.09, 0.5, 3, 1)} pos={[-0.12, 0.03, 0.04]} scale={[1.2, 0.5, 1]} flat color="#6B4630" roughness={1} />
            {(
              [
                [0.24, -0.03, 0.1],
                [0.2, -0.03, -0.12],
                [-0.22, -0.03, 0.12],
                [-0.2, -0.03, -0.1],
              ] as V3[]
            ).map((p, i) => (
              <Part key={i} geo={G.crumple(0.025, 0.3, 40 + i, 0)} pos={p} flat color="#4A2E1E" roughness={1} />
            ))}
          </group>
        );
      }
      // Kaffeefilter: flache Filtertüte (Trapez) aus zwei Lagen, oben offen
      // gespreizt, Kaffeesatz quillt oben
      // heraus, nasser Fleck vorn (vorher ein runder Trichter wie eine Eistüte)
      return (
        <group rotation={[0.2, -0.3, 0.05]}>
          {[-1, 1].map((side) => (
            <group key={side} position={[0, 0, side * 0.03]} rotation={[side * 0.12, 0, 0]}>
              <Part geo={G.poly(0.006, 0, FILTER)} color="#E7D8B8" roughness={1} />
              {side === 1 && (
                <>
                  {/* nasser Kaffee-Fleck */}
                  <Part geo={G.circle(0.06, 14)} pos={[0, -0.06, 0.0045]} color="#C9A878" roughness={1} />
                </>
              )}
            </group>
          ))}
          {/* Kaffeesatz quillt oben heraus */}
          <Part
            geo={G.crumple(0.1, 0.2, 3, 1)}
            pos={[0, 0.2, 0]}
            scale={[1.8, 0.5, 0.35]}
            flat
            color="#3B2418"
            roughness={1}
          />
        </group>
      );

    case "eggshell":
      // Untere Hälfte einer aufgeschlagenen braunen Eierschale, unregelmäßig
      // gebrochener Rand, innen weißlich
      return (
        <group rotation={[0.45, 0.2, 0.14]} scale={1.15}>
          <group position={[0, 0.03, 0]}>
            <Part geo={B.eggShell(0)} color="#EBBD93" emissive="#3A2818" double />
            <Part geo={B.eggShell(1)} color="#FBF3E4" emissive="#3E382C" double />
            <Part geo={B.eggShell(2)} color="#FFFDF6" emissive="#45423A" double />
          </group>
        </group>
      );

    case "peel": {
      if (name.includes("kartoffel")) {
        // Zwei Kartoffelschalen: dünne, gedrehte Streifen mit unregelmäßigem
        // Rand, außen sandbraun mit Sprenkeln, innen hellgelb
        const A = [-0.29, -0.09, 0, -0.22, 0.06, 0.06, -0.08, 0.14, 0.04, 0.05, 0.07, 0.1, 0.12, -0.03, 0.06, 0.23, -0.04, 0, 0.3, 0.06, -0.03];
        const WA = [0.018, 0.058, 0.082, 0.067, 0.078, 0.062, 0.07, 0.048, 0.056, 0.014];
        const C = [-0.23, -0.17, 0.05, -0.13, -0.08, 0.11, -0.01, -0.11, 0.08, 0.09, -0.18, 0.1, 0.2, -0.15, 0.07, 0.25, -0.08, 0.03];
        const WC = [0.012, 0.047, 0.06, 0.042, 0.055, 0.045, 0.012];
        const speck = (i: number, j: number) => (i * 11 + j * 3) % 29 === 0 || (i * 5 + j * 13) % 53 === 0;
        return (
          <group rotation={[0.2, 0.15, 0.08]} scale={1.1}>
            <Part geo={B.strip("peel-a1", A, [0, 0.25, 1], WA, 0.01, 1, (i, j) => !speck(i, j))} double color="#D9B06C" emissive="#2A1E0C" />
            <Part geo={B.strip("peel-a2", A, [0, 0.25, 1], WA, 0.01, 1, speck)} double color="#A87C42" />
            <Part geo={B.strip("peel-a3", A, [0, 0.25, 1], WA, 0.01, -1)} double color="#F8E6A6" emissive="#2E2810" />
            <Part geo={B.strip("peel-c1", C, [0, 0.5, 1], WC, 0.009, 1)} double color="#FBEBAE" emissive="#332C14" />
            <Part geo={B.strip("peel-c2", C, [0, 0.5, 1], WC, 0.009, -1)} double color="#C99E5C" />
          </group>
        );
      }
      if (name.includes("zwiebel")) {
        // Vergammelte Zwiebel: matte Knolle mit braunschwarzen Faulstellen und
        // Schimmel, welker Trieb, abstehende Haut, dunkler Wurzelansatz
        return (
          <group rotation={[0.2, 0.2, -0.07]} scale={1.15}>
            <group position={[0, -0.06, 0]}>
              <Part geo={B.onion(0)} color="#CF9C5C" emissive="#241606" />
              <Part geo={B.onion(1)} color="#BC7C3C" emissive="#1E1004" />
              <Part geo={B.onion(2)} color="#D9BE82" emissive="#28200E" />
              <Part geo={B.onion(3)} color="#9A6A32" emissive="#140A02" />
              <Part geo={B.onion(4)} color="#573A18" />
              {/* Schimmelflaum auf den Faulstellen: [x, y, z, Größe] */}
              {(
                [
                  [-0.09, -0.075, 0.2, 0.036],
                  [-0.125, -0.04, 0.18, 0.024],
                  [-0.06, -0.11, 0.185, 0.02],
                  [0.19, 0.02, 0.125, 0.022],
                  [0.17, 0.05, 0.14, 0.015],
                ] as [number, number, number, number][]
              ).map(([x, y, z, r], i) => (
                <Part key={i} geo={G.crumple(r, 0.5, i + 11, 1)} pos={[x, y, z]} scale={[1, 0.8, 0.22]} flat color={i % 2 ? "#7F9478" : "#B4C0A6"} emissive="#141A12" />
              ))}
              <Part geo={B.strip("sprout", [0, 0.25, 0, -0.008, 0.32, 0, -0.03, 0.39, 0.01, -0.022, 0.43, 0.01], [0, 0, 1], [0.03, 0.024, 0.018, 0.008], 0.018)} double color="#9C9440" />
              <Part geo={B.strip("neck-a", [0.01, 0.25, 0.01, 0.025, 0.31, 0.02, 0.075, 0.33, 0.03, 0.1, 0.31, 0.04], [0, 0.4, 1], [0.025, 0.017, 0.012, 0.003], 0.006)} double color="#A56A35" />
              <Part geo={B.strip("neck-b", [-0.02, 0.24, 0, -0.045, 0.29, 0.02, -0.04, 0.33, 0.03], [0.3, 0, 1], [0.022, 0.015, 0.003], 0.005)} double color="#C98F50" />
              <Part geo={B.strip("onion-skin", [0.17, -0.12, 0.12, 0.23, -0.06, 0.14, 0.27, 0.0, 0.12], [0.6, 0, 1], [0.042, 0.028, 0.003], 0.004)} double color="#D08E4C" emissive="#2A1604" />
              <Part geo={G.crumple(0.05, 0.45, 5, 1)} pos={[0, -0.2, 0]} scale={[1.15, 0.45, 1.15]} flat color="#7A5A38" />
              {[-0.045, -0.025, -0.006, 0.014, 0.032, 0.05].map((x, i) => (
                <Part key={x} geo={G.cyl(0.002, 0.004, 0.045 + (i % 3) * 0.014, 4)} pos={[x, -0.228, 0.012 + (i % 2) * 0.012]} rot={[0, 0, x * 14]} color="#A98C66" />
              ))}
            </group>
          </group>
        );
      }
      const isCarrot = name.includes("karotte");
      if (isCarrot) {
        // Karottenschalen (Vorlage: Foto): lockerer Haufen dünner, geringelter
        // Streifen in verschiedenen Orangetönen
        const shades = ["#FF9333", "#F57C14", "#FFA94D", "#FB8620", "#E96D0C"];
        return (
          <group rotation={[0.5, 0.15, 0]} scale={1.5}>
            <group position={[0, -0.05, 0]}>
              {Array.from({ length: 22 }, (_, k) => {
                // fester „Zufall“ je Streifen: Start, Richtung, Höhe, Schwung
                const r = (n: number) => {
                  const v = Math.sin(k * 57.3 + n * 17.7) * 43758.5453;
                  return v - Math.floor(v);
                };
                const angle = k * 2.4 + r(1);
                const height = 0.24 * (1 - k / 24) - 0.05;
                const path: number[] = [];
                for (let i = 0; i < 5; i++) {
                  const t = i / 4 - 0.5;
                  const swing = (r(i + 2) - 0.5) * 0.17;
                  const off = (r(9) - 0.5) * 0.22;
                  const x = Math.cos(angle) * t * 0.52 - Math.sin(angle) * (off + swing);
                  const z = Math.sin(angle) * t * 0.36 + Math.cos(angle) * (off + swing) * 0.7;
                  path.push(x, height * (1 - 2.2 * t * t) + (r(i + 12) - 0.5) * 0.07, z);
                }
                const w = 0.016 + 0.012 * r(20);
                return (
                  <Part
                    key={k}
                    geo={B.strip(`carrot-${k}`, path, [r(21) - 0.5, 1, 0.5 + r(22)], [0.004, w, w * 0.75, w, 0.004], 0.004, 0, undefined, 14, 6)}
                    double
                    color={shades[k % shades.length]}
                    emissive="#3A1A02"
                  />
                );
              })}
            </group>
          </group>
        );
      }
      const c1 = isCarrot ? "#F97316" : "#C2860A";
      const c2 = isCarrot ? "#FB923C" : "#A16207";
      const c3 = isCarrot ? "#EA580C" : "#D9A441";

      return (
        <group rotation={[0.28, 0.2, -0.3]}>
          <Part
            geo={G.torus(0.23, 0.045, 6, 18, Math.PI * 1.35)}
            scale={[1, 1, 0.5]}
            color={c1}
            roughness={0.9}
          />
          <Part
            geo={G.torus(0.15, 0.035, 6, 14, Math.PI * 1.18)}
            pos={[0.13, 0.08, 0.03]}
            rot={[0.3, -0.3, 0.15]}
            scale={[1, 1, 0.5]}
            color={c2}
            roughness={0.9}
          />
          <Part
            geo={G.torus(0.1, 0.03, 6, 12, Math.PI * 1.5)}
            pos={[-0.12, -0.1, 0.05]}
            rot={[-0.4, 0.3, 0.8]}
            scale={[1, 1, 0.5]}
            color={c3}
            roughness={0.9}
          />
        </group>
      );
    }

    case "teabag":
      return (
        <group rotation={[0.1, 0.28, -0.18]}>
          <Part
            geo={G.box(0.3, 0.34, 0.05, 0.02)}
            color="#D9C29A"
            roughness={0.95}
          />
          <Part
            geo={G.circle(0.075, 14)}
            pos={[0.02, -0.03, 0.027]}
            basic
            color="#7A5230"
            opacity={0.55}
          />
          <Part
            geo={G.box(0.3, 0.035, 0.06, 0.01)}
            pos={[0, 0.185, 0]}
            color="#B89D74"
            roughness={0.95}
          />
          <Part
            geo={G.cyl(0.006, 0.006, 0.3, 6)}
            pos={[0.05, 0.34, 0]}
            rot={[0, 0, 0.15]}
            color="#E5E7EB"
          />
          <Part
            geo={G.box(0.14, 0.11, 0.02, 0.01)}
            pos={[0.1, 0.52, 0]}
            rot={[0, 0, 0.2]}
            color="#22C55E"
          />
        </group>
      );

    case "bread":
      return (
        // Angeschnittener Brotlaib als ein Teil: helle Schnittfläche mit Schimmelflecken
        <group rotation={[0.22, -0.5, 0.04]} scale={1.15}>
          <group position={[0, 0, -0.03]}>
            <Part geo={G.poly(0.34, 0.025, BREAD_SLICE)} color="#A35A22" roughness={0.95} />
            <Part geo={G.poly(0.006, 0, BREAD_SLICE)} pos={[0, 0, 0.2]} scale={0.84} color="#F4D9A6" roughness={1} />
            {(
              [
                [-0.07, 0.09, 0.05],
                [-0.02, 0.05, 0.03],
                [-0.11, -0.08, 0.035],
              ] as V3[]
            ).map(([x, y, r]) => (
              <Part
                key={x}
                geo={G.ball(r, 8, 6)}
                pos={[x, y, 0.203]}
                scale={[1, 1, 0.2]}
                color="#5F8A5A"
                roughness={1}
              />
            ))}
          </group>
        </group>
      );

    case "leaves": {
      // Laubhaufen: viele Ahornblätter in Herbstfarben, verschieden groß und
      // durcheinander, einige liegen lose am Rand
      const colors = ["#E8641C", "#F5A623", "#C9362B", "#F7C53B", "#D9822B", "#8FA63A", "#A4462A", "#EE8A2E"];
      const count = 70;
      const r = (i: number, n: number) => {
        const v = Math.sin(i * 12.9 + n * 78.2) * 43758.5453;
        return v - Math.floor(v);
      };
      return (
        <group rotation={[0.34, 0, 0]} scale={1.08}>
          <group position={[0, -0.1, 0]}>
            <Part geo={G.cyl(0.05, 0.26, 0.11, 10)} pos={[0, 0.035, 0]} color="#9A5A22" />
            {Array.from({ length: count }, (_, i) => {
              const loose = i >= count - 8;
              const dist = loose ? 0.31 + 0.09 * r(i, 1) : 0.3 * Math.sqrt(r(i, 1));
              const a = i * 2.4 + r(i, 2);
              const height = loose ? 0.006 : Math.max(0.18 * (1 - dist / 0.33), 0) * (0.6 + 0.5 * r(i, 3));
              return (
                <group key={i} position={[Math.sin(a) * dist * 1.15, height, Math.cos(a) * dist]} rotation={[0, a + (r(i, 4) - 0.5) * 2, 0]}>
                  <group rotation={[-1.4 + (loose ? 0 : dist * 1.6) + (r(i, 5) - 0.5) * 0.8, (r(i, 6) - 0.5) * 0.7, r(i, 7) * 6]}>
                    <Part geo={G.poly(0.004, 0, MAPLE)} scale={0.65 + 0.45 * r(i, 8)} color={colors[Math.floor(r(i, 9) * colors.length)]} emissive="#241004" double />
                  </group>
                </group>
              );
            })}
          </group>
        </group>
      );
    }

    case "nut":
      // Halbe Walnussschale: runzlige hellbraune Außenseite, heller Rand, innen leer
      return (
        <group rotation={[0.4, -0.3, 0.07]} scale={1.15}>
          <group position={[0, 0.03, 0]}>
            <Part geo={B.walnut(0)} color="#E0B47A" emissive="#2C1C0A" double />
            <Part geo={B.walnut(1)} color="#BE8A4E" emissive="#1E1004" double />
            <Part geo={B.walnut(2)} color="#B98448" emissive="#1C0E02" double />
            <Part geo={B.walnut(3)} color="#F2D6A4" emissive="#32240E" double />
          </group>
        </group>
      );

    case "corn":
      // Maiskolben: durchgehend gelb (Körnerreihen), unten Stiel, seitlich
      // zwei grüne Lieschblätter – Radius: oben 0,10, unten 0,13 (Mitte y=0,02)
      return (
        <group rotation={[0.1, 0.25, -0.35]}>
          <Part
            geo={G.cyl(0.1, 0.13, 0.5, 14)}
            pos={[0, 0.02, 0]}
            flat
            color="#F5CB3D"
            roughness={0.75}
          />
          {/* Spitze */}
          <Part
            geo={G.ball(0.1, 10, 8)}
            pos={[0, 0.27, 0]}
            scale={[1, 0.6, 1]}
            color="#F2C230"
            roughness={0.75}
          />
          {/* Körnerreihen: Ringe knapp außerhalb der Fläche */}
          {(
            [
              [0.15, 0.111],
              [0.02, 0.119],
              [-0.11, 0.127],
            ] as [number, number][]
          ).map(([y, r]) => (
            <Part
              key={y}
              geo={G.torus(r, 0.008, 5, 14)}
              pos={[0, y, 0]}
              rot={[Math.PI / 2, 0, 0]}
              color="#C99A12"
              roughness={0.9}
            />
          ))}
          {/* Lieschblätter seitlich am Kolben */}
          <Part
            geo={G.ball(0.1, 10, 8)}
            pos={[-0.1, -0.12, 0.06]}
            rot={[0, 0.5, 0.15]}
            scale={[0.6, 2.2, 0.25]}
            color="#65A30D"
            roughness={0.9}
          />
          <Part
            geo={G.ball(0.1, 10, 8)}
            pos={[0.1, -0.14, 0.05]}
            rot={[0, -0.5, -0.15]}
            scale={[0.6, 2.0, 0.25]}
            color="#84CC16"
            roughness={0.9}
          />
          <Part
            geo={G.cyl(0.03, 0.04, 0.08, 8)}
            pos={[0, -0.27, 0]}
            color="#7C5A2E"
            roughness={1}
          />
        </group>
      );

    case "apple":
      // Angebissener Apfel: gelb-rote, gesprenkelte Schale, unregelmäßiger Biss,
      // leicht gebogener Stiel
      return (
        <group rotation={[0.12, 0.15, 0]} scale={1.1}>
          <Part geo={B.apple(0)} color="#F6BE4E" emissive="#30200A" />
          <Part geo={B.apple(3)} color="#EE8442" emissive="#2A1006" />
          <Part geo={B.apple(1)} color="#DC4A34" emissive="#220604" />
          <Part geo={B.apple(2)} color="#FFF4C8" emissive="#454020" />
          <Part geo={B.strip("apple-stem", [0, 0.18, 0, 0.008, 0.24, 0, 0.035, 0.285, 0, 0.075, 0.31, 0], [0, 0, 1], [0.011, 0.009, 0.01, 0.013], 0.01)} double color="#7A4A20" />
        </group>
      );

    case "flower":
      return (
        <group rotation={[0.05, 0.2, -0.12]}>
          <Part
            geo={G.tube(
              0.025,
              [
                0, -0.35, 0, 0, -0.1, 0, 0.06, 0.14, 0, 0.18, 0.27, 0, 0.28,
                0.24, 0,
              ],
            )}
            color="#4D7C0F"
            roughness={0.9}
          />
          <Part
            geo={G.ball(0.1, 10, 8)}
            pos={[-0.08, -0.15, 0]}
            rot={[0, 0, 0.8]}
            scale={[0.5, 1.8, 0.15]}
            color="#65742B"
            roughness={0.9}
          />
          {/* hängender Blütenkopf */}
          <group position={[0.3, 0.2, 0]} rotation={[1.0, 0.2, 0]}>
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <group key={i} rotation={[0, 0, (i * Math.PI * 2) / 7]}>
                <Part
                  geo={G.ball(0.07, 8, 6)}
                  pos={[0, 0.12, 0]}
                  scale={[0.6, 1.5, 0.25]}
                  color={
                    i % 3 === 0 ? "#7C4A3A" : i % 2 ? "#B96A8A" : "#A3506F"
                  }
                  roughness={0.9}
                />
              </group>
            ))}
            <Part geo={G.ball(0.055, 8, 6)} color="#8A5A2B" roughness={0.9} />
          </group>
        </group>
      );

    case "kitchenroll":
      // Küchenrolle (Nutzer, 8.11.): kompakte Rolle wie die Tapetenrolle – weiße Rolle quer, Pappkern
      // sichtbar, Prägepunkte, ein kurzes Stück abgerollt mit Perforation
      return (
        <group rotation={[0.75, -0.35, 0.05]}>
          {/* Rolle: Radius 0,16, Länge 0,44 (liegt quer) */}
          <Part geo={G.cyl(0.16, 0.16, 0.44, 24)} rot={[0, 0, Math.PI / 2]} pos={[0, 0.16, -0.06]} color="#FFFDF6" roughness={1} />
          {/* Pappkern ragt an beiden Enden etwas heraus */}
          <Part geo={G.cyl(0.06, 0.06, 0.455, 14)} rot={[0, 0, Math.PI / 2]} pos={[0, 0.16, -0.06]} color="#B08B5B" roughness={1} />
          {/* Hohlraum im Kern (dunkle Scheibe an der rechten Stirnseite) */}
          <Part geo={G.cyl(0.045, 0.045, 0.46, 12)} rot={[0, 0, Math.PI / 2]} pos={[0, 0.16, -0.06]} color="#6B4F2C" roughness={1} />
          {/* hellblaue Randlinien an beiden Rollenenden */}
          {[-0.2, 0.2].map((x) => (
            <Part key={x} geo={G.cyl(0.162, 0.162, 0.016, 24)} rot={[0, 0, Math.PI / 2]} pos={[x, 0.16, -0.06]} color="#BFDBFE" roughness={1} />
          ))}
          {/* Prägepunkte in zwei Reihen rund um die Rolle (Radius 0,16 + Punkthälfte) */}
          {[-0.09, 0.09].flatMap((x, r) =>
            Array.from({ length: 12 }, (_, k) => {
              const a = (k / 12) * Math.PI * 2 + r * 0.26;
              return (
                <Part
                  key={`${r}-${k}`}
                  geo={G.ball(0.013, 6, 4)}
                  pos={[x, 0.16 + Math.cos(a) * 0.162, -0.06 + Math.sin(a) * 0.162]}
                  color="#E4DACA"
                  roughness={1}
                />
              );
            }),
          )}
          {/* kurzes abgerolltes Stück nach vorn mit Perforation */}
          <group position={[0, 0.0, 0.2]}>
            <Part geo={G.box(0.4, 0.012, 0.22, 0.004)} color="#FFFDF6" roughness={1} />
            {Array.from({ length: 8 }, (_, k) => (
              <Part key={k} geo={G.box(0.03, 0.004, 0.008, 0.001)} pos={[-0.17 + k * 0.049, 0.008, 0.07]} basic color="#B9AD97" />
            ))}
            {[-0.12, 0, 0.12].map((x) =>
              [-0.06, 0.0].map((z) => (
                <Part key={`${x}${z}`} geo={G.ball(0.012, 6, 4)} pos={[x, 0.008, z]} scale={[1, 0.5, 1]} color="#E4DACA" roughness={1} />
              )),
            )}
          </group>
        </group>
      );
    default:
      return null;
  }
}
