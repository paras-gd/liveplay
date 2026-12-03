# LivePlay

Play instruments in the air with your webcam. Pick an instrument from a pedalboard, hold your hands
up to the camera, and play. Hand tracking and sound run entirely in the browser: no install, no
controller, and your video never leaves your device.

## Instruments

| Instrument      | How you play it                                         | Status        |
| --------------- | ------------------------------------------------------- | ------------- |
| Drum kit        | Strike down onto the pads with your index fingers       | Playable      |
| Electric guitar | One hand picks the chord, the other strums; amp knobs   | Next          |
| Acoustic guitar | Number of raised fingers picks the chord                | Planned       |
| Violin          | Bow side to side, hand height sets the note             | Planned       |
| Flute           | Open your mouth to blow, fingers pick the note          | Planned       |

## Run it locally

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:5173 in Chrome or Edge and allow camera access. The hand-tracking model
(about 8 MB) downloads from Google the first time you play.

No camera? On the drum kit you can click the pads or press keys 1 to 8.

## How it works

```
webcam ─▶ <video> ─▶ MediaPipe Hand Landmarker ─▶ 21 points per hand
                                                       │
                       mirror + map to screen pixels ◀─┘
                                     │
                     instrument logic (e.g. strike detector)
                          │                       │
                 Tone.js synthesizers      <canvas> drawing
                          │                       │
                       speakers              the AR overlay
```

| Part           | Tool                                                                                     |
| -------------- | ---------------------------------------------------------------------------------------- |
| Hand tracking  | [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) |
| Sound          | [Tone.js](https://tonejs.github.io) on the Web Audio API                                 |
| AR overlay     | HTML Canvas 2D                                                                           |
| UI             | React 19, plain CSS with design tokens                                                   |
| Build          | Vite                                                                                     |

## Project layout

```
src/
  App.jsx                  hash router: pedalboard ↔ stage
  data/instruments.js      the instrument catalog
  components/
    Pedalboard.jsx         the dashboard
    Pedal.jsx              one instrument pedal
    Stage.jsx              play screen: camera, tracking, render loop, HUD
  vision/
    camera.js              webcam access
    handTracker.js         MediaPipe wrapper
    coords.js              landmark → screen pixel mapping
    strikeDetector.js      "did the finger just hit something?"
    drawHands.js           hand skeleton overlay
  audio/engine.js          shared low-latency audio engine
  instruments/drums/       the drum kit: layout, sounds, drawing
docs/learn/                notes explaining each build step
```

## Learning notes

Each build step has a write-up explaining how it works:

1. [Hand tracking and a playable drum kit](docs/learn/01-hand-tracking-and-drums.md)
