// Datei: scripts/generate-music.mjs
// Hintergrundmusik per Synthese: eine fröhliche, flotte Schleife (eigene
// Melodie) in C-Dur wie die Effekte – läuft in Menü und Runden durch
// (utils/music.ts). WAV, 22,05 kHz, mono.
// Aufruf:  node scripts/generate-music.mjs
//
// Aufbau (140 BPM, 16 Takte): Teil A (Takt 1–8) und Teil B (9–16) mit
// Melodie (Puls-Synth mit Vibrato), springendem Oktav-Bass, Akkord-Tupfern
// auf den Nachschlägen, Schlagzeug (Bassdrum, Snare, Hi-Hat) und am Ende der
// fröhlichen Wendung As – B – C zurück zum Anfang.
//
// Nahtlos: Die Schleife wird zweimal hintereinander gespielt und mit Hall
// gerechnet; gespeichert wird die zweite Runde – so klingt der Hall vom
// Ende in den Anfang hinein, und beim Wiederholen gibt es keinen Knacks.

import { mkdirSync, readdirSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { createSynth } from "./synth.mjs";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "sounds", "music");
mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(OUT)) if (f.endsWith(".wav")) unlinkSync(join(OUT, f));

const { RATE, TAU, noise, partial, mallet, bell, reverb, write } = createSynth({ rate: 22050, out: OUT });

/** Halbtöne → Frequenz (C4 = 0). */
const note = (semi) => 261.63 * 2 ** (semi / 12);
const NYQ = RATE * 0.42;

/** Ton aus Obertönen (`harm(k)` = Lautstärke des k-ten), mit Hüllkurve und
 *  verzögertem Vibrato; Obertöne über der Grenze fallen weg (kein Klirren). */
function tone(out, { start, f, dur, vol, harm, maxK = 16, attack = 0.008, decay = 0.2, sustain = 0.6, release = 0.06, vib = 0, detune = 0 }) {
  const ks = [];
  for (let k = 1; k <= maxK && f * k < NYQ; k++) {
    const a = harm(k);
    if (a) ks.push([k, a]);
  }
  const s0 = Math.round(start * RATE);
  const n = Math.round((dur + release * 5) * RATE);
  const phases = ks.map(() => 0);
  const ph2 = ks.map(() => 0);
  for (let i = 0; i < n && s0 + i < out.length; i++) {
    const t = i / RATE;
    let env = t < attack ? t / attack : sustain + (1 - sustain) * Math.exp(-(t - attack) / decay);
    if (t > dur) env *= Math.exp(-(t - dur) / release);
    const wob = vib && t > 0.16 ? 1 + vib * Math.min((t - 0.16) / 0.15, 1) * Math.sin(TAU * 5.6 * t) : 1;
    let v = 0;
    for (let j = 0; j < ks.length; j++) {
      const [k, a] = ks[j];
      phases[j] += (TAU * f * k * wob) / RATE;
      v += Math.sin(phases[j]) * a;
      if (detune) {
        ph2[j] += (TAU * f * (1 + detune) * k * wob) / RATE;
        v += Math.sin(ph2[j]) * a * 0.6;
      }
    }
    out[s0 + i] += v * vol * env;
  }
}

// Klangfarben
const PULSE = (k) => (Math.sin(Math.PI * k * 0.3) / k) * k ** -0.35; // weicher Puls
const SAW = (k) => 1 / k;
const ORGAN = (k) => [0, 1, 0.55, 0.3, 0.18, 0, 0.08][k] ?? 0;

/** Melodie: Puls-Synth, leicht verdoppelt (wärmer), mit Vibrato. */
const lead = (out, start, semi, beats, beat, vol = 0.11) =>
  tone(out, { start, f: note(semi), dur: beats * beat * 0.92, vol, harm: PULSE, maxK: 12, decay: 0.25, sustain: 0.7, vib: 0.007, detune: 0.004 });

