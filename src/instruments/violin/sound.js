import * as Tone from 'tone';
import { findOnset, loadSamples, nearestRoot } from '../../audio/samples.js';

// The violin's sound: recordings of a real violinist, played continuously.
//
// The recordings (scripts/make-violin-samples.mjs explains how they were
// made) are long bowed notes, one every three or four semitones, each played
// twice: softly and loudly. Notes in between play the nearest recording a
// little faster or slower, which raises or lowers its pitch.
//
// Unlike a guitar, a violin note lasts as long as you bow. So instead of
// playing a recording once, we keep one "voice" running while you bow:
//
//   - Volume and brightness follow the bow, every camera frame.
//   - Bow harder and the voice crossfades to the loud recording, which has
//     the bite of a real forte, not just more volume.
//   - Change note and the voice slides there (Glide), crossfading to another
//     recording when the new note is nearer to it.
//   - Near the end of a recording, the voice crossfades back to the middle of
//     the same note, so a note can last as long as you keep bowing.
//   - Stop bowing for 0.4 s and the voice stops, so the next stroke starts
//     with the sound of the bow biting the string.
//
//   voices → bow volume → brightness → vibrato → reverb
//   keyboard notes ────────────────↗

export const VIOLIN_KNOBS = [
  { id: 'bow', label: 'Bow' },
  { id: 'vibrato', label: 'Vibrato' },
  { id: 'glide', label: 'Glide' },
  { id: 'reverb', label: 'Reverb' },
];

export const VIOLIN_PRESETS = [
  { id: 'solo', label: 'Solo', values: { bow: 5, vibrato: 3, glide: 3, reverb: 5 } },
  { id: 'folk', label: 'Folk', values: { bow: 6, vibrato: 0, glide: 1, reverb: 2 } },
  { id: 'film', label: 'Film', values: { bow: 4, vibrato: 7, glide: 7, reverb: 9 } },
];

// The recorded notes, as MIDI note: name in public/sounds/violin
const RECORDINGS = {
  55: 'G3', 57: 'A3', 60: 'C4', 64: 'E4', 67: 'G4', 69: 'A4',
  72: 'C5', 76: 'E5', 79: 'G5', 81: 'A5', 84: 'C6', 88: 'E6',
};
const ROOTS = Object.keys(RECORDINGS).map(Number);
const LAYERS = ['soft', 'loud'];

const VOLUME = 0.55; // at full bow
const LOOP_CROSSFADE = 0.25; // seconds
const LAYER_CROSSFADE = 0.12;
const LIFT_AFTER = 0.4; // seconds without bowing before the bow lifts off
// Bow level where the loud recording takes over, and where the soft one
// comes back. The gap stops it flipping back and forth.
const TO_LOUD = 0.55;
const TO_SOFT = 0.25;

// Vibrato: a delay line whose length wobbles, which bends the pitch of
// everything through it. The recordings already have the player's own
// vibrato; the knob adds up to 50 cents more on top.
const VIBRATO_RATE = 5.5; // Hz
const MAX_DELAY = 0.002; // seconds
const vibratoDepth = (cents) =>
  (2 ** (cents / 1200) - 1) / ((MAX_DELAY / 2) * 2 * Math.PI * VIBRATO_RATE);

const rateFor = (midi, root) => 2 ** ((midi - root) / 12);

// Where to start and loop in each recording. The soft ones swell in slowly,
// so a new stroke starts where the swell is nearly done.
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
  const steady = levels.slice(20, 100).sort((a, b) => a - b)[40] ?? 0; // median of 1 to 5 s
  const swellDone = Math.max(0, levels.findIndex((l) => l >= steady * 0.5)) * 0.05;
  return {
    attack: Math.max(findOnset(buffer), swellDone - 0.15),
    loopStart: Math.max(1, swellDone + 0.3),
    loopEnd: buffer.duration - 0.2,
  };
}

// A cosine-shaped fade, so two recordings crossfading keep a steady loudness
const curve = (from, to) =>
  Array.from({ length: 17 }, (_, i) => from + (to - from) * Math.sin(((i / 16) * Math.PI) / 2));

