import { HandLandmarker } from '@mediapipe/tasks-vision';
import { createLandmarker, shared } from './landmarker.js';
import { handOptions } from './models.js';

// MediaPipe Hand Landmarker on the page's main thread. Normally tracking runs
// in a worker (see tracking.js); this is the fallback when it can't. The
// model (~8 MB) is downloaded from Google once and cached by the browser.
export const getHandTracker = shared(() => createLandmarker(HandLandmarker, handOptions, 'hand'));
