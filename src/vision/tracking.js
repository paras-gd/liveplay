import { getGraphicsInfo } from './graphics.js';
import { getHandTracker } from './handTracker.js';
import { getFaceTracker } from './faceTracker.js';
import { HAND_MODEL } from './models.js';

// Hand (and face) tracking for the Stage, in a background thread when the
// browser allows it, otherwise on the page's main thread.
//
// Both kinds offer the same calls:
//   send(video, time, face)  start tracking this camera frame; false if the
//                            previous one isn't finished yet (then skip it)
//   onResult = (result) => {}
//                            { time, hands, face, handMs, faceMs }, where
//                            hands and face are MediaPipe results
//   loadFace()               a promise, resolved once face tracking is ready
//   inWorker, delegate       where it runs, for the performance panel
//
// Loading never just hangs. The page downloads the model and runtime itself,
// so it can say how far it's got (watchTrackingProgress). Then, in order:
//   1. the background thread, on the graphics chip
//   2. if that fails or stops answering (STALL_MS), the background thread on
//      the CPU, which needs no graphics programs compiled
//   3. if that fails too, the page's own thread
// And if nothing works, the error says where it got stuck.

let shared = null;

export function getTracking() {
  const graphics = getGraphicsInfo().software ? 'CPU' : 'GPU';
  shared ??= createWorkerTracking(graphics)
    .catch((err) => {
      if (err.download || graphics === 'CPU') throw err;
      console.warn('Tracking on the graphics chip in a worker failed; trying the CPU.', err);
      report({ step: 'fallback' });
      return createWorkerTracking('CPU', { quiet: true });
    })
    .catch((err) => {
      if (err.download) throw err; // no connection: trying another way won't help
      console.warn('Tracking in a worker is unavailable; tracking on the main thread.', err);
      report({ step: 'fallback' });
      return withTimeout(createMainThreadTracking(), FALLBACK_MS, `${err.message} On the page, it took too long too.`);
    })
    .catch((err) => {
      shared = null; // allow a retry later
      throw err;
    });
  return shared;
}

// How far loading has got, for the loading message:
//   { step: 'download', share }  downloading the model and runtime (share: 0 to 1)
//   { step: 'start' }            setting them up in the background
//   { step: 'warmup' }           the first detection, which prepares the graphics chip
//   { step: 'fallback' }         starting again another way
let progress = { step: 'download', share: 0 };
const watchers = new Set();

export function watchTrackingProgress(callback) {
  watchers.add(callback);
  callback(progress);
  return () => watchers.delete(callback);
}

function report(next) {
  progress = next;
  for (const callback of watchers) callback(progress);
}

// A step in the background that takes longer than this has stalled. The
// graphics chip gets longest: the first time, it compiles MediaPipe's
// programs, which took 10 s on a laptop and can take a minute on a phone.
const STALL_MS = { start: 30000, warmup: 60000 };
// Starting on the page (after the background failed) gets this long
const FALLBACK_MS = 45000;
const STEP_NAMES = { start: 'starting', warmup: 'preparing the graphics chip' };

const RUNTIME = `${import.meta.env.BASE_URL}mediapipe/vision_wasm_module_internal.wasm`;
/* global __RUNTIME_BYTES__ */
const RUNTIME_BYTES = typeof __RUNTIME_BYTES__ === 'number' ? __RUNTIME_BYTES__ : 14_700_000;
const MODEL_BYTES = 7_800_000; // until the download says

// Downloads a file, calling onBytes(received, total) as it arrives
async function download(url, onBytes) {
  let response;
  try {
    response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  } catch (err) {
    throw Object.assign(new Error(`Couldn't download ${url.split('/').pop()}: ${err.message}`), { download: true });
  }
  const total = Number(response.headers.get('Content-Length')) || 0;
  if (!response.body) {
    const buffer = await response.arrayBuffer();
    onBytes(buffer.byteLength, total);
    return buffer;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    onBytes(received, total);
  }
  const bytes = new Uint8Array(received);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return bytes.buffer;
}

