import * as Tone from 'tone';
import { getMasterBus } from '../../audio/engine.js';

// Every drum sound here is synthesized live, no audio files needed:
//
//  - MembraneSynth: a sine wave whose pitch drops fast. That pitch drop is
//    what makes a kick drum "thump" and a tom "boom".
//  - NoiseSynth: a burst of white noise. Filtered high it becomes a hi-hat;
//    mixed with a short thump it becomes a snare.
//  - MetalSynth: clashing, inharmonic tones that sound like struck metal,
//    used for the ride and the shimmer of the crash.
//
// Later we can swap these for recorded samples without touching the rest of
// the drum code: only this file knows how a pad sounds.

export function createDrumSounds() {
  const output = new Tone.Gain(0.9).connect(getMasterBus());
  const nodes = [output];
  const add = (node) => {
    nodes.push(node);
    return node;
  };

  const kick = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.045,
      octaves: 7,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.001, decay: 0.42, sustain: 0, release: 0.1 },
    }),
  ).connect(output);
  kick.volume.value = 2;

  const snareFilter = add(new Tone.Filter({ type: 'highpass', frequency: 1400 })).connect(output);
  const snareNoise = add(
    new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.001, decay: 0.19, sustain: 0, release: 0.05 },
    }),
  ).connect(snareFilter);
  const snareBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.02,
      octaves: 2,
      envelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.05 },
    }),
  ).connect(output);
  snareBody.volume.value = -6;

  const hatFilter = add(new Tone.Filter({ type: 'highpass', frequency: 7500 })).connect(output);
  const hat = add(
    new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.001, decay: 0.06, sustain: 0, release: 0.02 },
    }),
  ).connect(hatFilter);
  hat.volume.value = -6;

  const crashFilter = add(new Tone.Filter({ type: 'highpass', frequency: 4200 })).connect(output);
  const crashNoise = add(
    new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.002, decay: 1.6, sustain: 0, release: 0.3 },
    }),
  ).connect(crashFilter);
  crashNoise.volume.value = -10;
  const crashMetal = add(
    new Tone.MetalSynth({
      harmonicity: 5.1,
      modulationIndex: 40,
      resonance: 5200,
      octaves: 1.2,
      envelope: { attack: 0.001, decay: 1.4, release: 0.3 },
    }),
  ).connect(output);
  crashMetal.volume.value = -22;

  const ride = add(
    new Tone.MetalSynth({
      harmonicity: 3.1,
      modulationIndex: 16,
      resonance: 3800,
      octaves: 1,
      envelope: { attack: 0.001, decay: 0.9, release: 0.4 },
    }),
  ).connect(output);
  ride.volume.value = -18;

  const makeTom = () =>
    add(
      new Tone.MembraneSynth({
        pitchDecay: 0.08,
        octaves: 2.2,
        envelope: { attack: 0.001, decay: 0.5, sustain: 0, release: 0.2 },
      }),
    ).connect(output);
  const tom1 = makeTom();
  const tom2 = makeTom();
  const floor = makeTom();

  const voices = {
    kick: (v, t) => kick.triggerAttackRelease('C1', 0.3, t, v),
    snare: (v, t) => {
      snareNoise.triggerAttackRelease(0.2, t, v);
      snareBody.triggerAttackRelease('E2', 0.1, t, v);
    },
    hihat: (v, t) => hat.triggerAttackRelease(0.06, t, v),
    crash: (v, t) => {
      crashNoise.triggerAttackRelease(1.6, t, v);
      crashMetal.triggerAttackRelease(320, 1.4, t, v);
    },
    ride: (v, t) => ride.triggerAttackRelease(520, 0.9, t, v),
    tom1: (v, t) => tom1.triggerAttackRelease('A2', 0.4, t, v),
    tom2: (v, t) => tom2.triggerAttackRelease('F2', 0.4, t, v),
    floor: (v, t) => floor.triggerAttackRelease('C2', 0.5, t, v),
  };

  // Tone.js refuses to start the same sound twice at the exact same instant
  // (two hands hitting one drum in one frame), so nudge repeats forward 1 ms.
  const lastStart = {};

  return {
    play(id, velocity) {
      const voice = voices[id];
      if (!voice) return;
      const time = Math.max(Tone.now(), (lastStart[id] ?? 0) + 0.001);
      lastStart[id] = time;
      voice(velocity, time);
    },
    dispose() {
      nodes.forEach((node) => node.dispose());
    },
  };
}
