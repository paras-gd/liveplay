import { useRef } from 'react';
import './ControlPanel.css';

// The amp panel: knobs, switches and presets that an instrument declares in
// its `controls`. It looks like one more pedal from the board, lying along
// the bottom of the screen.

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const KNOB_MIN = 0;
const KNOB_MAX = 10;
const STEP = 0.5;

function Knob({ id, label, value, onChange }) {
  const drag = useRef(null);
  const set = (next) => onChange(id, Math.round(clamp(next, KNOB_MIN, KNOB_MAX) * 10) / 10);
  const turn = -135 + ((value - KNOB_MIN) / (KNOB_MAX - KNOB_MIN)) * 270;

  return (
    <div className="amp-knob">
      <div
        className="amp-knob-cap"
        style={{ '--turn': `${turn}deg` }}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={KNOB_MIN}
        aria-valuemax={KNOB_MAX}
        aria-valuenow={value}
        // Drag up to turn it up, like most music software
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { y: e.clientY, value };
        }}
        onPointerMove={(e) => {
          if (drag.current) set(drag.current.value + (drag.current.y - e.clientY) / 16);
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onWheel={(e) => set(value - Math.sign(e.deltaY) * STEP)}
        onKeyDown={(e) => {
          const moves = {
            ArrowUp: STEP,
            ArrowRight: STEP,
            ArrowDown: -STEP,
            ArrowLeft: -STEP,
            PageUp: 2,
            PageDown: -2,
          };
          if (e.key in moves) set(value + moves[e.key]);
          else if (e.key === 'Home') set(KNOB_MIN);
          else if (e.key === 'End') set(KNOB_MAX);
          else return;
          e.preventDefault();
        }}
      />
      <span className="amp-knob-label">{label}</span>
      <span className="amp-knob-value">{value.toFixed(1)}</span>
    </div>
  );
}

function Switch({ id, label, options, value, onChange }) {
  return (
    <div className="amp-switch" role="radiogroup" aria-label={label}>
      <span className="amp-switch-label">{label}</span>
      <div className="amp-switch-track">
        {options.map(([option, text]) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={value === option}
            onClick={() => onChange(id, option)}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function ControlPanel({ controls, values, onChange, onPreset }) {
  const matches = (preset) => Object.entries(preset.values).every(([id, v]) => values[id] === v);
  return (
    <section className="amp-panel" aria-label="Amp">
      <div className="amp-knobs">
        {controls.knobs.map((knob) => (
          <Knob key={knob.id} {...knob} value={values[knob.id]} onChange={onChange} />
        ))}
      </div>
      <div className="amp-side">
        {controls.switches?.map((sw) => (
          <Switch key={sw.id} {...sw} value={values[sw.id]} onChange={onChange} />
        ))}
        {controls.presets && (
          <div className="amp-presets" role="group" aria-label="Presets">
            {controls.presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                aria-pressed={matches(preset)}
                onClick={() => onPreset(preset.values)}
              >
                {preset.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
