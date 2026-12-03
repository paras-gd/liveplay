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

## 5. Turning motion into drum hits

This is the "computer vision → music" part: `src/vision/strikeDetector.js`.

A real drumstick swings down fast and **stops dead** on the drum. So for each hand we track:

1. **Speed downward**, measured in screen-heights per second so it feels the same on any screen.
2. When speed goes above `swingSpeed` (1.2), the hand is **armed**. We remember the peak speed.
3. When speed suddenly drops (below 40% of the peak), the swing has **landed**. We fire a hit at
   that spot.
4. The **peak speed sets the volume**: a gentle tap is quiet, a hard strike is loud.
5. A short **cooldown** (90 ms) stops a single hit from bouncing into two.

Why not "finger enters the pad = hit"? Because then moving your hand across the kit would play
every drum it passes over. Looking for the swing-and-stop means only real strikes count.

`src/instruments/drums/layout.js` then finds which pad is under the hit. The hit area is taller
than the drawing because judging height in mid-air is hard.

## 6. Sound: synthesis and latency

`src/instruments/drums/sounds.js` builds every drum from synthesizers, with no audio files:

| Drum           | Built from                                                     |
| -------------- | -------------------------------------------------------------- |
| Kick, toms     | `MembraneSynth`: a sine wave whose pitch drops fast ("boom")   |
| Snare          | White noise through a high-pass filter + a short thump         |
| Hi-hat         | Very short white noise, filtered high                          |
| Crash, ride    | `MetalSynth` (clashing metallic tones) + filtered noise        |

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

1. **Change the feel.** In `strikeDetector.js`, lower `swingSpeed` to `0.8` to make soft hits
   count, or raise it to make the kit less sensitive.
2. **Move the kit.** In `layout.js`, change a pad's `x`, `y` or `r` and watch it move live.
3. **Add a cowbell.** Add a pad to `PADS` in `layout.js` (give it `key: '9'`), then add a
   `cowbell` voice in `sounds.js`. Hint: a `MetalSynth` with a short decay around 800 Hz.
4. **Use a different finger.** In `drums/index.js`, change `INDEX_TIP = 8` to `12` (middle
   fingertip).

## Next step

The electric guitar: the left hand's raised-finger count picks a chord, a downward swipe of the
right hand strums it, and an amp panel adds gain, EQ and reverb for the metal sound.
