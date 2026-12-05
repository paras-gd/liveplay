import { useEffect, useRef, useState } from 'react';
import { getInstrument } from '../data/instruments.js';
import { requestCamera, stopCamera } from '../vision/camera.js';
import { getHandTracker } from '../vision/handTracker.js';
import { getFaceTracker } from '../vision/faceTracker.js';
import { getGraphicsInfo } from '../vision/graphics.js';
import { coverTransform, toViewFace, toViewHands } from '../vision/coords.js';
import { drawHands } from '../vision/drawHands.js';
import { createHandSmoother } from '../vision/handSmoother.js';
import { unlockAudio, isAudioRunning } from '../audio/engine.js';
import ControlPanel from './ControlPanel.jsx';
import './Stage.css';

// The play screen. Three things run side by side:
//   1. the camera (a <video> element showing your webcam, mirrored)
//   2. the hand tracker (MediaPipe, finds your hands in each video frame),
//      plus a face tracker for instruments that need your face (the flute)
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
  const faceTrackerRef = useRef(null);
  const instrumentRef = useRef(null);
  const viewRef = useRef({ width: 0, height: 0 });
  const panelRef = useRef(null);

  const [camera, setCamera] = useState('starting');
  const [cameraAttempt, setCameraAttempt] = useState(0);
  const [tracker, setTracker] = useState('loading');
  const [faceTracker, setFaceTracker] = useState(meta.face ? 'loading' : 'off');
  const [panelDismissed, setPanelDismissed] = useState(false);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [audioOn, setAudioOn] = useState(isAudioRunning);
  const [perfOpen, setPerfOpen] = useState(false);
  const [controls, setControls] = useState(null);
  const [controlValues, setControlValues] = useState({});
  const [panelHeight, setPanelHeight] = useState(null);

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

  // 2b. Face tracker, only for instruments that need it.
  useEffect(() => {
    if (!meta.face) return undefined;
    let cancelled = false;
    getFaceTracker()
      .then((t) => {
        if (cancelled) return;
        faceTrackerRef.current = t;
        setFaceTracker('ready');
      })
      .catch((err) => {
        console.error('Face tracking failed to load', err);
        if (!cancelled) setFaceTracker('failed');
      });
    return () => {
      cancelled = true;
      faceTrackerRef.current = null;
    };
  }, [meta]);

  // 3. Instrument + render loop.
  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    // Without a graphics card every canvas pixel costs CPU time, so draw at 1x.
    const maxDpr = getGraphicsInfo().software ? 1 : 2;

    // Match the canvas's pixel buffer to its size on screen (sharp on retina).
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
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
      if (cancelled) return;
      const instrument = module.create();
      instrumentRef.current = instrument;
      // Instruments with knobs (like the guitar's amp) get a control panel.
      if (instrument.controls) {
        setControls(instrument.controls);
        setControlValues(instrument.getControlValues());
      }
    });

    // Which camera frames are new? A live camera's video.currentTime keeps
    // ticking between frames, so it can't tell us. requestVideoFrameCallback
    // can: the browser calls it once for every new frame the camera delivers.
    // The screen usually redraws at 60 fps and a webcam sends 30, so without
    // this we'd detect every frame twice, and the strike detector would read
    // the repeat as your hand stopping dead.
    const canWatchFrames = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;
    let watching = false;
    let watchHandle = 0;
    let newFrame = false;
    let lastVideoTime = -1;

    let hands = [];
    let face = null;
    let warned = false;
    const meter = createMeter();
    // Draws hands smoothly at the screen's rate between 30 fps camera frames.
    const smoother = createHandSmoother();

    const onVideoFrame = () => {
      watching = false;
      newFrame = true;
      meter.cameraFrames++;
    };

    const frame = () => {
      raf = requestAnimationFrame(frame);
      const now = performance.now();
      const view = viewRef.current;
      const instrument = instrumentRef.current;
      const handTracker = trackerRef.current;
      const live = video.srcObject && video.readyState >= 2 && video.videoWidth > 0;

      if (live && canWatchFrames && !watching) {
        watchHandle = video.requestVideoFrameCallback(onVideoFrame);
        watching = true;
      }
      const hasNewFrame = canWatchFrames ? newFrame : video.currentTime !== lastVideoTime;

      // Only run detection when the camera has produced a new frame.
      if (handTracker && live && hasNewFrame) {
        newFrame = false;
        lastVideoTime = video.currentTime;
        try {
          const started = performance.now();
          const result = handTracker.detect(video, now);
          meter.detectMs += performance.now() - started;
          meter.detections++;
          const transform = coverTransform(
            video.videoWidth,
            video.videoHeight,
            view.width,
            view.height,
          );
          hands = toViewHands(result, transform);
          smoother.update(hands, now);
          const faceTracker = faceTrackerRef.current;
          if (faceTracker) {
            const faceStarted = performance.now();
            face = toViewFace(faceTracker.detect(video, now), transform);
            meter.faceMs += performance.now() - faceStarted;
          }
          // Instruments react to the raw tracked positions, not the
          // predicted ones, so a prediction can't play a drum by mistake.
          instrument?.update(hands, now, view, face);
        } catch (err) {
          if (!warned) console.error('Hand detection error', err);
          warned = true;
        }
      } else if (!live) {
        hands = [];
        face = null;
      }
      const shownHands = live ? smoother.predict(now) : [];

      const drawStarted = performance.now();
      ctx.clearRect(0, 0, view.width, view.height);
      instrument?.draw(ctx, now, view);
      drawHands(ctx, shownHands);
      instrument?.drawOverlay?.(ctx, now, view, shownHands);
      meter.drawMs += performance.now() - drawStarted;
      meter.screenFrames++;

      // Twice a second, publish stats for the HUD.
      if (now - meter.since >= 500) {
        const next = meter.read(now, hands.length, canWatchFrames, meta.face ? face !== null : null);
        setStats((s) => (sameStats(s, next) ? s : next));
        setAudioOn(isAudioRunning());
      }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      if (watching) video.cancelVideoFrameCallback(watchHandle);
      observer.disconnect();
      instrumentRef.current?.dispose();
      instrumentRef.current = null;
    };
  }, [meta]);

  // The hint above the control panel needs to know how tall the panel is.
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return undefined;
    const observer = new ResizeObserver(() => setPanelHeight(panel.offsetHeight));
    observer.observe(panel);
    return () => observer.disconnect();
  }, [controls]);

  // Keyboard: Escape leaves, other keys go to the instrument (handy for
  // testing without a camera). Instruments can also hear keys being let go
  // (the flute blows while you hold Space); leaving the window lets go of
  // every key, shown as `null`.
  useEffect(() => {
    const onKeyUp = (e) => instrumentRef.current?.keyUp?.(e.key, performance.now());
    const onBlur = () => instrumentRef.current?.keyUp?.(null, performance.now());
    const onKey = (e) => {
      if (e.key === 'Escape') return onExit();
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      // Keys that operate a focused button or knob belong to it, not the instrument.
      if (CONTROL_KEYS.includes(e.key) && e.target.closest?.('button, [role="slider"]')) return;
      turnSoundOn();
      if (instrumentRef.current?.keyDown(e.key, performance.now())) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [onExit]);

  function turnSoundOn() {
    unlockAudio().then(() => setAudioOn(isAudioRunning()));
  }

  // Mouse and touch on the canvas, in canvas pixels. Moves and releases are
  // optional for instruments; the guitar uses them for dragging across strings.
  function forwardPointer(method, e) {
    const rect = e.currentTarget.getBoundingClientRect();
    instrumentRef.current?.[method]?.(
      e.clientX - rect.left,
      e.clientY - rect.top,
      performance.now(),
      viewRef.current,
    );
  }

  function onCanvasPointerDown(e) {
    turnSoundOn();
    e.currentTarget.setPointerCapture(e.pointerId);
    forwardPointer('pointerDown', e);
  }

  function changeControl(id, value) {
    instrumentRef.current?.setControl(id, value);
    setControlValues((current) => ({ ...current, [id]: value }));
  }

  function applyPreset(values) {
    for (const [id, value] of Object.entries(values)) instrumentRef.current?.setControl(id, value);
    setControlValues((current) => ({ ...current, ...values }));
  }

  const tracking = camera === 'on' && tracker === 'ready';
  const handsText =
    stats.hands === 0 ? 'No hands in view' : stats.hands === 1 ? '1 hand' : '2 hands';

  const graphics = getGraphicsInfo();
  const problems = tracking ? findProblems(stats, graphics) : [];
  const problemKey = problems.map((p) => p.id).join();

  // Open the performance panel by itself when something new is holding
  // tracking back, so you see the fix without having to look for it.
  useEffect(() => {
    if (problemKey) setPerfOpen(true);
  }, [problemKey]);

  return (
    <div
      className="stage"
      data-controls={controls ? 'yes' : undefined}
      style={{
        '--enamel': `var(--enamel-${meta.id})`,
        ...(panelHeight && { '--panel-height': `${panelHeight}px` }),
      }}
    >
      <video ref={videoRef} className="stage-video" playsInline muted aria-hidden="true" />
      <div className="stage-shade" aria-hidden="true" />
      <div className="stage-backdrop" data-camera={camera} aria-hidden="true" />
      <canvas
        ref={canvasRef}
        className="stage-canvas"
        onPointerDown={onCanvasPointerDown}
        onPointerMove={(e) => forwardPointer('pointerMove', e)}
        onPointerUp={(e) => forwardPointer('pointerUp', e)}
        onPointerCancel={(e) => forwardPointer('pointerUp', e)}
        role="img"
        aria-label={`${meta.name}. ${meta.noCamera}`}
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
          {tracking && faceTracker === 'ready' && (
            <span className="chip">{stats.face ? 'Face found' : 'No face in view'}</span>
          )}
          {faceTracker === 'failed' && <span className="chip">Face tracking didn’t load</span>}
          {tracking && (
            <button
              type="button"
              className="chip chip-button"
              data-warn={problems.length > 0 || undefined}
              aria-expanded={perfOpen}
              aria-controls="perf-panel"
              aria-label={`${stats.screenFps} fps. Performance details`}
              onClick={() => setPerfOpen((open) => !open)}
            >
              {stats.screenFps} fps
            </button>
          )}
        </div>
      </header>

      {tracking && perfOpen && (
        <PerfPanel
          stats={stats}
          runsOn={trackerRef.current?.delegate === 'GPU' ? graphics.renderer : 'CPU only'}
          tracksFace={faceTracker === 'ready'}
          problems={problems}
          onHide={() => setPerfOpen(false)}
        />
      )}

      {!panelDismissed && (
        <StatusPanel
          camera={camera}
          tracker={tracker}
          faceTracker={faceTracker}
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
        <p className="stage-hint-alt">No camera? {meta.noCamera}</p>
      </footer>

      {controls && (
        <ControlPanel
          panelRef={panelRef}
          controls={controls}
          values={controlValues}
          onChange={changeControl}
          onPreset={applyPreset}
        />
      )}
    </div>
  );
}

const CONTROL_KEYS = [
  ' ',
  'Enter',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'PageUp',
  'PageDown',
  'Home',
  'End',
];

const EMPTY_STATS = {
  hands: 0,
  trackFps: 0,
  cameraFps: null,
  screenFps: 0,
  detectMs: 0,
  faceMs: 0,
  face: null,
  drawMs: 0,
  cameraSlow: false,
  trackingSlow: false,
};

// Counts what happens in the render loop and turns it into per-second rates.
function createMeter() {
  let slowCameraReads = 0;
  let slowTrackingReads = 0;
  const meter = {
    since: performance.now(),
    cameraFrames: 0,
    detections: 0,
    screenFrames: 0,
    detectMs: 0,
    faceMs: 0,
    drawMs: 0,
    read(now, hands, knowsCameraRate, face) {
      const seconds = (now - meter.since) / 1000;
      const cameraFps = knowsCameraRate ? Math.round(meter.cameraFrames / seconds) : null;
      const detectMs = meter.detections ? Math.round(meter.detectMs / meter.detections) : 0;
      const trackFps = Math.round(meter.detections / seconds);
      // Tracking is behind when it skips camera frames (or, if we can't count
      // camera frames, when one detection takes longer than a 24 fps frame).
      const behind = cameraFps === null ? detectMs > 42 : cameraFps > 0 && trackFps < cameraFps * 0.8;
      // Only call something slow once it has stayed slow for two seconds.
      slowCameraReads = cameraFps > 0 && cameraFps < 20 ? slowCameraReads + 1 : 0;
      slowTrackingReads = behind ? slowTrackingReads + 1 : 0;
      const stats = {
        hands,
        trackFps,
        cameraFps,
        screenFps: Math.round(meter.screenFrames / seconds),
        detectMs,
        faceMs: meter.detections ? Math.round(meter.faceMs / meter.detections) : 0,
        face,
        drawMs: meter.screenFrames ? Math.round((meter.drawMs / meter.screenFrames) * 10) / 10 : 0,
        cameraSlow: slowCameraReads >= 4,
        trackingSlow: slowTrackingReads >= 4,
      };
      Object.assign(meter, {
        since: now,
        cameraFrames: 0,
        detections: 0,
        screenFrames: 0,
        detectMs: 0,
        faceMs: 0,
        drawMs: 0,
      });
      return stats;
    },
  };
  return meter;
}

function sameStats(a, b) {
  return Object.keys(b).every((key) => a[key] === b[key]);
}

// Things that make tracking slow, each with what to do about it.
function findProblems(stats, graphics) {
  const problems = [];
  if (graphics.software) {
    problems.push({
      id: 'software',
      text: 'Your browser is drawing without the graphics card, which slows everything down. In Chrome, open Settings, then System, turn on “Use graphics acceleration when available”, and relaunch.',
    });
  }
  if (stats.cameraSlow) {
    problems.push({
      id: 'camera',
      text: `Your camera is sending only ${stats.cameraFps} ${stats.cameraFps === 1 ? 'frame' : 'frames'} a second. Webcams slow down in dim light to take brighter pictures, so turning on a light or facing a window usually fixes it.`,
    });
  }
  if (stats.trackingSlow && !graphics.software) {
    problems.push({
      id: 'tracking',
      text: `Finding your hands takes ${stats.detectMs} ms per frame on this computer, so some camera frames are skipped. Close other tabs and apps, and plug in the charger if you’re on battery.`,
    });
  }
  return problems;
}

function PerfPanel({ stats, runsOn, tracksFace, problems, onHide }) {
  const rows = [
    ['Screen', `${stats.screenFps} fps, ${stats.drawMs} ms to draw`],
    ['Camera', stats.cameraFps === null ? 'Unknown' : `${stats.cameraFps} fps`],
    ['Hand tracking', `${stats.trackFps} fps, ${stats.detectMs} ms each`],
    ...(tracksFace ? [['Face tracking', `${stats.faceMs} ms each`]] : []),
    ['Runs on', runsOn],
  ];
  return (
    <section id="perf-panel" className="perf-panel" aria-label="Performance">
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {problems.length > 0 ? (
        problems.map((p) => (
          <p key={p.id} className="perf-problem">
            {p.text}
          </p>
        ))
      ) : stats.cameraFps > 0 ? (
        <p className="perf-ok">
          Hand tracking keeps up with every camera frame. Between frames your hands are predicted,
          so they move at the screen’s frame rate.
        </p>
      ) : null}
      <button type="button" className="btn-quiet perf-hide" onClick={onHide}>
        Hide
      </button>
    </section>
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

function StatusPanel({ camera, tracker, faceTracker, onRetry, onDismiss }) {
  if (camera === 'starting') return <Loading text="Starting camera" />;

  const problem = CAMERA_PROBLEMS[camera];
  if (problem) {
    return (
      <div className="status-card" role="alert">
        <h2>{problem.title}</h2>
        <p>{problem.body} You can still play with the mouse and keys.</p>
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
  if (faceTracker === 'loading') return <Loading text="Loading face tracking" />;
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
