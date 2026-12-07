import { useRef } from 'react';
import './ControlPanel.css';

// The sound controls: knobs, switches, drop-down lists and presets that an
// instrument declares in its `controls`, on a strip of dark glass along the
// bottom of the screen.

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// Knobs run 0 to 10 like an amp's unless a control says otherwise. A capo,
// for example, steps through whole frets and shows "Fret 2".
function Knob({ id, label, value, onChange, min = 0, max = 10, step = 0.5, format }) {
  const drag = useRef(null);
  const snap = step < 1 ? 0.1 : step; // fine control when dragging, unless it's whole steps
  // (toFixed tidies float dust like 5.300000000000001)
  const set = (next) => onChange(id, Number((Math.round(clamp(next, min, max) / snap) * snap).toFixed(2)));
  const turn = -135 + ((value - min) / (max - min)) * 270;
  const text = format ? format(value) : value.toFixed(1);

  return (
    <div className="amp-knob">
      <div
        className="amp-knob-cap"
        style={{ '--turn': `${turn}deg` }}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={text}
        // Drag up to turn it up, like most music software
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { y: e.clientY, value };
        }}
        onPointerMove={(e) => {
          if (drag.current) set(drag.current.value + ((drag.current.y - e.clientY) * (max - min)) / 160);
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onWheel={(e) => set(value - Math.sign(e.deltaY) * step)}
        onKeyDown={(e) => {
          const big = Math.max(step, (max - min) / 5);
          const moves = {
            ArrowUp: step,
            ArrowRight: step,
            ArrowDown: -step,
            ArrowLeft: -step,
            PageUp: big,
            PageDown: -big,
          };
          if (e.key in moves) set(value + moves[e.key]);
          else if (e.key === 'Home') set(min);
          else if (e.key === 'End') set(max);
          else return;
          e.preventDefault();
        }}
      />
      <span className="amp-knob-label">{label}</span>
      <span className="amp-knob-value">{text}</span>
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

// A drop-down list, for choices too many to show as a switch (the synth's
// 23 sounds)
function Select({ id, label, options, value, onChange }) {
  return (
    <label className="amp-select">
      <span className="amp-switch-label">{label}</span>
      <select aria-label={label} value={value} onChange={(e) => onChange(id, e.target.value)}>
        {options.map(([option, text]) => (
          <option key={option} value={option}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

// onClose: on a phone the panel is a sheet that slides up from the bottom,
// with a Done button
export default function ControlPanel({ controls, values, onChange, onPreset, panelRef, onClose = null }) {
  const matches = (preset) => Object.entries(preset.values).every(([id, v]) => values[id] === v);
  return (
    <section
      ref={panelRef}
      className="amp-panel"
      data-sheet={onClose ? 'yes' : undefined}
      aria-label="Sound controls"
    >
      {onClose && (
        <button type="button" className="pill pill-solid amp-done" onClick={onClose}>
          Done
        </button>
      )}
      <div className="amp-knobs">
        {controls.knobs.map((knob) => (
          <Knob key={knob.id} {...knob} value={values[knob.id]} onChange={onChange} />
        ))}
      </div>
      <div className="amp-side">
        {controls.selects?.map((select) => (
          <Select key={select.id} {...select} value={values[select.id]} onChange={onChange} />
        ))}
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
