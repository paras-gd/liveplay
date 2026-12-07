# Step 6: Smoothness, and a synth

Two things in this step: finding out why LivePlay felt laggy next to other webcam instruments,
and adding a sixth instrument, a two-handed theremin synth based on
[Neo Theremin](https://github.com/madebysan/neo-theremin).

## 1. Why did it feel laggy?

The first suspect was the tracking model. Reading the code of two smooth-feeling sites ruled it
out:

| Site         | Hand model                         | Settings              | Camera   | Overlay canvas      |
| ------------ | ---------------------------------- | --------------------- | -------- | ------------------- |
| Air Guitar   | MediaPipe Hand Landmarker, float16 | GPU, 2 hands, video   | 640×480  | 640×480             |
| Neo Theremin | MediaPipe Hand Landmarker, float16 | GPU, 2 hands, video   | 1280×720 | screen size, 1×     |
| LivePlay     | MediaPipe Hand Landmarker, float16 | GPU, 2 hands, video   | 1280×720 | screen size, up to 2× |

Same model, same settings. So the difference had to be in what happens around it. Measuring each
part found it:

- **Tracking took 9.4 ms per camera frame** (plus 3.8 ms for the face, on the flute), on the
  page's **main thread**: the same thread that draws.
- At 144 frames a second, a frame only has **6.9 ms**.

So every time a camera frame arrived, 30 times a second, drawing missed a screen refresh. The
picture moved smoothly for a few frames, then hitched, 30 times a second. Your eye reads uneven
motion as lag, even when the average frame rate looks fine.

The other sites don't hit this because they don't try to animate between camera frames. They
draw at the camera's pace, so everything moves at one steady rate.

Other reasons, smaller:

- **Drawing.** Our instruments are detailed paintings, redrawn every frame at up to twice the
  screen's resolution. The drum kit took 2.4 ms at 1×, 3.3 ms at 1.25× and 6.3 ms at 2×. The other
  sites draw thin lines over a small canvas.
- **Instruments that start sounds show latency; ones that glide hide it.** A theremin's sound
  follows your hand continuously, so 100 ms of delay just feels like a smooth glide. A drum hit
  should sound the moment you touch it, so you notice every millisecond. Every webcam instrument
  has about 80 to 120 ms built in: the camera (one or two frames, 33 to 66 ms), tracking (about
  10 ms) and the audio output (20 to 40 ms on Windows). That part can't be fixed in a web page.
- **Delays we chose on purpose.** A new chord or gesture must be seen on two camera frames in a row
  (one frame, 33 ms, later), and the violin's bow smooths its speed over about 0.1 s. Both stop
  flicker; they're trade-offs, not bugs.

What didn't matter: camera resolution. Tracking took 9.4 ms at 1280×720 and 9.35 ms at 640×480,
because the model shrinks every image to its own small size first.

## 2. The fix: tracking in a background thread

A **Web Worker** is a second JavaScript thread. It can't touch the page, but it can compute, and
MediaPipe runs fine in one. Now:

1. When the camera delivers a frame, the page copies it with `createImageBitmap(video)` and
   **transfers** it to the worker (handing over the memory, not copying it again).
2. The worker runs the hand model (and the face model when needed) and posts back the points.
3. The page reacts to the result whenever it arrives, and keeps drawing the whole time.

The page's main thread now spends **0.29 ms** per camera frame on tracking, instead of 9.4 to
13 ms. If the worker is still busy when the next frame arrives, that frame is skipped rather than
queued, so results can never fall behind the camera. Each result carries the time its frame was
taken, so speeds (a drum strike, a bow stroke) are measured between frames, not between whenever
results happen to arrive.

If a browser can't run it in a worker, `tracking.js` falls back to the main thread, as before.

Two lessons from getting it working:

- MediaPipe ships a separate runtime for module workers (`vision_wasm_module_internal.js`).
- That runtime sets a global `ModuleFactory` when it loads, and MediaPipe clears it after building
  the first model. A JavaScript module only ever runs once, so the second model (the face) found
  nothing and failed with "ModuleFactory not set". The worker now keeps the factory and puts it
  back before building each model.

The canvas is also capped at 1.5× the screen's resolution, which keeps the drum kit under 5 ms.

These measurements came from the app's built-in browser on an Intel graphics chip. Your RTX 4060
tracks faster, but the stutter worked the same way: any tracking time on the main thread came
straight out of the frame budget.

## 3. The synth

Neo Theremin is open source (MIT licence), so its sounds and gestures could be ported, with
credit. Each hand plays its own **voice**:

| You do                         | It does                                  |
| ------------------------------ | ---------------------------------------- |
| Pinch thumb and index together | Higher note (spread them for lower)      |
| Raise your hand                | Louder                                   |
| Horns (index and pinky up)     | Sustain: the volume holds, pitch follows |
| Point (index only)             | Vibrato                                  |
| Peace (index and middle up)    | Filter sweep: index tip height opens it  |
| Fist                           | Mute                                     |
| Open your mouth                | A siren that rises as you open wider     |

There are no recordings: every sound is built from **oscillators**, which make basic wave shapes.
A sine is pure, a triangle soft, a square hollow (old video games) and a sawtooth bright and
buzzy. Each of the 23 sound packs is the same recipe with different settings: two oscillators on
the same note, the second detuned and quieter, through one filter.

- **Detune.** Tuning the second oscillator a few cents away makes the two beat against each other:
  a thick, moving sound (Strings, Choir). Tuning it 1200 cents away adds an octave (Organ, Glass).
- **Filter.** A lowpass filter keeps the lows (darker sounds); a bandpass keeps only a band (nasal,
  vocal sounds). A high Q makes the filter ring, which gives Acid its squelch.

Measured: each pack has its own brightness, from Sub bass (centred around 300 Hz) to Harsh (about
920 Hz). Snapped notes land within half a cent.

### What changed from Neo Theremin

- **Pinch is measured in hand sizes.** Neo Theremin measures it as a fraction of the camera image,
  so moving closer to the camera lowers every note. Ours divides by the hand's own size (wrist to
  middle knuckle), so a pinch plays the same note at any distance. The tests check it.
