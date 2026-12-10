# Step 9: Measuring the frame rate, a real electric guitar, and loading on phones

Two things in this step: finding out, with numbers, what still made LivePlay feel slow (and
whether the new look from step 7 was to blame), and replacing the electric guitar's synthesized
strings with recordings of a real one.

## 1. A benchmark instead of a guess

"It feels laggy" has many possible causes, so this time we measured every one we could think of.
A small script (not part of the app) starts Chrome with **remote debugging** switched on and
drives it from Node:

- `--use-fake-device-for-media-stream` swaps the webcam for Chrome's built-in test pattern, so
  every run sees the same picture. Later runs used the real webcam instead.
- Before the app loads, the script wraps `requestAnimationFrame` (to time every screen frame),
  `Worker` (to time each tracking round trip) and `createImageBitmap` (to time each frame copy).
- It opens an instrument, waits for tracking to start, measures for 8 seconds, then reads the
  app's own performance panel.

Each setting ran three times and the table shows the middle result, because single runs of GPU
work vary a lot: the same setting measured 12 ms one run and 21 ms the next.

## 2. Does the new look slow the model down?

No. On the RTX 4060, with Chrome's test pattern:

| What we changed                             | Screen  | Hand tracking |
| ------------------------------------------- | ------- | ------------- |
| Normal, everything on                       | 142 fps | 14.2 ms       |
| Nothing drawn at all (no canvas, no UI)     | 142 fps | 14.1 ms       |
| Blur behind the buttons switched off        | 144 fps | 9.3 ms (one run) |
| Dim view (a grey filter on the video)       | 141 fps | 13.2 ms       |
| Blackout view                               | 143 fps | 16 ms         |
| Full HD camera instead of 720p              | 143 fps | 14.1 ms       |

With the whole page hidden, tracking took exactly as long as with everything showing. Drawing
an instrument takes 0.1 to 0.8 ms of a 6.9 ms frame, and the page never blocked for long
(no "long animation frames" at all).

## 3. What was slow: the face

The flute and the synth track your face as well as your hands. Measured with the real webcam:

| Instrument | Camera | Hands tracked | Why                                                |
| ---------- | ------ | ------------- | -------------------------------------------------- |
| Drums      | 30 fps | 29.9 fps      | Hands only: 13.6 ms per frame                      |
| Flute      | 30 fps | 23 fps        | Hands, then face: 13.5 + 15.4 = 29.5 ms per frame  |
| Synth      | 30 fps | 25.6 fps      | Hands, then face: about 27 ms                      |

A 30 fps camera sends a frame every 33 ms. Hands and face together took almost all of it, and
some frames took longer, so tracking skipped every fourth or fifth frame. Skipped frames are
exactly what makes motion feel jerky.

**First idea, which didn't work: two workers.** Run the face in a second worker, side by side
with the hands. Measured, it made both slower: hands went from 12 to 28 ms. Both models run on
the same graphics card, and Chrome feeds every page's GPU work through one queue (the "GPU
process"), so two workers just wait for each other there. Running the face on the CPU instead
didn't help much either (hands 21 ms).

**The fix: hands first, face every other frame.**

- The worker sends your hands back **as soon as they're found**, then works on the face. The
  next camera frame can already be on its way, and your hands never wait for your face.
- The face is tracked on **every other camera frame**, 15 times a second. An expression changes
  slowly next to a strumming hand, so that's plenty to hear you blow or open your mouth, and it
  halves the face's cost.
- If face results stop coming (more than 0.3 s old), the instrument gets no face rather than a
  frozen one.

Result on the flute, with the real webcam: hands tracked at **29.9 fps** (was 23), 12.8 ms each,
the face 15 times a second.

## 4. A measuring mistake worth remembering

The first webcam test said the camera delivered only 13 frames a second, with freezes of over
half a second. That was wrong. The test window was behind other windows, and Chrome stops
announcing video frames (`requestVideoFrameCallback`) for a video it isn't drawing.

Reading the camera's frames directly with `MediaStreamTrackProcessor`, which hands you each frame
with the time the camera took it, whether or not anything is drawn, gave the truth: a steady
**30.2 fps** in every mode, never more than 45 ms between frames.

Lesson: when a measurement depends on the screen, make sure the screen is really showing it.

## 5. On battery

