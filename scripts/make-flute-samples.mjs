// Builds the flute sounds in public/sounds/flute from a real flute: the
// sustained, vibrato notes of Versilian Studios' VSCO 2 Community Edition,
// dedicated to the public domain (CC0):
// https://github.com/sgossner/VSCO-2-CE
//
// The flautist played one long note every three to five semitones, from
// middle C to the top of the flute's range. The app plays the nearest one
// slightly faster or slower for the notes in between. For each recording:
//
//   1. Mix the two microphones to mono and keep the steady part, up to 6 s.
//      The app loops the middle of the note for as long as you keep blowing.
//   2. Tune it exactly, by measuring its average pitch and resampling.
//   3. Give every note the same sustained level. Your breath sets the volume
//      in the app.
//
// Careful: the files are named one octave low. "C3" is really middle C (C4):
// some manufacturers call middle C "C3". Measuring the pitch showed it.
//
// You only need this to rebuild the sounds; the MP3s are already in the repo.
// Requires ffmpeg on your PATH. Run: node scripts/make-flute-samples.mjs

import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CACHE, cents, download, encodeMp3, measurePitch, midiToHz, noteToMidi, peak, readWav,
  requireFfmpeg, resample, rms, writeWav,
} from './lib/samples.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'sounds', 'flute');
const COMMIT = '440300901dfe9275fd84e0b7763af1f8443ae62e';
const RAW = `https://raw.githubusercontent.com/sgossner/VSCO-2-CE/${COMMIT}/Woodwinds/Flute/susvib`;
// File name → the note it really is
const NOTES = {
  C3: 'C4', E3: 'E4', A3: 'A4', C4: 'C5', E4: 'E5',
  A4: 'A5', C5: 'C6', E5: 'E6', A5: 'A6', C6: 'C7',
};

const MAX_SECONDS = 6;
const FADE_SECONDS = 0.1;

// Where the held note ends: the first 0.1 s window after 1 s that is more
// than 6 dB quieter than the note's steady level.
function steadyEnd(samples, rate) {
  const steady = rms(samples, rate, 0.5, 3);
  for (let t = 1; t + 0.1 < samples.length / rate; t += 0.1) {
    if (rms(samples, rate, t, t + 0.1) < steady / 2) return t;
  }
  return samples.length / rate;
}

async function main() {
  requireFfmpeg();
  const notes = [];
  for (const [fileNote, name] of Object.entries(NOTES)) {
    const midi = noteToMidi(name);
    const file = `LDFlute_susvib_${fileNote}_v1_1.wav`;
    const local = await download(`${RAW}/${file}`, join(CACHE, 'vsco-flute', file));
    const { rate, channels } = readWav(local);
    const mono = channels[0].map((s, i) => (s + (channels[1]?.[i] ?? s)) / 2);
    const end = Math.min(MAX_SECONDS, steadyEnd(mono, rate) - 0.05);
    const hz = measurePitch(mono, rate, midiToHz(midi), 0.5, Math.min(end, 4));
    const tuned = resample(mono, midiToHz(midi) / hz).slice(0, Math.floor(end * rate));
    const fade = FADE_SECONDS * rate;
    for (let i = 0; i < fade; i++) tuned[tuned.length - 1 - i] *= i / fade;
    const gain = 0.1 / rms(tuned, rate, 0.5, end - 0.3);
    notes.push({ name, rate, samples: tuned.map((s) => s * gain), off: cents(hz, midiToHz(midi)), end });
  }

  // One gain for all, so the loudest peak sits at -1 dB
  const overall = 10 ** (-1 / 20) / Math.max(...notes.map((n) => peak(n.samples)));
  for (const note of notes) {
    const wav = join(CACHE, 'vsco-flute', 'out', `${note.name}.wav`);
    writeWav(wav, note.rate, note.samples.map((s) => s * overall));
    encodeMp3(wav, join(OUT, `${note.name}.mp3`), 4);
    console.log(
      `  ${note.name}.mp3`.padEnd(12),
      `${note.end.toFixed(1)} s, retuned ${(-note.off).toFixed(1).padStart(5)} cents`,
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
