import * as Tone from 'tone';
import { getMasterBus } from '../../audio/engine.js';
import { createSynthDrums } from './synth.js';

// Drum sounds from recordings of a real acoustic kit.
//
// Each drum was recorded at three strengths: soft, medium and hard. A real
// drum doesn't just get louder when hit harder, it changes tone, so we pick
// the recording that matches how fast your finger moved and then fine-tune
// the volume. (The recordings come from Virtuosity Drums, a public-domain
// kit; scripts/make-drum-samples.mjs explains how the files were made.)
//
// Until the files have loaded, or if they can't be loaded, the synthesized
// drums in synth.js play instead.

const BASE_URL = `${import.meta.env.BASE_URL}sounds/drums/`;
const LAYERS = 3;
// The soft recordings are about 19 dB quieter than the hard ones, like a real
// kit. In the air you can't feel the drum, so we lift the soft and medium
// ones: they keep their gentler tone but a light touch is still clearly heard.
const LAYER_LEVEL = [2.8, 1.8, 1];

// Which recording each pad plays. Two toms were recorded, so the middle tom
// is the high tom played a little slower, which lowers its pitch.
const PADS = {
  kick: { sample: 'kick', gain: 1 },
  snare: { sample: 'snare', gain: 1 },
  hihat: { sample: 'hihat', gain: 0.8 },
  crash: { sample: 'crash', gain: 0.85 },
  ride: { sample: 'ride', gain: 0.8 },
  tom1: { sample: 'tom-high', gain: 1 },
  tom2: { sample: 'tom-high', gain: 1, rate: 0.86 },
  floor: { sample: 'tom-low', gain: 1 },
};

export function createDrumSounds() {
  // Get the master bus first: it sets up our low-latency audio context, and
  // every node below must be created in that same context.
  const bus = getMasterBus();
  const output = new Tone.Gain(0.9).connect(bus);
  const synth = createSynthDrums(output);

  const urls = {};
  for (const { sample } of Object.values(PADS)) {
    for (let layer = 1; layer <= LAYERS; layer++) urls[`${sample}-${layer}`] = `${sample}-${layer}.mp3`;
  }
  let loaded = false;
  const onsets = new Map(); // where each recording's hit actually starts
  const buffers = new Tone.ToneAudioBuffers({
    urls,
    baseUrl: BASE_URL,
    onload: () => {
      for (const name of Object.keys(urls)) onsets.set(name, findOnset(buffers.get(name)));
      loaded = true;
    },
    onerror: (err) => {
      if (!warned) console.warn('Drum samples failed to load; using synthesized drums.', err);
      warned = true;
    },
  });
  let warned = false;

  // Tone.js refuses to start the same sound twice at the exact same instant
  // (two hands hitting one drum in one frame), so nudge repeats forward 1 ms.
  const lastStart = {};

  function playSample(pad, velocity, time) {
    const layer = velocity < 0.55 ? 1 : velocity < 0.8 ? 2 : 3;
    const name = `${pad.sample}-${layer}`;
    const source = new Tone.ToneBufferSource({
      url: buffers.get(name),
      // A tiny random pitch change, so fast repeats don't sound robotic
      playbackRate: (pad.rate ?? 1) * (1 + (Math.random() - 0.5) * 0.02),
    }).connect(output);
    source.onended = () => source.dispose();
    const gain = pad.gain * LAYER_LEVEL[layer - 1] * (0.7 + 0.3 * velocity);
    source.start(time, onsets.get(name), undefined, gain);
  }

  return {
    play(id, velocity) {
      const pad = PADS[id];
      if (!pad) return;
      const time = Math.max(Tone.now(), (lastStart[id] ?? 0) + 0.001);
      lastStart[id] = time;
      if (loaded) playSample(pad, velocity, time);
      else synth.play(id, velocity, time);
    },
    dispose() {
      synth.dispose();
      buffers.dispose();
      output.dispose();
    },
  };
}

// MP3 files begin with a few milliseconds of silence added by the encoder.
// For a drum that's audible lag, so start playback just before the first
// sound in the file.
function findOnset(buffer) {
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    if (Math.abs(samples[i]) > 0.003) return Math.max(0, i / buffer.sampleRate - 0.001);
  }
  return 0;
}
