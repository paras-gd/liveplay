# Step 8: Phones

LivePlay was built for a laptop: a wide screen, a webcam above it, a mouse and keys for when the
camera isn't there. A phone is the opposite: a small screen, often upright, touched with fingers,
and a front camera you have to prop up. This step makes the play screens work on one.

## 1. What counts as a phone

Two questions, asked separately:

- **Is the screen small?** `(max-width: 760px), (max-height: 500px)`: narrow (a phone held
  upright) or short (one held sideways). The CSS uses this as a media query, and the Stage asks the
  same question from JavaScript with `matchMedia`, through a small `useMediaQuery` hook that
  re-renders when the answer changes (you turn the phone).
- **Is it a touch screen?** `(pointer: coarse)`: the main pointer is a finger, not a mouse. Touch
  screens get instructions about tapping and dragging instead of keys and the mouse.

A small laptop window counts as a small screen too, and gets the same compact layout.

## 2. Giving the instrument the screen

On a laptop, the how-to text, the sound controls and the performance panel sit over the edges of
a big picture. On a phone they covered the instrument. So on a small screen:

| Desktop                               | Phone                                                       |
| ------------------------------------- | ----------------------------------------------------------- |
| Sound controls along the bottom       | A **Sound** button; tap it and they slide up as a sheet      |
| Big how-to text, shrinks when playing | A card with a close button; once closed, a **How to play** button |
| Performance panel opens by itself     | Only the fps button's red dot; tap it to open the panel      |
| "No hands in view" and other chips    | Hidden; the light beside the name shows tracked hands        |

The two buttons sit in a **dock** along the bottom. Tapping the instrument closes the sound sheet.

`viewport-fit=cover` lets the page use the whole screen, including around a notch; the
`env(safe-area-inset-…)` values then keep the bar and dock clear of the notch and rounded corners.

## 3. Instruments, upright

Each instrument lays itself out from the screen's width and height. Upright phones needed a few
changes:

- **Guitars stand up.** The guitar used to lie almost flat (tilted 12°), so on an upright phone it
  could only be as long as the screen is narrow. Now an upright screen tilts it to 55° and makes it
  longer. Nothing else had to change, because the strings, the frets and strumming are all worked
  out in the guitar's own axes (u along the strings, v across them), not in screen x and y.
- **The drum kit sits higher.** On an upright phone propped up in front of you, your hands are in
  the middle of the picture, not near the bottom.
- **The violin is taller,** and on a short (sideways) screen its note ladder uses nearly the whole
  height instead of leaving room for a desktop control panel that's now a button.
- **The flute's notes** run nearly edge to edge on a narrow screen, so each cell is big enough to
  touch.

## 4. Things only phones need

- **Sound unlocked inside the tap.** iPhones only start sound inside a tap's own event handler,
  not a moment later. The audio engine now starts loading when your finger lands on an
  instrument, so by the time the tap finishes it's ready and sound starts inside it.
- **The silent switch.** On an iPhone, web audio normally obeys the ringer switch, like a ringtone.
  `navigator.audioSession.type = 'playback'` makes it play like music.
- **The screen stays on.** With your hands in the air nothing touches the screen, and a phone
  would dim and lock itself mid-song. The Stage holds a **screen wake lock**
  (`navigator.wakeLock.request('screen')`) while you play, and takes it again when you come back
  to the tab.
- **A 720p camera.** A phone's screen is small and every pixel costs battery, so phones ask for
  1280×720 instead of Full HD.
- **Touch everywhere.** Pointer events already treat a finger like a mouse, and each finger is
  its own pointer, so you can play the drums with several fingers at once.

## 5. Trying it on a phone

Phones only let a page use the camera over **https** (or on the computer's own `localhost`). The
dev server on your laptop is plain http, so the way to try a change on a phone is to put it online:

```bash
npm run deploy:preview
```

That publishes a test copy at `https://paras-gd.github.io/liveplay/next/`, leaving the live site
alone. `npm run deploy` publishes the live site (and removes the test copy).

Measured in a 390×844 and an 844×390 frame (an iPhone-sized screen, upright and sideways), with a
stand-in camera. Not yet tried: real phones, where the speed of hand tracking is the big unknown.

## Try it yourself

1. **Landscape only.** Some instruments are nicer sideways. Show a "Turn your phone sideways" pill
   on the guitars when `matchMedia('(orientation: portrait)')` matches.
2. **Vibrate on a hit.** `navigator.vibrate(15)` in the drum kit's hit code gives a tiny buzz on
   Android phones when you hit a drum.
3. **Change chords by touch.** The guitars' chord labels are drawn on the canvas. Hit-test them in
   `pointerDown` (in `guitar/instrument.js`) so a tap picks a chord.

## Next step

[Step 9: Measuring the frame rate, and a real electric guitar](09-measuring-fps-and-a-real-electric.md).
