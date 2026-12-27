import { expect, test } from "@jest/globals";
import * as THREE from "three";

import { type BallEvent, BIN_SHAPE, type BinCollider, freshBall, lobVelocity, stepBall } from "../physics";

/** Wie oft landet ein Wurf, der den Hinterrand unter dem Deckel trifft, in der Tonne? */
function sweep(softRim: boolean) {
  let touched = 0;
  let inside = 0;
  for (let dx = -0.45; dx <= 0.45; dx += 0.05) {
    for (let dz = -0.75; dz <= -0.3; dz += 0.025) {
      for (const loft of [0.8, 1, 1.3]) {
        const bin: BinCollider = { x: 0, z: 0, lid: 1.9, baseX: 0, baseZ: 0 };
        const start = new THREE.Vector3(0, 1, 5);
        const vel = new THREE.Vector3();
        lobVelocity(vel, start, new THREE.Vector3(dx, BIN_SHAPE.top, dz), loft);
        const ball = freshBall(start, vel);
        ball.softRim = softRim;
        const events: BallEvent[] = [];
        for (let i = 0; i < 600 && ball.p.y > 0.2; i++) {
          stepBall(ball, 1 / 120, [bin], events);
          if (events.some((e) => e.type === "capture")) break;
        }
        if (!events.some((e) => e.type === "bounce" && (e.part === "rim" || e.part === "lid"))) continue;
        touched++;
        if (events.some((e) => e.type === "capture")) inside++;
      }
    }
  }
  return { touched, share: inside / touched };
}

test("Hinterrand unter dem Deckel: mit Fanghilfe fast immer drin", () => {
  const before = sweep(false);
  const after = sweep(true);
  console.log("vorher", before, "nachher", after);
  expect(after.share).toBeGreaterThan(0.85);
  expect(after.share).toBeGreaterThan(before.share);
});
