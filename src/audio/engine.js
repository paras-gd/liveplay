import * as Tone from 'tone';

// The shared audio engine. Every instrument plugs into one master bus:
//
//   instrument → compressor → reverb → limiter → speakers
//
// The compressor evens out loud and soft hits, the reverb adds a bit of room,
// and the limiter stops anything from clipping.

let contextReady = false;
let masterBus = null;

// Tone.js normally schedules sound 0.1 s ahead ("lookAhead"), which is great
// for playing back sequences but feels laggy when you're hitting a drum live.
// An "interactive" context with no look-ahead plays the instant we ask.
function ensureContext() {
  if (contextReady) return;
  // `true` disposes the default context Tone creates when it is imported.
  Tone.setContext(new Tone.Context({ latencyHint: 'interactive', lookAhead: 0 }), true);
  contextReady = true;
}

// Must be called from a click or key press: browsers keep audio muted until
// the user interacts with the page.
export async function unlockAudio() {
  // On an iPhone, web audio normally goes quiet when the ringer switch is on
  // silent, like a ringtone. Marking it as "playback" makes it play like
  // music or a video does. (Safari 17 and later; other browsers ignore it.)
  if (navigator.audioSession) navigator.audioSession.type = 'playback';
  ensureContext();
  if (Tone.getContext().state !== 'running') await Tone.start();
}

export function isAudioRunning() {
  return contextReady && Tone.getContext().state === 'running';
}

export function getMasterBus() {
  ensureContext();
  if (!masterBus) {
    const limiter = new Tone.Limiter(-1).toDestination();
    const reverb = new Tone.Reverb({ decay: 1.8, preDelay: 0.01, wet: 0.14 }).connect(limiter);
    masterBus = new Tone.Compressor({
      threshold: -18,
      ratio: 3,
      attack: 0.003,
      release: 0.15,
    }).connect(reverb);
  }
  return masterBus;
}