/** Bass: kurzer, gezupfter Sägezahn. */
const bass = (out, start, semi, beat, vol = 0.16) =>
  tone(out, { start, f: note(semi - 24), dur: beat * 0.42, vol, harm: SAW, maxK: 10, attack: 0.004, decay: 0.09, sustain: 0.35, release: 0.03 });

/** Akkord-Tupfer (Orgel), kurz auf dem Nachschlag. */
const stab = (out, start, semis, beat, vol = 0.045) => {
  for (const s of semis) tone(out, { start, f: note(s), dur: beat * 0.3, vol, harm: ORGAN, attack: 0.004, decay: 0.06, sustain: 0.4, release: 0.03 });
};

/** Hell gefiltertes Rauschen (Hi-Hat, Snare-Teppich). */
function hiss(out, { start, vol, decay }) {
  const s0 = Math.round(start * RATE);
  const n = Math.round(decay * 6 * RATE);
  let low = 0;
  for (let i = 0; i < n && s0 + i < out.length; i++) {
    const x = noise();
    low += 0.35 * (x - low);
    out[s0 + i] += (x - low) * vol * Math.exp(-i / RATE / decay);
  }
}

const kick = (out, start, vol = 0.42) => {
  partial(out, { start, f: 48, vol, decay: 0.13, glide: 110, glideTime: 0.035, attack: 0.002 });
  mallet(out, { start, vol: vol * 0.25, dur: 0.006, bright: 0.5 });
};
const snare = (out, start, vol = 0.22) => {
  partial(out, { start, f: 190, vol: vol * 0.7, decay: 0.05, glide: 40, glideTime: 0.02 });
  hiss(out, { start, vol, decay: 0.07 });
};
const hat = (out, start, vol = 0.05, open = false) => hiss(out, { start, vol, decay: open ? 0.09 : 0.018 });

// Akkorde je Takt (Halbtöne über C4, Grundton zuerst); zwei je Takt als [a, b]
const C = [0, 4, 7], Am = [-3, 0, 4], F = [-7, -3, 0], G = [-5, -1, 2], Dm = [-10, -7, -3];
const Em = [-8, -5, -1], Ab = [-4, 0, 3], Bb = [-2, 2, 5];
const BARS = [C, Am, F, G, C, Am, [Dm, G], C, F, G, Em, Am, F, G, Ab, Bb];

// Melodie: je Takt [Schlag, Halbton (C5 = 12), Dauer in Schlägen]
const MELODY = [
  [[0, 7, 0.5], [0.5, 12, 0.5], [1, 16, 0.5], [1.5, 19, 1.5], [3, 16, 0.5], [3.5, 19, 0.5]],
  [[0, 21, 1], [1, 19, 0.5], [1.5, 16, 1], [2.5, 12, 0.5], [3, 16, 1]],
  [[0, 17, 0.5], [0.5, 16, 0.5], [1, 17, 0.5], [1.5, 21, 1.5], [3, 19, 0.5], [3.5, 17, 0.5]],
  [[0, 19, 1.5], [1.5, 14, 0.5], [2, 11, 0.5], [2.5, 14, 0.5], [3, 7, 1]],
  [[0, 7, 0.5], [0.5, 12, 0.5], [1, 16, 0.5], [1.5, 19, 1.5], [3, 16, 0.5], [3.5, 19, 0.5]],
  [[0, 21, 0.5], [0.5, 24, 1], [1.5, 21, 0.5], [2, 19, 1], [3, 16, 0.5], [3.5, 19, 0.5]],
  [[0, 17, 0.5], [0.5, 21, 0.5], [1, 24, 1], [2, 23, 0.5], [2.5, 21, 0.5], [3, 19, 0.5], [3.5, 17, 0.5]],
  [[0, 16, 1.5], [1.5, 12, 0.5], [2, 16, 0.5], [2.5, 19, 1.5]],
  [[0, 21, 0.5], [0.5, 21, 0.5], [1, 24, 0.5], [1.5, 21, 1], [2.5, 17, 0.5], [3, 21, 1]],
  [[0, 19, 0.5], [0.5, 19, 0.5], [1, 23, 0.5], [1.5, 19, 1], [2.5, 14, 0.5], [3, 19, 1]],
  [[0, 16, 0.5], [0.5, 19, 0.5], [1, 23, 1], [2, 19, 0.5], [2.5, 16, 0.5], [3, 11, 1]],
  [[0, 12, 0.5], [0.5, 16, 0.5], [1, 21, 1.5], [2.5, 19, 0.5], [3, 16, 0.5], [3.5, 12, 0.5]],
  [[0, 17, 1], [1, 21, 0.5], [1.5, 24, 1.5], [3, 26, 0.5], [3.5, 24, 0.5]],
  [[0, 23, 1], [1, 19, 0.5], [1.5, 23, 0.5], [2, 26, 1.5], [3.5, 23, 0.5]],
  [[0, 15, 0.5], [0.5, 20, 0.5], [1, 24, 1], [2, 20, 0.5], [2.5, 24, 1.5]],
  [[0, 22, 1], [1, 17, 0.5], [1.5, 22, 0.5], [2, 26, 1.5]],
];

