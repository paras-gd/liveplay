// Builds the acoustic guitar sounds in public/sounds/acoustic from a real
// steel-string guitar: a 2017 Martin HD28 recorded by Jeff Learman for the
// Discord SFZ GM bank, dedicated to the public domain (CC0):
// https://github.com/sfzinstruments/Discord-SFZ-GM-Bank
//
// One note was recorded every three semitones; the app plays the nearest one
// slightly faster or slower for the notes in between. For each recording:
//
//   1. Let it ring longer. The files are short and end in a tiny loop that a
//      sampler repeats while fading out. We do that here instead: repeat the
//      loop, continuing the string's own fade.
//   2. Tune it exactly, by measuring its pitch and resampling.
//   3. Even out the volume between notes, and save a small mono MP3.
//
// You only need this to rebuild the sounds; the MP3s are already in the repo.
// Requires ffmpeg on your PATH. Run: node scripts/make-guitar-samples.mjs

import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CACHE, cents, download, encodeMp3, measurePitch, midiToHz, noteToMidi, peak, readWav,
  requireFfmpeg, resample, rms, toDb, writeWav,
} from './lib/samples.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'sounds', 'acoustic');
const COMMIT = '7a9c478fe331f94f246d33332f0adedb25bbbe27';
const RAW = `https://raw.githubusercontent.com/sfzinstruments/Discord-SFZ-GM-Bank/${COMMIT}/Discord%20GM/Melodic/026-Acoustic%20Guitar%20(steel)`;
const NOTES = ['E2', 'G2', 'Bb2', 'Db3', 'E3', 'G3', 'Bb3', 'Db4', 'E4', 'Ab4', 'B4', 'D5', 'F5'];

const MAX_SECONDS = 5;
const FADE_SECONDS = 0.15;

// How fast the string was fading (dB per second) over the last second before
// its loop, so the extended tail carries on at the same rate.
function fadeRate(samples, rate, until) {
  const points = [];
  for (let t = Math.max(0.2, until - 1); t + 0.1 <= until; t += 0.1) {
    points.push([t, toDb(rms(samples, rate, t, t + 0.1) || 1e-6)]);
  }
  const meanT = points.reduce((s, [t]) => s + t, 0) / points.length;
  const meanDb = points.reduce((s, [, db]) => s + db, 0) / points.length;
  const slope =
    points.reduce((s, [t, db]) => s + (t - meanT) * (db - meanDb), 0) /
    points.reduce((s, [t]) => s + (t - meanT) ** 2, 0);
  return Math.min(-4, Math.max(-30, slope));
}

function extend(samples, rate, [loopStart, loopEnd]) {
  const dbPerSecond = fadeRate(samples, rate, loopStart / rate);
  // Ring until 50 dB below the start of the loop, at most MAX_SECONDS
  const seconds = Math.min(MAX_SECONDS, loopStart / rate + 50 / -dbPerSecond);
  const out = new Float32Array(Math.floor(seconds * rate));
  for (let i = 0; i < out.length; i++) {
    const from = i < loopEnd ? i : loopStart + ((i - loopEnd) % (loopEnd - loopStart));
    const t = (i - loopStart) / rate;
    const fade = t > 0 ? 10 ** ((dbPerSecond * t) / 20) : 1;
    const end = Math.min(1, (out.length - i) / (FADE_SECONDS * rate));
    out[i] = samples[from] * fade * end;
  }
  return { out, dbPerSecond };
}

async function main() {
  requireFfmpeg();
  const notes = [];
  for (const name of NOTES) {
    const midi = noteToMidi(name);
    const file = `MartinGM2_${String(midi).padStart(3, '0')}_${name.length === 2 ? '_' : ''}${name}_1.wav`;
    const local = await download(`${RAW}/${file}`, join(CACHE, 'martin-guitar', file));
    const { rate, channels, loops } = readWav(local);
    const { out, dbPerSecond } = extend(channels[0], rate, loops[0]);
    const hz = measurePitch(out, rate, midiToHz(midi), 0.3, 1.2);
    const tuned = resample(out, midiToHz(midi) / hz);
    notes.push({ name, rate, tuned, off: cents(hz, midiToHz(midi)), dbPerSecond });
  }

  // Same loudness for every note over its first 0.4 s, then one gain for all
  // so the loudest peak sits at -1 dB.
  const target = 0.1;
  for (const note of notes) {
    const gain = target / rms(note.tuned, note.rate, 0.01, 0.4);
    note.tuned = note.tuned.map((s) => s * gain);
  }
  const overall = 10 ** (-1 / 20) / Math.max(...notes.map((n) => peak(n.tuned)));
  for (const note of notes) {
    const samples = note.tuned.map((s) => s * overall);
    const wav = join(CACHE, 'martin-guitar', 'out', `${note.name}.wav`);
    writeWav(wav, note.rate, samples);
    encodeMp3(wav, join(OUT, `${note.name}.mp3`), 3);
    console.log(
      `  ${note.name}.mp3  ${(samples.length / note.rate).toFixed(1)} s, ` +
        `retuned ${(-note.off).toFixed(1)} cents, fades ${note.dbPerSecond.toFixed(1)} dB/s`,
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
