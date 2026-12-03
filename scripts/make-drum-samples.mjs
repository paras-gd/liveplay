// Builds the drum sounds in public/sounds/drums from Virtuosity Drums, a
// public-domain (CC0) acoustic kit by Versilian Studios and Karoryfer Samples:
// https://github.com/sfzinstruments/virtuosity_drums
//
// The kit was recorded with several microphones at once. For each drum we
// take three strengths (soft, medium, hard), mix the kick mic, snare mic and
// overhead mics the way the kit's own "full kit" preset does, trim the tail,
// and save a small MP3.
//
// You only need this to rebuild the sounds; the MP3s are already in the repo.
// Requires ffmpeg on your PATH. Run: node scripts/make-drum-samples.mjs

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, '.cache', 'virtuosity-drums');
const OUT = join(ROOT, 'public', 'sounds', 'drums');
// A fixed version of the kit, so the files come out the same every time.
const COMMIT = '9f04cf9a734527edfbb0a4eee1f674e45bbf71bc';
const RAW = `https://raw.githubusercontent.com/sfzinstruments/virtuosity_drums/${COMMIT}/Samples`;

// name: [folder, articulation, velocity layers (soft → hard), has round robins,
//        seconds to keep, mic mix]
const CLOSE_KICK = { kickmic: 1, snaremic: 0.35, oh: 0.7 };
const CLOSE_SNARE = { kickmic: 0.3, snaremic: 1, oh: 0.7 };
const OVERHEAD = { kickmic: 0.3, snaremic: 0.3, oh: 1 };
const DRUMS = {
  kick: ['kick', 'kick_snoff', [2, 3, 4], true, 1.0, CLOSE_KICK],
  snare: ['snare', 'snare_center', [12, 24, 34], false, 1.0, CLOSE_SNARE],
  hihat: ['hh', 'hh_closed', [2, 3, 4], true, 0.6, OVERHEAD],
  crash: ['crash', 'crash_crash', [1, 2, 3], true, 3.5, OVERHEAD],
  ride: ['ride', 'ride_ride', [1, 2, 3], true, 2.8, OVERHEAD],
  'tom-high': ['htom', 'htom_center', [6, 11, 16], false, 1.6, OVERHEAD],
  'tom-low': ['ltom', 'ltom_center', [6, 11, 16], false, 2.0, OVERHEAD],
};
const MICS = ['kickmic', 'snaremic', 'oh'];

async function download(mic, folder, file) {
  const local = join(CACHE, mic, file);
  if (existsSync(local)) return local;
  mkdirSync(dirname(local), { recursive: true });
  const response = await fetch(`${RAW}/${mic}/${folder}/${file}`);
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
  writeFileSync(local, Buffer.from(await response.arrayBuffer()));
  return local;
}

// ffmpeg filter that mixes the three mics, keeps `seconds` and fades out the
// last 40% so the tail doesn't cut off abruptly.
function mixFilter(mix, seconds, gainDb) {
  const inputs = MICS.map(
    (mic, i) => `[${i}:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=${mix[mic]}[m${i}]`,
  );
  const fade = (seconds * 0.4).toFixed(2);
  return (
    `${inputs.join(';')};[m0][m1][m2]amix=inputs=3:normalize=0:duration=longest,` +
    `atrim=0:${seconds},afade=t=out:st=${(seconds - fade).toFixed(2)}:d=${fade},volume=${gainDb}dB`
  );
}

// Runs ffmpeg and returns its log (ffmpeg writes its messages to stderr).
function ffmpeg(args) {
  const result = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', ...args], { encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`ffmpeg failed:\n${result.stderr.slice(-800)}`);
  return result.stderr;
}

// Loudest peak of the mixed sound, in dB.
function peakDb(files, mix, seconds) {
  const log = ffmpeg([
    ...files.flatMap((f) => ['-i', f]),
    '-filter_complex',
    `${mixFilter(mix, seconds, 0)},volumedetect`,
    '-f',
    'null',
    '-',
  ]);
  return Number(/max_volume: (-?[\d.]+) dB/.exec(log)[1]);
}

async function main() {
  try {
    ffmpeg(['-version']);
  } catch {
    console.error('ffmpeg was not found. Install it (for example: winget install Gyan.FFmpeg) and try again.');
    process.exit(1);
  }
  mkdirSync(OUT, { recursive: true });

  for (const [name, [folder, articulation, layers, roundRobin, seconds, mix]] of Object.entries(DRUMS)) {
    const layerFiles = [];
    for (const vl of layers) {
      const file = (mic) => `${mic}_${articulation}_vl${vl}${roundRobin ? '_rr1' : ''}.flac`;
      layerFiles.push(await Promise.all(MICS.map((mic) => download(mic, folder, file(mic)))));
    }

    // Set the volume from the hardest hit (peak at -1 dB) and use the same
    // gain for all three layers, so soft hits stay softer than hard ones.
    const gainDb = -1 - peakDb(layerFiles[layerFiles.length - 1], mix, seconds);

    layerFiles.forEach((files, i) => {
      const out = join(OUT, `${name}-${i + 1}.mp3`);
      ffmpeg([
        '-y',
        ...files.flatMap((f) => ['-i', f]),
        '-filter_complex',
        mixFilter(mix, seconds, gainDb.toFixed(2)),
        '-c:a',
        'libmp3lame',
        '-q:a',
        '4',
        out,
      ]);
      console.log(`  ${name}-${i + 1}.mp3`);
    });
  }
  console.log(`Done: ${OUT}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
