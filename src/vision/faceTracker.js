import { FaceLandmarker } from '@mediapipe/tasks-vision';
import { createLandmarker, shared } from './landmarker.js';
import { faceOptions } from './models.js';

// MediaPipe Face Landmarker on the page's main thread: the fallback when
// tracking can't run in a worker (see tracking.js). The flute uses the face
// to hear you blow. The model (~4 MB) is downloaded from Google once.
export const getFaceTracker = shared(() => createLandmarker(FaceLandmarker, faceOptions, 'face'));
