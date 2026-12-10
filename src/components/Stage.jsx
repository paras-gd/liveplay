import { useEffect, useRef, useState } from 'react';
import { getInstrument } from '../data/instruments.js';
import { requestCamera, stopCamera } from '../vision/camera.js';
import { getTracking, watchTrackingProgress } from '../vision/tracking.js';
import { getGraphicsInfo } from '../vision/graphics.js';
import { coverTransform, toViewFace, toViewHands } from '../vision/coords.js';
import { drawHands, drawMouth } from '../vision/drawHands.js';
import { createHandSmoother } from '../vision/handSmoother.js';
import { unlockAudio, isAudioRunning } from '../audio/engine.js';
import ControlPanel from './ControlPanel.jsx';
import './Stage.css';

// The play screen. Three things run side by side:
//   1. the camera (a <video> element showing your webcam, mirrored)
//   2. tracking (MediaPipe finds your hands, and your face for the flute, in
//      each new camera frame), in a background thread when the browser
//      allows it, so it never holds up drawing
//   3. the render loop (every screen refresh: draw the instrument and your
//      hands on a <canvas>). When tracking results arrive, the instrument
//      reacts to them.
//
// The loop runs up to 144 times a second, so it reads and writes refs instead
// of React state. React only re-renders for slow things like status messages.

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
  const [trackerError, setTrackerError] = useState(null);
  const [faceTracker, setFaceTracker] = useState(meta.face ? 'loading' : 'off');
  const [panelDismissed, setPanelDismissed] = useState(false);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [audioOn, setAudioOn] = useState(isAudioRunning);
  const [perfOpen, setPerfOpen] = useState(false);
  const [controls, setControls] = useState(null);
  const [controlValues, setControlValues] = useState({});
  const [panelHeight, setPanelHeight] = useState(null);
  // How much of the camera picture to show: dim, normal, or blackout (only
  // the tracked lines). Remembered for next time.
  const [cameraView, setCameraView] = useState(() => readSetting('cameraView', 'normal'));
  const cameraViewRef = useRef(cameraView);
  // Phones: the sound controls fold into a "Sound" button, and how to play
  // into a "How to play" button, so the instrument has the screen
  const smallScreen = useMediaQuery(SMALL_SCREEN);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [howToPinned, setHowToPinned] = useState(null); // null: automatic

  // Keep the screen on while you play: with your hands in the air, nothing
  // touches the screen, and a phone would dim and lock itself.
  useEffect(() => {
    if (!navigator.wakeLock) return undefined;
    let lock = null;
    let done = false;
    const acquire = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then(
        (next) => {
          if (done) next.release();
          else lock = next;
        },
        () => {}, // refused (battery saver, or not allowed): the screen just sleeps as usual
      );
    };
    acquire();
    // The browser drops the lock when you switch away; take it again on return
    document.addEventListener('visibilitychange', acquire);
    return () => {
      done = true;
      document.removeEventListener('visibilitychange', acquire);
      lock?.release().catch(() => {});
    };
  }, []);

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

  // 2. Tracking: load the hand model (shared and cached after the first time).
  useEffect(() => {
    let cancelled = false;
    getTracking()
      .then((t) => {
        if (cancelled) return;
        trackerRef.current = t;
        setTracker('ready');
      })
      .catch((err) => {
        console.error('Hand tracking failed to load', err);
        if (cancelled) return;
        setTrackerError(String(err?.message ?? err));
        setTracker('failed');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 2b. The face model, only for instruments that need it.
  useEffect(() => {
    if (!meta.face) return undefined;
    let cancelled = false;
    getTracking()
      .then((t) => t.loadFace())
      .then(() => {
        if (cancelled) return;
        faceTrackerRef.current = true;
        setFaceTracker('ready');
      })
      .catch((err) => {
        console.error('Face tracking failed to load', err);
        if (!cancelled) setFaceTracker('failed');
      });
    return () => {
      cancelled = true;
      faceTrackerRef.current = false;
    };
  }, [meta]);

  // 3. Instrument + render loop.
  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    // Draw at up to twice the screen's resolution, so lines stay crisp on
    // sharp screens. Every canvas pixel costs drawing time, though (the drum
    // kit took 3.3 ms to draw at 1.25x and 6.3 ms at 2x on a laptop's built-in
    // graphics, of a 6.9 ms frame at 144 Hz), so if drawing takes longer than
    // DRAW_BUDGET_MS the canvas steps down to 1.5x. Without a graphics card
    // every pixel costs CPU time, so draw at 1x.
    let maxDpr = getGraphicsInfo().software ? 1 : 2;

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
    // The screen redraws up to 144 times a second and a webcam sends 30, so
    // without this we'd track every frame several times, and the strike
    // detector would read the repeat as your hand stopping dead.
    const canWatchFrames = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;
    let watching = false;
    let watchHandle = 0;
    let lastVideoTime = -1;
    let lastAnnounced = 0; // when requestVideoFrameCallback last announced a frame
    let lastTracked = 0;

    let hands = [];
    let face = null;
    let warned = false;
    const meter = createMeter();
    // Draws hands smoothly at the screen's rate between 30 fps camera frames.
    const smoother = createHandSmoother();

    // Tracking results arrive whenever the tracker has finished a frame.
    // `time` is when that frame was taken, so speeds measured from it are
    // steady even if tracking takes longer on some frames.
    const onResult = (result) => {
      if (cancelled) return;
      const view = viewRef.current;
      meter.detectMs += result.handMs;
      meter.faceMs += result.faceMs;
      meter.detections++;
      const transform = coverTransform(video.videoWidth, video.videoHeight, view.width, view.height);
      hands = toViewHands(result.hands, transform);
      face = result.face ? toViewFace(result.face, transform) : null;
      smoother.update(hands, result.time);
      try {
        // Instruments react to the raw tracked positions, not the
        // predicted ones, so a prediction can't play a drum by mistake.
        instrumentRef.current?.update(hands, result.time, view, face);
      } catch (err) {
        if (!warned) console.error('Instrument error', err);
        warned = true;
      }
    };

    // Hand a new camera frame to the tracker. If it's still busy with the
    // last one, this frame is skipped rather than queued, so results never
    // fall behind the camera.
    const track = (time) => {
      const tracking = trackerRef.current;
      if (!tracking) return;
      lastTracked = time;
      tracking.onResult = onResult;
      tracking.send(video, time, Boolean(meta.face && faceTrackerRef.current)).catch((err) => {
        if (!warned) console.error('Hand detection error', err);
        warned = true;
      });
    };

    const onVideoFrame = () => {
      watching = false;
      lastAnnounced = performance.now();
      meter.cameraFrames++;
      track(lastAnnounced);
    };

    const frame = () => {
      raf = requestAnimationFrame(frame);
      const now = performance.now();
      const view = viewRef.current;
      const instrument = instrumentRef.current;
      const live = video.srcObject && video.readyState >= 2 && video.videoWidth > 0;

      if (live && canWatchFrames && !watching) {
        watchHandle = video.requestVideoFrameCallback(onVideoFrame);
        watching = true;
      }
      // Without requestVideoFrameCallback, or if the browser stops announcing
      // frames (some do for a video you can't see, as in Blackout), watch the
      // video's clock instead, at most 30 times a second.
      const announcing = canWatchFrames && now - lastAnnounced < 250;
      if (live && !announcing && video.currentTime !== lastVideoTime && now - lastTracked > 30) {
        lastVideoTime = video.currentTime;
        meter.cameraFrames++;
        track(now);
      }
      if (!live) {
        hands = [];
        face = null;
      }
      const shownHands = live ? smoother.predict(now) : [];

      const drawStarted = performance.now();
      ctx.clearRect(0, 0, view.width, view.height);
      instrument?.draw(ctx, now, view);
      const blackout = cameraViewRef.current === 'blackout';
      drawHands(ctx, shownHands, blackout);
      if (blackout && live) drawMouth(ctx, face);
      instrument?.drawOverlay?.(ctx, now, view, shownHands);
      meter.drawMs += performance.now() - drawStarted;
      meter.screenFrames++;

      // Twice a second, publish stats for the HUD.
      if (now - meter.since >= 500) {
        const next = meter.read(now, hands.length, canWatchFrames, meta.face ? face !== null : null);
        if (next.drawMs > DRAW_BUDGET_MS && maxDpr > 1.5) {
          maxDpr = 1.5;
          resize();
        }
        setStats((s) => (sameStats(s, next) ? s : next));
        setAudioOn(isAudioRunning());
      }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      if (trackerRef.current?.onResult === onResult) trackerRef.current.onResult = null;
      if (watching) video.cancelVideoFrameCallback(watchHandle);
      observer.disconnect();
      instrumentRef.current?.dispose();
      instrumentRef.current = null;
    };
  }, [meta]);

  function changeCameraView(next) {
    cameraViewRef.current = next;
    setCameraView(next);
    saveSetting('cameraView', next);
  }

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
      if (CONTROL_KEYS.includes(e.key) && e.target.closest?.('button, select, [role="slider"]')) return;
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
    setControlsOpen(false);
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
  const cameraUnavailable = camera !== 'on' && camera !== 'starting';

  // How to play: big while your hands aren't in view, small once you're
  // playing. It waits two seconds before growing again, so a hand leaving the
  // picture for a moment doesn't flash it back up.
  const [compactHowTo, setCompactHowTo] = useState(false);
  useEffect(() => {
    if (stats.hands > 0) {
      setCompactHowTo(true);
      return undefined;
    }
    const timer = setTimeout(() => setCompactHowTo(false), 2000);
    return () => clearTimeout(timer);
  }, [stats.hands]);
  const handsText =
    stats.hands === 0 ? 'No hands in view' : stats.hands === 1 ? '1 hand' : '2 hands';

  const graphics = getGraphicsInfo();
  const onBattery = useOnBattery();
  const problems = tracking ? findProblems(stats, graphics, onBattery) : [];
  const problemKey = problems.map((p) => p.id).join();

  // Open the performance panel by itself when something new is holding
  // tracking back, so you see the fix without having to look for it. (Not on
  // a phone, where it would cover the instrument: the fps button's red dot
  // says there's something to see.)
  useEffect(() => {
    if (problemKey && !smallScreen) setPerfOpen(true);
  }, [problemKey, smallScreen]);

  // Without a camera, play by touch or with the mouse and keys
  const byHand = TOUCH ? ['Touch', meta.noCameraTouch] : ['Mouse and keys', meta.noCamera];
  const howToSteps = cameraUnavailable
    ? [byHand]
    : [...(TOUCH && smallScreen ? [PHONE_STEP] : []), ...meta.howTo];
  const howToOpen = howToPinned ?? !compactHowTo;

  return (
    <div
      className="stage"
      data-controls={controls ? 'yes' : undefined}
      data-view={cameraView}
      data-software={graphics.software || undefined}
      style={{
        '--light': `var(--light-${meta.id})`,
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
        <button type="button" className="pill stage-back" onClick={onExit}>
          All instruments
        </button>
        <div className="stage-title">
          <span
            className={stats.hands > 0 ? 'stage-light is-on' : 'stage-light'}
            title={stats.hands > 0 ? 'Hands detected' : 'No hands detected'}
          />
          <h1>{meta.name}</h1>
        </div>
        <div className="stage-meters">
          {camera === 'on' && <CameraViewSwitch value={cameraView} onChange={changeCameraView} />}
          {tracking && <span className="pill chip">{handsText}</span>}
          {tracking && faceTracker === 'ready' && (
            <span className="pill chip">{stats.face ? 'Face found' : 'No face in view'}</span>
          )}
          {faceTracker === 'failed' && <span className="pill chip chip-alert">Face tracking didn’t load</span>}
          {tracking && (
            <button
              type="button"
              className="pill chip chip-button"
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
          runsOn={
            (trackerRef.current?.delegate === 'GPU' ? graphics.renderer : 'CPU only') +
            (trackerRef.current?.inWorker ? ', in the background' : ', on the page')
          }
          tracksFace={faceTracker === 'ready'}
          problems={problems}
          onHide={() => setPerfOpen(false)}
        />
      )}

      {!panelDismissed && (
        <StatusPanel
          camera={camera}
          tracker={tracker}
          trackerError={trackerError}
          faceTracker={faceTracker}
          onRetry={() => setCameraAttempt((n) => n + 1)}
          onDismiss={() => setPanelDismissed(true)}
        />
      )}

      {!audioOn && (
        <button type="button" className="pill sound-gate" onClick={turnSoundOn}>
          {TOUCH
            ? 'Sound is off. Tap here to turn it on.'
            : 'Sound is off. Click here or press any key to turn it on.'}
        </button>
      )}

      {smallScreen ? (
        <div className="stage-dock">
          {howToOpen ? (
            <HowToPlay
              steps={howToSteps}
              noCamera={cameraUnavailable ? null : byHand[1]}
              onClose={() => setHowToPinned(false)}
            />
          ) : (
            <button type="button" className="pill" onClick={() => setHowToPinned(true)}>
              How to play
            </button>
          )}
          {controls && (
            <button
              type="button"
              className="pill dock-sound"
              aria-expanded={controlsOpen}
              onClick={() => setControlsOpen((open) => !open)}
            >
              Sound
            </button>
          )}
        </div>
      ) : (
        <HowToPlay
          steps={howToSteps}
          noCamera={cameraUnavailable ? null : byHand[1]}
          compact={compactHowTo}
        />
      )}

      {controls && (!smallScreen || controlsOpen) && (
        <ControlPanel
          panelRef={panelRef}
          controls={controls}
          values={controlValues}
          onChange={changeControl}
          onPreset={applyPreset}
          onClose={smallScreen ? () => setControlsOpen(false) : null}
        />
      )}
    </div>
  );
}

// Drawing slower than this (ms per frame, on average) steps the canvas down
// from 2x to 1.5x resolution
const DRAW_BUDGET_MS = 4;

// What counts as a phone-sized screen (matches the CSS)
const SMALL_SCREEN = '(max-width: 760px), (max-height: 500px)';
// A touch screen is the main way to point (a phone or tablet)
const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const PHONE_STEP = ['Phone', 'Prop it up so both hands are free.'];

// True while a laptop runs on its battery (where the browser says: Chrome
// and Edge do)
function useOnBattery() {
  const [onBattery, setOnBattery] = useState(false);
  useEffect(() => {
    if (!navigator.getBattery) return undefined;
    let battery = null;
    let gone = false;
    const update = () => setOnBattery(!battery.charging);
    navigator.getBattery().then(
      (found) => {
        if (gone) return;
        battery = found;
        update();
        battery.addEventListener('chargingchange', update);
      },
      () => {},
    );
    return () => {
      gone = true;
      battery?.removeEventListener('chargingchange', update);
    };
  }, []);
  return onBattery;
}

function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const list = matchMedia(query);
    const update = () => setMatches(list.matches);
    list.addEventListener('change', update);
    return () => list.removeEventListener('change', update);
  }, [query]);
  return matches;
}

