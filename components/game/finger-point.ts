// Datei: components/game/finger-point.ts — Fingerposition als Welt-Punkt
// auf der Bildebene, in der der Gegenstand vor dem Wurf schwebt.

import * as THREE from "three";

import { CAMERA_FOV, type GameLayout, ITEM_DEPTH } from "@/game/layout";

export function fingerPoint(layout: GameLayout, width: number, height: number, x: number, y: number) {
  const cam = new THREE.PerspectiveCamera(CAMERA_FOV, width / height, 0.1, 80);
  cam.position.copy(layout.camera.position);
  cam.lookAt(layout.camera.target);
  cam.updateMatrixWorld();
  const forward = cam.getWorldDirection(new THREE.Vector3());
  const depth = layout.item.position.clone().sub(cam.position).dot(forward);
  const ray = new THREE.Vector3((x / width) * 2 - 1, 1 - (y / height) * 2, 0.5)
    .unproject(cam)
    .sub(cam.position)
    .normalize();
  const p = cam.position.clone().addScaledVector(ray, depth / ray.dot(forward));
  return { x: p.x, y: p.y, z: p.z };
}

/** So viel Breite um die Mitte bleibt wie gehabt (dort passen die Würfe). */
const CENTER_ZONE = 0.08;

/** Wurf vom Rand: Der Finger wandert in der Ebene des Gegenstands, die viel näher an der Kamera liegt als die
 *  Tonnen – dort kommt von seinem Versatz nur ITEM_DEPTH an, der Wurf wirkt nach innen gelenkt. Dieser Betrag
 *  (Welt-x) gleicht das aus, gemessen dort, wo der Schnipp begann: `startX` in Pixeln. */
export function edgeShift(layout: GameLayout, width: number, height: number, startX: number) {
  const off = startX - layout.item.screen.x;
  const over = Math.sign(off) * Math.max(Math.abs(off) - width * CENTER_ZONE, 0);
  if (!over) return 0;
  const x = fingerPoint(layout, width, height, layout.item.screen.x + over, layout.item.screen.y).x;
  return (x - layout.item.position.x) * (1 / ITEM_DEPTH - 1);
}
