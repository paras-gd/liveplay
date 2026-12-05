# Step 1: Hand tracking and a playable drum kit

What we built: a pedalboard dashboard, a play screen that tracks your hands through the webcam,
and a drum kit you play by striking the air.

This note explains the ideas behind each part, in the order the data flows.

## 1. The camera

`src/vision/camera.js` calls `navigator.mediaDevices.getUserMedia({ video: … })`. The browser shows
its permission prompt and gives us a `MediaStream`, which we attach to a `<video>` element.

- Browsers only allow the camera on **https** or **localhost**. That's why deployment needs
  HTTPS (Vercel, Netlify and GitHub Pages give it for free).
- Each error has a name we turn into a clear message: `NotAllowedError` means you blocked it,
  `NotReadableError` usually means Zoom or Teams already has the camera.

## 2. Finding hands: MediaPipe

`src/vision/handTracker.js` loads Google's **Hand Landmarker** model. For every video frame it
returns up to 2 hands with **21 landmarks** each:

```
            8    12   16   20      fingertips
            |    |    |    |
            7    11   15   19
            |    |    |    |
     4      6    10   14   18
     |      |    |    |    |
     3      5────9────13───17      knuckles
     |      |              |
     2      |              |
      \     |              |
       1    |              |
        \   |              |
         ───0──────────────┘       wrist

  thumb: 1-4   index: 5-8   middle: 9-12   ring: 13-16   pinky: 17-20
```

The drums only use **landmark 8**, the index fingertip. Future instruments will use more of
them: counting raised fingers for chords, for example.

Each landmark has `x` and `y` from **0 to 1** (a fraction of the frame), and `z` for depth.
Fractions mean the same code works at any camera resolution.

The model runs on your GPU through WebAssembly + WebGL. That's how a neural network runs at
30+ frames per second in a web page.

## 3. From camera fractions to screen pixels

`src/vision/coords.js` solves two problems:

1. **Mirroring.** We flip the video horizontally (`transform: scaleX(-1)`) so it behaves like a
   mirror. MediaPipe sees the un-flipped frame, so we flip its x as well: `x → 1 - x`.
2. **Cropping.** The video fills the screen with `object-fit: cover`, which scales it up and cuts
   off the edges. `coverTransform()` repeats that maths so a landmark lands on the exact pixel
   where your finger appears.

## 4. The render loop

`Stage.jsx` runs a loop with `requestAnimationFrame`, about 60 times a second:

```
new camera frame?  → detect hands → instrument.update(hands)
every frame        → clear canvas → instrument.draw() → drawHands() → instrument.drawOverlay()
```

The loop deliberately keeps its data in **refs and local variables, not React state**. Setting
state 60 times a second would re-render the whole component each time. React only handles slow
things: status messages and the hand count, which update twice a second.

### Lesson: knowing when a camera frame is new

The screen redraws about 60 times a second, but a webcam usually sends 30 frames (fewer in dim
light). The first version checked `video.currentTime` to spot new frames. On a live camera that
clock keeps ticking *between* frames, so every frame was detected twice. The repeat looked like
the finger had stopped dead, so the strike detector fired at the start of the swing: in a test,
the hit landed 147 px above where the finger stopped, often on the wrong drum.

The fix is `video.requestVideoFrameCallback()`, which the browser calls once per new camera frame.
Detection runs only then; drawing still runs every screen frame.

### Lesson: smooth on screen, even at 30 camera frames

Most laptop webcams top out at 30 frames a second (check yours: `ffmpeg -list_options true -f
dshow -i video="Your Camera"`). Hand tracking can't run faster than the camera, but the screen
redraws 60 to 144 times a second. Drawing the last tracked position until the next one arrives
makes hands jump 30 times a second.

`src/vision/handSmoother.js` fixes that for drawing:

- A **1€ filter** removes the few pixels of wobble in tracked points. It smooths strongly when a
  hand is still and hardly at all when it moves fast, so it doesn't lag.
- Between camera frames, each point is **predicted** along its recent motion, at most 40 ms ahead.

In a simulation with a 30 fps camera and a 144 Hz screen, wobble dropped from 2.3 px to 0.9 px,
and a fast-moving fingertip moved evenly on every screen frame instead of jumping on one frame in
five. Drums still react to the raw positions, so a prediction can never play a drum by mistake.

### Lesson: measure before you optimise

The **fps** chip on the play screen shows the screen's frame rate: how smoothly you see things
move. Click it to see where the time goes:

| Row           | What it means                                                         |
| ------------- | --------------------------------------------------------------------- |
| Screen        | Frames drawn per second, and how long drawing one took.               |
| Camera        | Frames your webcam delivers. Under 20 usually means the room is dark. |
| Hand tracking | Frames MediaPipe processed, and how long each took.                   |
| Runs on       | Your graphics card, or "CPU only".                                    |

