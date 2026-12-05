import { scaleMidis, midiToHz } from './packs.js';

// Canvas drawing for the synth: a pitch rail along the top, a volume rail
// down the right, and at each hand the pinch that sets its pitch.

export const COLORS = {
  left: '62, 230, 168', // mint
  right: '76, 195, 255', // sky
  manual: '255, 211, 110', // gold: the mouse and keys
  siren: '255, 90, 110',
};
const INK = '241, 236, 226';
const LABELS = { sustain: 'Sustain', mute: 'Mute', vibrato: 'Vibrato', filter: 'Filter' };
const LOWEST_HZ = 130.81;

// Where a frequency sits on the rails, 0 (C3) to 1 (C6)
const pitchPosition = (hz) => Math.min(1, Math.max(0, Math.log2(hz / LOWEST_HZ) / 3));

function railBounds(view) {
  return { left: view.width * 0.08, right: view.width * 0.92, y: Math.max(84, view.height * 0.12) };
}

// The pitch rail: a tick for every note you can play (snapped) or every
// semitone (free), names on the Cs, and a marker for each sounding voice.
export function drawPitchRail(ctx, view, settings, voices) {
  const { left, right, y } = railBounds(view);
  const at = (hz) => left + pitchPosition(hz) * (right - left);
  ctx.save();
  ctx.strokeStyle = `rgba(${INK}, 0.35)`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.lineTo(right, y);
  ctx.stroke();
  const notes = settings.snap ? scaleMidis(settings.scale) : Array.from({ length: 37 }, (_, i) => 48 + i);
  ctx.font = '600 11px "Instrument Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = `rgba(${INK}, 0.6)`;
  for (const midi of notes) {
    const x = at(midiToHz(midi));
    const isC = midi % 12 === 0;
    ctx.beginPath();
    ctx.moveTo(x, y - (isC ? 7 : 4));
    ctx.lineTo(x, y + (isC ? 7 : 4));
    ctx.stroke();
    if (isC) ctx.fillText(`C${midi / 12 - 1}`, x, y + 20);
  }
  for (const [side, voice] of Object.entries(voices)) {
    const { frequency, volume, note, sustain } = voice.state;
    if (!frequency || (volume < 0.02 && !sustain)) continue;
    const x = at(frequency);
    ctx.fillStyle = `rgb(${COLORS[side]})`;
    ctx.beginPath();
    ctx.moveTo(x, y - 3);
    ctx.lineTo(x - 7, y - 15);
    ctx.lineTo(x + 7, y - 15);
    ctx.closePath();
    ctx.fill();
    ctx.font = '700 13px "Instrument Sans", system-ui, sans-serif';
    ctx.fillText(note, x, y - 22);
  }
  ctx.restore();
}

