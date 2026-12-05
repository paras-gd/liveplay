import { FaceLandmarker } from '@mediapipe/tasks-vision';
import { createLandmarker, shared } from './landmarker.js';

// MediaPipe Face Landmarker finds a face and returns 478 landmarks on it,
// plus "blendshapes": 52 scores from 0 to 1 for expressions such as
// jawOpen (mouth open) or mouthPucker (lips pushed forward, as when you
// blow). The flute uses them to tell when you're blowing.
// The model (~4 MB) is downloaded from Google once and cached by the browser.

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

// Loaded once, the first time an instrument needs it.
export const getFaceTracker = shared(() =>
  createLandmarker(
    FaceLandmarker,
    (delegate) => ({
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: 'VIDEO',
      numFaces: 1,
      outputFaceBlendshapes: true,
      minFaceDetectionConfidence: 0.5,
      minFacePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    }),
    'face',
  ),
);
