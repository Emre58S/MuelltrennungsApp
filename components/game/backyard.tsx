// Datei: components/game/backyard.tsx — Kulisse „Hinterhof“ nach dem neuen Low-Poly-Entwurf
//
// Große Steinplatten, brauner Holzzaun, dahinter zwei Häuser, runde Bäume an den
// Seiten und ein Basketballkorb. Reine Deko hinter den Tonnen – nichts davon
// berührt den Wurf.

import { lowpoly } from "./materials";

const FENCE_Z = -2.5;

export const BACKYARD_SKY = { top: "#1F86E8", horizon: "#6CC1FF" };

const TILE = ["#F7E3C6", "#F1DAB9"];
const JOINT = "#CBAE88";
const WOOD = ["#C98A4B", "#BC7D40"];
const WOOD_DARK = "#9C6331";
const LEAVES = ["#8FCB3C", "#6FB432", "#A9D94B"];

const PLANKS = Array.from({ length: 45 }, (_, i) => -8.8 + i * 0.4);

function Floor() {
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 7]} material={lowpoly(JOINT)} receiveShadow>
        <planeGeometry args={[30, 19]} />
      </mesh>
      {/* Platten im Verband; die Lücken dazwischen sind die Fugen */}
      {Array.from({ length: 12 }, (_, row) =>
        Array.from({ length: 11 }, (_, col) => (
          <mesh
            key={`${row}-${col}`}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[(col - 5) * 1.5 + (row % 2) * 0.75 - 0.375, 0, -1.75 + row * 1.5]}
            material={lowpoly(TILE[(row + col) % 2])}
            receiveShadow
          >
            <planeGeometry args={[1.46, 1.46]} />
          </mesh>
        )),
      )}
    </>
  );
}

function Fence() {
  return (
    <>
      {PLANKS.map((x, i) => (
        <group key={x} position={[x, 0, FENCE_Z]} scale={[1, 1.2, 1]}>
          <mesh position={[0, 0.9, 0]} material={lowpoly(WOOD[i % 2])} castShadow>
            <boxGeometry args={[0.395, 1.8, 0.1]} />
          </mesh>
          {/* spitzes Ende */}
          <mesh position={[0, 1.89, 0]} rotation={[0, Math.PI / 4, 0]} scale={[1, 1, 0.27]} material={lowpoly(WOOD[i % 2])}>
            <coneGeometry args={[0.26, 0.18, 4]} />
          </mesh>
        </group>
      ))}
      {[0.45, 1.4].map((y) => (
        <mesh key={y} position={[0, y, FENCE_Z + 0.08]} material={lowpoly(WOOD_DARK)}>
          <boxGeometry args={[18, 0.12, 0.05]} />
        </mesh>
      ))}
    </>
  );
}

