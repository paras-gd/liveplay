// Builds the electric guitar sounds in public/sounds/electric from a real
// electric guitar: an Epiphone "Emily the Strange" played and recorded by
// D. Smolken for Karoryfer Samples' Emilyguitar, dedicated to the public
// domain (CC0): https://github.com/sfzinstruments/karoryfer.emilyguitar
//
// The guitar was recorded "direct": straight from its pickups, with no amp.
// That's what we want, because LivePlay has its own amp (drive, tone stack,
// cabinet), and an amp's sound recorded into the files couldn't be undone.
//
// One note was recorded every three semitones, from low E up; the app plays
// the nearest one slightly faster or slower for the notes in between. Each
// note was picked at four strengths; we take two of them:
//   soft   (the library's "mf")  for gentle strums
//   hard   (the library's "f")   for hard ones, with a sharper pick attack
//
// For each recording:
//   1. Tune it exactly, by measuring its pitch and resampling.
//   2. Fade out the last 0.4 s, so notes still ringing at the end of the
//      file don't stop with a click.
//   3. Even out the volume between notes, and save a small mono MP3.
//
// You only need this to rebuild the sounds; the MP3s are already in the repo.
// Requires ffmpeg on your PATH. Run: node scripts/make-electric-samples.mjs

import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CACHE, cents, download, encodeMp3, measurePitch, midiToHz, noteToMidi, peak, readWav,
  requireFfmpeg, resample, rms, writeWav,
} from './lib/samples.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'sounds', 'electric');
const COMMIT = 'b4920dc662fd9cad6dcaccdeecffdd91c8725d8c';
const RAW = `https://raw.githubusercontent.com/sfzinstruments/karoryfer.emilyguitar/${COMMIT}/notes`;
const NOTES = ['E2', 'Gb2', 'A2', 'C3', 'Eb3', 'Gb3', 'A3', 'C4', 'Eb4', 'Gb4', 'A4', 'C5', 'Eb5', 'Gb5'];
const LAYERS = { soft: 'mf', hard: 'f' };

const FADE_SECONDS = 0.4;
// The hard layer sits this much louder than the soft one (before the app's
// own velocity scaling), as a harder pick would
const HARD_DB = 3;

async function main() {
  requireFfmpeg();
  const notes = [];
  for (const [layer, dynamic] of Object.entries(LAYERS)) {
    for (const name of NOTES) {
      const midi = noteToMidi(name);
      const file = `${name.toLowerCase()}_${dynamic}_rr1.wav`;
      const local = await download(`${RAW}/${file}`, join(CACHE, 'emily-guitar', file));
      const { rate, channels } = readWav(local);
      const hz = measurePitch(channels[0], rate, midiToHz(midi), 0.3, 1.2);
      const tuned = resample(channels[0], midiToHz(midi) / hz);
      const fade = Math.floor(FADE_SECONDS * rate);
      for (let i = 0; i < fade; i++) tuned[tuned.length - 1 - i] *= i / fade;
      notes.push({ name, layer, rate, tuned, off: cents(hz, midiToHz(midi)) });
    }
  }

  // Same loudness for every note over its first 0.4 s (the hard layer
  // HARD_DB louder), then one gain for all so the loudest peak sits at -1 dB.
  for (const note of notes) {
    const target = 0.1 * (note.layer === 'hard' ? 10 ** (HARD_DB / 20) : 1);
    const gain = target / rms(note.tuned, note.rate, 0.01, 0.4);
    note.tuned = note.tuned.map((s) => s * gain);
  }
  const overall = 10 ** (-1 / 20) / Math.max(...notes.map((n) => peak(n.tuned)));
  for (const note of notes) {
    const samples = note.tuned.map((s) => s * overall);
    const base = `${note.name}-${note.layer}`;
    const wav = join(CACHE, 'emily-guitar', 'out', `${base}.wav`);
    writeWav(wav, note.rate, samples);
    encodeMp3(wav, join(OUT, `${base}.mp3`), 4);
    console.log(
      `  ${base}.mp3  ${(samples.length / note.rate).toFixed(1)} s, retuned ${(-note.off).toFixed(1)} cents`,
    );
  }
  console.log(`Overall gain ${(20 * Math.log10(overall)).toFixed(1)} dB`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
