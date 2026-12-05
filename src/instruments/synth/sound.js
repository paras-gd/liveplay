import * as Tone from 'tone';
import { SYNTH_PACKS, pitchToHz, noteNameOf } from './packs.js';

// The synth's sound, after Neo Theremin (see packs.js): each hand plays its
// own voice, and opening your mouth sounds a siren.
//
//   voice:  osc1 ─────────┐
//           osc2 → level ─┴→ filter → volume ─┐
//           vibrato wobbles both oscillators  │
//   siren:  sawtooth → resonant filter ───────┴→ reverb → out
//
// Unlike our other instruments there are no recordings: everything is made
// from oscillators, so any pitch is possible and nothing needs loading.
// A third voice plays the mouse and the keyboard.

export const SYNTH_KNOBS = [
  { id: 'glide', label: 'Glide' },
  { id: 'vibrato', label: 'Vibrato' },
  { id: 'siren', label: 'Siren' },
  { id: 'reverb', label: 'Reverb' },
];

// At full volume. Neo Theremin uses 0.35 and a siren at 0.25; ours are 8 dB
// lower, so the synth plays as loud as the other instruments.
const VOICE_LEVEL = 0.14;
const SIREN_LEVEL = 0.1;

function createVoice(output, add) {
  const osc1 = add(new Tone.Oscillator({ frequency: 261.63 })).start();
  const osc2 = add(new Tone.Oscillator({ frequency: 261.63 })).start();
  const osc2Level = add(new Tone.Gain(0));
  const filter = add(new Tone.Filter({ rolloff: -12 }));
  const volume = add(new Tone.Gain(0));
  // Vibrato: a slow wave added to both oscillators' frequency, in hertz
  const wobble = add(new Tone.LFO({ frequency: 5, min: -1, max: 1 })).start();
  const depth = add(new Tone.Gain(0));
  wobble.connect(depth);
  depth.connect(osc1.frequency);
  depth.connect(osc2.frequency);
  osc1.connect(filter);
  osc2.chain(osc2Level, filter);
  filter.chain(volume, output);
  return {
    osc1, osc2, osc2Level, filter, volume, wobble, depth,
    state: { frequency: 0, volume: 0, note: '', gesture: '', active: false, sustain: false },
  };
}