function House({ x, wall }: { x: number; wall: string }) {
  return (
    <group position={[x, 1.1, -7]} scale={0.62}>
      <mesh position={[0, 1.6, 0]} material={lowpoly(wall)}>
        <boxGeometry args={[2.8, 3.2, 1.6]} />
      </mesh>
      {/* Walmdach */}
      <mesh position={[0, 3.85, 0]} rotation={[0, Math.PI / 4, 0]} scale={[1, 1, 0.65]} material={lowpoly("#6E7C93")}>
        <coneGeometry args={[2.3, 1.3, 4]} />
      </mesh>
      {[-0.65, 0.65].map((wx) => (
        <group key={wx} position={[wx, 2.45, 0.82]}>
          <mesh material={lowpoly("#FFFFFF")}>
            <boxGeometry args={[0.7, 0.8, 0.05]} />
          </mesh>
          <mesh position={[0, 0, 0.03]} material={lowpoly("#6FA8DC")}>
            <boxGeometry args={[0.56, 0.66, 0.02]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Runde Facetten-Krone auf kurzem Stamm. */
function Tree({ x, z, s }: { x: number; z: number; s: number }) {
  return (
    <group position={[x, 0, z]} scale={s}>
      <mesh position={[0, 0.9, 0]} material={lowpoly("#8C5E3C")}>
        <cylinderGeometry args={[0.12, 0.18, 1.8, 6]} />
      </mesh>
      {[
        [0, 2.4, 0, 1.0, 0],
        [0.65, 1.95, 0.2, 0.65, 1],
        [-0.6, 2.05, 0.1, 0.7, 2],
        [0.15, 3.15, -0.1, 0.62, 2],
      ].map(([px, py, pz, r, c], i) => (
        <mesh key={i} position={[px, py, pz]} material={lowpoly(LEAVES[c])} castShadow>
          <icosahedronGeometry args={[r, 1]} />
        </mesh>
      ))}
    </group>
  );
}

function Hoop() {
  return (
    <group position={[0, 0, FENCE_Z - 0.35]}>
      <mesh position={[0, 1.5, -0.1]} material={lowpoly("#4A5160")}>
        <cylinderGeometry args={[0.07, 0.07, 3, 8]} />
      </mesh>
      {/* Brett: roter Rand, weiße Fläche, rotes Zielfeld – je 1 cm voreinander */}
      <mesh position={[0, 3.15, 0]} material={lowpoly("#E4572E")}>
        <boxGeometry args={[1.34, 0.94, 0.06]} />
      </mesh>
      <mesh position={[0, 3.15, 0.04]} material={lowpoly("#FFFFFF")}>
        <boxGeometry args={[1.22, 0.82, 0.02]} />
      </mesh>
      <mesh position={[0, 2.98, 0.06]} material={lowpoly("#E4572E")}>
        <boxGeometry args={[0.46, 0.36, 0.01]} />
      </mesh>
      <mesh position={[0, 2.98, 0.07]} material={lowpoly("#FFFFFF")}>
        <boxGeometry args={[0.36, 0.26, 0.01]} />
      </mesh>
      {/* Ring und Netz */}
      <mesh position={[0, 2.8, 0.34]} rotation={[Math.PI / 2, 0, 0]} material={lowpoly("#F26A21")}>
        <torusGeometry args={[0.24, 0.028, 6, 16]} />
      </mesh>
      <mesh position={[0, 2.62, 0.34]}>
        <cylinderGeometry args={[0.23, 0.14, 0.34, 10, 3, true]} />
        <meshBasicMaterial color="#FFFFFF" wireframe />
      </mesh>
    </group>
  );
}

/** Dicke Facetten-Wolke. */
function Cloud({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <group position={[x, y, -10]} scale={s}>
      {[
        [0, 0, 0.6],
        [0.65, -0.12, 0.45],
        [-0.65, -0.14, 0.42],
      ].map(([px, py, r]) => (
        <mesh key={px} position={[px, py, 0]} material={lowpoly("#FFFFFF")}>
          <icosahedronGeometry args={[r, 0]} />
        </mesh>
      ))}
    </group>
  );
}

export function BackyardScene() {
  return (
    <>
      <Floor />
      {/* Baumreihe in der Ferne zwischen den Häusern */}
      {[-1.5, -0.9, -0.3, 0.35, 0.95, 1.55].map((x, i) => (
        <mesh key={x} position={[x, 1.75 + (i % 2) * 0.18, -6.5]} material={lowpoly(LEAVES[i % 3])}>
          <icosahedronGeometry args={[0.55, 1]} />
        </mesh>
      ))}
      <Cloud x={-2.1} y={4.9} s={1} />
      <Cloud x={1.9} y={5.5} s={0.75} />
      <Fence />
      <Hoop />
      <House x={-2.5} wall="#FFF1D6" />
      <House x={2.55} wall="#FFD98E" />
      <Tree x={-3} z={-3.4} s={1.05} />
      <Tree x={3.1} z={-3.6} s={0.95} />
      {[-3.1, -2.6, 2.7, 3.2].map((x, i) => (
        <mesh key={x} position={[x, 0.24, FENCE_Z + 0.45]} material={lowpoly(LEAVES[i % 3])} castShadow>
          <icosahedronGeometry args={[0.34, 1]} />
        </mesh>
      ))}
    </>
  );
}