// The volume rail down the right edge
export function drawVolumeRail(ctx, view, voices) {
  const x = view.width - 34;
  const top = view.height * 0.2;
  const bottom = view.height * 0.72;
  ctx.save();
  ctx.strokeStyle = `rgba(${INK}, 0.35)`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.lineTo(x, bottom);
  for (let i = 0; i <= 10; i++) {
    const y = bottom - (i / 10) * (bottom - top);
    const long = i % 5 === 0;
    ctx.moveTo(x - (long ? 7 : 4), y);
    ctx.lineTo(x + (long ? 7 : 4), y);
  }
  ctx.stroke();
  ctx.font = '600 11px "Instrument Sans", system-ui, sans-serif';
  ctx.fillStyle = `rgba(${INK}, 0.6)`;
  ctx.textAlign = 'center';
  ctx.fillText('Vol', x, top - 12);
  for (const [side, voice] of Object.entries(voices)) {
    const { volume, sustain, frequency } = voice.state;
    if (!frequency || (volume < 0.02 && !sustain)) continue;
    const y = bottom - volume * (bottom - top);
    ctx.fillStyle = `rgb(${COLORS[side]})`;
    ctx.beginPath();
    ctx.moveTo(x - 10, y);
    ctx.lineTo(x - 20, y - 6);
    ctx.lineTo(x - 20, y + 6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// At one hand: the line between thumb and index tips with a circle in the
// middle that grows as they spread (lower notes), the note, and the gesture.
export function drawHandVoice(ctx, hand, voice, side) {
  const color = COLORS[side];
  const { state } = voice;
  const sounding = state.frequency && (state.volume > 0.02 || state.sustain);
  ctx.save();
  ctx.strokeStyle = `rgba(${color}, ${sounding ? 0.9 : 0.45})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(hand.thumb.x, hand.thumb.y);
  ctx.lineTo(hand.index.x, hand.index.y);
  ctx.stroke();
  const mid = { x: (hand.thumb.x + hand.index.x) / 2, y: (hand.thumb.y + hand.index.y) / 2 };
  const radius = 6 + (1 - hand.pitch) * 16;
  ctx.fillStyle = `rgba(${color}, ${sounding ? 0.25 : 0.1})`;
  ctx.beginPath();
  ctx.arc(mid.x, mid.y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Diamond at the palm, pulsing while the note is held
  const size = 22 + (state.sustain ? Math.sin(performance.now() / 160) * 4 : 0);
  ctx.beginPath();
  ctx.moveTo(hand.palm.x, hand.palm.y - size);
  ctx.lineTo(hand.palm.x + size, hand.palm.y);
  ctx.lineTo(hand.palm.x, hand.palm.y + size);
  ctx.lineTo(hand.palm.x - size, hand.palm.y);
  ctx.closePath();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  if (sounding) {
    ctx.font = '800 22px "Instrument Sans", system-ui, sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.strokeText(state.note, hand.palm.x, hand.palm.y - size - 22);
    ctx.fillStyle = `rgb(${color})`;
    ctx.fillText(state.note, hand.palm.x, hand.palm.y - size - 22);
    ctx.font = '600 11px "Instrument Sans", system-ui, sans-serif';
    ctx.fillStyle = `rgba(${INK}, 0.8)`;
    ctx.fillText(`${Math.round(state.frequency)} Hz`, hand.palm.x, hand.palm.y - size - 8);
  }
  const label = LABELS[state.gesture];
  if (label) {
    ctx.font = '700 12px "Instrument Sans", system-ui, sans-serif';
    ctx.fillStyle = state.gesture === 'mute' ? 'rgba(255, 120, 120, 0.95)' : `rgb(${color})`;
    ctx.fillText(label, hand.palm.x, hand.palm.y + size + 18);
  }
  ctx.restore();
}

// Sparks drifting up from your fingertips while a voice sounds. Kept small:
// at most 90 at a time, plain dots, so drawing stays fast.
export function createSparks() {
  const sparks = [];
  let last = performance.now();
  return {
    emit(points, side, volume) {
      for (const tip of [4, 8, 12, 16, 20]) {
        if (sparks.length >= 90 || Math.random() > 0.35) continue;
        const p = points[tip];
        sparks.push({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 30, vy: -20 - Math.random() * 50, r: 1.5 + 2 * volume * Math.random(), life: 0.6, side });
      }
    },
    draw(ctx) {
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.save();
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life -= dt;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        ctx.fillStyle = `rgba(${COLORS[s.side]}, ${s.life / 0.6})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },
  };
}

// Rings around your mouth while the siren sounds
export function drawSiren(ctx, face, openness) {
  if (!face || openness <= 0.2) return;
  const { x, y } = face.mouth;
  const pulse = Math.sin(performance.now() / 110) * 0.5 + 0.5;
  ctx.save();
  ctx.strokeStyle = `rgba(${COLORS.siren}, ${0.3 + pulse * 0.4})`;
  for (const [base, grow, width] of [[16, 25, 2], [28, 40, 1.5]]) {
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(x, y, base + openness * grow + pulse * 8, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.font = '700 12px "Instrument Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = `rgb(${COLORS.siren})`;
  ctx.fillText('Siren', x, y + 44 + openness * 40);
  ctx.restore();
}
