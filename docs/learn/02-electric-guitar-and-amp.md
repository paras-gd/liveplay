# Step 2: Electric guitar and amp

What we built: an electric guitar you play with both hands, through an amp simulator with knobs
and presets from clean to metal.

The code is in `src/instruments/electric/` (body, amp sound) and `src/instruments/guitar/` (everything
both guitars share, moved there in step 3), plus the amp panel in `src/components/ControlPanel.jsx`.

## 1. Two hands, two jobs

You see yourself mirrored, so a right-handed player's strumming hand is on the right of the
screen. `guitar/instrument.js` gives the hands their jobs by position, not by MediaPipe's left/right label
(that label assumes a mirrored image, which ours isn't):

- **Two hands:** the one further right strums, the other picks chords.
- **One hand:** it strums if it's over the body side of the guitar, otherwise it picks chords.

## 2. The guitar's own coordinates

Questions like "is the fingertip above or below the strings?" are awkward in screen pixels,
because the guitar is tilted. `guitar/layout.js` gives the guitar its own axes:

- `u` runs along the strings, from the body toward the headstock
- `v` runs across them; negative is the low E side

Converting a screen point is two **dot products**: how far the point lies along each axis. After
that, "below the strings" is just `v > 0`.

The frets use real guitar maths: each fret shortens the string by a factor of 2^(1/12), one
semitone, so they get closer together up the neck. The drawing also uses these axes, by giving the
canvas the guitar's axes as its transform.

## 3. Reading chords from fingers

`guitar/chords.js` counts the raised fingers (not the thumb) to pick a chord:

| Fingers | Open chords | Power chords |
| ------- | ----------- | ------------ |
| 1       | Em          | E5           |
| 2       | C           | C5           |
| 3       | G           | G5           |
| 4       | D           | D5           |
| Fist    | palm mute   | palm mute    |

A finger counts as raised when its tip is clearly further from the wrist than its middle joint
(by 15%). Comparing **distances** rather than positions means it works with your hand upright,
sideways or upside down. The tests check all three.

A new count must be seen on **two camera frames in a row** before the chord changes, so a finger
on its way up doesn't make the chord flicker.

## 4. Strumming: which side of the strings?

The drums taught us that the camera is good at *where* your finger is and bad at *how* it moved.
So `guitar/strum.js` asks only one thing per frame: is the fingertip above the strings, below them, or on
them? A strum is the fingertip **changing sides**.

- It can't miss a fast strum. Even if your finger jumps across all six strings between two camera
  frames, it's on the other side in the next one.
- The finger must clear **all six strings plus a margin**, so resting on the strings doesn't strum.
- The crossing must be **over the body**, where you'd really strum, not up on the neck.
- **Down** (low E first) or **up** (high E first) comes from the direction of the crossing, and the
  **speed** of the crossing sets how hard the strum is.

## 5. Strings: Karplus-Strong

Each string is a `Tone.PluckSynth`, which uses the **Karplus-Strong** algorithm (1983). A short
burst of noise goes round a delay loop exactly one cycle of the note long. A low-pass filter in
the loop softens it a little on every pass, the way a real string sounds bright at the pick and
mellows as it rings. Six of them, triggered a few milliseconds apart (closer together for a fast
strum), make a strum.

**Palm muting** (fist) uses a duller filter and stops the note after 90 ms: the metal "chug".

(Since step 9 the strings are recordings of a real electric guitar instead, played into the same
amp. See [step 9](09-measuring-fps-and-a-real-electric.md).)

## 6. The amp

`electric/sound.js` follows the same signal path as a real guitar amp:

```
strings → tighten → preamp → drive → tone stack → cabinet → reverb → master bus
```

| Stage      | What it does                                                            | Knob   |
| ---------- | ----------------------------------------------------------------------- | ------ |
| Tighten    | Cuts deep bass before the drive, so heavy distortion doesn't get muddy  |        |
| Preamp     | Boosts the quiet string signal sixfold, so the drive can squash it      |        |
| Drive      | A `WaveShaper` bends the wave through a `tanh` curve, squashing peaks    | Gain   |
| Tone stack | Boosts or cuts three bands after the drive                              | Bass, Mid, Treble |
| Cabinet    | Speakers can't play very high notes; cutting above ~5 kHz removes fizz  |        |
| Reverb     | The room                                                                | Reverb |

Two details matter a lot:

- **Oversampling.** Squashing a wave creates new high harmonics. Above half the sample rate they
  fold back as harsh, unmusical tones ("aliasing"). `oversample = '4x'` processes the drive at four
  times the sample rate to avoid that.
- **Level matching.** A heavily squashed wave is almost square, so it's far louder. The output
  level drops as gain rises (measured: about 0.85 dB per step of the knob), so turning Gain changes
  the tone and the sustain, not the volume.

## 7. Bugs worth remembering

- **Measure the sound, don't just listen.** `Tone.Offline` renders audio faster than real time
  into a buffer you can analyse. Measuring every preset found that the first Metal setting peaked
  at **82× full scale**. The distortion curve was "normalised" by a value that shrank toward zero
  at high gain. Ears would have found it the painful way.
- **A knob can "work" and still do nothing.** The Gain knob changed the drive curve correctly, but
  the strings reached it so quietly (about -28 dB) that it only started squashing near 9. Measuring
  how long a note sustains at each setting showed it: almost the same from 0 to 7. The fix was the
  preamp. Now a note fades 9 dB in its first second on Clean, 6 dB at 5 and under 1 dB at 10,
  which is the long sustain of a distorted guitar.
- **`0 × sin(∞)` is `NaN`, not 0.** A string that was never plucked has an age of `Infinity`, and
  `NaN` coordinates make canvas silently draw nothing, so every string vanished.
- **A mouse is never "lost".** The strum detector forgets a fingertip after 250 ms without an
  update, which is right when the camera loses your hand. A mouse that pauses mid-drag isn't lost,
  so it's exempt.

## Try it yourself

1. **Drop D tuning** for heavier riffs: in `guitar/chords.js`, change the low E in `TUNING` from `40` to
   `38`, then fix the power chords so they still sound right.
2. **A fifth chord.** Count the thumb too (landmarks 2 to 4), and use five fingers for Am:
   `[null, 0, 2, 2, 1, 0]`.
3. **A "Lead" preset** in `electric/sound.js`: high gain, mid boosted (mid 8), more reverb.
4. **Add a chorus pedal.** Put a `Tone.Chorus` between the cabinet and the reverb.

## Next step

[Step 3: Acoustic guitar](03-acoustic-guitar.md): the same two-hand playing with a hollow wooden
body instead of an amp, and a capo.
