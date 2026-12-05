# LivePlay

Play instruments in the air with your webcam. Pick an instrument from a pedalboard, hold your hands
up to the camera, and play. Hand tracking and sound run entirely in the browser: no install, no
controller, and your video never leaves your device.

## Instruments

| Instrument      | How you play it                                         | Status        |
| --------------- | ------------------------------------------------------- | ------------- |
| Drum kit        | Touch the drums with your index fingertips              | Playable      |
| Electric guitar | Raised fingers pick the chord, the other hand strums    | Playable      |
| Acoustic guitar | Same as the electric, with a capo and a hollow body     | Playable      |
| Violin          | Bow side to side, hand height sets the note             | Next          |
| Flute           | Open your mouth to blow, fingers pick the note          | Planned       |

## Run it locally

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:5173 in Chrome or Edge and allow camera access. The hand-tracking model
(about 8 MB) downloads from Google the first time you play.

No camera? On the drum kit, click the pads or press keys 1 to 8. On the guitars, drag across the
strings over the body, press 1 to 4 for chords and Space to strum.

## How it works

```
webcam ─▶ <video> ─▶ MediaPipe Hand Landmarker ─▶ 21 points per hand
                                                       │
                       mirror + map to screen pixels ◀─┘
                                     │
                     instrument logic (e.g. touching a drum)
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
    ControlPanel.jsx       amp knobs, switches and presets for an instrument
  vision/
    camera.js              webcam access
    handTracker.js         MediaPipe wrapper
    coords.js              landmark → screen pixel mapping
    handSmoother.js        smooth, predicted hands for drawing at the screen's rate
    graphics.js            is the browser using the graphics card?
    drawHands.js           hand skeleton overlay
  audio/engine.js          shared low-latency audio engine
  instruments/drums/       the drum kit: layout, touch, sounds, drawing
  instruments/guitar/      shared by both guitars: chords, strumming, neck, strings
  instruments/electric/    electric guitar: solid body and amp simulator
  instruments/acoustic/    acoustic guitar: hollow-body sound and capo
public/sounds/drums/       recorded drum samples (MP3)
scripts/                   MediaPipe copy step, drum sample builder
docs/learn/                notes explaining each build step
```

## Learning notes

Each build step has a write-up explaining how it works:

1. [Hand tracking and a playable drum kit](docs/learn/01-hand-tracking-and-drums.md)
2. [Electric guitar and amp](docs/learn/02-electric-guitar-and-amp.md)
3. [Acoustic guitar](docs/learn/03-acoustic-guitar.md)

## Credits

Drum sounds are from [Virtuosity Drums](https://github.com/sfzinstruments/virtuosity_drums) by
Versilian Studios and Karoryfer Samples, released into the public domain (CC0).
`scripts/make-drum-samples.mjs` shows exactly how the MP3s were made from it.
