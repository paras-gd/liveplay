// MediaPipe returns landmark positions as fractions of the camera frame
// (x and y from 0 to 1). We need screen pixels instead, and two things get
// in the way:
//
//  1. The video fills the screen with `object-fit: cover`, so part of the
//     frame is cropped off the edges. coverTransform() works out how the
//     frame is scaled and offset, exactly like the CSS does.
//  2. The video is mirrored (like a selfie camera) so moving your right hand
//     moves the image to the right. MediaPipe sees the un-mirrored frame,
//     so we flip x with (1 - x).

export function coverTransform(sourceWidth, sourceHeight, viewWidth, viewHeight) {
  const scale = Math.max(viewWidth / sourceWidth, viewHeight / sourceHeight);
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;
  return { x: (viewWidth - width) / 2, y: (viewHeight - height) / 2, width, height };
}

export function toViewPoint(landmark, t) {
  return {
    x: t.x + (1 - landmark.x) * t.width,
    y: t.y + landmark.y * t.height,
    z: landmark.z,
  };
}

// Converts a HandLandmarkerResult into hands in screen pixels.
// Each hand gets a `key` that stays the same from frame to frame, so
// instruments can follow one hand's motion over time.
export function toViewHands(result, transform) {
  const labels = result.handedness.map((categories) => categories[0]?.categoryName ?? 'Hand');
  return result.landmarks.map((landmarks, i) => {
    const label = labels[i];
    const duplicate = labels.indexOf(label) !== labels.lastIndexOf(label);
    return {
      key: duplicate ? `${label}-${i}` : label,
      label,
      points: landmarks.map((landmark) => toViewPoint(landmark, transform)),
    };
  });
}

// Converts a FaceLandmarkerResult into what instruments need, in screen
// pixels: where the mouth is and how big the face is, plus the expression
// scores ("blendshapes") by name, such as scores.jawOpen. Null when there's
// no face in view.
const LIPS = { top: 13, bottom: 14, corner1: 61, corner2: 291 };
const EYES = [33, 263]; // outer corners
// The lips' outlines, in order around each loop (from MediaPipe's face mesh)
const LIP_OUTER = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185];
const LIP_INNER = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191];

export function toViewFace(result, transform) {
  const landmarks = result.faceLandmarks?.[0];
  if (!landmarks) return null;
  const at = (i) => toViewPoint(landmarks[i], transform);
  const [top, bottom, corner1, corner2] = Object.values(LIPS).map(at);
  const [eye1, eye2] = EYES.map(at);
  const scores = {};
  for (const { categoryName, score } of result.faceBlendshapes?.[0]?.categories ?? []) {
    scores[categoryName] = score;
  }
  return {
    mouth: {
      x: (corner1.x + corner2.x) / 2,
      y: (top.y + bottom.y) / 2,
      width: Math.hypot(corner2.x - corner1.x, corner2.y - corner1.y),
      gap: Math.hypot(bottom.x - top.x, bottom.y - top.y),
    },
    // Distance between the eyes: how big the face is on screen
    size: Math.hypot(eye2.x - eye1.x, eye2.y - eye1.y),
    // Head tilt (radians), from the line between the eyes
    tilt: Math.atan2(eye1.y - eye2.y, eye1.x - eye2.x),
    lips: { outer: LIP_OUTER.map(at), inner: LIP_INNER.map(at) },
    scores,
  };
}
