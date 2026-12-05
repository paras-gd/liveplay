import { HandLandmarker } from '@mediapipe/tasks-vision';
import { createLandmarker, shared } from './landmarker.js';

// MediaPipe Hand Landmarker finds up to 2 hands in a video frame and returns
// 21 landmarks per hand (wrist, knuckles, finger joints and fingertips).
// The model (~8 MB) is downloaded from Google once and cached by the browser.

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

// Loaded once and shared between every instrument.
export const getHandTracker = shared(() =>
  createLandmarker(
    HandLandmarker,
    (delegate) => ({
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.6,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    }),
    'hand',
  ),
);
