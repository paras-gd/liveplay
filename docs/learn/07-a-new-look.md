# Step 7: A new look

The pedalboard is gone. The home page is now a headline and the six instruments, drawn in fine
lines and standing on one stage floor like a band. Point at one and a spotlight comes on while it
plays itself. Click it and it gets struck, then a circle grows from where it makes its sound and
becomes its play screen.

## 1. Borrowing a look

The style comes from [metalab.com](https://metalab.com), a design studio. Reading its styles in
the browser showed what makes it feel the way it does:

- **True black** (`#000`) with white type, and nothing else on the page competing with it
- A **very light, high-contrast serif** for big words (PP Eiko, at weight 240)
- A **quiet grotesk** for everything else (Basis Grotesque, at weight 350, slightly tight)
- **Translucent grey pills** for buttons (`rgb(185 185 185 / 0.2)`)

Both fonts are commercial, so LivePlay uses free Google Fonts that read the same way:

| Role               | metalab.com         | LivePlay           |
| ------------------ | ------------------- | ------------------ |
| Headlines, how-to  | PP Eiko             | Fraunces           |
| Everything else    | Basis Grotesque Pro | Hanken Grotesk     |

Fraunces is a **variable font**: one file that can be any weight from 100 to 900, and has other
"axes" too. `font-variation-settings` sets them:

- `opsz` (optical size) 144: the shapes drawn for big sizes, with the finest hairlines
- `SOFT` 0: sharp corners, not rounded ones
- `WONK` 0: no quirky leaning letters

All of this lives in `styles/tokens.css`, so changing the whole look means changing one file.

## 2. Drawing the instruments

Each instrument is an **SVG** drawing in `components/InstrumentArt.jsx`: shapes described as
coordinates, which stay sharp at any size.

- **One scale.** Every drawing is 300 units tall with its floor at y = 296, so they stand in a
  row like a band. A drum kit is wider than a flute, so each drawing has its own width.
- **The line-up fits the screen.** The drum kit gets two grid columns and the others one each.
  The widest single drawings are 170 units, so 7 columns × 170 = 1190 units across, and one unit
  is `(width of the line-up − gaps) / 1190` pixels. The line-up measures its own width with a
  **container query unit** (`cqw`).
- **Frets are real.** Each fret shortens the string by the twelfth root of two (the same ratio as
  a semitone), so the frets get closer together towards the body, as on a real guitar:
  `y = nut + scale × (1 − 2^(−n/12))`.
- **Gloss.** Bodies are filled with a gradient from a dark grey corner to black. While the
  instrument is lit, the corner takes on its colour.
- **Thin lines stay thin.** `vector-effect: non-scaling-stroke` keeps lines 1.2 pixels wide when
  a drawing is scaled down for phones.

## 3. Hover: each instrument plays itself

Everything is CSS animation, running only while you point at (or tab to) an instrument:

| Instrument      | What moves                                                       |
| --------------- | ---------------------------------------------------------------- |
| Drum kit        | One bar of a rock beat at 120 beats a minute (below)             |
| Guitars         | Strings shimmer, a glint runs around the body                    |
| Acoustic guitar | Rings of sound leave the sound hole                              |
| Violin          | The bow saws back and forth; the violin floats                   |
| Flute           | Keys light up from the far end, like a scale going up; air drifts |
| Synth           | Waves leave the antenna, a sine wave scrolls, the knobs turn     |

The drum kit's beat is timed in percent of a 2-second bar: kick at 0 % and 50 % (and an extra one
at 62.5 %), snare at 25 % and 75 %, a crash at the top, a short tom fill at the end, and the
hi-hat on its own 250 ms loop, one eighth note.

The **spotlight** is a rectangle of the instrument's colour, cut into a beam by
`clip-path: polygon(...)`, with a soft pool of light on the floor. The rest of the band steps
back using `:has()`: when the line-up *has* a hovered instrument, the others fade.

When the page opens, each light comes on once, left to right, like a sound check. That's the only
movement nobody asked for.

## 4. Click: from the instrument to its screen

