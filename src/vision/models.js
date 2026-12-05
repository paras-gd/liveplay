// The MediaPipe models we use and their settings, in one place: the tracking
// worker and the main-thread fallback both read them. Nothing here touches
// the page, so it also works inside a worker.

export const HAND_MODEL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
export const FACE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

// Up to 2 hands, 21 points each (wrist, knuckles, joints, fingertips)
export const handOptions = (delegate) => ({
  baseOptions: { modelAssetPath: HAND_MODEL, delegate },
  runningMode: 'VIDEO',
  numHands: 2,
  minHandDetectionConfidence: 0.6,
  minHandPresenceConfidence: 0.5,
  minTrackingConfidence: 0.5,
});

// One face, 478 points, plus "blendshapes": 52 expression scores from 0 to 1
// such as jawOpen and mouthPucker (the flute uses them to hear you blow)
export const faceOptions = (delegate) => ({
  baseOptions: { modelAssetPath: FACE_MODEL, delegate },
  runningMode: 'VIDEO',
  numFaces: 1,
  outputFaceBlendshapes: true,
  minFaceDetectionConfidence: 0.5,
  minFacePresenceConfidence: 0.5,
  minTrackingConfidence: 0.5,
});
