// Datei: game/preview-best.ts
// Beste Sterne des Test-Levels „Hinterhof“ – nur bis zum App-Neustart gemerkt,
// nichts wird gespeichert (für die Ortsauswahl app/trickmodus.tsx).

let best = 0;

export const getPreviewBest = () => best;
export function setPreviewBest(stars: number) {
  best = Math.max(best, stars);
}