export function createSynthSound(destination) {
  const nodes = [];
  const add = (node) => {
    nodes.push(node);
    return node;
  };

  const reverb = add(new Tone.Reverb({ decay: 2.5, preDelay: 0.01, wet: 0.3 })).connect(destination);
  const voices = {
    left: createVoice(reverb, add),
    right: createVoice(reverb, add),
    manual: createVoice(reverb, add),
  };

  // The siren: a buzzy sawtooth through a filter with a sharp, ringing edge
  const sirenOsc = add(new Tone.Oscillator({ type: 'sawtooth', frequency: 200 })).start();
  const sirenFilter = add(new Tone.Filter({ type: 'lowpass', frequency: 800, Q: 8, rolloff: -12 }));
  const sirenLevel = add(new Tone.Gain(0));
  sirenOsc.chain(sirenFilter, sirenLevel, reverb);

  const settings = { pack: 'ethereal', scale: 'major', snap: true, glide: 2, vibrato: 5, siren: 5 };

  function applyPack() {
    const p = SYNTH_PACKS[settings.pack];
    for (const voice of Object.values(voices)) {
      voice.osc1.type = p.osc1;
      voice.osc2.type = p.osc2;
      voice.osc2.detune.value = p.osc2Detune;
      voice.osc2Level.gain.value = p.osc2Gain;
      voice.filter.type = p.filterType;
      voice.filter.frequency.value = p.filterFreq;
      voice.filter.Q.value = p.filterQ;
    }
  }
  applyPack();

  function setControl(id, value) {
    if (id === 'reverb') reverb.wet.rampTo((value / 10) * 0.6, 0.05);
    else if (id in settings) settings[id] = value;
    if (id === 'pack') applyPack();
  }

  // Glide: how quickly the pitch follows your fingers (0 = instantly)
  const glideTime = () => 0.004 + settings.glide * 0.013; // 2 → 30 ms, as on Neo Theremin
  const vibratoAmount = () => settings.vibrato / 5; // 5 = Neo Theremin's depth

  // One hand's voice, every camera frame. `hand` is readHand()'s result
  // (with a steady gesture), or null when that hand is out of view.
  function updateVoice(voice, hand, now) {
    const { state } = voice;
    if (!hand) {
      voice.volume.gain.setTargetAtTime(0, now, 0.15);
      Object.assign(state, { frequency: 0, volume: 0, note: '', gesture: '', active: false, sustain: false });
      return;
    }
    const frequency = pitchToHz(hand.pitch, settings.scale, settings.snap);
    voice.osc1.frequency.setTargetAtTime(frequency, now, glideTime());
    voice.osc2.frequency.setTargetAtTime(frequency, now, glideTime());
    state.frequency = frequency;
    state.note = noteNameOf(frequency);

    // Horns: hold the volume (the pitch still follows), with a gentle vibrato
    if (hand.gesture === 'horns') {
      if (!state.sustain && state.active) {
        state.sustain = true;
        voice.depth.gain.setTargetAtTime(3 * vibratoAmount(), now, 0.1);
      }
      state.gesture = 'sustain';
      return;
    }
    if (state.sustain) {
      state.sustain = false;
      voice.depth.gain.setTargetAtTime(0, now, 0.05);
    }

    // Fist: mute
    if (hand.gesture === 'fist') {
      voice.volume.gain.setTargetAtTime(0, now, 0.1);
      Object.assign(state, { volume: 0, gesture: 'mute', active: false });
      return;
    }

    voice.volume.gain.setTargetAtTime(hand.volume * VOICE_LEVEL, now, 0.05);
    state.volume = hand.volume;
    state.active = true;
    const pack = SYNTH_PACKS[settings.pack];
    if (hand.gesture === 'point') {
      voice.depth.gain.setTargetAtTime(8 * vibratoAmount(), now, 0.05);
      voice.wobble.frequency.setTargetAtTime(6, now, 0.05);
      state.gesture = 'vibrato';
    } else if (hand.gesture === 'peace') {
      voice.filter.frequency.setTargetAtTime(200 + hand.sweep * 4800, now, 0.03);
      voice.depth.gain.setTargetAtTime(0, now, 0.05);
      state.gesture = 'filter';
    } else {
      voice.depth.gain.setTargetAtTime(0, now, 0.05);
      voice.wobble.frequency.setTargetAtTime(5, now, 0.05);
      voice.filter.frequency.setTargetAtTime(pack.filterFreq, now, 0.1);
      state.gesture = '';
    }
  }

  // The siren follows how far your mouth is open (0 to 1), or null for none
  function updateSiren(openness, now) {
    if (openness !== null && openness > 0.2) {
      sirenOsc.frequency.setTargetAtTime(150 + openness * 750, now, 0.04);
      sirenFilter.frequency.setTargetAtTime(400 + openness * 2600, now, 0.03);
      sirenLevel.gain.setTargetAtTime(openness * SIREN_LEVEL * (settings.siren / 5), now, 0.04);
    } else {
      sirenLevel.gain.setTargetAtTime(0, now, 0.1);
    }
  }

  // Every camera frame: both hands' voices and the siren
  function update({ left, right, mouth }) {
    const now = reverb.now();
    updateVoice(voices.left, left, now);
    updateVoice(voices.right, right, now);
    updateSiren(mouth, now);
  }

  // The mouse: a pitch from 0 to 1 and a volume, or null to stop
  function playManual(pitch, volume) {
    const now = reverb.now();
    updateVoice(voices.manual, pitch === null ? null : { pitch, volume, gesture: 'open', sweep: 0 }, now);
  }

  // A key: one note that sounds for a moment, from the scale's notes
  function playKey(frequency) {
    const now = reverb.now();
    const voice = voices.manual;
    voice.osc1.frequency.setValueAtTime(frequency, now);
    voice.osc2.frequency.setValueAtTime(frequency, now);
    const level = voice.volume.gain;
    level.cancelScheduledValues(now);
    level.setTargetAtTime(VOICE_LEVEL * 0.8, now, 0.01);
    level.setTargetAtTime(0, now + 0.45, 0.12);
    Object.assign(voice.state, { frequency, note: noteNameOf(frequency), volume: 0.8, active: true });
  }

  return {
    update,
    playManual,
    playKey,
    setControl,
    voices,
    get settings() {
      return settings;
    },
    dispose() {
      nodes.forEach((node) => node.dispose());
    },
  };
}
