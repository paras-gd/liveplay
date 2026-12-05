// Builds the violin sounds in public/sounds/violin from a real solo violin:
// the bowed, vibrato notes of Versilian Studios' VSCO 2 Community Edition,
// dedicated to the public domain (CC0):
// https://github.com/sgossner/VSCO-2-CE
//
// The violinist played one long note every three or four semitones, softly
// and loudly. The app plays the nearest one slightly faster or slower for the
// notes in between, and picks soft or loud by how hard you bow. For each
// recording:
//
//   1. Mix the two microphones to mono and keep the first 6 seconds. The app
//      loops the middle of the note for as long as you keep bowing.
//   2. Tune it exactly, by measuring its average pitch and resampling.
//   3. Even out the volume: every note, soft or loud, gets the same sustained
//      level. The bow sets the volume in the app; the recording only brings
//      the tone, which really is different when a violinist plays softly.
//
// You only need this to rebuild the sounds; the MP3s are already in the repo.
// Requires ffmpeg on your PATH. Run: node scripts/make-violin-samples.mjs

import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CACHE, cents, download, encodeMp3, measurePitch, midiToHz, noteToMidi, peak, readWav,
  requireFfmpeg, resample, rms, writeWav,
} from './lib/samples.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'sounds', 'violin');
const COMMIT = '440300901dfe9275fd84e0b7763af1f8443ae62e';
const RAW = `https://raw.githubusercontent.com/sgossner/VSCO-2-CE/${COMMIT}/Strings/Solo%20Violin/Arco%20Vib`;
const NOTES = ['G3', 'A3', 'C4', 'E4', 'G4', 'A4', 'C5', 'E5', 'G5', 'A5', 'C6', 'E6'];
const LAYERS = { soft: 'p', loud: 'f' };

const KEEP_SECONDS = 6;
const FADE_SECONDS = 0.1;
// The steady part of each note, after the bow has bitten
const SUSTAIN = [1, 5];

async function main() {
  requireFfmpeg();
  const notes = [];
  for (const name of NOTES) {
    const midi = noteToMidi(name);
    for (const [layer, mark] of Object.entries(LAYERS)) {
      const file = `LLVln_ArcoVib_${name}_${mark}.wav`;
      const local = await download(`${RAW}/${file}`, join(CACHE, 'vsco-violin', file));
      const { rate, channels } = readWav(local);
      const mono = channels[0].map((s, i) => (s + (channels[1]?.[i] ?? s)) / 2);
      const hz = measurePitch(mono, rate, midiToHz(midi), ...SUSTAIN);
      const tuned = resample(mono, midiToHz(midi) / hz).slice(0, KEEP_SECONDS * rate);
      const fade = FADE_SECONDS * rate;
      for (let i = 0; i < fade; i++) tuned[tuned.length - 1 - i] *= i / fade;
      const gain = 0.1 / rms(tuned, rate, ...SUSTAIN);
      notes.push({
        out: `${name}-${layer}`,
        rate,
        samples: tuned.map((s) => s * gain),
        off: cents(hz, midiToHz(midi)),
        boost: 20 * Math.log10(gain),
      });
    }
  }

  // One gain for all, so the loudest peak sits at -1 dB
  const overall = 10 ** (-1 / 20) / Math.max(...notes.map((n) => peak(n.samples)));
  for (const note of notes) {
    const wav = join(CACHE, 'vsco-violin', 'out', `${note.out}.wav`);
    writeWav(wav, note.rate, note.samples.map((s) => s * overall));
    encodeMp3(wav, join(OUT, `${note.out}.mp3`), 4);
    console.log(
      `  ${note.out}.mp3`.padEnd(18),
      `retuned ${(-note.off).toFixed(1).padStart(5)} cents, level ${note.boost.toFixed(1).padStart(5)} dB`,
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
