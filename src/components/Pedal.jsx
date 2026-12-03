import './Pedal.css';

// One stompbox on the board. Playable pedals have a lit LED and open the
// instrument when pressed; the rest carry a strip of tape until they're built.
export default function Pedal({ instrument, onPick }) {
  const { id, name, blurb, knobs, ink, playable } = instrument;

  return (
    <button
      type="button"
      className="pedal"
      data-id={id}
      data-ink={ink}
      style={{ '--enamel': `var(--enamel-${id})` }}
      disabled={!playable}
      aria-label={playable ? `Play ${name}` : `${name}, not wired up yet`}
      onClick={() => onPick(id)}
    >
      <span className="pedal-knobs" aria-hidden="true">
        {knobs.map(([label, turn]) => (
          <span className="knob" key={label}>
            <span className="knob-cap" style={{ '--turn': `${turn}deg` }} />
            <span className="knob-label">{label}</span>
          </span>
        ))}
      </span>

      <span className="pedal-name">{name}</span>
      <span className="pedal-blurb">{blurb}</span>

      <span className={playable ? 'pedal-led is-on' : 'pedal-led'} aria-hidden="true" />
      <span className="footswitch" aria-hidden="true" />

      {!playable && (
        <span className="tape" aria-hidden="true">
          Not wired up yet
        </span>
      )}
    </button>
  );
}