- **Gestures are confirmed over two frames,** like our chords, so passing through a shape on the
  way to another doesn't trigger it.
- **8 dB quieter.** Neo Theremin's levels were set for a page with nothing else on it. Measured
  against our other instruments, one hand was 8 dB louder, so the levels came down to match.
- **Knobs** for things it had fixed: Glide (how fast the pitch follows), Vibrato depth, Siren level
  and Reverb.

## 4. The knobs

| Knob    | What it does                               | Measured                                |
| ------- | ------------------------------------------ | --------------------------------------- |
| Glide   | How fast the pitch follows your fingers    | 60 ms after a jump: 15 vs 101 cents off |
| Vibrato | Depth of the point gesture's vibrato       | 0 → 21 → 42 cents (knob 0, 5, 10)       |
| Siren   | How loud the mouth siren is                | Mouth open: -26 dB; closed: silent      |
| Reverb  | The room                                   | Tail: -49 → -27 dB                      |

The **Sound** list picks one of the 23 packs, **Scale** picks the notes, and **Snap to notes** off
lets you slide freely between them, like a real theremin.

## 5. Camera picture: Dim, Normal, Blackout

A three-way switch at the top of every instrument sets how much of your camera you see:

- **Dim**: grey and dark, like Neo Theremin's screen, so the instrument stands out.
- **Normal**: the camera as before.
- **Blackout**: no picture at all, only what the models see: your hands as glowing lines, and on
  the flute and synth (which track your face) the outline of your lips.

Two details:

- **Blackout covers the video instead of hiding it.** Tracking still needs the camera, and some
  browsers stop announcing new frames of a video you can't see. So the video keeps playing under
  an opaque layer, and if the frame announcements stop anyway, the Stage falls back to watching the
  video's clock, at most 30 times a second.
- **The glow is a canvas shadow,** which costs time for every drawing call. So all of a hand's
  bones go into one path and all its joints into another: two glowing drawing calls per hand
  instead of one per bone.

The switch remembers your choice for next time.

## Try it yourself

1. **Your own sound pack.** Add an entry to `SYNTH_PACKS` in `synth/packs.js`: try two sawtooths
   10 cents apart through a bandpass at 1200 Hz with a Q of 6.
2. **Pan the voices.** Put a `Tone.Panner` in each voice in `synth/sound.js` so the left hand
   plays from the left speaker.
3. **Feel the stutter.** In `vision/tracking.js`, make `getTracking()` always use
   `createMainThreadTracking()`, open the performance panel, and compare.

## Next step

[Step 7: A new look](07-a-new-look.md): a home page with drawn instruments, a transition into each
one, and sharper pictures.
