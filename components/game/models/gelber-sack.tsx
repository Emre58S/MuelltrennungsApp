// Datei: components/game/models/gelber-sack.tsx
// Modelle: Gelber Sack

import { G, Part } from "./shared";

export function renderGelberSackModel(key: string, name: string) {
  switch (key) {
    case "foil":
      // Zerknüllte Alukugel: drei Helligkeiten der Facetten ergeben den Metallglanz
      return (
        <group rotation={[0.2, 0.4, 0.1]} scale={1.1}>
          <Part geo={G.foilBall(0)} color="#FFFFFF" emissive="#8C939C" />
          <Part geo={G.foilBall(1)} color="#CBD5E3" emissive="#303743" />
          <Part geo={G.foilBall(2)} color="#8793A3" />
        </group>
      );

    case "alutray":
      // Benutzte Einweg-Aluschale: geriffelte Wände, Rollrand, innen Essensreste
      return (
        <group rotation={[0.75, 0.42, 0.04]} scale={1.05}>
          <Part geo={G.tray()} double color="#D3D9E0" roughness={0.25} metalness={0.6} />
          {/* Soßenreste, flach auf dem Boden */}
          {(
            [
              [-0.07, 0.02, 0.11, 0.075, 0.4, "#B4451F"],
              [0.02, -0.025, 0.08, 0.055, -0.5, "#C2571F"],
              [0.14, 0.06, 0.04, 0.028, 0.2, "#B4451F"],
            ] as [number, number, number, number, number, string][]
          ).map(([x, z, w, d, r, col]) => (
            <Part key={x} geo={G.ball(1, 9, 6)} pos={[x, -0.072, z]} rot={[0, r, 0]} scale={[w * 1.2, 0.012, d * 1.2]} color={col} />
          ))}
          {/* ein paar Nudeln und Erbsen, in der Soße klebend */}
          <Part geo={G.tube(0.009, [-0.13, -0.058, 0.0, -0.08, -0.055, 0.05, -0.04, -0.058, 0.0, 0.0, -0.058, 0.04])} color="#F2CF6B" />
          <Part geo={G.tube(0.009, [-0.09, -0.056, -0.04, -0.03, -0.052, -0.02, 0.02, -0.056, -0.05, 0.08, -0.058, -0.01])} color="#EBC35A" />
          {(
            [
              [-0.05, 0.03],
              [0.045, -0.02],
              [-0.1, -0.025],
            ] as [number, number][]
          ).map(([x, z]) => (
            <Part key={x} geo={G.ball(0.022, 8, 6)} pos={[x, -0.052, z]} color="#4D9A2A" />
          ))}
        </group>
      );

    case "yogurt":
      return (
        <group rotation={[0.08, 0.2, -0.08]}>
          <Part
            geo={G.lathe(
              24,
              [
                0, -0.28, 0.15, -0.28, 0.22, 0.2, 0.245, 0.24, 0.245, 0.28,
                0.23, 0.28,
              ],
            )}
            double
            color="#F8FAFC"
            roughness={0.6}
          />
          <Part
            geo={G.cyl(0.208, 0.178, 0.2, 24, true)}
            pos={[0, -0.03, 0]}
            double
            color="#EC4899"
            roughness={0.6}
          />
          {/* abgerissener Alu-Deckel */}
          <Part
            geo={G.cyl(0.235, 0.235, 0.008, 20)}
            pos={[0.2, 0.32, 0]}
            rot={[0, 0, -1.0]}
            color="#D5DCE6"
            roughness={0.3}
            metalness={0.5}
          />
        </group>
      );

    case "can":
      return (
        <group rotation={[0.05, 0.3, -0.05]}>
          <Part
            geo={G.cyl(0.23, 0.23, 0.5, 20)}
            color="#C0C8D4"
            roughness={0.35}
            metalness={0.5}
          />
          <Part
            geo={G.cyl(0.236, 0.236, 0.26, 20, true)}
            double
            color="#DC2626"
            roughness={0.6}
          />
          <Part
            geo={G.cyl(0.238, 0.238, 0.04, 20, true)}
            pos={[0, 0.03, 0]}
            double
            color="#FDE68A"
            roughness={0.6}
          />
          {[0.25, -0.25].map((y) => (
            <Part
              key={y}
              geo={G.torus(0.23, 0.016, 6, 20)}
              pos={[0, y, 0]}
              rot={[Math.PI / 2, 0, 0]}
              color="#9AA6B6"
              roughness={0.4}
              metalness={0.6}
            />
          ))}
          <Part
            geo={G.cyl(0.19, 0.19, 0.01, 20)}
            pos={[0, 0.255, 0]}
            color="#C2CBD8"
            roughness={0.35}
            metalness={0.5}
          />
          <Part
            geo={G.torus(0.05, 0.011, 6, 14)}
            pos={[0.04, 0.275, 0]}
            rot={[Math.PI / 2, 0, 0]}
            color="#DDE3EA"
            roughness={0.3}
            metalness={0.6}
          />
          <Part
            geo={G.box(0.09, 0.012, 0.04, 0.005)}
            pos={[-0.02, 0.268, 0]}
            color="#DDE3EA"
            roughness={0.3}
            metalness={0.6}
          />
          {/* Glanzstreifen: Blech glänzt (Lambert kennt keine Spiegelung) */}
          <Part
            geo={G.box(0.035, 0.42, 0.008, 0.003)}
            pos={[-0.117, 0, 0.212]}
            rot={[0, -0.5, 0]}
            basic
            noDepthWrite
            color="#FFFFFF"
            opacity={0.6}
          />
        </group>
      );

    case "bottle": {
      // Spülmittel
      const body = "#22C55E";
      const accent = "#FDE047";
      if (!name.includes("shampoo")) {
        // Spülmittel: schlanke, hohe Flasche (Radius 0,155 statt 0,225) mit
        // Push-Pull-Verschluss oben mittig – so nicht wie die Shampooflasche
        return (
          <group rotation={[0.08, -0.25, 0.08]}>
            <Part
              geo={G.lathe(
                24,
                [
                  0, -0.36, 0.12, -0.36, 0.15, -0.33, 0.155, -0.2, 0.155, 0.12,
                  0.13, 0.2, 0.06, 0.27, 0.055, 0.3,
                ],
              )}
              color={body}
              roughness={0.4}
            />
            {/* Etikett-Band (y −0,18 … 0,04) im geraden Teil (y −0,2 … 0,12) */}
            <Part
              geo={G.cyl(0.158, 0.158, 0.22, 24, true)}
              pos={[0, -0.07, 0]}
              double
              color={accent}
              roughness={0.6}
            />
            <Part geo={G.circle(0.05, 18)} pos={[0, -0.07, 0.159]} basic color={body} />
            <Part
              geo={G.cyl(0.06, 0.065, 0.1, 16)}
              pos={[0, 0.35, 0]}
              color="#0F172A"
              roughness={0.45}
            />
            <Part
              geo={G.cyl(0.025, 0.03, 0.05, 10)}
              pos={[0, 0.425, 0]}
              color="#1E293B"
              roughness={0.45}
            />
          </group>
        );
      }

      // Shampoo/Duschgel: blaue durchscheinende Flasche, steht auf dem schwarzen
      // Klappdeckel, fast leer; Etikett ohne Markennamen
      return (
        <group rotation={[0.08, -0.3, 0.1]} scale={1.05}>
          <Part geo={G.gelRest()} color="#075985" />
          <Part geo={G.gel()} color="#38BDF8" emissive="#05364F" opacity={0.68} />
          <Part geo={G.gelCap()} color="#1F2937" />
          <Part geo={G.gelPrint(0, -0.02, 0.25, 0.37, 0.004)} basic color="#0B1220" />
          {/* Wasserwelle */}
          <Part geo={G.gelPrint(0, 0.025, 0.25, 0.07, 0.007, 0.35)} basic color="#0EA5E9" />
          <Part geo={G.gelPrint(0, -0.012, 0.25, 0.018, 0.009, 0.35)} basic color="#BAE6FD" />
          {/* Schriftzüge als Balken */}
          <Part geo={G.gelPrint(-0.01, 0.135, 0.18, 0.038, 0.007)} basic color="#FFFFFF" />
          <Part geo={G.gelPrint(0.02, 0.09, 0.13, 0.034, 0.007)} basic color="#FFFFFF" />
          <Part geo={G.gelPrint(-0.02, -0.1, 0.13, 0.028, 0.007)} basic color="#F8FAFC" />
          <Part geo={G.gelPrint(0, -0.17, 0.23, 0.032, 0.007)} basic color="#65A30D" />
          <Part geo={G.gelPrint(0.04, 0.23, 0.12, 0.045, 0.006)} basic color="#CBD5E1" />
        </group>
      );
    }

    case "carton": {
      const milk = name.includes("milch");
      const band = milk ? "#2563EB" : "#F97316";

      if (!milk) {
        // Getränkekarton (Saft): flacher Quader mit Strohhalm oben und
        // Orangenscheibe vorn – der Milchkarton hat Giebel und Kuhflecken
        return (
          <group rotation={[0.12, -0.3, 0.05]}>
            <Part geo={G.box(0.3, 0.46, 0.2, 0.015)} color="#FFF7ED" roughness={0.7} />
            <Part geo={G.box(0.305, 0.2, 0.205, 0.012)} pos={[0, -0.06, 0]} color={band} roughness={0.6} />
            <Part geo={G.box(0.27, 0.012, 0.03, 0.004)} pos={[0, 0.236, 0]} color="#FED7AA" roughness={0.7} />
            {/* Orangenscheibe */}
            <Part geo={G.circle(0.07, 18)} pos={[0, -0.06, 0.104]} basic color="#FED7AA" />
            <Part geo={G.ring(0.06, 0.07, 18)} pos={[0, -0.06, 0.105]} basic color="#FFFFFF" />
            {[0, Math.PI / 3, (2 * Math.PI) / 3].map((r) => (
              <Part
                key={r}
                geo={G.box(0.12, 0.006, 0.002, 0.0005)}
                pos={[0, -0.06, 0.106]}
                rot={[0, 0, r]}
                basic
                color="#FFFFFF"
              />
            ))}
            {/* Strohhalm mit Knick */}
            <Part geo={G.cyl(0.012, 0.012, 0.16, 8)} pos={[0.08, 0.3, 0.04]} rot={[0, 0, 0.15]} color="#F8FAFC" />
            <Part geo={G.cyl(0.012, 0.012, 0.06, 8)} pos={[0.04, 0.39, 0.04]} rot={[0, 0, 1.2]} color="#EF4444" />
            <Part geo={G.ball(0.012, 8, 6)} pos={[0.068, 0.379, 0.04]} color="#EF4444" />
          </group>
        );
      }

      return (
        <group rotation={[0.08, -0.28, 0.05]}>
          <Part
            geo={G.box(0.34, 0.5, 0.34, 0.02)}
            color="#F8FAFC"
            roughness={0.7}
          />
          <Part
            geo={G.box(0.345, 0.18, 0.345, 0.015)}
            pos={[0, -0.08, 0]}
            color={band}
            roughness={0.6}
          />
          <Part
            geo={G.circle(0.06, 18)}
            pos={[0, -0.08, 0.176]}
            basic
            color="#FFFFFF"
          />
          {/* Giebeldach */}
          <Part
            geo={G.poly(0.34, 0.01, [-0.17, 0, 0.17, 0, 0, 0.15])}
            pos={[0, 0.325, 0]}
            color="#F8FAFC"
            roughness={0.7}
          />
          <Part
            geo={G.box(0.02, 0.03, 0.34, 0.005)}
            pos={[0, 0.41, 0]}
            color="#E2E8F0"
            roughness={0.7}
          />
          <Part
            geo={G.cyl(0.04, 0.045, 0.04, 10)}
            pos={[0.07, 0.34, 0]}
            rot={[0, 0, -0.72]}
            color={band}
            roughness={0.45}
          />
          {/* Kuhflecken auf den weißen Flächen (Milch!) */}
          <Part geo={G.poly(0.002, 0, [-0.05, 0, -0.02, 0.04, 0.03, 0.035, 0.05, -0.01, 0.01, -0.04, -0.04, -0.03])} pos={[-0.07, 0.15, 0.1725]} basic color="#1F2937" />
          <Part geo={G.poly(0.002, 0, [-0.03, 0, 0, 0.03, 0.035, 0.01, 0.02, -0.025, -0.015, -0.03])} pos={[0.08, 0.07, 0.1725]} basic color="#1F2937" />
          <Part geo={G.poly(0.002, 0, [-0.04, 0, -0.01, 0.035, 0.04, 0.02, 0.03, -0.03, -0.02, -0.025])} pos={[0.1725, 0.14, -0.04]} rot={[0, Math.PI / 2, 0]} basic color="#1F2937" />
        </group>
      );
    }

    case "bag":
      // Dünne türkise Tragetüte: leicht durchscheinend, knittrig, zwei Henkel
      return (
        <group rotation={[0.1, -0.28, 0.07]} scale={1.15}>
          {[-1, 1].map((side) => (
            <Part key={side} geo={G.bagSheet(side)} double color="#6FE0EE" emissive="#0F5560" opacity={0.72} />
          ))}
          {[-1, 1].map((side) => (
            <group key={`h${side}`} scale={[side, 1, 1]}>
              <Part
                geo={G.poly(0.006, 0, [-0.25, 0.1, -0.238, 0.23, -0.205, 0.32, -0.17, 0.345, -0.135, 0.32, -0.112, 0.23, -0.095, 0.085, -0.14, 0.095, -0.148, 0.2, -0.17, 0.285, -0.19, 0.27, -0.2, 0.19, -0.197, 0.1])}
                pos={[-0.1725, 0.215, 0]}
                double
                color="#6FE0EE" emissive="#0F5560"
                opacity={0.85}
              />
            </group>
          ))}
        </group>
      );

    case "pet":
      return (
        <group rotation={[0.08, 0.28, -0.1]}>
          <Part
            geo={G.lathe(
              24,
              [
                0, -0.36, 0.14, -0.36, 0.19, -0.3, 0.2, -0.2, 0.2, 0.1, 0.18,
                0.18, 0.12, 0.26, 0.075, 0.3, 0.075, 0.36,
              ],
            )}
            double
            color="#93C5FD"
            opacity={0.5}
            roughness={0.15}
          />
          <Part
            geo={G.cyl(0.204, 0.204, 0.2, 24, true)}
            pos={[0, -0.06, 0]}
            double
            color="#FFFFFF"
            roughness={0.5}
          />
          <Part
            geo={G.cyl(0.2055, 0.2055, 0.08, 24, true)}
            pos={[0, -0.06, 0]}
            double
            color="#2563EB"
            roughness={0.5}
          />
          {[-0.27, -0.22].map((y) => (
            <Part
              key={y}
              geo={G.torus(0.196, 0.012, 5, 20)}
              pos={[0, y, 0]}
              rot={[Math.PI / 2, 0, 0]}
              color="#BFDBFE"
              opacity={0.6}
              roughness={0.2}
            />
          ))}
          <Part
            geo={G.torus(0.08, 0.01, 5, 16)}
            pos={[0, 0.33, 0]}
            rot={[Math.PI / 2, 0, 0]}
            color="#BFDBFE"
            roughness={0.3}
          />
          <Part
            geo={G.cyl(0.088, 0.088, 0.07, 16)}
            pos={[0, 0.39, 0]}
            color="#2563EB"
            roughness={0.45}
          />
          {/* Glanzstreifen auf dem geraden Stück über dem Etikett: Plastik glänzt
              (unten glänzen schon die Rillen) */}
          <Part
            geo={G.box(0.03, 0.05, 0.008, 0.003)}
            pos={[-0.098, 0.075, 0.175]}
            rot={[0, -0.5, 0]}
            basic
            noDepthWrite
            color="#FFFFFF"
            opacity={0.6}
          />
        </group>
      );

    case "lid":
      // Glatter Metalldeckel wie vom Marmeladenglas: flache Oberseite, Randstufe
      // und kurze Seitenwand mit Rollrand
      return (
        <group rotation={[0.62, 0.2, 0.08]} scale={1.1}>
          <Part
            geo={G.lathe(48, [0.28, -0.055, 0.298, -0.046, 0.286, -0.032, 0.29, 0.012, 0.284, 0.034, 0.268, 0.046, 0.252, 0.044, 0.242, 0.028, 0.228, 0.027, 0.216, 0.042, 0.001, 0.042])}
            double
            color="#CDBB4E"
            roughness={0.35}
            metalness={0.5}
          />
          <Part geo={G.torus(0.268, 0.006, 6, 48)} pos={[0, 0.045, 0]} rot={[Math.PI / 2, 0, 0]} color="#EADF93" metalness={0.5} />
          <Part geo={G.torus(0.292, 0.006, 6, 48)} pos={[0, -0.045, 0]} rot={[Math.PI / 2, 0, 0]} color="#EADF93" metalness={0.5} />
        </group>
      );

    case "chips":
      // Aufgerissene, leere Chipstüte: oben offen mit gezacktem Rand, innen silbern
      return (
        <group rotation={[0.3, -0.18, 0.09]} scale={1.1}>
          {[1, -1].map((side) => (
            <group key={side}>
              <Part geo={G.bag(side, 0)} double color="#EF3B3B" roughness={0.35} />
              <Part geo={G.bag(side, 0.006)} double color={side > 0 ? "#A8B4C4" : "#E2E8F0"} roughness={0.25} />
            </group>
          ))}
          <Part geo={G.box(0.5, 0.045, 0.022, 0.006)} pos={[0, -0.345, 0]} color="#B91C1C" roughness={0.4} />
          {/* Namensschild */}
          <Part geo={G.pillowPrint(0, 0.07, 0.4, 0.17, 0.006, true)} basic color="#FFF7ED" />
          <Part geo={G.pillowPrint(0, 0.07, 0.32, 0.11, 0.01, true)} basic color="#1D4ED8" />
          <Part geo={G.pillowPrint(0, 0.07, 0.22, 0.025, 0.014)} basic color="#FFFFFF" />
          {/* abgebildete Chips */}
          {(
            [
              [-0.08, -0.14, 0.2, 0.15, 0.006],
              [0.09, -0.16, 0.19, 0.16, 0.01],
              [0.0, -0.21, 0.19, 0.13, 0.014],
            ] as [number, number, number, number, number][]
          ).map(([x, y, w, h, lift]) => (
            <group key={x}>
              <Part geo={G.pillowPrint(x, y, w, h, lift, true)} basic color="#D97706" />
              <Part geo={G.pillowPrint(x, y, w * 0.82, h * 0.8, lift + 0.002, true)} basic color="#FCD34D" />
            </group>
          ))}
        </group>
      );

    case "styro":
      // Aufgeklappte Styropor-Essensbox: ein zusammenhängendes Teil, keine losen Krümel
      return (
        <group rotation={[0.5, 0.42, 0]} scale={1.1}>
          <Part geo={G.box(0.5, 0.04, 0.36, 0.015)} pos={[0, -0.12, 0]} color="#CBD5E1" roughness={1} />
          {[0.165, -0.165].map((z) => (
            <Part key={`z${z}`} geo={G.box(0.5, 0.14, 0.035, 0.015)} pos={[0, -0.06, z]} color="#FFFFFF" roughness={1} />
          ))}
          {[0.235, -0.235].map((x) => (
            <Part key={`x${x}`} geo={G.box(0.035, 0.14, 0.36, 0.015)} pos={[x, -0.06, 0]} color="#F1F5F9" roughness={1} />
          ))}
          {/* Deckel, hinten angeschlagen und offen */}
          <group position={[0, 0.01, -0.18]} rotation={[-1.85, 0, 0]}>
            <Part geo={G.box(0.5, 0.035, 0.36, 0.015)} pos={[0, 0.06, 0.18]} color="#F1F5F9" roughness={1} />
            {[0.235, -0.235].map((x) => (
              <Part key={x} geo={G.box(0.035, 0.07, 0.36, 0.015)} pos={[x, 0.03, 0.18]} color="#FFFFFF" roughness={1} />
            ))}
            <Part geo={G.box(0.5, 0.07, 0.035, 0.015)} pos={[0, 0.03, 0.345]} color="#FFFFFF" roughness={1} />
          </group>
        </group>
      );

    case "tube":
      // Lange Zahnpastatube: rot mit den typischen Längsstreifen, unten flach verschweißt, oben Schraubdeckel
      return (
        <group rotation={[0.15, -0.2, -1.05]}>
          <group scale={[0.9, 1.35, 0.9]}>
            <Part geo={G.squeeze(0.13, -0.3, 0.24)} color="#DC2626" roughness={0.35} />
            {(
              [
                [-0.052, "#FFFFFF"],
                [-0.026, "#1D4ED8"],
                [0, "#FFFFFF"],
                [0.026, "#1D4ED8"],
                [0.052, "#FFFFFF"],
              ] as [number, string][]
            ).map(([x, col]) => (
              <Part key={x} geo={G.squeezePrint(x, 0.026, -0.25, 0.17)} basic color={col} />
            ))}
            <Part geo={G.box(0.41, 0.045, 0.028, 0.006)} pos={[0, -0.315, 0]} color="#CBD5E1" roughness={0.4} />
            <Part geo={G.cyl(0.065, 0.13, 0.06, 20)} pos={[0, 0.268, 0]} color="#F8FAFC" roughness={0.35} />
            <Part geo={G.cyl(0.08, 0.085, 0.08, 14)} pos={[0, 0.335, 0]} color="#E2E8F0" roughness={0.35} />
          </group>
        </group>
      );

    case "ketchup":
      // Leere Ketchup-Quetschflasche: steht auf dem weißen Klappdeckel, unten
      // ein Rest; Etikett mit Tomate, ohne Markennamen
      return (
        <group rotation={[0.1, -0.1, 0.12]} scale={1.15}>
          <Part geo={G.ketchupRest()} color="#8F1010" />
          <Part geo={G.ketchup()} color="#E3261B" emissive="#4A0704" opacity={0.86} />
          {/* breiter weißer Deckel unten */}
          <Part geo={G.cyl(0.118, 0.106, 0.095, 28)} pos={[0, -0.295, 0]} scale={[1, 1, 0.72]} color="#F8FAFC" emissive="#3A3A38" />
          {/* Etikett mit Tomate */}
          <Part geo={G.ketchupPrint(0, 0.07, 0.22, 0.25, 0.004, true)} basic color="#FFF7E6" />
          <Part geo={G.ketchupPrint(0, 0.06, 0.125, 0.12, 0.007, true)} basic color="#DC2626" />
          <Part geo={G.ketchupPrint(0, 0.122, 0.075, 0.022, 0.01, true)} basic color="#15803D" />
          <Part geo={G.ketchupPrint(0, 0.128, 0.022, 0.05, 0.012, true)} basic color="#15803D" />
          <Part geo={G.ketchupPrint(-0.028, 0.08, 0.022, 0.03, 0.01, true)} basic color="#FCA5A5" />
          <Part geo={G.ketchupPrint(0, -0.025, 0.12, 0.028, 0.008)} basic color="#7F1D1D" />
          {/* Ketchupspritzer über dem Deckel */}
          <Part geo={G.ketchupPrint(0.055, -0.18, 0.04, 0.05, 0.004, true)} basic color="#8F1010" />
        </group>
      );

    case "icecream":
      // Eckige 2-Liter-Eisbox mit Deckel und Eiskugel-Bild vorn (vorher eine
      // runde Wanne wie ein großer Joghurtbecher)
      return (
        <group rotation={[0.35, -0.3, 0.06]}>
          <Part geo={G.box(0.52, 0.22, 0.34, 0.03)} color="#DBEAFE" roughness={0.5} />
          <Part geo={G.box(0.55, 0.05, 0.37, 0.02)} pos={[0, 0.13, 0]} color="#2563EB" roughness={0.5} />
          {/* Eiskugeln in Waffel als Bild vorn */}
          {(
            [
              [-0.07, 0.03, "#F9A8D4"],
              [0.0, 0.05, "#7C4A2D"],
              [0.07, 0.03, "#FEF3C7"],
            ] as [number, number, string][]
          ).map(([x, y, col]) => (
            <Part key={x} geo={G.circle(0.045, 12)} pos={[x, y, x === 0 ? 0.174 : 0.172]} basic color={col} />
          ))}
          <Part geo={G.poly(0.004, 0, [-0.08, 0.0, 0.08, 0.0, 0, -0.1])} pos={[0, -0.03, 0.174]} basic color="#D9A066" />
          <Part
            geo={G.box(0.3, 0.02, 0.004, 0.001)}
            pos={[-0.08, 0.13, 0.187]}
            rot={[0, 0, 0]}
            basic
            noDepthWrite
            color="#FFFFFF"
            opacity={0.6}
          />
        </group>
      );

    default:
      return null;
  }
}
