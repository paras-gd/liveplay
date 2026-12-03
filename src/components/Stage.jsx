import { useEffect, useRef, useState } from 'react';
import { getInstrument } from '../data/instruments.js';
import { requestCamera, stopCamera } from '../vision/camera.js';
import { getHandTracker } from '../vision/handTracker.js';
import { coverTransform, toViewHands } from '../vision/coords.js';
import { drawHands } from '../vision/drawHands.js';
import { unlockAudio, isAudioRunning } from '../audio/engine.js';
import './Stage.css';

// The play screen. Three things run side by side:
//   1. the camera (a <video> element showing your webcam, mirrored)
//   2. the hand tracker (MediaPipe, finds your hands in each video frame)
//   3. the render loop (every animation frame: detect hands → let the
//      instrument react → draw the instrument and hands on a <canvas>)
//
// The loop runs ~60 times a second, so it reads and writes refs instead of
// React state. React only re-renders for slow things like status messages.

export default function Stage({ instrumentId, onExit }) {
  const meta = getInstrument(instrumentId);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const trackerRef = useRef(null);
  const instrumentRef = useRef(null);
  const viewRef = useRef({ width: 0, height: 0 });

  const [camera, setCamera] = useState('starting');
  const [cameraAttempt, setCameraAttempt] = useState(0);
  const [tracker, setTracker] = useState('loading');
  const [panelDismissed, setPanelDismissed] = useState(false);
  const [stats, setStats] = useState({ hands: 0, fps: 0 });
  const [audioOn, setAudioOn] = useState(isAudioRunning);

  // 1. Camera: ask for the webcam and attach it to the <video>.
  useEffect(() => {
    let cancelled = false;
    let stream = null;
    setCamera('starting');
    requestCamera()
      .then(async (s) => {
        if (cancelled) return stopCamera(s);
        stream = s;
        const video = videoRef.current;
        video.srcObject = s;
        try {
          await video.play();
        } catch {
          // play() is interrupted if the stage closes while starting
        }
        if (!cancelled) setCamera('on');
      })
      .catch((err) => {
        if (!cancelled) setCamera(err.code ?? 'missing');
      });
    return () => {
      cancelled = true;
      stopCamera(stream);
    };
  }, [cameraAttempt]);

  // 2. Hand tracker: load the model (shared and cached after the first time).
  useEffect(() => {
    let cancelled = false;
    getHandTracker()
      .then((t) => {
        if (cancelled) return;
        trackerRef.current = t;
        setTracker('ready');
      })
      .catch((err) => {
        console.error('Hand tracking failed to load', err);
        if (!cancelled) setTracker('failed');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 3. Instrument + render loop.
  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');

    // Match the canvas's pixel buffer to its size on screen (sharp on retina).
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const { clientWidth: width, clientHeight: height } = canvas;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      viewRef.current = { width, height };
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    meta.load().then((module) => {
      if (!cancelled) instrumentRef.current = module.create();
    });

    let hands = [];
    let lastVideoTime = -1;
    let detections = 0;
    let statsSince = performance.now();
    let warned = false;

    const frame = () => {
      raf = requestAnimationFrame(frame);
      const now = performance.now();
      const view = viewRef.current;
      const instrument = instrumentRef.current;
      const handTracker = trackerRef.current;
      const live = video.srcObject && video.readyState >= 2 && video.videoWidth > 0;

      // Only run detection when the camera has produced a new frame.
      if (handTracker && live && video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        try {
          const result = handTracker.detect(video, now);
          const transform = coverTransform(
            video.videoWidth,
            video.videoHeight,
            view.width,
            view.height,
          );
          hands = toViewHands(result, transform);
          instrument?.update(hands, now, view);
          detections++;
        } catch (err) {
          if (!warned) console.error('Hand detection error', err);
          warned = true;
        }
      } else if (!live) {
        hands = [];
      }

      ctx.clearRect(0, 0, view.width, view.height);
      instrument?.draw(ctx, now, view);
      drawHands(ctx, hands);
      instrument?.drawOverlay?.(ctx, now, view);

      // Twice a second, publish stats for the HUD.
      if (now - statsSince >= 500) {
        const fps = Math.round((detections * 1000) / (now - statsSince));
        const count = hands.length;
        detections = 0;
        statsSince = now;
        setStats((s) => (s.hands === count && s.fps === fps ? s : { hands: count, fps }));
        setAudioOn(isAudioRunning());
      }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      instrumentRef.current?.dispose();
      instrumentRef.current = null;
    };
  }, [meta]);

  // Keyboard: Escape leaves, other keys go to the instrument (handy for
  // testing without a camera).
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') return onExit();
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target.closest?.('button') && (e.key === ' ' || e.key === 'Enter')) return;
      turnSoundOn();
      if (instrumentRef.current?.keyDown(e.key, performance.now())) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onExit]);

  function turnSoundOn() {
    unlockAudio().then(() => setAudioOn(isAudioRunning()));
  }

  function onCanvasPointerDown(e) {
    turnSoundOn();
    const rect = e.currentTarget.getBoundingClientRect();
    instrumentRef.current?.pointerDown(
      e.clientX - rect.left,
      e.clientY - rect.top,
      performance.now(),
      viewRef.current,
    );
  }

  const tracking = camera === 'on' && tracker === 'ready';
  const handsText =
    stats.hands === 0 ? 'No hands in view' : stats.hands === 1 ? '1 hand' : '2 hands';

  return (
    <div className="stage" style={{ '--enamel': `var(--enamel-${meta.id})` }}>
      <video ref={videoRef} className="stage-video" playsInline muted aria-hidden="true" />
      <div className="stage-backdrop" data-camera={camera} aria-hidden="true" />
      <canvas
        ref={canvasRef}
        className="stage-canvas"
        onPointerDown={onCanvasPointerDown}
        role="img"
        aria-label={`${meta.name}. Click a pad to play it, or use the number keys.`}
      />

      <header className="stage-bar">
        <button type="button" className="stage-back" onClick={onExit}>
          Back to the board
        </button>
        <div className="stage-title">
          <span
            className={stats.hands > 0 ? 'stage-led is-on' : 'stage-led'}
            title={stats.hands > 0 ? 'Hands detected' : 'No hands detected'}
          />
          <h1>{meta.name}</h1>
        </div>
        <div className="stage-meters">
          {tracking && <span className="chip">{handsText}</span>}
          {tracking && <span className="chip">{stats.fps} fps</span>}
        </div>
      </header>

      {!panelDismissed && (
        <StatusPanel
          camera={camera}
          tracker={tracker}
          onRetry={() => setCameraAttempt((n) => n + 1)}
          onDismiss={() => setPanelDismissed(true)}
        />
      )}

      {!audioOn && (
        <button type="button" className="sound-gate" onClick={turnSoundOn}>
          Sound is off. Click here or press any key to turn it on.
        </button>
      )}

      <footer className="stage-hint">
        <p>{meta.howTo}</p>
        <p className="stage-hint-alt">No camera? Click the pads or press keys 1 to 8.</p>
      </footer>
    </div>
  );
}

