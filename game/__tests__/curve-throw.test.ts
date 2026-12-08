import { describe, expect, test } from "@jest/globals";

import { addSample, createSwirl, curveOf, flickSegment } from "../curve-throw";

/** Kreist `turns`-mal um (200, 600); direction 1 = im Uhrzeigersinn (y nach unten). */
function circle(turns: number, direction: 1 | -1) {
  const steps = Math.round(turns * 24);
  const swirl = createSwirl(240, 600, 0);
  for (let i = 1; i <= steps; i++) {
    const a = (direction * i * Math.PI) / 12;
    addSample(swirl, 200 + 40 * Math.cos(a), 600 + 40 * Math.sin(a), i * 16);
  }
  return { swirl, now: steps * 16 };
}

describe("Wurf mit Drall", () => {
  test("gerader Schnipp hat keinen Drall", () => {
    const swirl = createSwirl(200, 700, 0);
    for (let i = 1; i <= 8; i++) addSample(swirl, 200 + i * 5, 700 - i * 25, i * 16);
    expect(curveOf(swirl, 128)).toBe(0);
    expect(flickSegment(swirl, 130)).toEqual({ dx: 40, dy: -200, vy: -1562.5 });
    // lange still gehalten: kein Wurf
    expect(flickSegment(swirl, 600).vy).toBe(0);
  });

  test("Kreisen im Uhrzeigersinn biegt nach rechts, andersherum nach links", () => {
    const right = circle(2, 1);
    const left = circle(2, -1);
    expect(curveOf(right.swirl, right.now)).toBe(1);
    expect(curveOf(left.swirl, left.now)).toBe(-1);
  });

  test("eine halbe Runde reicht nicht, und der Drall verfliegt", () => {
    const half = circle(0.5, 1);
    expect(curveOf(half.swirl, half.now)).toBe(0);
    const full = circle(2, 1);
    expect(curveOf(full.swirl, full.now + 2000)).toBe(0);
  });

  test("kreisen, kurz pausieren, gerade werfen: kein Drall mehr", () => {
    const c = circle(2, 1);
    // gleich nach dem Kreisen (Schnipp im Schwung): voller Drall
    expect(curveOf(c.swirl, c.now + 150)).toBe(1);
    // mitten im Ausklingen: schwächer, aber nicht null
    const fading = curveOf(c.swirl, c.now + 450);
    expect(fading).toBeGreaterThan(0);
    expect(fading).toBeLessThan(1);
    // nach einer Denkpause: gerader Wurf bleibt gerade
    expect(curveOf(c.swirl, c.now + 700)).toBe(0);
  });
});
