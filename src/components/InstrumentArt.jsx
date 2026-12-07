import './InstrumentArt.css';

// Line drawings of the six instruments for the home page, all drawn in one
// scale: every drawing is 300 units tall and stands on the floor at y = 296,
// so they line up like a band on a stage. Shapes are dark and glossy with fine
// white outlines; the animations (in InstrumentArt.css) run while you point at
// an instrument.
//
// `sound` is where each instrument makes its sound (the bass drum, the sound
// hole, where the bow meets the strings...). Clicking sends a ripple out from
// there, and the page transition grows from the same point.

// A soft gradient from the top-left corner of each shape: the gloss
function Gloss({ id }) {
  return (
    <defs>
      <linearGradient id={`gloss-${id}`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" className="gloss-lit" />
        <stop offset="0.6" className="gloss-dark" />
      </linearGradient>
    </defs>
  );
}

function Art({ id, width, children }) {
  return (
    <svg
      className={`art art-${id}`}
      viewBox={`0 0 ${width} 300`}
      style={{ '--gloss': `url(#gloss-${id})` }}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <Gloss id={id} />
      {children}
    </svg>
  );
}

// Fret positions: each fret shortens the string by the twelfth root of two
const frets = (nut, scale, last) =>
  Array.from({ length: 24 }, (_, i) => nut + scale * (1 - 2 ** (-(i + 1) / 12))).filter((y) => y < last);

// ---------------------------------------------------------------- drum kit

function Drum({ cx, top, rx, ry, h, hit }) {
  const bottom = top + h;
  return (
    <g>
      <path className="art-body" d={`M${cx - rx} ${top}V${bottom}A${rx} ${ry} 0 0 0 ${cx + rx} ${bottom}V${top}Z`} />
      <path className="art-soft" d={`M${cx - rx} ${bottom - 4}A${rx} ${ry} 0 0 0 ${cx + rx} ${bottom - 4}`} />
      {[-0.66, -0.22, 0.22, 0.66].map((k) => (
        <rect key={k} className="art-soft" x={cx + k * rx - 1.4} y={top + h * 0.3} width="2.8" height={h * 0.42} rx="1.4" />
      ))}
      <ellipse className="art-head" cx={cx} cy={top} rx={rx} ry={ry} />
      <ellipse className={`art-hit ${hit}`} cx={cx} cy={top} rx={rx} ry={ry} />
    </g>
  );
}

function Cymbal({ cx, cy, rx, ry, tilt = 0, className = '', hit }) {
  return (
    <g className={className} style={{ transformOrigin: `${cx}px ${cy}px` }}>
      <g transform={`rotate(${tilt} ${cx} ${cy})`}>
        <ellipse className="art-body" cx={cx} cy={cy} rx={rx} ry={ry} />
        <ellipse className="art-soft" cx={cx} cy={cy} rx={rx * 0.6} ry={ry * 0.6} />
        <path className="art-line" d={`M${cx - rx * 0.2} ${cy}Q${cx} ${cy - ry * 1.3} ${cx + rx * 0.2} ${cy}`} />
        {hit && <ellipse className={`art-hit ${hit}`} cx={cx} cy={cy} rx={rx} ry={ry} />}
      </g>
    </g>
  );
}

function DrumKit() {
  const rods = Array.from({ length: 10 }, (_, k) => ((k + 0.5) * Math.PI) / 5);
  return (
    <Art id="drums" width={330}>
      {/* Stands, behind the drums */}
      <g className="art-soft">
        <path d="M80 78L112 152V296M100 296L112 285L124 296" />
        <path d="M264 94V296M252 296L264 285L276 296" />
        <path d="M40 150V278M22 296L40 278L58 296" />
        <path d="M62 226V268M44 296L62 268L80 296" />
        <path d="M108 262L94 296M222 262L236 296" />
      </g>
      <Cymbal className="drum-crash" cx={80} cy={74} rx={46} ry={8} tilt={-14} hit="hit-crash" />
      <Cymbal className="drum-ride" cx={264} cy={92} rx={52} ry={9} tilt={9} hit="hit-ride" />
      <Cymbal cx={40} cy={152} rx={32} ry={4.5} />
      <Cymbal className="drum-hat" cx={40} cy={147} rx={32} ry={4.5} hit="hit-hat" />
      <path className="art-soft" d="M165 160V146M150 149L180 145" />
      <Drum cx={134} top={132} rx={28} ry={8} h={30} hit="hit-tom1" />
      <Drum cx={198} top={128} rx={31} ry={9} h={33} hit="hit-tom2" />

      {/* Bass drum, seen from the front */}
      <circle className="art-body" cx="165" cy="228" r="68" />
      <circle className="art-soft" cx="165" cy="228" r="61" />
      <g className="art-line">
        {rods.map((a) => (
          <path key={a} d={`M${165 + 64 * Math.cos(a)} ${228 + 64 * Math.sin(a)}L${165 + 71 * Math.cos(a)} ${228 + 71 * Math.sin(a)}`} />
        ))}
      </g>
      <text className="drum-logo" x="165" y="233" textAnchor="middle">
        LivePlay
      </text>
      <circle className="art-hit hit-kick" cx="165" cy="228" r="61" />

      <Drum cx={270} top={198} rx={34} ry={10} h={52} hit="hit-floor" />
      <path className="art-soft" d="M237 228L231 296M303 228L309 296" />
      <Drum cx={62} top={202} rx={32} ry={9} h={20} hit="hit-snare" />
    </Art>
  );
}

// ----------------------------------------------------------------- guitars

function Strings({ from, to, y1, y2 }) {
  return from.map((x, i) => (
    <line
      key={i}
      className="art-string vibrate"
      style={{ '--d': `${58 + i * 11}ms` }}
      x1={x}
      y1={y1}
      x2={to[i]}
      y2={y2}
    />
  ));
}

// Strings from the nut up to the tuning pegs. The outer strings go to the
// nearest pegs, so no two strings cross.
function PegStrings({ nut, y, left, right }) {
  const posts = [...left.map((p) => [left.x, p]), ...right.map((p) => [right.x, p])];
  return nut.map((x, i) => (
    <line key={i} className="art-string" x1={x} y1={y} x2={posts[i][0]} y2={posts[i][1]} />
  ));
}

function Tuners({ x, ys, side }) {
  return ys.map((y) => (
    <g key={y}>
      <circle className="art-line" cx={x} cy={y} r="1.3" />
      <rect className="art-body" x={side < 0 ? x - 11.5 : x + 5} y={y - 1.8} width="6.5" height="3.6" rx="1.3" />
    </g>
  ));
}

function Stand({ cx }) {
  return <path className="art-soft" d={`M${cx - 37} 296L${cx - 21} 283M${cx + 37} 296L${cx + 21} 283M${cx - 23} 288Q${cx} 297 ${cx + 23} 288`} />;
}

const ELECTRIC_BODY =
  'M65 290C30 290 12 276 13 252C14 236 24 230 24 222C24 212 14 206 18 192C21 182 32 182 38 190C42 196 48 200 55 200L75 200C82 200 88 194 92 186C97 176 108 174 111 184C114 196 106 208 106 220C106 230 117 238 117 254C117 278 98 290 65 290Z';

function ElectricGuitar() {
  const fretYs = frets(52, 210, 200);
  const edge = (y) => 0.6 * ((y - 52) / 149);
  const nut = [0, 1, 2, 3, 4, 5].map((i) => 60.5 + 1.8 * i);
  const bridge = [0, 1, 2, 3, 4, 5].map((i) => 57.5 + 3 * i);
  const left = Object.assign([40, 29, 18], { x: 56.5 });
  const right = Object.assign([18, 29, 40], { x: 73.5 });
  const dot = (n) => (fretYs[n - 2] + fretYs[n - 1]) / 2;
  return (
    <Art id="electric" width={130}>
      <path className="art-body" d={ELECTRIC_BODY} />
      <path className="art-glint" d={ELECTRIC_BODY} pathLength="100" />
      {/* Pickups, bridge, knobs and the pickup switch */}
      {[213, 229, 245].map((y) => (
        <rect key={y} className="art-body pickup" x="54" y={y} width="22" height="6" rx="2" />
      ))}
      <rect className="art-body" x="53" y="258" width="24" height="7" rx="1.5" />
      {[
        [93, 256],
        [100, 267],
        [89, 275],
      ].map(([x, y]) => (
        <circle key={x} className="art-body" cx={x} cy={y} r="3.8" />
      ))}
      <path className="art-line" d="M97 215L103 207" />
      <circle className="art-line" cx="103.4" cy="206.5" r="1.2" />

      {/* Neck, frets and the headstock */}
      <path className="art-body" d="M58.6 52L58 201H72L71.4 52Z" />
      {fretYs.map((y) => (
        <path key={y} className="art-soft" d={`M${58.6 - edge(y)} ${y}H${71.4 + edge(y)}`} />
      ))}
      {[3, 5, 7, 9, 15, 17].map((n) => (
        <circle key={n} className="art-dot" cx="65" cy={dot(n)} r="0.9" />
      ))}
      <circle className="art-dot" cx="62.6" cy={dot(12)} r="0.9" />
      <circle className="art-dot" cx="67.4" cy={dot(12)} r="0.9" />
      <path className="art-body" d="M59 52C56 44 52 34 52 16C52 9 58 5 65 5C72 5 78 9 78 16C78 34 74 44 71 52Z" />
      <Tuners x={56.5} ys={[18, 29, 40]} side={-1} />
      <Tuners x={73.5} ys={[18, 29, 40]} side={1} />
      <path className="art-line" d="M58.6 52H71.4" />
      <PegStrings nut={nut} y={52} left={left} right={right} />
      <Strings from={nut} to={bridge} y1={52} y2={262} />
      <Stand cx={65} />
    </Art>
  );
}

const ACOUSTIC_BODY =
  'M70 152C52 152 30 152 28 170C26 186 34 196 34 206C34 216 12 226 12 252C12 280 40 292 70 292C100 292 128 280 128 252C128 226 106 216 106 206C106 196 114 186 112 170C110 152 88 152 70 152Z';

function AcousticGuitar() {
  const fretYs = frets(40, 214, 181.5);
  const edge = (y) => 0.6 * ((y - 40) / 142);
  const nut = [0, 1, 2, 3, 4, 5].map((i) => 65.5 + 1.8 * i);
  const pins = [0, 1, 2, 3, 4, 5].map((i) => 62.5 + 3 * i);
  const left = Object.assign([30, 21, 12], { x: 62.5 });
  const right = Object.assign([12, 21, 30], { x: 77.5 });
  const dot = (n) => (fretYs[n - 2] + fretYs[n - 1]) / 2;
  return (
    <Art id="acoustic" width={140}>
      <path className="art-body" d={ACOUSTIC_BODY} />
      <path className="art-soft" d={ACOUSTIC_BODY} transform="translate(70 222) scale(0.955) translate(-70 -222)" />
      <path className="art-glint" d={ACOUSTIC_BODY} pathLength="100" />
      {/* Rosette, sound hole and pickguard */}
      <circle className="art-soft" cx="70" cy="198" r="19.8" />
      <circle className="art-soft" cx="70" cy="198" r="17.6" />
      <circle className="art-hole" cx="70" cy="198" r="15" />
      {[0, 1, 2].map((k) => (
        <circle key={k} className="hole-ring" style={{ '--r': k }} cx="70" cy="198" r="15" />
      ))}
      <path className="art-soft" d="M86 190C97 194 102 207 99 217C96 228 86 233 79 229C86 224 89 214 87 206C86 200 84 194 86 190Z" />
      {/* Bridge, saddle and pins */}
      <path className="art-body" d="M51 249C55 246.5 59 247.5 61 247.5H79C81 247.5 85 246.5 89 249V256H51Z" />
      <path className="art-line" d="M60 250.5H80" />
      {pins.map((x) => (
        <circle key={x} className="art-dot" cx={x} cy="253.4" r="0.9" />
      ))}

      {/* Neck, frets and headstock */}
      <path className="art-body" d="M63.6 40L63 182H77L76.4 40Z" />
      {fretYs.map((y) => (
        <path key={y} className="art-soft" d={`M${63.6 - edge(y)} ${y}H${76.4 + edge(y)}`} />
      ))}
      {[3, 5, 7, 9].map((n) => (
        <circle key={n} className="art-dot" cx="70" cy={dot(n)} r="0.9" />
      ))}
      <circle className="art-dot" cx="67.6" cy={dot(12)} r="0.9" />
      <circle className="art-dot" cx="72.4" cy={dot(12)} r="0.9" />
      <path className="art-body" d="M63.5 40C61.5 30 58 18 58.5 8C59 5 62 4 70 4C78 4 81 5 81.5 8C82 18 78.5 30 76.5 40Z" />
      <Tuners x={62.5} ys={[12, 21, 30]} side={-1} />
      <Tuners x={77.5} ys={[12, 21, 30]} side={1} />
      <path className="art-line" d="M63.6 40H76.4" />
      <PegStrings nut={nut} y={40} left={left} right={right} />
      <Strings from={nut} to={pins} y1={40} y2={250.5} />
      <Stand cx={70} />
    </Art>
  );
}

// ------------------------------------------------------------------ violin

const VIOLIN_BODY =
  'M60 141C44 141 32 148 32 163C32 174 38 180 41 183Q44 190 44 198Q44 206 40 213C33 220 27 232 27 247C27 265 42 275 60 275C78 275 93 265 93 247C93 232 87 220 80 213Q76 206 76 198Q76 190 79 183C82 180 88 174 88 163C88 148 76 141 60 141Z';

function Violin() {
  const nut = [58.2, 59.4, 60.6, 61.8];
  const tail = [57, 59, 61, 63];
  return (
    <Art id="violin" width={170}>
      <ellipse className="art-shadow" cx="85" cy="292" rx="36" ry="3.5" />
      <g className="float">
        <g transform="translate(25 0)">
          <path className="art-body" d={VIOLIN_BODY} />
          <path className="art-soft" d={VIOLIN_BODY} transform="translate(60 208) scale(0.94) translate(-60 -208)" />
          <path className="art-glint" d={VIOLIN_BODY} pathLength="100" />
          {/* f-holes */}
          <path className="art-line" d="M47.5 204C45 209 48.5 215 47 220C45.5 225 43.5 228 45.5 233" />
          <path className="art-line" d="M72.5 204C75 209 71.5 215 73 220C74.5 225 76.5 228 74.5 233" />
          {[
            [47.8, 203.5],
            [45.2, 233.5],
            [72.2, 203.5],
            [74.8, 233.5],
          ].map(([x, y]) => (
            <circle key={`${x}${y}`} className="art-hole" cx={x} cy={y} r="1.3" />
          ))}
          <path className="art-body" d="M55.5 238H64.5L63 268Q60 270 57 268Z" />
          <path className="art-line" d="M51 222Q60 215 69 222M51 222H54M66 222H69" />
          {/* Fingerboard, pegbox, pegs and scroll */}
          <path className="art-body" d="M56.6 56H63.4L65.4 196Q60 198 54.6 196Z" />
          <path className="art-body" d="M56.5 56L55.5 32Q60 28 64.5 32L63.5 56Z" />
          <path className="art-line" d="M55.5 36H50.5M55.8 46H51M64.5 41H69.5M64.2 51H69" />
          {[
            [49, 36],
            [49.5, 46],
            [71, 41],
            [70.5, 51],
          ].map(([x, y]) => (
            <ellipse key={y} className="art-body" cx={x} cy={y} rx="2.6" ry="1.7" />
          ))}
          <ellipse className="art-body" cx="60.5" cy="20.5" rx="7.5" ry="8.5" />
          <path className="art-line" d="M58 29.5C51.5 29.5 50 19.5 55.5 15.5C61 12 67.5 15.5 66.6 21C65.8 25.5 59.8 26 59.2 22C58.8 19.4 62 18.4 62.6 20.6" />
          <path className="art-line" d="M56.6 56H63.4" />
          {nut.map((x, i) => (
            <line
              key={x}
              className="art-string vibrate"
              style={{ '--d': `${64 + i * 13}ms` }}
              x1={x}
              y1="56"
              x2={tail[i]}
              y2="238"
            />
          ))}
        </g>
        {/* The bow, resting across the strings between the bridge and the fingerboard */}
        <g className="violin-bow">
          <path className="art-line" d="M4.4 253.4Q86 204.6 165.6 152.6" />
          <path className="art-soft" d="M16.1 253.2L166.1 153.4" />
          <rect className="art-body" x="-7" y="-3.2" width="14" height="6.4" rx="1.2" transform="translate(14.5 250.6) rotate(-32)" />
          <circle className="art-body" cx="165.6" cy="152.6" r="1.4" />
        </g>
      </g>
    </Art>
  );
}

// ------------------------------------------------------------------- flute

const FLUTE_KEYS = [98, 114, 130, 146, 168, 184, 200, 216];

function Flute() {
  return (
    <Art id="flute" width={90}>
      <ellipse className="art-shadow" cx="40" cy="293" rx="24" ry="2.6" />
      <g className="float">
        <g transform="rotate(10 45 150)">
          {[0, 1, 2].map((k) => (
            <path key={k} className="flute-air" style={{ '--a': k }} d={`M37 ${40 + 4 * k}q-4 -1.5 -8 ${k - 1}`} />
          ))}
          <rect className="art-body" x="41.8" y="7" width="6.4" height="6" rx="2" />
          <rect className="art-body" x="41" y="12" width="8" height="276" rx="3.5" />
          <path className="art-soft" d="M41 74H49M41 77.5H49M41 246H49M41 249.5H49" />
          <path className="art-body" d="M39.5 38C39.5 34.5 50.5 34.5 50.5 38V50C50.5 53.5 39.5 53.5 39.5 50Z" />
          <ellipse className="art-hole" cx="45" cy="44" rx="2.2" ry="3.5" />
          <path className="art-soft" d="M51.2 92V226" />
          {FLUTE_KEYS.map((y, i) => (
            <g key={y}>
              <path className="art-soft" d={`M48.3 ${y}H51.2`} />
              <circle className="art-body" cx="45" cy={y} r="3.4" />
              {i !== 2 && i !== 7 && <circle className="art-hole" cx="45" cy={y} r="1.2" />}
              <circle className="art-hit flute-key" style={{ '--k': FLUTE_KEYS.length - 1 - i }} cx="45" cy={y} r="3.4" />
            </g>
          ))}
          <rect className="art-body" x="49" y="256" width="3.2" height="9" rx="1.6" />
          <rect className="art-body" x="49" y="268" width="3.2" height="9" rx="1.6" />
        </g>
      </g>
    </Art>
  );
}

// ------------------------------------------------------------------- synth

// A sine wave for the synth's sound, two periods wider than it shows, so it
// can scroll by one period and loop without a jump
const SINE = Array.from({ length: 141 }, (_, i) => {
  const x = 6 + i;
  return `${i ? 'L' : 'M'}${x} ${(100 + 7 * Math.sin((x / 20) * Math.PI * 2)).toFixed(2)}`;
}).join('');

function Synth() {
  return (
    <Art id="synth" width={170}>
      <defs>
        <clipPath id="synth-air">
          <rect x="22" y="80" width="104" height="40" />
        </clipPath>
      </defs>
      <g clipPath="url(#synth-air)">
        <path className="synth-sine" d={SINE} />
      </g>
      {[0, 1, 2].map((k) => (
        <circle key={k} className="synth-field" style={{ '--w': k }} cx="140" cy="64" r="7" />
      ))}
      {/* Stand */}
      <path className="art-soft" d="M80 194V262M80 262L50 296M80 262L110 296M80 262V292" />
      <rect className="art-body" x="68" y="188" width="24" height="6" rx="1" />
      {/* Volume loop, cabinet and pitch antenna, like a theremin */}
      <path className="art-line" d="M26 158H14C5 158 2 164 2 169C2 174 5 180 14 180H26" />
      <path className="art-body" d="M26 150L38 140H150L138 150Z" />
      <path className="art-body" d="M138 150L150 140V180L138 190Z" />
      <rect className="art-body" x="26" y="150" width="112" height="40" rx="1.5" />
      <path className="art-line" d="M140 134V22" />
      <rect className="art-body" x="136" y="134" width="8" height="8" rx="1" />
      <circle className="art-body" cx="140" cy="20" r="2.4" />
      <circle className="synth-led" cx="36" cy="158" r="1.6" />
      {[46, 62, 78].map((x, i) => (
        <g key={x} className="synth-knob" style={{ transformOrigin: `${x}px 172px`, '--n': i }}>
          <circle className="art-body" cx={x} cy="172" r="5.2" />
          <path className="art-line" d={`M${x} 172V167.6`} />
        </g>
      ))}
      <path className="art-soft" d={Array.from({ length: 9 }, (_, i) => `M${96 + 4 * i} 158V182`).join('')} />
    </Art>
  );
}

// id → drawing, its width (in the shared 300-unit-tall scale) and where it
// makes its sound
export const INSTRUMENT_ART = {
  drums: { Art: DrumKit, width: 330, sound: [165, 228] },
  electric: { Art: ElectricGuitar, width: 130, sound: [65, 236] },
  acoustic: { Art: AcousticGuitar, width: 140, sound: [70, 198] },
  violin: { Art: Violin, width: 170, sound: [85, 208] },
  flute: { Art: Flute, width: 90, sound: [63, 46] },
  synth: { Art: Synth, width: 170, sound: [140, 64] },
};
