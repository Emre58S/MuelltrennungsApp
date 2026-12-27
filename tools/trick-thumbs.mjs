// Vorschaubilder der Orte im Trickmodus aus dem Figma-Export „04 Trickmodus“ (PNG 3x) schneiden.
// Aufruf: node tools/trick-thumbs.mjs "<Pfad zum Export>"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { PNG } from "pngjs";

const src = PNG.sync.read(readFileSync(process.argv[2]));
mkdirSync("assets/tricks", { recursive: true });
for (const [name, x, y] of [["hinterhof", 99, 549], ["kueche", 96, 918], ["schulhof", 96, 1284], ["stadtpark", 96, 1650]]) {
  const out = new PNG({ width: 372, height: 240 });
  PNG.bitblt(src, out, x, y, 372, 240, 0, 0);
  writeFileSync(`assets/tricks/${name}.png`, PNG.sync.write(out));
}