If Chrome's graphics acceleration is off, WebGL still works but runs in software and everything
gets several times slower. `src/vision/graphics.js` checks for that: tracking then runs on the CPU
instead, and the canvas draws at 1x. The very first detection also compiles the model's GPU
programs (about 3 seconds on an Intel laptop), so the tracker does it once on a blank image while
the loading message is up.

## 5. Turning touches into drum hits

This is the "computer vision → music" part: `src/instruments/drums/touch.js`.

**First attempt: real strikes.** A drumstick swings down fast and stops dead on the drum, so the
first version looked for exactly that: high downward speed, then a sudden stop. In practice it
missed most hits. At 30 camera frames a second, a quick strike is only 2 or 3 frames long, and
the tracker smooths the fingertip a little, so the "stop" was often invisible.

**What works: touching.** A pad plays the moment a fingertip moves onto it. The camera sees *where*
your finger is much more reliably than *how* it moved. The details that make it feel right:

1. **Only on entry.** Resting a finger on a drum doesn't repeat it.
2. **Hysteresis.** To leave a pad you must move 20% past its edge, so tracking jitter right on
   the edge doesn't play it again and again.
3. **No hits on arrival.** When a hand first appears over a drum, it isn't played.
4. **Speed sets the volume.** How fast the finger moved onto the pad sets how hard the hit is.
5. **Lift and tap.** To repeat a drum without leaving it, lift your finger a little and tap
   down. This uses the old swing-and-stop idea, but only as a bonus on top of touching.

`src/instruments/drums/layout.js` decides which pad is under a finger. The kit is one compact
block, drawn back to front; hit-testing goes front to back, so where pieces overlap, the one in
front plays. Cymbal hit areas are taller than their drawing, because judging height in mid-air is
hard.

## 6. Sound: real recordings

The drums play recordings of a real acoustic kit,
[Virtuosity Drums](https://github.com/sfzinstruments/virtuosity_drums) by Versilian Studios and
Karoryfer Samples. It's public domain (CC0), so anyone may use it for anything.

`scripts/make-drum-samples.mjs` builds the 21 small MP3s in `public/sounds/drums` (480 KB in
total):

- **Three strengths per drum.** A real drum hit harder doesn't just get louder, its tone changes.
  So each drum has a soft, medium and hard recording, and `sounds.js` picks one by how fast your
  finger moved.
- **Several microphones, mixed.** The kit was recorded with a kick mic, a snare mic and overhead
  mics. The script mixes them like the kit's own "full kit" preset, using ffmpeg.
- **No dead air.** MP3 files can start with a few milliseconds of silence, which you'd hear as
  lag. `sounds.js` finds where each sound really starts and plays from there.

Until the files load (or if they can't), `synth.js` plays synthesized drums instead: a
`MembraneSynth` (a sine wave whose pitch drops fast) for kick and toms, filtered noise for snare
and hi-hat, and a `MetalSynth` for cymbals.

All instruments plug into one master bus in `src/audio/engine.js`:
**compressor → reverb → limiter → speakers**.

Two browser rules shape that file:

- **Audio starts muted** until you click or press a key. We unlock it inside the pedal click.
- **Latency.** Tone.js normally schedules sound 100 ms ahead (`lookAhead`). That's right for
  playing back songs but feels laggy for a live drum. We create the audio context with
  `lookAhead: 0` and `latencyHint: 'interactive'`, so a hit sounds immediately.

## 7. The instrument interface

Every instrument is a module with a `create()` function returning the same small set of methods:
`update`, `draw`, `drawOverlay`, `pointerDown`, `keyDown`, `dispose`. The Stage doesn't know
anything about drums; it just calls these. Adding the guitar next means writing one new module and
flipping `playable: true` in `src/data/instruments.js`.

## Try it yourself

Small changes that teach a lot:

1. **Change the feel.** In `touch.js`, change `exitScale` to `1.05` and rest a finger on a
   drum's edge to see why the margin is there. Or raise `fullSpeed` so you must move faster to
   play loud.
2. **Move the kit.** In `layout.js`, change a piece's `u`, `v` or `r` and watch it move live.
3. **Add a cowbell.** Virtuosity Drums includes a cowbell (`Samples/perc/oh/cowbell`). Add it to
   `make-drum-samples.mjs`, add a piece with `key: '9'` in `layout.js`, and map it in
   `sounds.js`.
4. **Use a different finger.** In `drums/index.js`, change `INDEX_TIP = 8` to `12` (middle
   fingertip).

## Next step

[Step 2: Electric guitar and amp](02-electric-guitar-and-amp.md). Raised fingers pick a chord,
sweeping the other hand across the strings strums it, and an amp panel adds gain, EQ and reverb.
