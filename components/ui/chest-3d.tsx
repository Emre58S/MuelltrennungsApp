// Datei: components/ui/chest-3d.tsx
/* eslint-disable react/no-unknown-property -- three.js-Eigenschaften */
//
// Truhe in 3D (Low-Poly) für die Tagesmissionen und das Öffnen-Fenster. Stimmungen:
//   idle  – schwebt und dreht sich sanft
//   ready – hüpft und klappert mit dem Deckel („mach mich auf“)
//   shake – rüttelt kräftig (kurz vor dem Öffnen)
//   open  – Deckel springt auf, Münzen, Lichtstrahlen und Funken
// „Weniger Bewegung“ (calm): steht still, der Deckel ist sofort offen bzw. zu.

import { Canvas, useFrame } from "@react-three/fiber/native";
import { memo, useMemo, useRef } from "react";
import { View } from "react-native";
import * as THREE from "three";

export type ChestMood = "idle" | "ready" | "shake" | "open";

const W = 1.6;
const D = 1;
const H = 0.7;
const SPARKS = 18;
const COINS = 11;

function Chest({ mood, calm }: { mood: ChestMood; calm: boolean }) {
  const root = useRef<THREE.Group>(null);
  const lid = useRef<THREE.Group>(null);
  const loot = useRef<THREE.Group>(null);
  const rays = useRef<THREE.Group>(null);
  const sparks = useRef<THREE.Group>(null);
  const anim = useRef({ open: 0, speed: 0, since: 0, mood: "idle" as ChestMood });

  const geo = useMemo(
    () => ({
      body: new THREE.BoxGeometry(W, H, D),
      band: new THREE.BoxGeometry(0.16, H + 0.04, D + 0.04),
      rim: new THREE.BoxGeometry(W + 0.06, 0.1, D + 0.06),
      lid: new THREE.CylinderGeometry(D / 2, D / 2, W, 10, 1, false, 0, Math.PI),
      lidBand: new THREE.CylinderGeometry(D / 2 + 0.025, D / 2 + 0.025, 0.16, 10, 1, true, 0, Math.PI),
      lock: new THREE.BoxGeometry(0.26, 0.3, 0.1),
      hole: new THREE.BoxGeometry(0.06, 0.11, 0.02),
      inside: new THREE.BoxGeometry(W - 0.16, 0.012, D - 0.16),
      coin: new THREE.CylinderGeometry(0.15, 0.15, 0.05, 10),
      ray: new THREE.ConeGeometry(0.28, 1.6, 8, 1, true),
      spark: new THREE.OctahedronGeometry(0.07),
    }),
    [],
  );
  const mat = useMemo(() => {
    const flat = (color: string, emissive = "#000000") => new THREE.MeshLambertMaterial({ color, emissive, flatShading: true, side: THREE.DoubleSide });
    return {
      wood: flat("#B5642F"),
      woodDark: flat("#8C4A22"),
      gold: flat("#FFC83A", "#4A3200"),
      dark: flat("#3A2210"),
      coin: flat("#FFD75A", "#7A5200"),
      gem: flat("#5CE1E6", "#0E5F66"),
      ray: new THREE.MeshBasicMaterial({ color: "#FFE69A", transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
      spark: new THREE.MeshBasicMaterial({ color: "#FFF3B0" }),
      spark2: new THREE.MeshBasicMaterial({ color: "#7FF0F5" }),
    };
  }, []);

  useFrame((state, rawDelta) => {
    const g = root.current;
    const l = lid.current;
    if (!g || !l) return;
    const delta = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const a = anim.current;
    if (a.mood !== mood) {
      a.mood = mood;
      a.since = 0;
    }
    a.since += delta;

    // Deckel als Feder: springt auf und wippt nach
    const target = mood === "open" ? 1 : 0;
    if (calm) a.open = target;
    else {
      a.speed += ((target - a.open) * 140 - a.speed * 11) * delta;
      a.open += a.speed * delta;
    }

    let y = 0;
    let rz = 0;
    let ry = -0.35;
    let squash = 0;
    let rattle = 0;
    if (!calm) {
      if (mood === "idle") {
        y = Math.sin(t * 1.8) * 0.06;
        ry += Math.sin(t * 0.7) * 0.28;
      } else if (mood === "ready") {
        // Alle 1,5 s ein Hüpfer mit Stauchen und Deckel-Klappern
        const k = (t % 1.5) / 1.5;
        if (k < 0.4) {
          const j = Math.sin((k / 0.4) * Math.PI);
          y = j * 0.34;
          rz = Math.sin(k * 60) * 0.07 * j;
          rattle = Math.max(0, Math.sin(k * 55)) * 0.16;
        } else if (k < 0.55) squash = Math.sin(((k - 0.4) / 0.15) * Math.PI) * 0.12;
        ry += Math.sin(t * 0.9) * 0.18;
      } else if (mood === "shake") {
        const power = Math.min(1, a.since / 0.5);
        rz = Math.sin(t * 42) * 0.13 * power;
        y = Math.abs(Math.sin(t * 21)) * 0.08 * power;
        rattle = Math.abs(Math.sin(t * 34)) * 0.22 * power;
      } else {
        // Geöffnet: kurzer Satz nach oben, dann ruhig
        y = Math.max(0, Math.sin(Math.min(a.since / 0.35, 1) * Math.PI)) * 0.2;
        ry += Math.sin(t * 0.6) * 0.12;
      }
    }
    g.position.y = -0.45 + y;
    g.rotation.set(0, ry, rz);
    g.scale.set(1 + squash * 0.7, 1 - squash, 1 + squash * 0.7);
    l.rotation.x = -(a.open * 1.95 + rattle);

    const shown = Math.max(0, Math.min(1, a.open));
    const loot3d = loot.current;
    if (loot3d) {
      loot3d.visible = shown > 0.05;
      loot3d.position.y = H / 2 - 0.1 + shown * 0.14;
    }
    const beam = rays.current;
    if (beam) {
      beam.visible = shown > 0.3;
      beam.rotation.y = calm ? 0 : t * 0.7;
      beam.scale.set(shown, shown, shown);
    }
    const dust = sparks.current;
    if (dust) {
      dust.visible = mood === "open" && !calm;
      if (dust.visible) {
        for (let i = 0; i < dust.children.length; i++) {
          const p = dust.children[i];
          const dir = (i / SPARKS) * Math.PI * 2;
          // Erst Fontäne, danach immer wieder aufsteigende Funken
          const k = (a.since * 0.75 + (i % 6) / 6) % 1;
          const r = 0.25 + k * (0.7 + (i % 3) * 0.2);
          p.position.set(Math.cos(dir) * r, H / 2 + k * (1.5 + (i % 4) * 0.18) - k * k * 0.5, Math.sin(dir) * r * 0.5);
          p.scale.setScalar((1 - k) * 1.3);
          p.rotation.y = t * 5 + i;
        }
      }
    }
  });

  return (
    <group ref={root}>
      <mesh geometry={geo.body} material={mat.wood} />
      <mesh geometry={geo.rim} material={mat.woodDark} position={[0, -H / 2 + 0.05, 0]} />
      <mesh geometry={geo.rim} material={mat.gold} position={[0, H / 2 - 0.04, 0]} />
      {[-0.5, 0.5].map((x) => (
        <mesh key={x} geometry={geo.band} material={mat.gold} position={[x, 0, 0]} />
      ))}
      {/* Dunkles Inneres, sichtbar bei offenem Deckel */}
      <mesh geometry={geo.inside} material={mat.dark} position={[0, H / 2 + 0.016, 0]} />
      <group ref={loot} visible={false}>
        {Array.from({ length: COINS }, (_, i) => (
          <mesh
            key={i}
            geometry={i === 4 ? geo.spark : geo.coin}
            material={i === 4 ? mat.gem : mat.coin}
            position={[-0.55 + (i % 4) * 0.37, (i === 4 ? 0.2 : 0) + (i % 3) * 0.05, -0.22 + Math.floor(i / 4) * 0.22]}
            rotation={[0.35 * (i % 3) - 0.3, 0, 0.4 * (i % 2) - 0.2]}
            scale={i === 4 ? 3 : 1}
          />
        ))}
      </group>
      <group ref={rays} position={[0, H / 2 + 0.75, -0.15]} visible={false}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} geometry={geo.ray} material={mat.ray} rotation={[Math.PI, 0, (i - 1) * 0.42]} position={[(i - 1) * 0.32, 0, 0]} />
        ))}
      </group>
      {/* Deckel dreht um die Hinterkante */}
      <group ref={lid} position={[0, H / 2, -D / 2]}>
        <group position={[0, 0, D / 2]}>
          <mesh geometry={geo.lid} material={mat.wood} rotation={[0, 0, Math.PI / 2]} />
          {[-0.5, 0.5].map((x) => (
            <mesh key={x} geometry={geo.lidBand} material={mat.gold} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]} />
          ))}
          <mesh geometry={geo.lock} material={mat.gold} position={[0, 0.01, D / 2 + 0.03]} />
          <mesh geometry={geo.hole} material={mat.dark} position={[0, 0, D / 2 + 0.09]} />
        </group>
      </group>
      <group ref={sparks} visible={false}>
        {Array.from({ length: SPARKS }, (_, i) => (
          <mesh key={i} geometry={geo.spark} material={i % 3 === 0 ? mat.spark2 : mat.spark} />
        ))}
      </group>
    </group>
  );
}

export const Chest3D = memo(function Chest3D({
  mood,
  calm,
  width,
  height,
  background,
}: {
  mood: ChestMood;
  calm: boolean;
  width: number;
  height: number;
  background: string;
}) {
  return (
    <View pointerEvents="none" style={{ width, height }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Canvas style={{ width, height }} camera={{ fov: 36, position: [0, 1.15, 4.3], near: 0.1, far: 20 }} onCreated={({ camera }) => camera.lookAt(0, 0.05, 0)}>
        <color attach="background" args={[background]} />
        <hemisphereLight args={["#FFFFFF", "#6A5AA8", 1.2]} />
        <directionalLight position={[2.5, 4, 3]} intensity={1.7} color="#FFF1DC" />
        <Chest mood={mood} calm={calm} />
      </Canvas>
    </View>
  );
});