function withTimeout(promise, ms, message) {
  let timer = 0;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// How often the face is tracked, for instruments that use it: every other
// camera frame (15 times a second from a 30 fps webcam). Finding hands takes
// about 12 ms a frame and the face about 15, so both on every frame came
// close to a 30 fps camera's 33 ms and tracking skipped frames. A face's
// expression changes slowly next to a strumming hand, so half as often is
// plenty for hearing you blow or open your mouth.
const FACE_EVERY = 2;

// `quiet`: a second try, whose steps the loading message doesn't show
async function createWorkerTracking(delegate, { quiet = false } = {}) {
  const progressTo = quiet ? () => {} : report;

  // Download the runtime (the WebAssembly MediaPipe runs on) and the hand
  // model here, side by side, counting the bytes for the loading message.
  // The worker gets them as they are, without downloading them again.
  const sizes = { runtime: RUNTIME_BYTES, model: MODEL_BYTES };
  const got = { runtime: 0, model: 0 };
  const counter = (name) => (received, total) => {
    got[name] = received;
    // The model's size comes with it; the runtime may arrive compressed, so
    // its size was measured when the app was built
    if (name === 'model' && total) sizes.model = total;
    progressTo({ step: 'download', share: Math.min(1, (got.runtime + got.model) / (sizes.runtime + sizes.model)) });
  };
  const [runtime, model] = await Promise.all([
    download(RUNTIME, counter('runtime')),
    download(HAND_MODEL, counter('model')),
  ]);
  progressTo({ step: 'start' });

  const worker = new Worker(new URL('./trackingWorker.js', import.meta.url), { type: 'module' });
  // The newest face result, handed to the instrument with each hand result
  let latestFace = null;
  let wantedFace = false;
  let facePending = false;
  let frames = 0;

  const tracking = {
    inWorker: true,
    delegate,
    busy: false,
    onResult: null,
    async send(video, time, wantFace) {
      if (tracking.busy) return false;
      tracking.busy = true;
      wantedFace = wantFace;
      frames++;
      const withFace = wantFace && faceReady && !facePending && frames % FACE_EVERY === 0;
      try {
        // A copy of the frame, handed to the worker without copying it again.
        // Frames wider than 1280 pixels are shrunk on the way: the models
        // shrink every picture to their own small size anyway, so a Full HD
        // frame would only cost more to copy, for the same result.
        const image = await copyFrame(video);
        worker.postMessage({ type: 'detect', image, time, face: withFace }, [image]);
        if (withFace) facePending = true;
      } catch {
        tracking.busy = false; // the video had no frame to copy yet
      }
      return true;
    },
    loadFace() {
      facePromise ??= withTimeout(
        new Promise((resolve, reject) => {
          faceWaiters = { resolve, reject };
          worker.postMessage({ type: 'face' });
        }),
        FALLBACK_MS,
        'Face tracking took too long to start.',
      );
      return facePromise;
    },
  };
  let faceReady = false;
  let facePromise = null;
  let faceWaiters = null;

  return new Promise((resolve, reject) => {
    let started = false;
    let stall = 0;
    // Restarted at every step the worker reports; if it runs out, the worker
    // has stopped answering
    const watch = (step) => {
      clearTimeout(stall);
      stall = setTimeout(
        () => failed(new Error(`Hand tracking stopped answering while ${STEP_NAMES[step]} in the background.`)),
        STALL_MS[step],
      );
    };
    const failed = (err) => {
      clearTimeout(stall);
      if (started) return; // a problem after starting is reported, not fatal
      worker.terminate();
      reject(err);
    };
    watch('start');
    worker.onerror = (event) => failed(new Error(event.message || 'The tracking worker failed to start.'));
    worker.onmessage = ({ data }) => {
      if (data.type === 'step') {
        if (!started) {
          progressTo({ step: data.step });
          watch(data.step);
        }
      } else if (data.type === 'ready') {
        clearTimeout(stall);
        started = true;
        tracking.delegate = data.delegate;
        resolve(tracking);
      } else if (data.type === 'result') {
        // The hands. The worker sends them before it starts on the face, so
        // the face never holds them up, and the next frame can be on its way.
        tracking.busy = false;
        // A face result older than this means face tracking has stopped
        // keeping up (or failed): better no face than a frozen one.
        const recent = wantedFace && latestFace && performance.now() - latestFace.at < 300;
        tracking.onResult?.({
          time: data.time,
          hands: data.hands,
          face: recent ? latestFace.face : null,
          handMs: data.handMs,
          faceMs: recent ? latestFace.faceMs : 0,
        });
      } else if (data.type === 'face') {
        facePending = false;
        latestFace = { face: data.face, faceMs: data.faceMs, at: performance.now() };
      } else if (data.type === 'warning') {
        console.warn(data.message);
      } else if (data.type === 'faceReady') {
        faceReady = true;
        faceWaiters?.resolve();
      } else if (data.type === 'error') {
        if (data.stage === 'init') failed(new Error(data.message));
        else if (data.stage === 'face') faceWaiters?.reject(new Error(data.message));
        else {
          tracking.busy = false;
          facePending = false;
          console.error('Tracking error', data.message);
        }
      }
    };
    worker.postMessage({ type: 'init', delegate, runtime, model }, [runtime, model]);
  });
}

const TRACK_WIDTH = 1280;

function copyFrame(video) {
  const { videoWidth: width, videoHeight: height } = video;
  if (width <= TRACK_WIDTH) return createImageBitmap(video);
  return createImageBitmap(video, {
    resizeWidth: TRACK_WIDTH,
    resizeHeight: Math.round((height * TRACK_WIDTH) / width),
    resizeQuality: 'medium',
  });
}

// The fallback: the same models on the main thread (see handTracker.js).
async function createMainThreadTracking() {
  const hands = await getHandTracker();
  let face = null;
  let faceResult = null; // the newest, reused between face frames
  let faceMs = 0;
  let frames = 0;
  const tracking = {
    inWorker: false,
    delegate: hands.delegate,
    onResult: null,
    async send(video, time, wantFace) {
      const started = performance.now();
      const handResult = hands.detect(video, time);
      const handMs = performance.now() - started;
      frames++;
      if (!wantFace || !face) faceResult = null;
      else if (frames % FACE_EVERY === 0 || !faceResult) {
        const faceStarted = performance.now();
        faceResult = face.detect(video, time);
        faceMs = performance.now() - faceStarted;
      }
      tracking.onResult?.({ time, hands: handResult, face: faceResult, handMs, faceMs: faceResult ? faceMs : 0 });
      return true;
    },
    async loadFace() {
      face = await getFaceTracker();
    },
  };
  return tracking;
}
