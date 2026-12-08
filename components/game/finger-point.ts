// Datei: components/game/finger-point.ts — Fingerposition als Welt-Punkt
// auf der Bildebene, in der der Gegenstand vor dem Wurf schwebt.

import * as THREE from "three";

import { CAMERA_FOV, type GameLayout } from "@/game/layout";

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