Chrome's Energy Saver (and Windows' battery saver) hold animations to 30 frames a second to save
power, and a web page can't override that. The performance panel now notices the pattern: on
battery (`navigator.getBattery()`), and the screen stuck between 24 and 33 fps for two seconds.
It then says to plug in or turn Energy Saver off.

## 6. A real electric guitar

The electric guitar's strings were Karplus-Strong synthesis (step 2). Now they're recordings of a
real one: an Epiphone electric, played and recorded by D. Smolken for Karoryfer Samples'
[Emilyguitar](https://github.com/sfzinstruments/karoryfer.emilyguitar), public domain (CC0).

Two details made this library the right one:

- **Recorded "direct".** The sound comes straight from the guitar's pickups, with no amp. Our amp
  simulator (step 2) still does the drive, tone stack and cabinet, so all the knobs and presets
  work exactly as before. An amp's sound recorded into the files couldn't have been removed.
- **Picked softly and hard.** Each note was recorded at four strengths. We use two: a gentle strum
  plays the soft recordings, a hard one (above 0.65) the hard ones, with their sharper attack.

`scripts/make-electric-samples.mjs` builds the files the same way as the acoustic's: 14 notes
three semitones apart, from low E up, each tuned exactly and evened out in volume, plus a fade
at the end. 28 MP3s, 592 KB in all. Notes in between play the nearest recording slightly faster
or slower.

**Matching the level.** The amp's drive depends on how loud the strings arrive, so the new
strings had to drive it as hard as the old ones did. `Tone.Offline` rendered the same strums
through the amp with both:

| Preset | Old strings | New strings |
| ------ | ----------- | ----------- |
| Clean  | -18 dB      | -19 dB      |
| Crunch | -13.7 dB    | -13.8 dB    |
| Metal  | -13 dB      | -14.6 dB    |

Real strings also **ring longer**: on Clean, 1.5 s after a strum the new ones are 7 dB louder
than the synthesized ones, which faded faster than a real string does.

## 7. Phones stuck on "Loading hand tracking"

On a phone, LivePlay sat on "Loading hand tracking" and never started. Two things can look exactly
like that, and the old message couldn't tell them apart:

- **A slow download.** About 12 MB arrives the first time: the hand model (7.8 MB) and MediaPipe's
  runtime (4.2 MB compressed).
- **A slow or silent graphics chip.** The first detection compiles MediaPipe's programs for the
  graphics chip. On this laptop, with a fresh browser, that alone took 10 to 12 seconds; a phone
  can take a minute. And if a phone's graphics never answer inside the background thread, the
  page waited forever, because nothing reported an error.

What changed:

- **The page downloads the model and runtime itself**, counting the bytes, and hands them to the
  worker (MediaPipe accepts a model as bytes: `modelAssetBuffer`). The message shows
  "Downloading hand tracking, 45%". GitHub Pages sends the runtime compressed, so its real size is
  measured when the app is built (`__RUNTIME_BYTES__` in `vite.config.js`).
- **Each step is reported**: starting, then setting up the graphics chip, with the seconds
  counting once a step takes a while, and a note that it can take a minute on a phone.
- **Nothing waits forever.** If the worker stays silent too long at a step (30 s starting, 60 s on
  the graphics chip), it's dropped and tracking starts again on the phone's CPU, still in the
  background. If that fails too, on the page's own thread. A promise MediaPipe drops without
  handling is now reported instead of failing in silence.
- **Errors say what happened**, in small print on the "Hand tracking didn't load" card, such as
  "Couldn't download hand_landmarker.task: Failed to fetch".

Tested in a headless Chrome pretending to be a phone (small screen, touch, phone browser, a 4G
connection): normal loading; a background thread that never starts (the debugger keeps it paused:
after 30 s the CPU took over); and a blocked model download (the error showed within a second).
Not yet tested on a real phone.

## Try it yourself

1. **Face more often.** In `vision/tracking.js`, set `FACE_EVERY` to 1 and open the flute. The
   performance panel's hand tracking rate drops below the camera's. Set it to 3 and blow short
   puffs: can you hear the extra delay?
2. **Always the hard pick.** In `electric/sound.js`, set `HARD_FROM` to 0, so every strum plays
   the hard recordings, and compare gentle strums on the Clean preset.
3. **A brighter amp.** The cabinet's low-pass filter is at 4800 Hz. Try 6500 for a more "fizzy"
   metal sound, and listen to what the cabinet was hiding.
