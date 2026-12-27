// Datei: components/pfad/stone-images.ts — erzeugt von tools/path-stones.js (nicht von Hand ändern)

/** Ausgeschnittene Steine je Welt (unten nach oben) mit Lage im Quellbild: [x, y, Breite, Höhe]. */
export const STONES: Record<number, { image: number; box: readonly [number, number, number, number] }[]> = {
  1: [
    { image: require("@/assets/pfad/stones/w1-1.png"), box: [273, 1042, 238, 156] },
    { image: require("@/assets/pfad/stones/w1-2.png"), box: [109, 754, 212, 132] },
    { image: require("@/assets/pfad/stones/w1-3.png"), box: [392, 537, 206, 126] },
    { image: require("@/assets/pfad/stones/w1-4.png"), box: [143, 304, 184, 106] },
    { image: require("@/assets/pfad/stones/w1-5.png"), box: [344, 147, 172, 92] },
  ],
  2: [
    { image: require("@/assets/pfad/stones/w2-1.png"), box: [273, 1042, 238, 156] },
    { image: require("@/assets/pfad/stones/w2-2.png"), box: [109, 754, 212, 132] },
    { image: require("@/assets/pfad/stones/w2-3.png"), box: [392, 537, 206, 126] },
    { image: require("@/assets/pfad/stones/w2-4.png"), box: [143, 304, 184, 106] },
    { image: require("@/assets/pfad/stones/w2-5.png"), box: [344, 147, 172, 92] },
  ],
  3: [
    { image: require("@/assets/pfad/stones/w3-1.png"), box: [273, 1042, 238, 156] },
    { image: require("@/assets/pfad/stones/w3-2.png"), box: [109, 754, 212, 132] },
    { image: require("@/assets/pfad/stones/w3-3.png"), box: [392, 537, 206, 126] },
    { image: require("@/assets/pfad/stones/w3-4.png"), box: [143, 304, 184, 106] },
    { image: require("@/assets/pfad/stones/w3-5.png"), box: [344, 147, 172, 92] },
  ],
  4: [
    { image: require("@/assets/pfad/stones/w4-1.png"), box: [273, 1042, 238, 156] },
    { image: require("@/assets/pfad/stones/w4-2.png"), box: [109, 754, 212, 132] },
    { image: require("@/assets/pfad/stones/w4-3.png"), box: [392, 537, 206, 126] },
    { image: require("@/assets/pfad/stones/w4-4.png"), box: [143, 304, 184, 106] },
    { image: require("@/assets/pfad/stones/w4-5.png"), box: [344, 147, 172, 92] },
  ],
};