// How to play, one line per hand (or gesture), in big italic type along the
// bottom left. On a phone it's a card in the bottom corner that you can close.
function HowToPlay({ steps, noCamera, compact = false, onClose = null }) {
  return (
    <section
      className="howto"
      data-compact={compact || undefined}
      data-card={onClose ? 'yes' : undefined}
      aria-label="How to play"
    >
      {onClose && (
        <button type="button" className="howto-close" onClick={onClose} aria-label="Close how to play">
          ×
        </button>
      )}
      <dl>
        {steps.map(([who, what, whatByTouch]) => (
          <div key={who} className="howto-step">
            <dt>{who}</dt>
            <dd>{(TOUCH && whatByTouch) || what}</dd>
          </div>
        ))}
      </dl>
      {noCamera && (
        <p className="howto-alt">
          <span>No camera?</span> {noCamera}
        </p>
      )}
    </section>
  );
}

const CAMERA_VIEWS = [
  ['dim', 'Dim'],
  ['normal', 'Normal'],
  ['blackout', 'Blackout'],
];

// Dim: a dark, grey camera picture, so the instrument stands out.
// Blackout: no picture at all, only the tracked lines of your hands, glowing.
function CameraViewSwitch({ value, onChange }) {
  return (
    <div className="view-switch" role="radiogroup" aria-label="Camera picture">
      {CAMERA_VIEWS.map(([view, label]) => (
        <button
          key={view}
          type="button"
          role="radio"
          aria-checked={value === view}
          onClick={() => onChange(view)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

// Settings remembered between visits (if the browser allows storage)
function readSetting(name, fallback) {
  try {
    return localStorage.getItem(`liveplay.${name}`) ?? fallback;
  } catch {
    return fallback;
  }
}

function saveSetting(name, value) {
  try {
    localStorage.setItem(`liveplay.${name}`, value);
  } catch {
    // private browsing: just don't remember
  }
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
  screenCapped: false,
};

// Counts what happens in the render loop and turns it into per-second rates.
function createMeter() {
  let slowCameraReads = 0;
  let slowTrackingReads = 0;
  let cappedReads = 0;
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
      // A screen stuck at about 30 frames a second: a power saver at work
      const screenFps = Math.round(meter.screenFrames / seconds);
      cappedReads = screenFps >= 24 && screenFps <= 33 ? cappedReads + 1 : 0;
      const stats = {
        hands,
        trackFps,
        cameraFps,
        screenFps,
        detectMs,
        faceMs: meter.detections ? Math.round(meter.faceMs / meter.detections) : 0,
        face,
        drawMs: meter.screenFrames ? Math.round((meter.drawMs / meter.screenFrames) * 10) / 10 : 0,
        cameraSlow: slowCameraReads >= 4,
        trackingSlow: slowTrackingReads >= 4,
        screenCapped: cappedReads >= 4,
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
function findProblems(stats, graphics, onBattery) {
  const problems = [];
  if (stats.screenCapped && onBattery) {
    problems.push({
      id: 'battery',
      text: 'On battery, this device’s power saving holds the screen to about 30 frames a second. Plug in the charger, or turn power saving off (in Chrome on a computer: Settings, then Performance, then Energy Saver).',
    });
  }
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
      <button type="button" className="pill perf-hide" onClick={onHide}>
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

function StatusPanel({ camera, tracker, trackerError, faceTracker, onRetry, onDismiss }) {
  const byHand = TOUCH ? 'Play by touch' : 'Play with mouse and keys';
  if (camera === 'starting') return <Loading text="Starting camera" />;

  const problem = CAMERA_PROBLEMS[camera];
  if (problem) {
    return (
      <div className="status-card" role="alert">
        <h2>{problem.title}</h2>
        <p>
          {problem.body} You can still play {TOUCH ? 'by touch' : 'with the mouse and keys'}.
        </p>
        <div className="status-actions">
          {camera !== 'unsupported' && (
            <button type="button" className="pill pill-solid" onClick={onRetry}>
              Try again
            </button>
          )}
          <button type="button" className="pill" onClick={onDismiss}>
            {byHand}
          </button>
        </div>
      </div>
    );
  }

  if (tracker === 'loading') return <TrackingLoading />;
  if (tracker === 'failed') {
    return (
      <div className="status-card" role="alert">
        <h2>Hand tracking didn’t load</h2>
        <p>
          The hand model downloads from Google the first time you play. Check your connection,
          then reload the page.
        </p>
        {trackerError && <p className="status-detail">{trackerError}</p>}
        <div className="status-actions">
          <button type="button" className="pill pill-solid" onClick={() => window.location.reload()}>
            Reload
          </button>
          <button type="button" className="pill" onClick={onDismiss}>
            {byHand}
          </button>
        </div>
      </div>
    );
  }
  if (faceTracker === 'loading') return <Loading text="Loading face tracking" />;
  return null;
}

// While hand tracking loads: how far the download has got, then which step
// of setting up it's on, with the seconds counting once a step takes a while
// (so a slow phone looks busy, not stuck)
const LOADING_STEPS = {
  start: 'Starting hand tracking',
  warmup: 'Setting up your graphics chip',
  fallback: 'Trying another way to start hand tracking',
};

function TrackingLoading() {
  const [progress, setProgress] = useState({ step: 'download', share: 0 });
  const [since, setSince] = useState(() => performance.now());
  const [, setTick] = useState(0);
  useEffect(() => {
    let step = null;
    return watchTrackingProgress((next) => {
      if (next.step !== step) {
        step = next.step;
        setSince(performance.now());
      }
      setProgress(next);
    });
  }, []);
  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.floor((performance.now() - since) / 1000);
  let text = LOADING_STEPS[progress.step] + (seconds >= 5 ? ` (${seconds} s)` : '');
  if (progress.step === 'download') text = `Downloading hand tracking, ${Math.round(progress.share * 100)}%`;
  // The first time, a phone's graphics chip can take a minute to compile
  // MediaPipe's programs
  else if (progress.step === 'warmup' && seconds >= 15) text += '. This can take a minute on a phone.';
  return <Loading text={text} />;
}

function Loading({ text }) {
  return (
    <div className="status-loading" role="status">
      <span className="loading-ring" aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}
