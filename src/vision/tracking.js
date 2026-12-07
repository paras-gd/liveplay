import { getGraphicsInfo } from './graphics.js';
import { getHandTracker } from './handTracker.js';
import { getFaceTracker } from './faceTracker.js';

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

let shared = null;

export function getTracking() {
  shared ??= createWorkerTracking()
    .catch((err) => {
      console.warn('Tracking in a worker is unavailable; tracking on the main thread.', err);
      return createMainThreadTracking();
    })
    .catch((err) => {
      shared = null; // allow a retry later
      throw err;
    });
  return shared;
}

// How often the face is tracked, for instruments that use it: every other
// camera frame (15 times a second from a 30 fps webcam). Finding hands takes
// about 12 ms a frame and the face about 15, so both on every frame came
// close to a 30 fps camera's 33 ms and tracking skipped frames. A face's
// expression changes slowly next to a strumming hand, so half as often is
// plenty for hearing you blow or open your mouth.
const FACE_EVERY = 2;

function createWorkerTracking() {
  const delegate = getGraphicsInfo().software ? 'CPU' : 'GPU';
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
      facePromise ??= new Promise((resolve, reject) => {
        faceWaiters = { resolve, reject };
        worker.postMessage({ type: 'face' });
      });
      return facePromise;
    },
  };
  let faceReady = false;
  let facePromise = null;
  let faceWaiters = null;

  return new Promise((resolve, reject) => {
    const failed = (err) => {
      worker.terminate();
      reject(err);
    };
    worker.onerror = (event) => failed(new Error(event.message || 'The tracking worker failed to start.'));
    worker.onmessage = ({ data }) => {
      if (data.type === 'ready') {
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
    worker.postMessage({ type: 'init', delegate });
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