const CAMERA_PROBLEMS = {
  blocked: {
    title: 'Camera access is blocked',
    body: 'Allow the camera from the icon in your browser’s address bar, then try again.',
  },
  missing: {
    title: 'No camera found',
    body: 'Connect a webcam, then try again.',
  },
  busy: {
    title: 'Your camera is in use',
    body: 'Another app (like Zoom or Teams) is using the camera. Close it, then try again.',
  },
  unsupported: {
    title: 'This page can’t use the camera',
    body: 'Open LivePlay over https or on localhost, in Chrome, Edge or Firefox.',
  },
};

function StatusPanel({ camera, tracker, onRetry, onDismiss }) {
  if (camera === 'starting') return <Loading text="Starting camera" />;

  const problem = CAMERA_PROBLEMS[camera];
  if (problem) {
    return (
      <div className="status-card" role="alert">
        <h2>{problem.title}</h2>
        <p>{problem.body} You can still play by clicking the pads.</p>
        <div className="status-actions">
          {camera !== 'unsupported' && (
            <button type="button" className="btn-primary" onClick={onRetry}>
              Try again
            </button>
          )}
          <button type="button" className="btn-quiet" onClick={onDismiss}>
            Play with mouse and keys
          </button>
        </div>
      </div>
    );
  }

  if (tracker === 'loading') return <Loading text="Loading hand tracking" />;
  if (tracker === 'failed') {
    return (
      <div className="status-card" role="alert">
        <h2>Hand tracking didn’t load</h2>
        <p>
          The hand model downloads from Google the first time you play. Check your connection,
          then reload the page.
        </p>
        <div className="status-actions">
          <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
            Reload
          </button>
          <button type="button" className="btn-quiet" onClick={onDismiss}>
            Play with mouse and keys
          </button>
        </div>
      </div>
    );
  }
  return null;
}

function Loading({ text }) {
  return (
    <div className="status-loading" role="status">
      <span className="loading-knob" aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}
