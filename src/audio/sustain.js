import * as Tone from 'tone';
import { findOnset, loadSamples, nearestRoot } from './samples.js';

// Playing recordings of held notes (a bowed violin, a blown flute) for as
// long as the player keeps going. Shared by the violin and the flute.
//
// The recordings last a few seconds; a note lasts as long as you bow or
// blow. So the player keeps one "voice" (a recording, playing) running and
// moves it around:
//
//   start       a new note from the top of its recording: the bow biting the
//               string, or the flautist's tongue starting the air
//   move        to a new note, sliding there over `glide` seconds, and
//               crossfading to another recording if one is nearer
//   switchLayer crossfade to another recording of the same note (the
//               violin's soft and loud takes)
//   keepGoing   call every frame: near the end of a recording, crossfade back
//               into its middle, so a note can last forever
//   stop        fade the voice out
//
// Notes between the recorded ones play the nearest recording a little faster
// (higher) or slower (lower): two semitones up is 2^(2/12) = 1.12 times
// faster.

const LOOP_CROSSFADE = 0.25; // seconds

const rateFor = (midi, root) => 2 ** ((midi - root) / 12);

// A quarter-sine fade. Two different recordings mixed half and half are
// quieter than either (they partly cancel); this curve makes up for it.
const curve = (from, to) =>
  Array.from({ length: 17 }, (_, i) => from + (to - from) * Math.sin(((i / 16) * Math.PI) / 2));

// Where to start and loop in a recording. Soft ones may swell in slowly, so
// a new note starts where the swell is nearly done.
function analyse(buffer) {
  const data = buffer.getChannelData(0);
  const rate = buffer.sampleRate;
  const step = Math.floor(rate * 0.05);
  const levels = [];
  for (let i = 0; i + step <= data.length; i += step) {
    let sum = 0;
    for (let j = i; j < i + step; j++) sum += data[j] * data[j];
    levels.push(Math.sqrt(sum / step));
  }
  const middle = levels.slice(20, Math.min(100, levels.length - 4)).sort((a, b) => a - b);
  const steady = middle[Math.floor(middle.length / 2)] ?? 0; // median from 1 s on
  const swellDone = Math.max(0, levels.findIndex((l) => l >= steady * 0.5)) * 0.05;
  return {
    attack: Math.max(findOnset(buffer), swellDone - 0.15),
    loopStart: Math.max(1, swellDone + 0.3),
    loopEnd: buffer.duration - 0.2,
  };
}

