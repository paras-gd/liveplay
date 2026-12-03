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
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: 'user',
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 60 },
      },
    });
  } catch (err) {
    throw new CameraError(codeFor(err), err.message);
  }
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