1. **The strike.** The drawing squashes and springs back, and a ripple leaves the point where the
   instrument makes its sound (the bass drum, the sound hole, where the bow meets the strings).
2. **The transition.** 280 ms later, `document.startViewTransition()` takes a picture of the page,
   switches to the instrument's screen, and takes a picture of that. `transitions.js` then shows
   the new picture inside a circle (`clip-path: circle(...)`) that grows from the ripple's centre
   until it covers the window, while the old page zooms gently towards you and fades.
3. **Back.** The play screen shrinks into a circle and disappears into the instrument it came
   from. The browser's back button does the same.

One catch: the transition's second picture is taken as soon as the page has changed. With
`React.lazy`, the play screen's code might still be loading at that moment, and the picture would
catch an empty screen. So `App.jsx` loads that code first (it starts loading as soon as you point
at an instrument), and only then starts the transition.

If your system asks for less motion, or the browser doesn't have View Transitions, the page just
changes.

## 5. How to play

The instructions are now one line per hand or gesture, in big italic Fraunces, at the bottom left
of the play screen. Once your hands are in view they shrink out of the way. If your hands leave the
picture for two seconds, the instructions grow back.

A soft dark halo behind the text keeps it readable over the instrument and the camera.

## 6. Sharper, and lighter

- **Camera picture.** The webcam is asked for Full HD (1920×1080) instead of 1280×720, so the
  picture is sharper on big screens. Tracking doesn't need the extra pixels: the models shrink
  every frame to their own small size anyway. So `tracking.js` shrinks each frame to 1280 pixels
  wide while copying it for the background thread, and tracking costs the same as before.
- **Drawing.** The canvas now draws at up to twice the screen's resolution instead of 1.5 times.
  If drawing ever takes more than 4 ms per frame on average, it steps down to 1.5 times by itself.
- **A smaller home page.** Tone.js, the sound library, used to load with the home page because of
  one function, `unlockAudio`. It now loads when you point at an instrument. The home page's main
  file went from 486 KB to 243 KB (134 KB to 77 KB compressed).

## 7. Two fixes after trying it

**The home page fits one screen.** It used to be as tall as its content, so on a laptop you had to
scroll to reach the instruments. Now `.home` is exactly one window tall (`100svh`):

- The headline's size is the smaller of 9.6 % of the window's width and 13 % of its height.
- The line-up gets whatever room is left. That room is a **size container**
  (`container-type: size`), so the line-up can measure both its width (`100cqw`) and its height
  (`100cqh`), and one drawing unit is whichever is smaller of
  `(width − gaps) / 1190` and `(height − room for the names) / 300`.

Measured: no scrolling at 900×560, 1024×768, 1366×620, 1536×730, 1920×950 and 2560×1300. Phones
still scroll: six instruments on a narrow screen would be too small to see.

**The flute stopped after a few seconds.** The breath reader learns your resting mouth, and let
"rest" creep upwards whenever your mouth was within 0.12 of it. A gentle blow is within 0.12 of
rest, so while you blew gently, rest crept up to meet it, and the note faded out within about
two seconds. Only strong blows lasted.

Now rest only creeps up while you're clearly not blowing. A gentle blow is left alone for ten
seconds; only a mouth that stays like that longer is taken as your new resting mouth (otherwise
someone whose relaxed lips read a little high would hear a quiet flute forever). Two new tests
check both: a gentle 8-second blow keeps playing, and a mouth stuck "gently blowing" for 30 seconds
goes quiet.

## Try it yourself

1. **A new beat.** In `InstrumentArt.css`, the `beat-snare` keyframes hit at 25 % and 75 %. Add a
   ghost note at 87.5 % with `opacity: 0.4`.
2. **Your own colours.** Change `--light-violin` in `styles/tokens.css` and watch the spotlight,
   the glow, the knob pointers and the how-to labels all follow.
3. **A slower transition.** In `transitions.js`, change `duration` to 2000 to watch the circle grow
   in slow motion.

## Next step

[Step 8: Phones](08-phones.md): the play screens on a phone, upright or sideways.
