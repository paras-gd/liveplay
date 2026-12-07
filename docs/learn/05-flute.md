# Step 5: Flute

What we built: a flute you blow by pursing your lips at the webcam. Raised fingers pick the note:
a fist is the lowest, and each finger you raise plays one step higher. It plays recordings of a
real flautist.

The code is in `src/instruments/flute/`, plus face tracking in `src/vision/`.

## 1. A second tracker: your face

Every instrument so far only needed hands. The flute also needs your mouth, so it uses a second
MediaPipe model, the **Face Landmarker**. It finds 478 points on your face and also gives
**blendshapes**: 52 scores from 0 to 1 for expressions, such as `jawOpen` or `mouthPucker`.

Setting up a MediaPipe model involves a few steps: choose the graphics card or the CPU, warm it up
so the first frame doesn't freeze, and keep timestamps strictly increasing. The hand tracker
already did all that, so this step moved it into `vision/landmarker.js`. Now `handTracker.js` and
`faceTracker.js` are about 20 lines each.

The Stage only loads the face model for instruments marked `face: true` in `data/instruments.js`,
so the drums don't pay for it. When a new camera frame arrives it runs both models and passes the
face to the instrument as a fourth argument: `update(hands, now, view, face)`. The performance
panel shows how long face tracking takes.

## 2. Reading breath from a face

We can't hear you blow, but blowing changes your face. You push your lips forward (`mouthPucker`),
round them into an "O" (`mouthFunnel`) or open your mouth (`jawOpen`). `breath.js` takes the
strongest of the three as how hard you're blowing.

The catch: faces differ. Some lips score a little puckered even when relaxed, so a fixed
threshold would play constantly for some people and never for others. So the tracker **learns
your resting mouth**:

- Its "rest" follows your lowest scores. When your mouth relaxes further, it follows within a
  quarter of a second.
- It creeps back up slowly, but only while you're not blowing, so a long note doesn't fade. A
  gentle blow is left alone for ten seconds before it's taken as your resting mouth (step 7 fixed
  a bug where gentle notes faded within seconds).
- A single glitchy frame barely moves it.

Only what's above rest counts. The **Breath** knob sets how far above rest counts as full breath.
Then, like the violin's bow, the level swells in over 40 ms and dies away over 70 ms.

The tests cover the tricky cases: a face that looks puckered at rest stays silent, one glitchy
frame doesn't play a note, and a 20-second note keeps its breath.

## 3. Fingers are the holes

Your eight fingers (not thumbs) are the flute's holes. `vision/fingers.js` (moved out of the
guitar code, now that two instruments use it) says which fingers are raised. The flute counts
them across both hands:

| Raised fingers | Note (D major, high) |
| -------------- | -------------------- |
| None (fists)   | D5                   |
| 1              | E5                   |
| 2              | F#5                  |
| ...            | ...                  |
| 8              | E6                   |

That's how a tin whistle works: lift fingers from the bottom to go up the scale. The drawing
matches it, opening holes from the far end of the flute. With one hand in view you get the first
five notes, which on the **Pentatonic** scale is a whole tune's worth.

As with the guitar's chords, a new finger count must be seen on two camera frames in a row before
it changes the note, so a finger halfway up doesn't make the note flicker.

## 4. The sound, and sharing the violin's player

The flute plays recordings from the same public-domain library as the violin (VSCO 2 Community
Edition): long notes with vibrato, from middle C to C7. `scripts/make-flute-samples.mjs` turns
them into 632 KB of MP3s.

**The files were named an octave low.** The one called "C3" is really middle C (C4): some
manufacturers number octaves differently. Measuring the pitch showed it: the strongest frequency
was always an octave above the name.

A flute note, like a violin note, lasts as long as you play. The violin's code for that (looping,
moving between notes, crossfading recordings) moved into `audio/sustain.js`, and both instruments
use it. Moving it found a bug: when a violin slide changed recordings, it could pick the
recording nearest to where the slide *started*, then stretch it 5 semitones to reach the new note.
It now picks the recording nearest the note you're going to.

The two instruments use the player differently:

- **Starting a note.** A flautist starts each note with the tongue ("tu"), so blowing after a pause
  plays the recording from its start.
- **Changing note.** A violinist slides; a flautist **slurs**: the note changes in about 12 ms with
  no slide. Measured: no dip in volume as the note changes.
- **Stopping.** The flute stops 0.12 s after you stop blowing, faster than the violin's 0.4 s.

## 5. The knobs

| Knob    | What it does                                                 | Measured                               |
| ------- | ------------------------------------------------------------ | -------------------------------------- |
| Breath  | How hard you must blow for full volume                       | Same gentle blow: 0.26 → 1.0 level     |
| Air     | Breath hiss across the mouthpiece                            | +10 dB of hiss from 6 to 10 kHz        |
| Tone    | Darker or brighter overall                                   | +11 dB from 2.5 to 9 kHz               |
| Vibrato | Added on top of the player's own                             | Pitch wobble 6 → 36 cents              |
| Reverb  | The room                                                     | Tail after stopping: none → -28 dB     |

Blowing harder makes the flute louder **and** brighter: soft notes are almost pure tones, strong
ones have more overtones. The first version's filter was too gentle to change anything you could
measure (the flute has little sound above 2.5 kHz anyway). A steeper filter fixed it: a soft
breath is now 8 dB quieter and has 11 dB fewer overtones than a full one.

Every note of every scale measured within 2 cents of perfect pitch.

## 6. Playing without a camera

- **Hold Space to blow.** Your fingers still pick the note if the camera sees your hands; this is
  for when face tracking doesn't work for you. Instruments can now hear a key being **let go**
  (`keyUp`), and leaving the window lets go of every key, so the flute can't get stuck blowing.
- **The mouse:** hold it on the strip of notes at the top and slide along it.
- **Keys 1 to 9** play the nine notes, each with a breath of its own.

## Try it yourself

1. **Overblow.** Real flautists jump up an octave by blowing harder. In `flute/index.js`, add 12 to
   the note while the breath is above 0.9.
2. **A thumb octave key.** Raise a thumb to play an octave higher. `vision/fingers.js` skips
   thumbs; add one more test for landmark 4 (the thumb tip).
3. **A recorder.** The VCSL library (also CC0) has baroque recorders. Adapt
   `scripts/make-flute-samples.mjs` to build them and add a switch.

## Next step

[Step 6: Smoothness, and a synth](06-synth-and-smoothness.md): why the app felt laggy and how
tracking moved to a background thread, plus a two-handed theremin synth.
