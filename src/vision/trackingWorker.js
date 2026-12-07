import { FaceLandmarker, HandLandmarker } from '@mediapipe/tasks-vision';
import { faceOptions, handOptions } from './models.js';

// Hand and face tracking, running in a background thread (a Web Worker).
//
// Finding hands takes about 12 ms per camera frame. On the page's main thread
// that work blocks drawing: at 144 frames a second a frame only has 7 ms, so
// every camera frame made the picture skip. Here it runs alongside, and the
// page keeps drawing while the models think.
//
// The hands are sent back as soon as they're found, before the face (when
// asked for) is tracked, so a face never delays your hands.
//
// Messages in:   init { delegate }   face   detect { image, time, face }
// Messages out:  ready { delegate }   faceReady   result { hands }   face { face }   error

// MediaPipe's runtime, in the build made for module workers
const base = new URL(import.meta.env.BASE_URL, self.location.origin);
const FILESET = {
  wasmLoaderPath: new URL('mediapipe/vision_wasm_module_internal.js', base).href,
  wasmBinaryPath: new URL('mediapipe/vision_wasm_module_internal.wasm', base).href,
};

let delegate = 'GPU';
let factory = null;
let hands = null;
let face = null;
let facePromise = null;
let lastTimestamp = 1;

// MediaPipe loads its runtime by importing FILESET's loader, which sets
// self.ModuleFactory, and clears it again once used. A module is only ever
// run once, so for every model after the first we put it back ourselves.
async function load(Task, options) {
  factory ??= (await import(/* @vite-ignore */ FILESET.wasmLoaderPath)).default;
  self.ModuleFactory = factory;
  return Task.createFromOptions(FILESET, options(delegate));
}

async function create(Task, options) {
  let landmarker;
  try {
    landmarker = await load(Task, options);
  } catch (err) {
    if (delegate === 'CPU') throw err;
    // No usable graphics card in a worker: run on the CPU
    self.postMessage({ type: 'warning', message: `GPU unavailable in the worker: ${err?.message ?? err}` });
    delegate = 'CPU';
    landmarker = await load(Task, options);
  }
  // The first detection compiles the GPU programs and can take seconds; do
  // it now, on a blank image, rather than on your first camera frame.
  const blank = new OffscreenCanvas(256, 144);
  blank.getContext('2d').fillRect(0, 0, 256, 144);
  landmarker.detectForVideo(blank, nextTimestamp(performance.now()));
  return landmarker;
}

// MediaPipe needs strictly increasing timestamps in VIDEO mode
function nextTimestamp(time) {
  lastTimestamp = Math.max(time, lastTimestamp + 1);
  return lastTimestamp;
}

function detect({ image, time, face: wantFace }) {
  try {
    const timestamp = nextTimestamp(time);
    const started = performance.now();
    const handResult = hands.detectForVideo(image, timestamp);
    self.postMessage({
      type: 'result',
      time,
      hands: { landmarks: handResult.landmarks, handedness: handResult.handedness },
      handMs: performance.now() - started,
    });
    if (wantFace && face) {
      const faceStarted = performance.now();
      const faceResult = face.detectForVideo(image, timestamp);
      self.postMessage({
        type: 'face',
        time,
        face: { faceLandmarks: faceResult.faceLandmarks, faceBlendshapes: faceResult.faceBlendshapes },
        faceMs: performance.now() - faceStarted,
      });
    }
  } finally {
    image.close();
  }
}

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'init') {
      delegate = data.delegate;
      hands = await create(HandLandmarker, handOptions);
      self.postMessage({ type: 'ready', delegate });
    } else if (data.type === 'face') {
      facePromise ??= create(FaceLandmarker, faceOptions);
      face = await facePromise;
      self.postMessage({ type: 'faceReady' });
    } else if (data.type === 'detect') {
      detect(data);
    }
  } catch (err) {
    data.image?.close?.();
    self.postMessage({ type: 'error', stage: data.type, message: String(err?.message ?? err) });
  }
};
