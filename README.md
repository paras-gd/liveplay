# LivePlay

**Play it: [paras-gd.github.io/liveplay](https://paras-gd.github.io/liveplay/)** (Chrome or Edge, with
a webcam)

Play instruments in the air with your webcam. Pick an instrument from the line-up, hold your hands
up to the camera, and play. Hand tracking and sound run entirely in the browser: no install, no
controller, and your video never leaves your device.

## Instruments

| Instrument      | How you play it                                         | Status        |
| --------------- | ------------------------------------------------------- | ------------- |
| Drum kit        | Touch the drums with your index fingertips              | Playable      |
| Electric guitar | Raised fingers pick the chord, the other hand strums    | Playable      |
| Acoustic guitar | Same as the electric, with a capo                       | Playable      |
| Violin          | One hand's height picks the note, the other bows        | Playable      |
| Flute           | Purse your lips to blow, raised fingers pick the note   | Playable      |
| Synth           | Pinch for pitch, raise a hand for volume; gestures      | Playable      |

## Run it locally

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:5173 in Chrome or Edge and allow camera access. The hand-tracking model
(about 8 MB) downloads from Google the first time you play, and the face-tracking model (about
4 MB) the first time you open the flute or the synth.

At the top of every instrument, a switch sets the camera picture: Dim, Normal, or Blackout, which
hides the camera and shows only your hands (and lips) as glowing lines.

On a phone, prop it up so both hands are free. The sound controls fold into a Sound button and the
instructions into a How to play button, and the instruments lay themselves out for an upright
screen. Without a camera, play by touch: tap the drums, drag across the guitar strings.

No camera? On the drum kit, click the pads or press keys 1 to 8. On the guitars, drag across the
strings over the body, press 1 to 4 for chords and Space to strum. On the violin, hold the mouse
and move it sideways to bow; its height picks the note. On the flute, hold the mouse on the strip
of notes at the top, or press 1 to 9; with a camera but no face tracking, hold Space to blow. On
the synth, hold the mouse and move it: left to right is low to high, up is louder.

## Deploying

```bash
npm run deploy
```

builds the site for `/liveplay/` (the folder GitHub Pages serves it from) and pushes the built
files to the `gh-pages` branch, which GitHub Pages serves. It's live a minute or two later.
`npm run deploy:preview` publishes a test copy at `/liveplay/next/` instead, for trying a change on
a phone (phones only allow the camera on https sites). See `scripts/deploy-pages.mjs`.

## How it works

```
webcam ─▶ <video> ─▶ MediaPipe Hand Landmarker ─▶ 21 points per hand
                                                       │
                       mirror + map to screen pixels ◀─┘
                                     │
                     instrument logic (e.g. touching a drum)
                          │                       │
          Tone.js (recordings + synths)    <canvas> drawing
                          │                       │
                       speakers              the AR overlay
```

| Part           | Tool                                                                                     |
| -------------- | ---------------------------------------------------------------------------------------- |
| Hand tracking  | [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) |
| Face tracking  | [MediaPipe Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) (flute only) |
| Sound          | [Tone.js](https://tonejs.github.io) on the Web Audio API                                 |
| AR overlay     | HTML Canvas 2D                                                                           |
| UI             | React 19, plain CSS with design tokens, SVG drawings, View Transitions                   |
| Type           | [Fraunces](https://fonts.google.com/specimen/Fraunces) and [Hanken Grotesk](https://fonts.google.com/specimen/Hanken+Grotesk) (Google Fonts) |
| Build          | Vite                                                                                     |

## Project layout

```
src/
  App.jsx                  hash router: home ↔ stage
  transitions.js           the circle transition between pages
  data/instruments.js      the instrument catalog
  styles/tokens.css        every colour, font and size
  components/
    Home.jsx               the home page: headline and the line-up of instruments
    InstrumentArt.jsx      the six instrument drawings (SVG) and their animations
    Stage.jsx              play screen: camera, tracking, render loop, HUD, how to play
    ControlPanel.jsx       knobs, switches and presets for an instrument
  vision/
    camera.js              webcam access
    tracking.js            runs tracking in a background thread (or the page, as a fallback)
    trackingWorker.js      the background thread: hand and face models
    models.js              which MediaPipe models, with which settings
    landmarker.js          MediaPipe setup for the main-thread fallback
    handTracker.js         Hand Landmarker on the main thread: 21 points per hand
    faceTracker.js         Face Landmarker on the main thread: the mouth
    fingers.js             which fingers are raised
    coords.js              landmark → screen pixel mapping
    handSmoother.js        smooth, predicted hands for drawing at the screen's rate
    graphics.js            is the browser using the graphics card?
    drawHands.js           hand skeleton overlay
  audio/engine.js          shared low-latency audio engine
  audio/samples.js         loading recordings, finding where each sound starts
  audio/sustain.js         held notes from recordings: looping, gliding, vibrato
  instruments/drums/       the drum kit: layout, touch, sounds, drawing
  instruments/guitar/      shared by both guitars: chords, strumming, neck, strings
  instruments/electric/    electric guitar: recorded strings into an amp simulator
  instruments/acoustic/    acoustic guitar: recorded strings, body EQ and capo
  instruments/violin/      violin: note ladder, bow tracking, looping recorded bow strokes
  instruments/flute/       flute: breath from your mouth, finger-count notes
  instruments/synth/       synth: two theremin voices, gestures, 23 sounds
public/sounds/             recorded drum, guitar, violin and flute samples (MP3)
scripts/                   MediaPipe copy step, sample builders, deploy to GitHub Pages
docs/learn/                notes explaining each build step
```

## Learning notes

Each build step has a write-up explaining how it works:

1. [Hand tracking and a playable drum kit](docs/learn/01-hand-tracking-and-drums.md)
2. [Electric guitar and amp](docs/learn/02-electric-guitar-and-amp.md)
3. [Acoustic guitar](docs/learn/03-acoustic-guitar.md)
4. [Violin](docs/learn/04-violin.md)
5. [Flute](docs/learn/05-flute.md)
6. [Synth, and why it felt laggy](docs/learn/06-synth-and-smoothness.md)
7. [A new look](docs/learn/07-a-new-look.md)
8. [Phones](docs/learn/08-phones.md)
9. [Measuring the frame rate, a real electric guitar, and loading on phones](docs/learn/09-measuring-fps-and-a-real-electric.md)

## Credits

All recorded sounds are public domain (CC0). The scripts in `scripts/` show exactly how each set
of MP3s was made from the originals.

- Drums: [Virtuosity Drums](https://github.com/sfzinstruments/virtuosity_drums) by Versilian
  Studios and Karoryfer Samples (`make-drum-samples.mjs`)
- Electric guitar: an Epiphone "Emily the Strange" played and recorded direct by D. Smolken for
  [Karoryfer Samples' Emilyguitar](https://github.com/sfzinstruments/karoryfer.emilyguitar)
  (`make-electric-samples.mjs`)
- Acoustic guitar: a 2017 Martin HD28 recorded by Jeff Learman for the
  [Discord SFZ GM bank](https://github.com/sfzinstruments/Discord-SFZ-GM-Bank)
  (`make-guitar-samples.mjs`)
- Violin and flute: the solo violin and flute of
  [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) by Versilian Studios
  (`make-violin-samples.mjs`, `make-flute-samples.mjs`)

The synth's sounds and gestures come from [Neo Theremin](https://github.com/madebysan/neo-theremin)
by Santiago Alonso (MIT licence, copied in `src/instruments/synth/NEO-THEREMIN-LICENSE.txt`).
