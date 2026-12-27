// Datei: utils/music.ts
// Hintergrundmusik: überall dieselbe Schleife (Menü-Stück aus
// scripts/generate-music.mjs), die durchläuft – auch in den Runden. So gibt es nie
// zwei Stücke übereinander. Eigener Schalter in den Einstellungen („Musik“),
// unabhängig von „Töne“: aus = sofort still, an = weiter an derselben Stelle.

import { type AudioPlayer, createAudioPlayer } from "expo-audio";
import { Platform } from "react-native";

import { getBoolean, StorageKeys } from "@/utils/storage";

/** Orte, an denen Musik gewünscht wird – alle bekommen dieselbe Schleife. */
export type Track = "menu" | "game" | "endspurt";

const SOURCE = require("../assets/sounds/music/menu.wav");
/** Leise gemischt (Effekte liegen bei 0,3–0,5). */
const VOLUME = 0.26;

let enabled = true;
/** Soll Musik laufen (auch wenn der Schalter aus ist – für das Einschalten)? */
let wanted = false;
let player: AudioPlayer | null = null;

function start() {
  try {
    if (!player) {
      player = createAudioPlayer(SOURCE, { keepAudioSessionActive: true, updateInterval: 5000 });
      player.loop = true;
    }
    if (player.playing) return;
    player.volume = VOLUME;
    player.play();
  } catch {
    // Musik ist Bonus – Spiel läuft weiter.
  }
}

/** Musik spielen bzw. weiterlaufen lassen (kein Neustart, kein zweites Stück). */
export function playMusic(_where: Track) {
  wanted = true;
  if (enabled) start();
}

/** Schalter „Musik“: sofort still bzw. weiterspielen. */
export function setMusicEnabled(value: boolean) {
  enabled = value;
  if (!value) player?.pause();
  else if (wanted) start();
}

// Browser spielen erst nach dem ersten Antippen – dann nachholen
if (Platform.OS === "web" && typeof document !== "undefined") {
  document.addEventListener("pointerdown", () => {
    if (enabled && wanted) start();
  });
}

/** Einstellung neu einlesen (beim Start von Menü bzw. Runde). */
export async function refreshMusicSetting() {
  setMusicEnabled(await getBoolean(StorageKeys.MUSIC_ENABLED, true));
}
