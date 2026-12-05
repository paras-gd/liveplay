// Shared helpers for the scripts that turn public-domain recordings into the
// small MP3s in public/sounds: download, read and write WAV files, measure
// pitch and loudness, retune, and encode with ffmpeg.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

// Downloads are kept in your temp folder, so running a script again doesn't
// fetch them again. Delete the folder whenever you like.
export const CACHE = join(tmpdir(), 'liveplay-samples');

export async function download(url, local) {
  if (existsSync(local)) return local;
  mkdirSync(dirname(local), { recursive: true });
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  writeFileSync(local, Buffer.from(await response.arrayBuffer()));
  return local;
}

// Runs ffmpeg and returns its log (ffmpeg writes its messages to stderr).
export function ffmpeg(args) {
  const result = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', ...args], { encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`ffmpeg failed:\n${result.stderr.slice(-800)}`);
  return result.stderr;
}

export function requireFfmpeg() {
  try {
    ffmpeg(['-version']);
  } catch {
    console.error('ffmpeg was not found. Install it (for example: winget install Gyan.FFmpeg) and try again.');
    process.exit(1);
  }
}

// Reads a 16- or 24-bit PCM WAV file: its sample rate, one Float32Array per channel,
// and any loop points stored in it (as [start, end] sample positions).
export function readWav(path) {
  const bytes = readFileSync(path);
  let rate = 0;
  let channels = 0;
  let bytesPer = 2;
  let data = null;
  const loops = [];
  for (let p = 12; p + 8 <= bytes.length; ) {
    const id = bytes.toString('ascii', p, p + 4);
    const size = bytes.readUInt32LE(p + 4);
    const body = p + 8;
    if (id === 'fmt ') {
      channels = bytes.readUInt16LE(body + 2);
      rate = bytes.readUInt32LE(body + 4);
      const bits = bytes.readUInt16LE(body + 14);
      if (bits !== 16 && bits !== 24) throw new Error(`${path}: expected 16- or 24-bit samples, got ${bits}`);
      bytesPer = bits / 8;
    } else if (id === 'data') {
      data = { at: body, frames: size / (bytesPer * channels) };
    } else if (id === 'smpl') {
      const count = bytes.readUInt32LE(body + 28);
      for (let i = 0; i < count; i++) {
        const loop = body + 36 + i * 24;
        loops.push([bytes.readUInt32LE(loop + 8), bytes.readUInt32LE(loop + 12)]);
      }
    }
    p = body + size + (size & 1);
  }
  const out = Array.from({ length: channels }, () => new Float32Array(data.frames));
  for (let i = 0; i < data.frames; i++) {
    for (let c = 0; c < channels; c++) {
      const at = data.at + (i * channels + c) * bytesPer;
      out[c][i] = bytesPer === 2 ? bytes.readInt16LE(at) / 32768 : bytes.readIntLE(at, 3) / 8388608;
    }
  }
  return { rate, channels: out, loops };
}

// Writes mono 16-bit PCM.
export function writeWav(path, rate, samples) {
  const bytes = Buffer.alloc(44 + samples.length * 2);
  bytes.write('RIFF', 0, 'ascii');
  bytes.writeUInt32LE(36 + samples.length * 2, 4);
  bytes.write('WAVEfmt ', 8, 'ascii');
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20); // PCM
  bytes.writeUInt16LE(1, 22); // mono
  bytes.writeUInt32LE(rate, 24);
  bytes.writeUInt32LE(rate * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36, 'ascii');
  bytes.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) => {
    bytes.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), 44 + i * 2);
  });
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes);
}

export function encodeMp3(wavPath, mp3Path, quality = 5) {
  mkdirSync(dirname(mp3Path), { recursive: true });
  ffmpeg(['-y', '-i', wavPath, '-c:a', 'libmp3lame', '-q:a', String(quality), mp3Path]);
}

export const midiToHz = (midi) => 440 * 2 ** ((midi - 69) / 12);

const NAMES = { C: 0, Db: 1, D: 2, Eb: 3, E: 4, F: 5, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
// 'Bb3' → 58
export function noteToMidi(name) {
  const [, letter, octave] = /^([A-G]b?)(\d)$/.exec(name);
  return 12 * (Number(octave) + 1) + NAMES[letter];
}

// Root-mean-square level between two times (seconds).
export function rms(samples, rate, from, to) {
  const a = Math.floor(from * rate);
  const b = Math.min(samples.length, Math.floor(to * rate));
  let sum = 0;
  for (let i = a; i < b; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / Math.max(1, b - a));
}

export function peak(samples) {
  let max = 0;
  for (const s of samples) max = Math.max(max, Math.abs(s));
  return max;
}

export const toDb = (value) => 20 * Math.log10(value);

// The pitch of a note we already know roughly, from the frequency of its
// lowest partial (the fundamental), as a guitar tuner measures it.
//
// We measure how strong the sound is at every cent within a semitone and a
// half of the expected pitch (a Fourier transform of just that narrow band),
// between `from` and `to` seconds. The strongest frequency is the pitch. A
// violinist's vibrato spreads it into a hump, so we take the hump's centre of
// mass: the average pitch the vibrato swings around.
//
// (A first version compared the sound with a delayed copy of itself, which
// read real strings about 10 cents sharp: their higher partials are slightly
// sharp, and that method listens to all of them.)
export function measurePitch(samples, rate, expectedHz, from, to) {
  const a = Math.floor(from * rate);
  const b = Math.min(samples.length, Math.floor(to * rate));
  const n = b - a;
  const windowed = new Float32Array(n);
  for (let i = 0; i < n; i++) windowed[i] = samples[a + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)));

  const power = [];
  for (let c = -150; c <= 150; c++) {
    const w = (2 * Math.PI * expectedHz * 2 ** (c / 1200)) / rate;
    let re = 0;
    let im = 0;
    // Rotate a unit vector instead of calling cos/sin for every sample
    const [stepRe, stepIm] = [Math.cos(w), Math.sin(w)];
    let [rotRe, rotIm] = [1, 0];
    for (let i = 0; i < n; i++) {
      re += windowed[i] * rotRe;
      im += windowed[i] * rotIm;
      [rotRe, rotIm] = [rotRe * stepRe - rotIm * stepIm, rotRe * stepIm + rotIm * stepRe];
    }
    power.push(re * re + im * im);
  }
  const top = power.indexOf(Math.max(...power));
  let weight = 0;
  let sum = 0;
  for (let i = Math.max(0, top - 80); i <= Math.min(power.length - 1, top + 80); i++) {
    weight += power[i];
    sum += power[i] * (i - 150);
  }
  return expectedHz * 2 ** (sum / weight / 1200);
}

export const cents = (hz, targetHz) => 1200 * Math.log2(hz / targetHz);

// Plays the recording `ratio` times faster (higher, and shorter by the same
// amount), with smooth 4-point interpolation between samples.
export function resample(samples, ratio) {
  const out = new Float32Array(Math.floor((samples.length - 3) / ratio));
  const at = (i) => samples[Math.max(0, Math.min(samples.length - 1, i))];
  for (let n = 0; n < out.length; n++) {
    const x = n * ratio;
    const i = Math.floor(x);
    const t = x - i;
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    out[n] =
      p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  }
  return out;
}
