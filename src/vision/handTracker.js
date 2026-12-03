import { HandLandmarker } from '@mediapipe/tasks-vision';
import { getGraphicsInfo } from './graphics.js';

// MediaPipe Hand Landmarker finds up to 2 hands in a video frame and returns
// 21 landmarks per hand (wrist, knuckles, finger joints and fingertips).
//
// The runtime (WebAssembly) is served from /public/mediapipe, copied there
// from node_modules by scripts/copy-mediapipe.mjs. The model itself (~8 MB)
// is downloaded from Google once and then cached by the browser.

const BASE = import.meta.env.BASE_URL;
const FILESET = {
  wasmLoaderPath: `${BASE}mediapipe/vision_wasm_internal.js`,
  wasmBinaryPath: `${BASE}mediapipe/vision_wasm_internal.wasm`,
};
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

let trackerPromise = null;

// Loading the model takes a second or two, so we do it once and share it
// between every instrument.
export function getHandTracker() {
  trackerPromise ??= createTracker().catch((err) => {
    trackerPromise = null; // allow a retry later
    throw err;
  });
  return trackerPromise;
}

async function createTracker() {
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: 'VIDEO',
    numHands: 2,
    minHandDetectionConfidence: 0.6,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });

  // A software graphics renderer makes the GPU path far slower than plain
  // CPU, so only try the GPU when there is a real graphics card behind it.
  const graphics = getGraphicsInfo();
  let landmarker;
  let delegate = graphics.software ? 'CPU' : 'GPU';
  try {
    landmarker = await HandLandmarker.createFromOptions(FILESET, options(delegate));
  } catch (err) {
    if (delegate === 'CPU') throw err;
    console.warn('GPU hand tracking unavailable, falling back to CPU.', err);
    delegate = 'CPU';
    landmarker = await HandLandmarker.createFromOptions(FILESET, options('CPU'));
  }

  // The very first detection compiles the model's GPU programs, which can
  // freeze the page for a few seconds. Do it now, on a blank image, while the
  // loading message is showing, instead of on your first camera frame.
  const blank = document.createElement('canvas');
  blank.width = 256;
  blank.height = 144;
  blank.getContext('2d').fillRect(0, 0, blank.width, blank.height);
  landmarker.detectForVideo(blank, 1);

  let lastTimestamp = 1;
  return {
    delegate,
    graphics,
    // MediaPipe requires strictly increasing timestamps in VIDEO mode.
    detect(video, timestampMs) {
      lastTimestamp = Math.max(timestampMs, lastTimestamp + 1);
      return landmarker.detectForVideo(video, lastTimestamp);
    },
  };
}
