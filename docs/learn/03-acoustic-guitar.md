# Step 3: Acoustic guitar

What we built: an acoustic guitar you play the same way as the electric, using recordings of a
real steel-string guitar, with a capo and a second set of chords.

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

## 2. Real recordings, because synthesis wasn't enough

The first version made the acoustic the same way as the electric: Karplus-Strong strings (see
Step 2) shaped by filters that copied the body's resonances. Measured, it did what it was meant
to. Played, it still sounded like an electric guitar.

The reason: an electric's sound is mostly its strings and amp, which synthesis copies well. An
acoustic's sound is mostly its **hollow wooden body**: thousands of resonances, the knock of the
pick on the top, the air in the box. A handful of filters can't fake that.

So the acoustic now plays **recordings of a real guitar**, a Martin HD28 recorded by Jeff Learman
and released into the public domain (CC0). One note was recorded every three semitones, from low
E to F5. For the notes in between, `sound.js` plays the nearest recording slightly faster or
slower: two semitones up is 2^(2/12) = 1.12 times faster. Small shifts like that are inaudible.

A few details make it behave like a guitar rather than a sample player:

- **One note per string.** Plucking a string again stops its last note with a 40 ms fade, and
  strings left out of a chord are damped, exactly as a real string can only vibrate one way at a
  time.
- **Harder strums are brighter, not just louder.** Each string has its own filter that opens wider
  the faster you strum. Measured: a soft strum is 7.5 dB quieter and noticeably duller.
- **Nobody tunes perfectly.** Each pluck is detuned by up to 2.5 cents at random, so chords don't
  sound machine-made.

## 3. Turning recordings into small files

`scripts/make-guitar-samples.mjs` downloads the 13 recordings and turns them into 388 KB of MP3s:

1. **Let them ring.** The files were short, ending in a tiny loop that a sampler repeats while
   fading out. The script does that itself: it measures how fast the string was fading (in dB per
   second) and continues the loop at the same rate.
2. **Tune them.** A tuner function measures each note's pitch, and the script resamples it to be
   exact. The recordings were up to 23 cents off, which is enough to make chords sound sour.
3. **Even out the volume** between notes, then save mono MP3s.

The tuner had a lesson of its own. The first version compared the sound with a delayed copy of
itself (autocorrelation), and it read a synthetic test tone 10 cents sharp. Real strings are
slightly stiff, so their higher partials are a little sharp, and autocorrelation listens to all of
them. A guitar tuner listens to the **fundamental**, the lowest partial. The fixed tuner measures
the strength of the sound at every cent near the expected note (a Fourier transform of just that
narrow band) and takes the strongest: accurate to 0.3 cents on test tones.

## 4. The knobs

The recordings already contain the real body, so the knobs now shape it like an EQ:

| Knob   | What it changes                                       | Measured, 0 vs 10              |
| ------ | ----------------------------------------------------- | ------------------------------ |
| Body   | The boom (110 Hz) and warmth (230 Hz) of the body     | +12 dB between 70 and 260 Hz   |
| Bright | The pick attack and string shimmer above 2.5 kHz      | +14 dB between 2.5 and 12 kHz  |
| Reverb | The room                                              | Tail after a stop: none → -25 dB |
| Capo   | Raises every string (see below)                       | Fret 2: low string exactly F#2 |

## 5. The capo

A capo clamps across the neck at a fret, raising every string by that many semitones. Guitarists
use it to play the same easy shapes in a different key.

`withCapo()` in `chords.js` does two things:

- **Adds the capo to every fret.** An Em shape `[0, 2, 2, 0, 0, 0]` with a capo on fret 2 becomes
  `[2, 4, 4, 2, 2, 2]`. Strings you don't play stay unplayed.
- **Renames the chord.** Moving up 2 semitones turns E into F#, so the label shows **F#m**. The
  note names wrap around after B, which the tests check (capo 5 turns C G Am F into F C Dm A#).

The capo knob steps through whole frets and shows "Fret 2" instead of "2.0". The amp panel's knobs
now accept their own range, step and label format.

## 6. Two famous progressions

The **Chords** switch picks between two sets of four:

- **Em C G D**: the same as the electric's open chords
- **C G Am F**: the progression behind a huge number of pop songs

With the capo, those two sets cover most keys you'd want to sing in.

## Try it yourself

1. **A tighter palm mute.** In `acoustic/sound.js`, muted strings stop after 40 ms with their
   filter at 700 Hz. Try 20 ms and 450 Hz for a drier "chk".
2. **A 12-string.** In `strum()`, call `pluck()` twice per string, the second time an octave higher
   (MIDI note + 12) and a few milliseconds later.
3. **A third chord set** in `guitar/chords.js`, such as `Am F C G`, then add it to the acoustic's
   Chords switch in `acoustic/index.js`.

## Next step

[Step 4: Violin](04-violin.md): hand height picks the note, and bowing side to side plays it.
