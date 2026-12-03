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
