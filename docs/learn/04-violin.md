# Step 4: Violin

What we built: a violin where one hand's height picks the note and the other hand bows by moving
sideways. Bowing faster plays louder and brighter, and the note sounds only while you bow. The
sound comes from recordings of a real violinist.

The code is in `src/instruments/violin/`.

## 1. A different kind of instrument

The drums and guitars are **struck**: something happens (a touch, a strum), a sound starts, and it
fades by itself. The code looks for events.

A violin **sustains**: it sounds only while the bow moves, and how it sounds depends on how the bow
moves right now. So the violin's code doesn't look for events. Every camera frame it measures the
bow hand and sets the volume, and measures the note hand and sets the pitch. This is **continuous
control**, the way a real string player works.

## 2. Picking notes: a ladder of bands

`notes.js` splits the screen height into bands, one per note of a scale, lowest at the bottom. Two
octaves fit between your waist and the top of your head.

- **Snapping to a scale.** Nobody can hold a hand at an exact height in mid-air, so instead of
  any pitch, you get the nearest note of the scale, always in tune. The **Pentatonic** scale has no
  notes that clash, so anything you play sounds musical.
- **Stickiness again.** Like the drums' pad edges, a hand resting on the line between two notes
  would flicker between them. The picker stays on the current note until your hand is 30% of a
  band into the next one. The tests wobble a hand across a band edge to check it.
- **One source of truth.** The ladder you see and the ladder that picks notes come from the same
  function, `ladderBounds()`, so the note you hear is always the band that's lit.

## 3. Bowing: speed, not position

`bow.js` turns the bow hand's **sideways speed** into a bow level from 0 to 1:

1. Smooth the hand's position a little (50 ms), so tracking wobble isn't read as movement.
2. Measure how fast it moves, in screen widths per second. Only sideways movement counts, so moving
   your hand up and down to change note doesn't bow.
3. Ignore anything slower than a resting hand (`restSpeed`), then scale up to full at `fullSpeed`.
   The **Bow** knob sets `fullSpeed`: turn it up and lighter bowing plays louder.
4. Let the level follow over 80 ms, so it swells and fades like a real bow.

The smoothing uses `1 - Math.exp(-dt / time)` rather than a fixed fraction per frame. That makes it
behave the same at 30 or 60 frames a second, because it depends on how much time passed, not how
many frames.

When the bow changes direction, its speed passes through zero, so the volume dips for a moment, just
like a real bow change. Nobody had to program that; it falls out of measuring speed.

## 4. The sound: a real violinist, stretched

The first version built the sound from a **sawtooth wave**, because a bowed string really does
vibrate almost like one: the bow's rosin grips the string, drags it, and lets it snap back once per
cycle ("stick-slip" motion). Filters shaped it like a violin body. The playing worked, but it
sounded synthetic. A real violin's tone moves all the time: bow pressure, the player's own
vibrato, the scratch as the hair bites.

So the violin now plays **recordings of a real violinist** from VSCO 2 Community Edition (public
domain, CC0). The player bowed one long note every three or four semitones, each twice: softly and
loudly. `scripts/make-violin-samples.mjs` mixes them to mono, keeps 6 seconds of each, tunes them
exactly, and evens out their volume: 24 files, 1.5 MB.

A recording lasts 6 seconds, but a violin note lasts as long as you bow. So a **sustain player**
(`src/audio/sustain.js`, which the flute shares) keeps one **voice** running while you bow, and
moves it around:

| You do                    | The voice                                                                   |
| ------------------------- | --------------------------------------------------------------------------- |
| Start bowing              | Starts a recording from the beginning: the sound of the bow biting          |
| Bow faster or slower      | Volume and brightness follow, every camera frame                            |
| Bow hard                  | Crossfades to the loud recording, which has the bite of a real forte        |
| Keep bowing past 6 s      | Crossfades back to the middle of the same note: a 14 s note measured smooth |
| Change note               | Slides there (Glide); crossfades to another recording if one is nearer      |
| Stop for 0.4 s            | Stops, so your next stroke starts with a fresh bite                         |

Crossfades use a quarter-sine curve rather than a straight line. Two different recordings mixed
half and half are quieter than either (they partly cancel), and the curve makes up for it.

The soft/loud switch has a gap: up to loud above a bow level of 0.55, back to soft below 0.25.
Without the gap, a bow hovering around one value would flip back and forth.

### The knobs

| Knob    | What it does                                                    | Measured                            |
| ------- | --------------------------------------------------------------- | ----------------------------------- |
| Bow     | How fast you must bow for full volume                           | Same gentle stroke: 0.26 → 1.0 level |
| Vibrato | Adds vibrato on top of the player's own (0 = just theirs)      | Pitch wobble 13 → 33 cents          |
| Glide   | How long a slide to a new note takes, 10 to 260 ms              | A4 → D5 in 30 ms vs 270 ms          |
| Reverb  | The room                                                        | Tail after stopping: none → -21 dB  |

The added vibrato uses a neat trick. Pass the sound through a very short delay, and make the delay
grow and shrink 5.5 times a second. While the delay grows, the sound arrives slightly late and
stretched: lower. While it shrinks: higher. That bends the pitch of a recording without touching
it (`Tone.Vibrato`).

## 5. One hand, mouse, keys

- **One hand** does both jobs: its height picks the note and moving it sideways bows, like a
  theremin.
- **The mouse** works the same way. A mouse that stops moving sends no events, so the bow would
  stay at its last level forever. Each frame, if the mouse hasn't moved for 50 ms, the code feeds
  the bow its last position again, which reads as "not moving" and lets the sound fade. Letting go
  of the button lifts the bow off the string at once.
- **Keys 1 to 8** play notes that bow themselves: a quick swell, a hold, and a fade.

## 6. When the test tool is wrong

To check the pitch, the first test tool compared the sound with a delayed copy of itself
(autocorrelation). The delay where they match best is one cycle of the note. It reported some
notes 1200 cents (one octave) flat. The violin was fine: a wave also matches itself two cycles
later, and the detector sometimes picked that.

Later, measuring the real recordings, autocorrelation read them about 10 cents sharp. Real strings
have slightly sharp higher partials, and autocorrelation hears all of them. The tuner now measures
only the **fundamental**: the strength of the sound at every cent near the expected note, taking
the centre of the strongest hump, which also averages out vibrato. Every note of every scale
measures within 5 cents, about as close as a real violinist plays.

The lesson: when a measurement looks wrong, check the measuring tool too.

## Try it yourself

1. **A blues scale.** In `notes.js`, add `blues: [0, 3, 5, 6, 7, 10]` to the steps, a matching
   entry in `SCALES`, and an option in the violin's Scale switch in `index.js`.
2. **Hand vibrato.** Instead of the knob, let your note hand's small sideways wobble set
   `vibrato.depth` in `sound.js`, the way a violinist rocks their fingertip.
3. **A drone.** Create a second, quiet sustain player in `sound.js` and keep it on the scale's root
   note, like a fiddler playing an open string alongside the tune.

## Next step

[Step 5: Flute](05-flute.md): blow with your lips, tracked by a face model, and raise fingers to
pick the note.
