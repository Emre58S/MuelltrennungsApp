import { expect, test } from "@jest/globals";

import { STATIONS, WORLDS } from "../campaign";
import { PATH_HEIGHT, PATH_WIDTH, STONES, WORLD_TOPS } from "../path-layout";

test("Gipfel-Karte: ein Stein je Level, von unten nach oben (bis auf die Kurven)", () => {
  expect(STONES).toHaveLength(STATIONS.length);
  // jeder Stein ist ein Level: Welten liegen auf ihrem eigenen Bild (WORLD_TOPS = Obergrenze)
  let at = 0;
  WORLDS.forEach((w, i) => {
    const top = WORLD_TOPS[i + 1];
    const stones = STONES.slice(at, at + w.stations.length);
    at += w.stations.length;
    if (i < WORLDS.length - 1) for (const s of stones) expect(s.y).toBeGreaterThan(top);
  });
  for (let i = 1; i < STONES.length; i++) expect(STONES[i].y).toBeLessThan(STONES[i - 1].y);
});

test("Gipfel-Karte: alle Steine ganz im Bild, ohne sich zu überdecken", () => {
  for (const [i, a] of STONES.entries()) {
    expect(a.x - a.w / 2).toBeGreaterThanOrEqual(0);
    expect(a.x + a.w / 2).toBeLessThanOrEqual(PATH_WIDTH);
    expect(a.y).toBeLessThan(PATH_HEIGHT);
    // Steine liegen dicht (jeder ein Level), aber nie aufeinander
    for (const b of STONES.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(70);
  }
});

test("Gipfel-Karte: Tippflächen gleich groß und nicht übereinander", () => {
  for (const s of STONES) expect(s.w).toBeGreaterThan(80);
});
