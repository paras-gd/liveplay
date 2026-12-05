# Step 3: Acoustic guitar

What we built: an acoustic guitar you play the same way as the electric, with a hollow-body
sound, a capo, and a second set of chords.

The code is in `src/instruments/acoustic/`. Most of it lives in `src/instruments/guitar/`, which
both guitars now share.

## 1. Refactoring when the second one arrives

When the electric guitar was the only guitar, all its code lived in `electric/`. The acoustic plays
exactly the same way: finger-count chords, strumming across the strings. Copying the code would
mean fixing every future bug twice.

So this step started by moving everything the two guitars share into `guitar/`:

| File                  | What it does                                                         |
| --------------------- | -------------------------------------------------------------------- |
| `guitar/instrument.js` | Hands, chords, capo, strumming, mouse and keys: the whole instrument |
| `guitar/chords.js`    | Chord sets, finger counting, the capo                                |
| `guitar/strum.js`     | Strum detection (which side of the strings is the fingertip on?)     |
| `guitar/layout.js`    | The guitar's own u/v coordinates and the fret maths                  |
| `guitar/draw.js`      | Neck, strings, capo, chord dots and labels                           |

Each guitar is now a short **config**: its measurements, its sound, how to draw its body, its
colours and its knobs. `acoustic/index.js` and `electric/index.js` are about 50 lines each.

That's a common rule of thumb: don't share code after the first copy, share it when the second
copy arrives and you can see what's really common. All the electric guitar's tests passed
unchanged after the move, which is how you know a refactor didn't break anything.

## 2. A hollow body, made of filters

An electric guitar's string barely makes a sound on its own; the amp does the work. An acoustic's
sound comes from its **hollow wooden body**, which resonates at a few frequencies. `sound.js`
copies them with filters:

| Filter   | Frequency | What it imitates                                          | Knob   |
| -------- | --------- | --------------------------------------------------------- | ------ |
| Air      | 100 Hz    | Air in the body "breathing" through the sound hole: boom  | Body   |
| Top      | 205 Hz    | The wooden top vibrating: warmth                          | Body   |
| Boxy dip | 500 Hz    | A cut where cheap guitars sound like cardboard            |        |
| Presence | 2.8 kHz   | The pick attack                                           | Bright |
| Sparkle  | 8 kHz+    | The shimmer of steel strings                              | Bright |

The strings are the same Karplus-Strong synths as the electric, tuned to ring longer. One more
real-guitar detail: **harder strums are brighter**. Each pluck's filter opens wider the faster you
strum, so a soft strum isn't just quieter, it's duller too. Measuring confirmed it: a soft strum is
8 dB quieter and noticeably less bright.

## 3. The capo

A capo clamps across the neck at a fret, raising every string by that many semitones. Guitarists
use it to play the same easy shapes in a different key.

`withCapo()` in `chords.js` does two things:

- **Adds the capo to every fret.** An Em shape `[0, 2, 2, 0, 0, 0]` with a capo on fret 2 becomes
  `[2, 4, 4, 2, 2, 2]`. Strings you don't play stay unplayed.
- **Renames the chord.** Moving up 2 semitones turns E into F#, so the label shows **F#m**. The
  note names wrap around after B, which the tests check (capo 5 turns C G Am F into F C Dm A#).

The capo knob steps through whole frets and shows "Fret 2" instead of "2.0". The amp panel's knobs
now accept their own range, step and label format.

## 4. Two famous progressions

The **Chords** switch picks between two sets of four:

- **Em C G D**: the same as the electric's open chords
- **C G Am F**: the progression behind a huge number of pop songs

With the capo, those two sets cover most keys you'd want to sing in.

## Try it yourself

1. **A nylon-string guitar.** In `acoustic/sound.js`, lower the strings' `dampening` (try 2500) and
   `resonance` (0.98) for a softer, shorter classical sound.
2. **A 12-string.** Play each string twice, the second an octave higher (MIDI note + 12) and a few
   milliseconds later.
3. **A third chord set** in `guitar/chords.js`, such as `Am F C G`, then add it to the acoustic's
   Chords switch in `acoustic/index.js`.

## Next step

The violin: hand height picks the note, and bowing side to side plays it.