/** Akkord eines Takts zum Schlag b (bei zwei Akkorden: zweite Hälfte = b). */
const chordAt = (bar, b) => {
  const c = BARS[bar];
  return Array.isArray(c[0]) ? c[b < 2 ? 0 : 1] : c;
};

function render(name, { bpm, room, level, play }) {
  const beat = 60 / bpm;
  const loop = BARS.length * 4 * beat;
  const twice = new Float32Array(Math.round(loop * 2 * RATE));
  for (const offset of [0, loop]) play(twice, { offset, beat });
  const wet = reverb(twice, { mix: room, size: 1.2, damp: 0.4 });
  const one = wet.slice(Math.round(loop * RATE), Math.round(loop * RATE) + Math.round(loop * RATE));
  write(name, one, { level, loop: true });
}

render("menu", {
  bpm: 140,
  room: 0.16,
  level: 0.72,
  play(out, { offset, beat }) {
    BARS.forEach((_, bar) => {
      const t0 = offset + bar * 4 * beat;
      const partB = bar >= 8;
      // Schlagzeug: Bassdrum 1 + 3 (+ „und“ von 2), Snare 2 + 4, Hi-Hat in Achteln
      for (let b = 0; b < 4; b++) {
        if (b % 2 === 0) kick(out, t0 + b * beat);
        else snare(out, t0 + b * beat);
        hat(out, t0 + b * beat, 0.035);
        hat(out, t0 + (b + 0.5) * beat, 0.05, b === 3);
      }
      kick(out, t0 + 2.5 * beat, 0.26);
      if (bar === 15) for (let s = 0; s < 4; s++) snare(out, t0 + (3 + s / 4) * beat, 0.1 + s * 0.04); // Wirbel zum Anfang
      if (bar === 0 || bar === 8) hiss(out, { start: t0, vol: 0.09, decay: 0.5 }); // Becken
      // Bass: springt zwischen Grundton und Oktave, in Achteln
      for (let e = 0; e < 8; e++) {
        const c = chordAt(bar, e / 2);
        const semi = e % 2 ? c[0] + 12 : e === 6 ? c[2] - 12 : c[0];
        bass(out, t0 + (e * beat) / 2, semi, beat, e % 2 ? 0.12 : 0.17);
      }
      // Akkord-Tupfer auf jedem „und“
      for (let b = 0; b < 4; b++) stab(out, t0 + (b + 0.5) * beat, chordAt(bar, b).map((s) => s + 12), beat);
      // Melodie (Teil B etwas präsenter, mit Glöckchen-Funkeln eine Oktave höher)
      for (const [at, semi, len] of MELODY[bar]) {
        lead(out, t0 + at * beat, semi, len, beat, partB ? 0.12 : 0.105);
        if (partB) bell(out, { start: t0 + at * beat, f: note(semi + 12), vol: 0.025, decay: 0.18 });
      }
    });
  },
});
