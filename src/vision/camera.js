// Webcam access through the browser's getUserMedia API.
// The browser shows its own permission prompt the first time.

export class CameraError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code; // 'blocked' | 'missing' | 'busy' | 'unsupported'
  }
}

export async function requestCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new CameraError('unsupported', 'Camera API not available (needs https or localhost).');
  }
  // Full HD where the webcam has it, for a sharper picture on big screens.
  // Tracking doesn't need it (tracking.js shrinks each frame to 1280 wide
  // first), so a 720p webcam works just as well. Phones get 720p: their
  // screens are small, and every pixel costs battery.
  const hd = isPhone() ? [1280, 720] : [1920, 1080];
  const video = {
    facingMode: 'user',
    width: { ideal: hd[0] },
    height: { ideal: hd[1] },
    frameRate: { ideal: 60, min: 24 },
  };
  try {
    // Many webcams offer an HD mode that only runs at 10 fps (uncompressed).
    // Asking for at least 24 fps makes the browser pick a fast mode instead.
    return await navigator.mediaDevices.getUserMedia({ audio: false, video });
  } catch (err) {
    if (err.name !== 'OverconstrainedError') throw new CameraError(codeFor(err), err.message);
  }
  try {
    // This camera can't do 24 fps at all: take whatever it can do.
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { ...video, frameRate: { ideal: 60 } },
    });
  } catch (err) {
    throw new CameraError(codeFor(err), err.message);
  }
}

// A touch screen as the main pointer, and a small one
function isPhone() {
  return matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
}

export function stopCamera(stream) {
  stream?.getTracks().forEach((track) => track.stop());
}

function codeFor(err) {
  switch (err.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'blocked';
    case 'NotReadableError':
    case 'AbortError':
      return 'busy'; // usually another app (Zoom, Teams, OBS) holds the camera
    default:
      return 'missing';
  }
}