export function createViolinSound(destination) {
  const nodes = [];
  const add = (node) => {
    nodes.push(node);
    return node;
  };

  const bowVolume = add(new Tone.Gain(0));
  const brightness = add(new Tone.Filter({ type: 'lowpass', frequency: 3000, Q: 0.5 }));
  const vibrato = add(new Tone.Vibrato({ frequency: VIBRATO_RATE, depth: 0, maxDelay: MAX_DELAY }));
  const reverb = add(new Tone.Reverb({ decay: 3.2, preDelay: 0.025, wet: 0.3 }));
  bowVolume.chain(brightness, vibrato, reverb, destination);
  const keys = add(new Tone.Gain(1)).connect(vibrato);

  const names = ROOTS.flatMap((root) => LAYERS.map((layer) => `${RECORDINGS[root]}-${layer}`));
  const recordings = loadSamples('violin', names);
  const marks = new Map();
  recordings.ready.then(() => {
    for (const name of names) marks.set(name, analyse(recordings.get(name)));
  });

  const settings = { vibrato: 3, glide: 3 };
  let midi = null; // the note being played
  let voice = null; // the recording playing while you bow
  let quietSince = null;
  let layerSince = 0;

  // ── Voices ─────────────────────────────────────────────────────────────

  // Start a recording of `note` at `offset` seconds into it, fading in over
  // `fade` seconds, optionally starting at another pitch (for a glide).
  function startVoice(note, layer, where, time, fade, output = bowVolume) {
    const root = nearestRoot(ROOTS, note);
    const name = `${RECORDINGS[root]}-${layer}`;
    const mark = marks.get(name);
    const offset = where === 'attack' ? mark.attack : mark.loopStart;
    // Made in this sound's own audio context, like the nodes above
    const { context } = bowVolume;
    const gain = new Tone.Gain({ context, gain: 0 }).connect(output);
    const rate = rateFor(note, root);
    const source = new Tone.ToneBufferSource({ context, url: recordings.get(name), playbackRate: rate });
    source.connect(gain);
    // With a callback set, Tone frees the source once it ends; we free its
    // fader. (Not while rendering offline, where a source "ends" before any
    // sound has been made.)
    source.onended = () => {
      if (!gain.context.isOffline) gain.dispose();
    };
    source.start(time, offset);
    gain.gain.setValueCurveAtTime(curve(0, 1), time, fade);
    // Where we are in the recording, to know when to loop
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

  // Replace the running voice with a new one, crossfading between them
  function crossfade(note, layer, time, fade) {
    const old = voice;
    voice = startVoice(note, layer, 'sustain', time, fade);
    stopVoice(old, time, fade);
  }

  // ── Controls ───────────────────────────────────────────────────────────

  function setControl(id, value) {
    if (id === 'reverb') reverb.wet.rampTo((value / 10) * 0.6, 0.05);
    else if (id === 'vibrato') {
      settings.vibrato = value;
      vibrato.depth.rampTo(vibratoDepth(value * 5), 0.1);
    } else if (id in settings) settings[id] = value;
    // 'bow' (how fast you must bow) and 'scale' are used by the instrument
  }

  // How hard the bow is playing, 0 to 1. Called every camera frame.
  function setBow(level) {
    const now = bowVolume.now();
    bowVolume.gain.rampTo(VOLUME * level ** 0.8, 0.04, now);
    brightness.frequency.rampTo(2500 + 9500 * level, 0.04, now);
    if (!recordings.loaded || midi === null) return;

    if (level > 0.02) {
      quietSince = null;
      if (!voice) {
        // A new stroke: start from the bow biting the string
        voice = startVoice(midi, level > 0.35 ? 'loud' : 'soft', 'attack', now, 0.015);
        layerSince = now;
        return;
      }
      const layer =
        voice.layer === 'soft' && level > TO_LOUD ? 'loud'
        : voice.layer === 'loud' && level < TO_SOFT ? 'soft'
        : voice.layer;
      if (layer !== voice.layer && now - layerSince > 0.15) {
        crossfade(midi, layer, now, LAYER_CROSSFADE);
        layerSince = now;
        return;
      }
    } else if (voice) {
      quietSince ??= now;
      if (now - quietSince > LIFT_AFTER) {
        stopVoice(voice, now, 0.05);
        voice = null;
        return;
      }
    }
    // Nearly at the end of the recording: loop back into its middle
    if (voice) {
      track(voice, now);
      if (voice.position > voice.mark.loopEnd - LOOP_CROSSFADE * voice.rate - 0.15) {
        crossfade(midi, voice.layer, now, LOOP_CROSSFADE);
      }
    }
  }

  // The bow leaves the string (mouse button released): the note stops at
  // once, without waiting for the bow to have been still for a while.
  function release() {
    const now = bowVolume.now();
    bowVolume.gain.rampTo(0, 0.08, now);
    if (voice) stopVoice(voice, now, 0.15);
    voice = null;
    quietSince = null;
  }

  // Move to a note. Sliding takes 10 to 260 ms depending on the Glide knob.
  function setNote(next) {
    if (next === midi) return;
    const previous = midi;
    midi = next;
    const now = bowVolume.now();
    // The added vibrato starts again from nothing and swells in, the way a
    // violinist settles into each new note
    vibrato.depth.cancelScheduledValues(now);
    vibrato.depth.setValueAtTime(0, now);
    vibrato.depth.linearRampToValueAtTime(vibratoDepth(settings.vibrato * 5), now + 0.5);
    if (!voice || previous === null) return;

    const glide = 0.01 + settings.glide * 0.025;
    const root = nearestRoot(ROOTS, next);
    if (root === voice.root) {
      slide(voice, rateFor(next, root), now, glide);
      return;
    }
    // Another recording is nearer: both slide toward the new note while one
    // fades into the other. Big leaps only slide the last few semitones.
    const from = Math.min(next + 4, Math.max(next - 4, previous));
    const old = voice;
    slide(old, rateFor(next, old.root), now, glide);
    voice = startVoice(from, old.layer, 'sustain', now, Math.max(0.06, glide));
    slide(voice, rateFor(next, voice.root), now, glide);
    stopVoice(old, now, Math.max(0.06, glide));
  }

  // Keyboard play: one bowed note that swells and fades on its own.
  function playNote(next) {
    setNote(next);
    if (!recordings.loaded) return;
    const now = bowVolume.now();
    const note = startVoice(next, 'loud', 'attack', now, 0.01, keys);
    note.gain.gain.cancelScheduledValues(now);
    note.gain.gain.setValueAtTime(0, now);
    note.gain.gain.linearRampToValueAtTime(VOLUME * 0.85, now + 0.08);
    note.gain.gain.setValueAtTime(VOLUME * 0.85, now + 0.55);
    note.gain.gain.linearRampToValueAtTime(0, now + 1.1);
    note.source.stop(now + 1.15);
  }

  return {
    setBow,
    release,
    setNote,
    playNote,
    setControl,
    ready: recordings.ready,
    dispose() {
      if (voice) stopVoice(voice, bowVolume.now(), 0.02);
      voice = null;
      nodes.forEach((node) => node.dispose());
      recordings.ready.then(() => recordings.dispose(), () => {});
    },
  };
}