// folder      in public/sounds
// recordings  { midiNote: 'name' }, e.g. { 69: 'A4' }
// layers      takes of each note, e.g. ['soft', 'loud'] for files named
//             A4-soft.mp3 and A4-loud.mp3; [null] for files named A4.mp3
// output      where voices play into (a Tone node)
export function createSustainPlayer({ folder, recordings, layers = [null], output }) {
  const roots = Object.keys(recordings).map(Number);
  const fileName = (root, layer) => (layer ? `${recordings[root]}-${layer}` : recordings[root]);
  const names = roots.flatMap((root) => layers.map((layer) => fileName(root, layer)));
  const files = loadSamples(folder, names);
  const marks = new Map();
  files.ready.then(() => {
    for (const name of names) marks.set(name, analyse(files.get(name)));
  });
  // Voices are made in the output's own audio context
  const { context } = output;
  let voice = null;

  // Play the recording of `root` from its attack or the middle of the note,
  // at `rate` times its speed, fading in over `fade` seconds.
  function startVoice(root, layer, where, time, fade, rate, destination = output) {
    const name = fileName(root, layer);
    const mark = marks.get(name);
    const offset = where === 'attack' ? mark.attack : mark.loopStart;
    const gain = new Tone.Gain({ context, gain: 0 }).connect(destination);
    const source = new Tone.ToneBufferSource({ context, url: files.get(name), playbackRate: rate });
    source.connect(gain);
    // With a callback set, Tone frees the source once it ends; we free its
    // fader. (Not while rendering offline, where a source "ends" before any
    // sound has been made.)
    source.onended = () => {
      if (!context.isOffline) gain.dispose();
    };
    source.start(time, offset);
    gain.gain.setValueCurveAtTime(curve(0, 1), time, fade);
    // `position` tracks where we are in the recording, to know when to loop
    return { source, gain, root, layer, mark, rate, position: offset, clock: time };
  }

  function stopVoice(v, time, fade) {
    v.gain.gain.cancelAndHoldAtTime(time);
    v.gain.gain.setValueCurveAtTime(curve(v.gain.gain.getValueAtTime(time), 0), time, fade);
    v.source.stop(time + fade + 0.02);
  }

  function track(v, time) {
    v.position += (time - v.clock) * v.rate;
    v.clock = time;
  }

  function slide(v, rate, time, seconds) {
    track(v, time);
    v.source.playbackRate.cancelAndHoldAtTime(time);
    v.source.playbackRate.linearRampToValueAtTime(rate, time + seconds);
    v.rate = rate;
  }

  // Replace the voice with another recording, crossfading between them
  function replace(root, layer, time, fade, rate) {
    const old = voice;
    voice = startVoice(root, layer, 'sustain', time, fade, rate);
    if (old) stopVoice(old, time, fade);
  }

  return {
    ready: files.ready,
    get loaded() {
      return files.loaded;
    },
    get playing() {
      return voice !== null;
    },
    get layer() {
      return voice?.layer ?? null;
    },

    start(note, layer, time, fade = 0.015) {
      if (voice) stopVoice(voice, time, fade);
      const root = nearestRoot(roots, note);
      voice = startVoice(root, layer, 'attack', time, fade, rateFor(note, root));
    },

    // From note `previous` to `next`. Big leaps only slide the last few
    // semitones. Changing recording crossfades over `crossfade` seconds, or
    // the glide if that's longer.
    move(previous, next, time, glide, crossfade = 0.06) {
      if (!voice) return;
      const root = nearestRoot(roots, next);
      if (root === voice.root) {
        slide(voice, rateFor(next, root), time, glide);
        return;
      }
      const from = Math.min(next + 4, Math.max(next - 4, previous));
      const fade = Math.max(crossfade, glide);
      // Both recordings slide toward the new note while one fades into the other
      slide(voice, rateFor(next, voice.root), time, glide);
      replace(root, voice.layer, time, fade, rateFor(from, root));
      slide(voice, rateFor(next, root), time, glide);
    },

    switchLayer(note, layer, time, fade) {
      if (!voice) return;
      const root = nearestRoot(roots, note);
      replace(root, layer, time, fade, rateFor(note, root));
    },

    keepGoing(time) {
      if (!voice) return;
      track(voice, time);
      if (voice.position > voice.mark.loopEnd - LOOP_CROSSFADE * voice.rate - 0.15) {
        replace(voice.root, voice.layer, time, LOOP_CROSSFADE, voice.rate);
      }
    },

    stop(time, fade) {
      if (voice) stopVoice(voice, time, fade);
      voice = null;
    },

    // One note with its own swell, hold and fade (keyboard play), into
    // `destination`, independent of the voice.
    playOnce(note, layer, time, destination, { peak, rise = 0.08, hold = 0.47, fall = 0.55 }) {
      const root = nearestRoot(roots, note);
      const v = startVoice(root, layer, 'attack', time, 0.01, rateFor(note, root), destination);
      const gain = v.gain.gain;
      gain.cancelScheduledValues(time);
      gain.setValueAtTime(0, time);
      gain.linearRampToValueAtTime(peak, time + rise);
      gain.setValueAtTime(peak, time + rise + hold);
      gain.linearRampToValueAtTime(0, time + rise + hold + fall);
      v.source.stop(time + rise + hold + fall + 0.05);
    },

    dispose(time) {
      this.stop(time, 0.02);
      files.ready.then(() => files.dispose(), () => {});
    },
  };
}

// Extra vibrato for any sound: a delay line whose length wobbles, which bends
// the pitch of everything passing through it. While the delay grows, the
// sound arrives slightly late and stretched (lower); while it shrinks, it's
// squeezed (higher). That bends a recording's pitch without touching it.
const VIBRATO_RATE = 5.5; // Hz
const MAX_DELAY = 0.002; // seconds

export function createVibrato() {
  const node = new Tone.Vibrato({ frequency: VIBRATO_RATE, depth: 0, maxDelay: MAX_DELAY });
  // The depth that swings the pitch `cents` either way
  const depth = (cents) => (2 ** (cents / 1200) - 1) / ((MAX_DELAY / 2) * 2 * Math.PI * VIBRATO_RATE);
  let cents = 0;
  return {
    node,
    set(value) {
      cents = value;
      node.depth.rampTo(depth(cents), 0.1);
    },
    // Start again from nothing and swell in, the way players settle into
    // each new note
    swell(time, seconds = 0.5) {
      node.depth.cancelScheduledValues(time);
      node.depth.setValueAtTime(0, time);
      node.depth.linearRampToValueAtTime(depth(cents), time + seconds);
    },
  };
}
