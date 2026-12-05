import * as Tone from 'tone';

// Loading recordings (MP3s in public/sounds) and finding where their sound
// starts. Shared by every instrument that plays real recordings.

// Loads `names` (without .mp3) from `folder` in public/sounds. Returns:
//   get(name)  the decoded recording, once loaded
//   loaded     true once every file has loaded
//   ready      a promise that resolves when they have
export function loadSamples(folder, names) {
  // Create the buffers in the app's audio context: call getMasterBus() first.
  const set = { loaded: false };
  set.ready = new Promise((resolve, reject) => {
    const buffers = new Tone.ToneAudioBuffers({
      urls: Object.fromEntries(names.map((name) => [name, `${name}.mp3`])),
      baseUrl: `${import.meta.env.BASE_URL}sounds/${folder}/`,
      onload: () => {
        set.loaded = true;
        resolve(set);
      },
      onerror: (err) => {
        console.warn(`Could not load the ${folder} recordings.`, err);
        reject(err);
      },
    });
    set.get = (name) => buffers.get(name);
    set.dispose = () => buffers.dispose();
  });
  set.ready.catch(() => {}); // already reported above
  return set;
}

// MP3 files begin with a few milliseconds of silence added by the encoder.
// For a drum or a plucked string that's audible lag, so start playback just
// before the first sound in the file.
export function findOnset(buffer) {
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    if (Math.abs(samples[i]) > 0.003) return Math.max(0, i / buffer.sampleRate - 0.001);
  }
  return 0;
}

// The nearest recorded note to `midi`, from a list of recorded MIDI notes.
// On a tie, the lower one (played slightly faster) wins.
export function nearestRoot(roots, midi) {
  let best = roots[0];
  for (const root of roots) {
    if (Math.abs(root - midi) < Math.abs(best - midi)) best = root;
  }
  return best;
}
