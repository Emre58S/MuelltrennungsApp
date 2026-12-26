// Datei: components/game/texture-tracker.ts
// Zählt Bilder (Texturen), die die 3D-Szene noch lädt. Die Runde deckt erst auf, wenn nichts mehr lädt –
// so erscheinen Kulisse, Boden, Tonnen und Anzeigen gleichzeitig statt nacheinander (Nutzer 24.12.).

import * as THREE from "three";

let pending = 0;
const loader = new THREE.TextureLoader();

/** Wie `new THREE.TextureLoader().load(src)`, aber mitgezählt; `onDone` nach Laden (oder Fehler). */
export function loadTracked(src: number, onDone?: () => void): THREE.Texture {
  pending++;
  let finished = false;
  const done = () => {
    if (finished) return;
    finished = true;
    pending--;
    onDone?.();
  };
  // Sicherung: meldet sich ein Bild nie (expo-asset hängt), gilt es nach 3 s als fertig – sonst wartete jede Runde
  setTimeout(done, 3000);
  // R3F (native) lädt Asset-Module über expo-asset – Modul-ID als „URL“
  return loader.load(src as unknown as string, done, undefined, done);
}

/** Lädt die Szene noch Bilder? */
export const texturesPending = () => pending > 0;
