// Datei: components/game/models/restmuell.tsx
// Modelle: Restmüll (inkl. Fallback-Modell)

import {
  G,
  Part,
  STRIP_POINTS,
} from "./shared";
import { type V3 } from "./shared";

export function renderRestmuellModel(key: string, name: string) {
  switch (key) {
    case "cigarette": {
      // Ausgedrückte Kippe: gesprenkelter Filter, kurzes Papier, verkohlte Spitze
      const full = Math.PI * 2;
      return (
        <group rotation={[0.3, 0.32, 0.22]} scale={1.15}>
          <group position={[-0.05, -0.01, 0]}>
            <Part geo={G.butt(0.0, 0.34, 0, full, 20, 24, 0)} double color="#DD9448" />
            <Part geo={G.butt(-0.17, 0.0, 0, full, 10, 24, 0)} double color="#F3F1EA" />
            <Part geo={G.butt(-0.27, -0.17, 0, full, 8, 24, 0)} double color="#2F2A27" />
            {/* angesengter Übergang und Asche */}
            <Part geo={G.butt(-0.175, -0.15, 0, full, 2, 24, 0.002)} double color="#9A6A3A" />
            <Part geo={G.crumple(0.05, 0.45, 3, 1)} pos={[-0.265, 0, 0]} scale={[0.7, 1, 1]} color="#6E6862" /><Part geo={G.crumple(0.026, 0.5, 7, 0)} pos={[-0.283, 0.032, 0.025]} color="#A8A29E" />
            {/* Ende des Filters */}
            <Part geo={G.circle(0.078, 24)} pos={[0.34, 0, 0]} rot={[0, Math.PI / 2, 0]} color="#E8D3AE" />
            {/* helle Sprenkel auf dem Filter */}
            {(
              [
                [0.06, 0.5],
                [0.09, 1.7],
                [0.13, 1.05],
                [0.17, 0.2],
                [0.2, 1.45],
                [0.24, 0.75],
                [0.28, 1.85],
                [0.3, 0.4],
                [0.15, 2.25],
                [0.26, -0.25],
              ] as [number, number][]
            ).map(([x, a]) => (
              <Part key={x} geo={G.butt(x, x + 0.022, a, a + 0.22, 2, 2, 0.003)} basic double color="#F3C57E" />
            ))}
          </group>
        </group>
      );
    }

    case "dish":
      // Kaputte Tasse als ein Teil: Henkel, blauer Streifen, gezackter Rand, Sprung
      return (
        <group rotation={[0.38, 0.35, 0.08]} scale={1.3}>
          <group position={[0.04, 0, 0]}>
            <Part geo={G.cyl(0.2, 0.18, 0.3, 18, true)} double color="#F8FAFC" />
            <Part geo={G.cyl(0.18, 0.18, 0.02, 18)} pos={[0, -0.14, 0]} color="#CBD5E1" />
            <Part geo={G.cyl(0.204, 0.196, 0.08, 18, true)} pos={[0, -0.03, 0]} color="#1D4ED8" />
            <Part
              geo={G.torus(0.11, 0.034, 8, 14, Math.PI)}
              pos={[-0.19, 0, 0]}
              rot={[0, 0, Math.PI / 2]}
              color="#F8FAFC"
            />
            {/* Zacken auf dem Rand; vorn rechts bleibt die Bruchstelle flach */}
            {(
              [
                [-2.8, 0.03],
                [-2.1, 0.06],
                [-1.4, 0.02],
                [-0.7, 0.045],
                [0, 0.02],
                [1.4, 0.035],
                [2.1, 0.065],
                [2.8, 0.025],
              ] as [number, number][]
            ).map(([a, h]) => (
              <Part
                key={a}
                geo={G.poly(0.012, 0, [-0.07, 0, 0.07, 0, 0.015, h])}
                pos={[Math.sin(a) * 0.196, 0.148 + h / 2, Math.cos(a) * 0.196]}
                rot={[0, a, 0]}
                color="#F8FAFC"
              />
            ))}
            {/* Sprung */}
            {(
              [
                [0.1, 0.11, -0.5],
                [0.11, 0.05, 0.55],
                [0.095, -0.1, -0.45],
              ] as V3[]
            ).map(([x, y, r]) => (
              <Part
                key={y}
                geo={G.box(0.012, 0.085, 0.006, 0.001)}
                pos={[x, y, Math.sqrt(0.042 - x * x) + 0.004]}
                rot={[0, 0.5, r]}
                basic
                color="#334155"
              />
            ))}
          </group>
        </group>
      );

    case "plaster":
      return (
        <group rotation={[0.12, -0.2, 0.15]}>
          <Part
            geo={G.poly(0.012, 0.004, STRIP_POINTS)}
            color="#E8C9A0"
            roughness={0.9}
          />
          <Part
            geo={G.box(0.2, 0.12, 0.02, 0.008)}
            pos={[0, 0, 0.012]}
            color="#F1F5F9"
            roughness={0.9}
          />
          {[-0.26, -0.2, 0.2, 0.26].flatMap((x) =>
            [-0.04, 0.04].map((y) => (
              <Part
                key={`${x}:${y}`}
                geo={G.circle(0.012, 8)}
                pos={[x, y, 0.017]}
                basic
                color="#B98F63"
              />
            )),
          )}
        </group>
      );

    case "bulb":
      return (
        <group rotation={[0.12, 0.2, -0.1]}>
          {/* zerbrochener Glaskolben */}
          <Part
            geo={G.lathe(
              10,
              [
                0.1, -0.2, 0.15, -0.1, 0.23, 0.02, 0.26, 0.12, 0.24, 0.22, 0.2,
                0.28,
              ],
            )}
            double
            flat
            color="#E0F2FE"
            opacity={0.5}
            roughness={0.1}
          />
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const a = (i * Math.PI) / 3;
            const h = 0.07 + (i % 3) * 0.03;
            return (
              <Part
                key={i}
                geo={G.cone(0.035, h, 4)}
                pos={[Math.cos(a) * 0.19, 0.27 + h / 2, Math.sin(a) * 0.19]}
                rot={[Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25]}
                double
                flat
                color="#E0F2FE"
                opacity={0.55}
                roughness={0.1}
              />
            );
          })}
          {/* Glühwendel */}
          <Part
            geo={G.torus(0.04, 0.006, 5, 10)}
            pos={[0, 0.03, 0]}
            color="#F59E0B"
            emissive="#B45309"
          />
          {[-0.04, 0.04].map((x) => (
            <Part
              key={x}
              geo={G.cyl(0.004, 0.004, 0.22, 5)}
              pos={[x, -0.07, 0]}
              color="#94A3B8"
              metalness={0.5}
            />
          ))}
          {/* Sockel */}
          <Part
            geo={G.cyl(0.11, 0.1, 0.16, 14)}
            pos={[0, -0.28, 0]}
            color="#B8C0CC"
            roughness={0.35}
            metalness={0.55}
          />
          {[-0.32, -0.28, -0.24].map((y) => (
            <Part
              key={y}
              geo={G.torus(0.108, 0.012, 5, 14)}
              pos={[0, y, 0]}
              rot={[Math.PI / 2, 0, 0]}
              color="#8E99A8"
              roughness={0.4}
              metalness={0.55}
            />
          ))}
          <Part
            geo={G.cyl(0.05, 0.05, 0.04, 10)}
            pos={[0, -0.38, 0]}
            color="#4B5563"
            metalness={0.5}
            roughness={0.5}
          />
        </group>
      );

    case "vacuum":
      // Staubsaugerbeutel: prall gefülltes graues Kissen, oben die Pappplatte
      // mit großem Loch, Staubfleck (vorher eine flache Platte wie ein Umschlag)
      return (
        <group rotation={[0.2, 0.25, -0.1]}>
          {/* Beutel: hochkant stehendes Papierkissen (Rechteck mit abgerundeten Kanten) statt Kugel */}
          <Part geo={G.box(0.4, 0.5, 0.12, 0.05)} color="#E5E7EB" roughness={1} />
          <Part geo={G.box(0.4, 0.012, 0.125, 0.004)} pos={[0, -0.12, 0]} color="#9CA3AF" roughness={1} />
          <Part geo={G.box(0.4, 0.012, 0.125, 0.004)} pos={[0, -0.04, 0]} color="#9CA3AF" roughness={1} />
          {/* Pappplatte vor dem Beutel, Loch ganz sichtbar */}
          <group position={[0, 0.25, 0.075]} rotation={[-0.3, 0, 0]}>
            <Part geo={G.box(0.3, 0.14, 0.03, 0.01)} color="#B08B5B" roughness={1} />
            <Part geo={G.circle(0.045, 16)} pos={[0, 0, 0.017]} basic color="#1F2937" />
          </group>
          <Part geo={G.circle(0.07, 12)} pos={[0.06, -0.08, 0.063]} basic color="#9CA3AF" />
          {/* Falz am unteren Ende */}
          <Part geo={G.box(0.34, 0.014, 0.004, 0.002)} pos={[0, -0.215, 0.062]} color="#9CA3AF" roughness={1} />
        </group>
      );

    case "pen":
      return (
        <group rotation={[0.2, 0.3, Math.PI / 2]}>
          <Part
            geo={G.cyl(0.045, 0.05, 0.5, 12)}
            pos={[0, 0.05, 0]}
            color="#2563EB"
            opacity={0.88}
            roughness={0.3}
          />
          <Part
            geo={G.cyl(0.052, 0.054, 0.14, 12)}
            pos={[0, -0.14, 0]}
            color="#1E293B"
            roughness={0.7}
          />
          <Part
            geo={G.cone(0.053, 0.14, 12)}
            pos={[0, -0.28, 0]}
            rot={[Math.PI, 0, 0]}
            color="#CBD5E1"
            roughness={0.25}
            metalness={0.6}
          />
          <Part
            geo={G.cyl(0.032, 0.032, 0.06, 10)}
            pos={[0, 0.33, 0]}
            color="#E2E8F0"
            roughness={0.3}
            metalness={0.5}
          />
          <Part
            geo={G.box(0.014, 0.22, 0.02, 0.005)}
            pos={[0.054, 0.15, 0]}
            color="#E2E8F0"
            roughness={0.3}
            metalness={0.5}
          />
        </group>
      );

    case "receipt":
      return (
        <group rotation={[0.18, 0.15, -0.35]}>
          <Part
            geo={G.box(0.22, 0.8, 0.012, 0.004)}
            color="#F8FAFC"
            roughness={0.9}
          />
          {[0.3, 0.22, 0.14, 0.06, -0.02, -0.1].map((y, i) => (
            <Part
              key={y}
              geo={G.box(0.12 + (i % 3) * 0.03, 0.012, 0.004, 0.001)}
              pos={[-0.02 - (i % 3) * 0.015, y, 0.008]}
              basic
              color="#475569"
            />
          ))}
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <Part
              key={i}
              geo={G.box(0.008 + (i % 2) * 0.01, 0.07, 0.004, 0.001)}
              pos={[-0.075 + i * 0.025, -0.28, 0.008]}
              basic
              color="#1E293B"
            />
          ))}
          {/* fette Summenzeile */}
          <Part geo={G.box(0.17, 0.028, 0.004, 0.001)} pos={[0, -0.18, 0.008]} basic color="#111827" />
          {/* oberes Ende eingerollt (typisch Kassenbon) */}
          <Part
            geo={G.cyl(0.05, 0.05, 0.22, 12, true, 0, Math.PI * 1.6)}
            pos={[0, 0.42, 0.045]}
            rot={[0, 0, Math.PI / 2]}
            double
            color="#F1F5F9"
            roughness={0.9}
          />
        </group>
      );

    case "razor":
      // Einwegrasierer: blauer Griff, weißer Kopf quer darauf und ein breites,
      // gut sichtbares Klingenband (schwarz mit Silberstreifen) – ohne Rillen
      // und Kleinteile
      return (
        <group rotation={[0.18, 0.25, -0.38]}>
          <Part geo={G.box(0.12, 0.55, 0.07, 0.03)} pos={[0, -0.1, 0]} color="#3B82F6" roughness={0.45} />
          <Part geo={G.box(0.07, 0.1, 0.05, 0.02)} pos={[0, 0.22, 0]} color="#3B82F6" roughness={0.45} />
          <Part geo={G.box(0.3, 0.1, 0.08, 0.025)} pos={[0, 0.31, 0]} color="#F1F5F9" roughness={0.4} />
          <Part geo={G.box(0.24, 0.04, 0.004, 0.001)} pos={[0, 0.315, 0.041]} color="#0F172A" roughness={0.6} />
          <Part geo={G.box(0.22, 0.012, 0.004, 0.001)} pos={[0, 0.315, 0.0435]} color="#E5E7EB" metalness={0.7} />
        </group>
      );

    case "swab":
      return (
        <group rotation={[0.2, -0.25, 0.2]}>
          {(
            [
              { r: 0, y: 0, tip: "#F8FAFC" },
              { r: 0.5, y: 0.06, tip: "#D6C7A8" },
            ] as { r: number; y: number; tip: string }[]
          ).map((swab) => (
            <group
              key={swab.r}
              position={[0, swab.y, 0]}
              rotation={[0, 0, swab.r + Math.PI / 2]}
            >
              <Part
                geo={G.cyl(0.022, 0.022, 0.62, 8)}
                color="#F1F5F9"
                roughness={0.9}
              />
              {[0.31, -0.31].map((y) => (
                <Part
                  key={y}
                  geo={G.ball(0.06, 10, 8)}
                  pos={[0, y, 0]}
                  scale={[1, 1.5, 1]}
                  color={y > 0 ? swab.tip : "#F8FAFC"}
                  roughness={1}
                />
              ))}
            </group>
          ))}
        </group>
      );

    case "underwear": {
      // Slip: breiter Bund oben, tiefe Beinausschnitte, schmaler Steg unten –
      // kräftiges Blau mit weißen Punkten, damit man es nicht für ein Schild hält
      const slip = [
        -0.3, 0.2, 0.3, 0.2, 0.31, 0.1, 0.22, 0.04, 0.14, -0.04, 0.09, -0.13, 0.075, -0.24, -0.075, -0.24, -0.09,
        -0.13, -0.14, -0.04, -0.22, 0.04, -0.31, 0.1,
      ];
      return (
        <group rotation={[0.2, -0.2, 0.08]}>
          <Part geo={G.poly(0.05, 0.015, slip)} color="#3B82F6" roughness={1} />
          {(
            [
              [-0.18, 0.1],
              [0.0, 0.08],
              [0.18, 0.1],
              [-0.08, -0.02],
              [0.08, -0.02],
              [0.0, -0.13],
            ] as [number, number][]
          ).map(([x, y]) => (
            <Part key={`${x}${y}`} geo={G.circle(0.022, 10)} pos={[x, y, 0.042]} basic color="#FFFFFF" />
          ))}
          {/* Gummibund */}
          <Part geo={G.box(0.64, 0.075, 0.095, 0.02)} pos={[0, 0.215, 0]} color="#F1F5F9" roughness={1} />
        </group>
      );
    }

    case "litter":
      return (
        <group rotation={[0.2, 0.25, -0.12]}>
          {/* Haufen aus vier großen Klumpen (statt vieler Krümel): drei unten, einer oben */}
          {(
            [
              [-0.17, -0.05, 0.03, 0.13],
              [0.1, -0.06, 0.06, 0.14],
              [-0.02, -0.05, -0.1, 0.12],
              [-0.03, 0.1, 0.01, 0.12],
            ] as number[][]
          ).map(([x, y, z, r], i) => (
            <Part
              key={i}
              geo={G.crumple(r, 0.25, i + 1, 1)}
              pos={[x, y, z]}
              flat
              color={["#A8A29E", "#8D857C", "#78716C", "#6B5B4B"][i]}
              roughness={1}
            />
          ))}
          {/* Streuschaufel mit Gitter (das kennt jeder vom Katzenklo) */}
          <group position={[0.24, -0.12, 0.12]} rotation={[0.9, -0.5, 0]}>
            <Part geo={G.box(0.2, 0.014, 0.16, 0.005)} color="#64748B" roughness={0.6} />
            <Part geo={G.box(0.05, 0.014, 0.2, 0.005)} pos={[0, 0, -0.17]} color="#475569" roughness={0.6} />
            {[-0.05, 0, 0.05].map((x) => (
              <Part key={x} geo={G.box(0.022, 0.012, 0.12, 0.002)} pos={[x, 0.003, 0.01]} color="#1E293B" roughness={1} />
            ))}
          </group>
        </group>
      );

    case "diaper": {
      // Gebrauchte Höschenwindel: unten prall, türkiser Bund und Seiten,
      // Tierbild vorn, gelblicher Fleck
      const teal = "#5CC6BA";
      const orange = "#E8895A";
      const print = (
        key: string,
        color: string,
        args: [number, number, number, number, number, boolean?],
      ) => <Part key={key} geo={G.diaperPrint(...args)} basic color={color} />;
      return (
        <group rotation={[-0.08, -0.26, 0.08]} scale={1.15}>
          {[1, -1].map((side) => (
            <Part key={side} geo={G.diaper(side)} double color={side > 0 ? "#FFFFFF" : "#E4E4E0"} emissive="#6E6E69" />
          ))}
          {/* Bund und Seitenteile */}
          {print("band", teal, [0, 0.262, 0.6, 0.07, 0.006])}
          {print("l", teal, [-0.25, 0.13, 0.11, 0.2, 0.004])}
          {print("r", teal, [0.25, 0.13, 0.11, 0.2, 0.004])}
          {[-0.2, -0.12, -0.04, 0.04, 0.12, 0.2].map((x) => print("b" + x, "#E6F7F4", [x, 0.262, 0.022, 0.022, 0.011, true]))}
          {/* Löwe */}
          {Array.from({ length: 10 }, (_, i) => {
            const a = (i / 10) * Math.PI * 2;
            return print("m" + i, orange, [-0.065 + Math.cos(a) * 0.078, 0.07 + Math.sin(a) * 0.078, 0.052, 0.052, 0.006, true]);
          })}
          {print("mane", orange, [-0.065, 0.07, 0.165, 0.165, 0.007, true])}
          {print("face", "#F8CFA8", [-0.065, 0.065, 0.1, 0.1, 0.011, true])}
          {print("eye1", "#7C3A1D", [-0.087, 0.08, 0.017, 0.02, 0.015, true])}
          {print("eye2", "#7C3A1D", [-0.043, 0.08, 0.017, 0.02, 0.015, true])}
          {print("nose", "#7C3A1D", [-0.065, 0.05, 0.032, 0.018, 0.015, true])}
          {print("body", orange, [-0.03, -0.025, 0.13, 0.075, 0.009, true])}
          {/* Kätzchen und Ball */}
          {print("cat", orange, [0.1, 0.0, 0.075, 0.07, 0.009, true])}
          {print("ear1", orange, [0.076, 0.035, 0.027, 0.036, 0.012, true])}
          {print("ear2", orange, [0.124, 0.035, 0.027, 0.036, 0.012, true])}
          {print("catface", "#FBE3CC", [0.1, -0.005, 0.045, 0.036, 0.014, true])}
          {print("ball", teal, [0.11, 0.125, 0.058, 0.058, 0.009, true])}
          {/* gebraucht: gelblicher Fleck unten, darauf die feinen Punkte */}
          {print("stain", "#F3E7AE", [0.005, -0.19, 0.2, 0.095, 0.004, true])}
          {print("stain2", "#F3E7AE", [0.065, -0.165, 0.11, 0.075, 0.0055, true])}
          {[-0.1, -0.05, 0, 0.05, 0.1].flatMap((x) =>
            [-0.12, -0.165, -0.21].map((y) => print(`d${x}${y}`, "#8FD3CA", [x, y, 0.011, 0.011, 0.01, true])),
          )}
          {/* Beinbündchen */}
          {[1, -1].map((s) => (
            <Part
              key={`leg${s}`}
              geo={G.tube(0.017, [s * 0.225, -0.03, 0, s * 0.235, -0.08, 0.012, s * 0.258, -0.13, -0.008, s * 0.25, -0.18, 0.01, s * 0.215, -0.23, 0])}
              color="#FFFFFF" emissive="#55554F"
            />
          ))}
        </group>
      );
    }

    case "toothbrush":
      return (
        <group rotation={[0.2, 0.4, -0.35]}>
          <Part
            geo={G.box(0.07, 0.62, 0.045, 0.02)}
            pos={[0, -0.08, 0]}
            color="#38BDF8"
            roughness={0.45}
          />
          <Part
            geo={G.box(0.085, 0.2, 0.05, 0.02)}
            pos={[0, -0.17, 0.003]}
            color="#E2E8F0"
            roughness={0.6}
          />
          <Part
            geo={G.box(0.05, 0.1, 0.035, 0.015)}
            pos={[0, 0.28, 0]}
            color="#38BDF8"
            roughness={0.45}
          />
          <Part
            geo={G.box(0.11, 0.2, 0.04, 0.02)}
            pos={[0, 0.4, 0]}
            color="#38BDF8"
            roughness={0.45}
          />
          {[0.34, 0.4, 0.46].flatMap((y, row) =>
            [-0.03, 0.03].map((x, col) => (
              <Part
                key={`${y}:${x}`}
                geo={G.cyl(0.014, 0.012, 0.08, 6)}
                pos={[x, y, 0.055]}
                rot={[Math.PI / 2, 0, (row + col) % 2 ? 0.2 : -0.15]}
                color={(row + col) % 3 === 0 ? "#CBD5E1" : "#F8FAFC"}
                roughness={0.9}
              />
            )),
          )}
        </group>
      );

    case "wrap": {
      // Mit Folie (Restmüll): silberne Folienrolle auf Pappkern, ein Stück abgerollt
      if (name.includes("mit folie")) {
        return (
          <group rotation={[0.62, -0.55, 0.16]} scale={1.05}>
            <Part geo={G.cyl(0.062, 0.062, 0.68, 28)} pos={[0, 0.062, -0.12]} rot={[0, 0, Math.PI / 2]} color="#C3CCD8" emissive="#1E2227" metalness={0.6} />
            {[0.55, 2.1].map((from) => (
              <Part key={from} geo={G.cyl(0.0635, 0.0635, 0.676, 6, true, from, 0.35)} pos={[0, 0.062, -0.12]} rot={[0, 0, Math.PI / 2]} double basic color={from < 1 ? "#FFFFFF" : "#7D8896"} />
            ))}
            {/* Pappkern an beiden Enden */}
            {[1, -1].map((end) => (
              <group key={end} position={[end * 0.342, 0.062, -0.12]} rotation={[0, (end * Math.PI) / 2, 0]}>
                <Part geo={G.circle(0.043, 24)} basic color="#B08B5B" />
                <Part geo={G.circle(0.028, 24)} pos={[0, 0, 0.003]} basic color="#3F2D1A" />
              </group>
            ))}
            {/* abgerollte Bahn mit Spiegelungen */}
            <Part geo={G.foilSheet(0, 1, 0)} double color="#D3DAE4" emissive="#2C3138" metalness={0.6} />
            <Part geo={G.foilSheet(0.18, 0.3, 0.004)} basic double color="#FFFFFF" />
            <Part geo={G.foilSheet(0.36, 0.39, 0.004)} basic double color="#FFFFFF" />
            <Part geo={G.foilSheet(0.68, 0.84, 0.004)} basic double color="#9AA5B3" />
          </group>
        );
      }
      // Ohne Folie (Papier): mattes rotes Papier, Schleife aus Papierband
      const roll = "#C0392B";
      const sheet = "#D9473A";
      const ribbon = "#EADBC0";
      return (
        <group rotation={[0.25, -0.18, 0.1]}>
          {/* Papierrolle (Achse in x-Richtung) */}
          <Part
            geo={G.cyl(0.13, 0.13, 0.62, 22)}
            pos={[0, 0.02, 0]}
            rot={[0, 0, Math.PI / 2]}
            color={roll}
            roughness={0.95}
          />
          <Part
            geo={G.cyl(0.045, 0.045, 0.66, 10, true)}
            pos={[0, 0.02, 0]}
            rot={[0, 0, Math.PI / 2]}
            double
            color="#B08B5B"
            roughness={1}
          />
          {[-0.2, 0.2].map((x) => (
            <Part
              key={x}
              geo={G.torus(0.132, 0.01, 5, 22)}
              pos={[x, 0.02, 0]}
              rot={[0, Math.PI / 2, 0]}
              color={ribbon}
              roughness={0.6}
            />
          ))}
          {/* abgerollte Bahn mit Mustern */}
          <group position={[0, -0.105, 0.21]} rotation={[-1.45, 0, 0]}>
            <Part
              geo={G.wave(0.62, 0.42, 0.012, 9, 1)}
              double
              color={sheet}
              roughness={0.95}
            />
            {(
              [
                [-0.2, 0.1],
                [0.05, -0.05],
                [0.22, 0.12],
                [-0.1, -0.12],
                [0.2, -0.14],
              ] as [number, number][]
            ).map(([x, y], i) => (
              <Part
                key={i}
                geo={G.circle(0.025, 10)}
                pos={[x, y, 0.03]}
                basic
                color="#FFFFFF"
              />
            ))}
          </group>
          {/* Schleife */}
          <Part
            geo={G.cyl(0.134, 0.134, 0.05, 22, true)}
            pos={[0, 0.02, 0]}
            rot={[0, 0, Math.PI / 2]}
            double
            color={ribbon}
            roughness={0.6}
          />
          <group position={[0, 0.17, 0.02]}>
            {[-1, 1].map((sg) => (
              <Part
                key={sg}
                geo={G.ball(0.06, 10, 8)}
                pos={[sg * 0.08, 0.03, 0]}
                rot={[0, 0, sg * 0.5]}
                scale={[1.4, 0.8, 0.5]}
                color={ribbon}
                roughness={0.6}
              />
            ))}
            <Part
              geo={G.ball(0.035, 10, 8)}
              color={ribbon}
              roughness={0.6}
            />
            {/* Bänder nach vorn über die Rolle gelegt (steckten vorher in ihr);
                beim Papier hängt an einem ein Anhänger */}
            {[-1, 1].map((sg) => (
              <Part
                key={`t${sg}`}
                geo={G.box(0.035, 0.11, 0.01, 0.004)}
                pos={[sg * 0.04, -0.05, 0.078]}
                rot={[-0.6, 0, sg * 0.35]}
                color={ribbon}
                roughness={0.6}
              />
            ))}
              <group position={[0.07, -0.125, 0.12]} rotation={[0, 0, 0.35]}>
                <Part geo={G.box(0.07, 0.05, 0.006, 0.002)} color="#FFFFFF" roughness={0.9} />
                <Part geo={G.circle(0.007, 10)} pos={[0, 0.015, 0.0045]} basic color="#6B4F2E" />
              </group>
          </group>
        </group>
      );
    }

    case "mirror": {
      // Zerbrochener Handspiegel: ovaler Bronzerahmen, geschwungener Griff,
      // bläuliches Glas mit Sprüngen von einer Einschlagstelle aus
      const bronze = "#8C6A2A";
      const light = "#B8923F";
      const hit = [0.075, -0.09];
      return (
        <group rotation={[0.1, -0.22, -0.75]} scale={1.2}>
          <group position={[0, 0.14, 0]}>
            <group scale={[0.9, 1.12, 1]}>
              <Part geo={G.cyl(0.19, 0.19, 0.03, 36)} rot={[Math.PI / 2, 0, 0]} color={bronze} />
              <Part geo={G.circle(0.19, 36)} pos={[0, 0, 0.017]} basic color="#7FAAD8" />
              <Part geo={G.torus(0.2, 0.028, 8, 40)} pos={[0, 0, 0.008]} color={bronze} metalness={0.6} />
              <Part geo={G.torus(0.222, 0.009, 6, 40)} pos={[0, 0, 0.022]} color={light} metalness={0.6} />
              <Part geo={G.torus(0.182, 0.007, 6, 40)} pos={[0, 0, 0.024]} color={light} metalness={0.6} />
            </group>
            {/* Sprünge */}
            {(
              [
                [-0.15, 0.08],
                [-0.045, 0.195],
                [0.1, 0.165],
                [0.155, -0.045],
                [0.01, -0.2],
              ] as [number, number][]
            ).map(([x, y]) => {
              const length = Math.hypot(x - hit[0], y - hit[1]);
              const angle = Math.atan2(y - hit[1], x - hit[0]);
              return (
                <group key={x} position={[(x + hit[0]) / 2, (y + hit[1]) / 2, 0.019]} rotation={[0, 0, angle]}>
                  <Part geo={G.box(length, 0.006, 0.002, 0.001)} basic color="#1E293B" />
                  <Part geo={G.box(length * 0.7, 0.004, 0.002, 0.001)} pos={[0, 0.006, 0.001]} basic color="#F8FAFC" />
                </group>
              );
            })}
            <Part geo={G.box(0.035, 0.15, 0.002, 0.001)} pos={[-0.08, 0.04, 0.02]} rot={[0, 0, -0.55]} basic color="#C7DCF0" />
            {/* Zierschnörkel oben */}
            <Part geo={G.torus(0.032, 0.012, 6, 14)} pos={[-0.028, 0.262, 0.012]} color={light} metalness={0.6} />
            <Part geo={G.torus(0.032, 0.012, 6, 14)} pos={[0.028, 0.262, 0.012]} color={light} metalness={0.6} />
          </group>
          {/* Griff: zwei verschlungene Ranken mit Blüte am Ansatz */}
          <Part geo={G.tube(0.036, [-0.085, -0.05, 0, -0.025, -0.14, 0.01, 0.018, -0.24, 0, -0.012, -0.34, 0])} color={bronze} />
          <Part geo={G.tube(0.036, [0.085, -0.05, 0, 0.025, -0.14, -0.005, -0.018, -0.24, 0.012, 0.012, -0.34, 0])} color={light} />
          <Part geo={G.torus(0.052, 0.024, 8, 18)} pos={[0, -0.385, 0]} color={bronze} metalness={0.6} />
          <Part geo={G.ball(0.046, 10, 8)} pos={[0, -0.085, 0.018]} scale={[1.1, 1, 0.7]} color={light} />
          <Part geo={G.torus(0.027, 0.008, 6, 14)} pos={[0, -0.085, 0.052]} color={bronze} />
        </group>
      );
    }

    case "pizza":
      // Zur Kamera gekippt, mit Pizzarest im Karton (sonst wie Papier-Karton)
      return (
        <group rotation={[0.55, -0.22, 0.08]}>
          {/* übrig gebliebenes Pizzastück: Teig, Rand, Salami */}
          <group position={[0.06, 0.05, 0.08]} rotation={[-Math.PI / 2, 0, 0.5]} scale={[1.15, 1.15, 1]}>
            <Part geo={G.poly(0.02, 0.004, [0, 0.16, -0.11, -0.12, 0.11, -0.12])} color="#F2C14E" roughness={0.9} />
            <Part geo={G.box(0.24, 0.035, 0.035, 0.012)} pos={[0, -0.12, 0.01]} color="#C98A3E" roughness={0.9} />
            {(
              [
                [0, 0.03],
                [-0.04, -0.06],
                [0.05, -0.05],
              ] as [number, number][]
            ).map(([x, y], i) => (
              <Part key={i} geo={G.circle(0.03, 12)} pos={[x, y, 0.016]} basic color="#B91C1C" />
            ))}
          </group>
          <Part
            geo={G.box(0.66, 0.07, 0.66, 0.02)}
            color="#C99A5B"
            roughness={0.95}
          />
          {(
            [
              [0.1, 0.0, 0.2],
              [-0.15, 0.1, 0.12],
              [0.18, -0.12, 0.09],
            ] as number[][]
          ).map(([x, z, r], i) => (
            <Part
              key={i}
              geo={G.circle(r, 16)}
              pos={[x, 0.036, z]}
              rot={[-Math.PI / 2, 0, 0]}
              basic
              color="#7C2D12"
              opacity={0.55}
            />
          ))}
          {/* aufgeklappter Deckel */}
          <group position={[0, 0.04, -0.33]} rotation={[-1.0, 0, 0]}>
            <Part
              geo={G.box(0.66, 0.025, 0.66, 0.012)}
              pos={[0, 0, 0.33]}
              color="#D6AC6C"
              roughness={0.95}
            />
            <Part
              geo={G.circle(0.15, 16)}
              pos={[-0.1, -0.014, 0.3]}
              rot={[Math.PI / 2, 0, 0]}
              basic
              color="#7C2D12"
              opacity={0.55}
            />
            <Part
              geo={G.circle(0.09, 14)}
              pos={[0.15, -0.014, 0.45]}
              rot={[Math.PI / 2, 0, 0]}
              basic
              color="#7C2D12"
              opacity={0.5}
            />
          </group>
        </group>
      );

    case "cd":
      // Zur Kamera gekippt – flach liegend sähe man nur einen Strich
      return (
        <group rotation={[1.0, -0.15, 0.12]}>
          <Part
            geo={G.cyl(0.3, 0.3, 0.02, 36)}
            color="#D5DCE6"
            roughness={0.15}
            metalness={0.6}
          />
          {(
            [
              [0.12, 0.2, "#22D3EE", 0.35],
              [0.2, 0.26, "#E879F9", 0.3],
              [0.26, 0.295, "#FDE047", 0.3],
            ] as [number, number, string, number][]
          ).map(([ri, ro, c, o]) => (
            <Part
              key={ri}
              geo={G.ring(ri, ro, 32)}
              pos={[0, 0.0105, 0]}
              rot={[-Math.PI / 2, 0, 0]}
              basic
              color={c}
              opacity={o}
            />
          ))}
          <Part
            geo={G.ring(0.04, 0.11, 24)}
            pos={[0, 0.0108, 0]}
            rot={[-Math.PI / 2, 0, 0]}
            basic
            color="#F8FAFC"
            opacity={0.7}
          />
          <Part
            geo={G.circle(0.04, 16)}
            pos={[0, 0.011, 0]}
            rot={[-Math.PI / 2, 0, 0]}
            basic
            color="#08111E"
          />
          {[0.3, 1.2, 2.2].map((a) => (
            <Part
              key={a}
              geo={G.box(0.2, 0.002, 0.004, 0.001)}
              pos={[Math.cos(a) * 0.1, 0.012, Math.sin(a) * 0.1]}
              rot={[0, -a, 0]}
              basic
              color="#475569"
              opacity={0.5}
            />
          ))}
        </group>
      );

    case "wallpaper":
      // Tapetenrolle: cremefarbene Rolle, ein Stück ist abgerollt und zeigt das Muster
      // (breite Streifen mit kleinen Blüten) – eine Rolle ist auf den ersten Blick „Tapete“
      return (
        <group rotation={[0.75, -0.35, 0.05]}>
          {/* Rolle (liegt quer), Kern sichtbar */}
          <Part geo={G.cyl(0.13, 0.13, 0.5, 22)} rot={[0, 0, Math.PI / 2]} pos={[0, 0.1, -0.08]} color="#EFE6D0" roughness={1} />
          <Part geo={G.cyl(0.05, 0.05, 0.505, 14)} rot={[0, 0, Math.PI / 2]} pos={[0, 0.1, -0.08]} color="#B08B5B" roughness={1} />
          {/* abgerolltes Stück nach vorn, ganz leicht gewellt */}
          <group position={[0, -0.04, 0.1]}>
            <Part geo={G.wave(0.5, 0.36, 0.006, 6, 3)} rot={[-Math.PI / 2, 0, 0]} double color="#EFE6D0" roughness={1} />
            {[-0.19, -0.06, 0.07, 0.2].map((x) => (
              <Part key={x} geo={G.box(0.045, 0.004, 0.34, 0.001)} pos={[x, 0.008, 0]} basic color="#C9A97A" />
            ))}
            {(
              [
                [-0.125, -0.1],
                [0.005, 0.0],
                [0.135, -0.08],
                [-0.125, 0.09],
                [0.135, 0.1],
              ] as [number, number][]
            ).map(([x, z], i) => (
              <Part key={i} geo={G.circle(0.028, 8)} pos={[x, 0.01, z]} rot={[-Math.PI / 2, 0, 0]} basic color="#6B8E9B" />
            ))}
          </group>
        </group>
      );

    default:
      return (
        <group rotation={[0.2, 0.3, -0.12]}>
          <Part
            geo={G.dodeca(0.28)}
            color="#94A3B8"
            roughness={0.7}
            metalness={0.15}
          />
        </group>
      );
  }
}
