import { getGraphicsInfo } from './graphics.js';

// Setting up a MediaPipe landmarker (hands, face...) the same way every time:
// on the graphics card if there is a real one, warmed up, and with the
// strictly increasing timestamps MediaPipe needs in VIDEO mode.
//
// The runtime (WebAssembly) is served from /public/mediapipe, copied there
// from node_modules by scripts/copy-mediapipe.mjs. Each model is downloaded
// from Google once and then cached by the browser.

const BASE = import.meta.env.BASE_URL;
const FILESET = {
  wasmLoaderPath: `${BASE}mediapipe/vision_wasm_internal.js`,
  wasmBinaryPath: `${BASE}mediapipe/vision_wasm_internal.wasm`,
};

// `Task` is a MediaPipe class such as HandLandmarker; `options(delegate)`
// returns its options for 'GPU' or 'CPU'.
export async function createLandmarker(Task, options, name) {
  // A software graphics renderer makes the GPU path far slower than plain
  // CPU, so only try the GPU when there is a real graphics card behind it.
  const graphics = getGraphicsInfo();
  let delegate = graphics.software ? 'CPU' : 'GPU';
  let landmarker;
  try {
    landmarker = await Task.createFromOptions(FILESET, options(delegate));
  } catch (err) {
    if (delegate === 'CPU') throw err;
    console.warn(`GPU ${name} tracking unavailable, falling back to CPU.`, err);
    delegate = 'CPU';
    landmarker = await Task.createFromOptions(FILESET, options('CPU'));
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

// Loading a model takes a second or two, so each is loaded once and shared
// between instruments. Returns a function that gives the shared promise.
export function shared(create) {
  let promise = null;
  return () => {
    promise ??= create().catch((err) => {
      promise = null; // allow a retry later
      throw err;
    });
    return promise;
  };
}
