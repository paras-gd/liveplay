// Canvas drawing for the drum kit. Everything is semi-transparent so you can
// still see yourself behind the kit.

const INK = '241, 236, 226';
const GOLD = '255, 214, 120';
const FLASH_SECONDS = 0.3;

export function drawPads(ctx, pads, now) {
  for (const pad of pads) {
    const age = (now - pad.hitAt) / 1000;
    const flash =
      age >= 0 && age < FLASH_SECONDS
        ? (1 - age / FLASH_SECONDS) ** 2 * (0.4 + 0.6 * pad.hitStrength)
        : 0;

    if (pad.type === 'cymbal') drawCymbal(ctx, pad, flash, age);
    else drawDrum(ctx, pad, flash);
    if (flash > 0) drawShockwave(ctx, pad, age);
    drawLabel(ctx, pad);
  }
}

function drawDrum(ctx, p, flash) {
  // Shell: the visible side band of the drum, in the drum pedal's mustard
  // enamel. Down the left side, along the bottom curve, up the right side,
  // then back along the front edge of the head so the head isn't covered.
  ctx.beginPath();
  ctx.moveTo(p.cx - p.rx, p.cy);
  ctx.lineTo(p.cx - p.rx, p.cy + p.depth);
  ctx.ellipse(p.cx, p.cy + p.depth, p.rx, p.ry, 0, Math.PI, 0, true);
  ctx.lineTo(p.cx + p.rx, p.cy);
  ctx.ellipse(p.cx, p.cy, p.rx, p.ry, 0, 0, Math.PI, false);
  ctx.closePath();
  const shell = ctx.createLinearGradient(p.cx - p.rx, 0, p.cx + p.rx, 0);
  shell.addColorStop(0, 'rgba(176, 120, 22, 0.6)');
  shell.addColorStop(0.35, 'rgba(240, 190, 80, 0.82)');
  shell.addColorStop(1, 'rgba(130, 86, 14, 0.62)');
  ctx.fillStyle = shell;
  ctx.fill();

  // Bottom hoop
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(225, 230, 236, 0.5)';
  ctx.beginPath();
  ctx.ellipse(p.cx, p.cy + p.depth, p.rx, p.ry, 0, 0, Math.PI);
  ctx.stroke();

  // Head: flashes bright and dips slightly when hit.
  const dip = flash * p.ry * 0.12;
  ctx.beginPath();
  ctx.ellipse(p.cx, p.cy + dip, p.rx, p.ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(${INK}, ${0.2 + flash * 0.6})`;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(230, 234, 240, 0.9)';
  ctx.stroke();
}

function drawCymbal(ctx, p, flash, age) {
  // Stand
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(225, 230, 236, 0.3)';
  ctx.beginPath();
  ctx.moveTo(p.cx, p.cy);
  ctx.lineTo(p.cx, p.cy + p.rx * 1.1);
  ctx.stroke();

  // Cymbals wobble after a hit.
  const wobble = flash > 0 ? Math.sin(age * 38) * flash * 0.35 : 0;
  const squash = (p.ry / p.rx) * (1 + wobble);

  ctx.save();
  ctx.translate(p.cx, p.cy);
  ctx.scale(1, squash);

  const brass = ctx.createRadialGradient(0, 0, 0, 0, 0, p.rx);
  brass.addColorStop(0, 'rgba(250, 214, 128, 0.85)');
  brass.addColorStop(1, `rgba(176, 126, 38, ${0.5 + flash * 0.35})`);
  ctx.fillStyle = brass;
  ctx.beginPath();
  ctx.arc(0, 0, p.rx, 0, Math.PI * 2);
  ctx.fill();

  // Lathe grooves
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(110, 70, 15, 0.35)';
  for (const ring of [0.45, 0.65, 0.85]) {
    ctx.beginPath();
    ctx.arc(0, 0, p.rx * ring, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Bell
  ctx.fillStyle = 'rgba(255, 228, 160, 0.95)';
  ctx.beginPath();
  ctx.arc(0, 0, p.rx * 0.17, 0, Math.PI * 2);
  ctx.fill();

  if (flash > 0) {
    ctx.fillStyle = `rgba(255, 255, 255, ${flash * 0.45})`;
    ctx.beginPath();
    ctx.arc(0, 0, p.rx, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawShockwave(ctx, p, age) {
  const t = age / FLASH_SECONDS;
  const grow = 1 + t * 0.6;
  ctx.lineWidth = 3;
  ctx.strokeStyle = `rgba(${GOLD}, ${(1 - t) * 0.8})`;
  ctx.beginPath();
  ctx.ellipse(p.cx, p.cy, p.rx * grow, p.ry * grow, 0, 0, Math.PI * 2);
  ctx.stroke();
}

function drawLabel(ctx, p) {
  const below = p.type === 'cymbal' ? p.rx * 1.1 : p.ry + p.depth;
  const y = p.cy + below + 18;
  ctx.save();
  ctx.font = '600 13px "Instrument Sans", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const textWidth = ctx.measureText(p.label).width;
  const capWidth = 18;
  const gap = 7;
  const x = p.cx - (textWidth + gap + capWidth) / 2;

  ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
  ctx.shadowBlur = 4;
  ctx.fillStyle = `rgb(${INK})`;
  ctx.fillText(p.label, x, y);

  // The keyboard key that also plays this pad
  ctx.shadowBlur = 0;
  const capX = x + textWidth + gap;
  ctx.fillStyle = 'rgba(28, 30, 36, 0.75)';
  ctx.strokeStyle = `rgba(${INK}, 0.35)`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(capX, y - 9, capWidth, 18, 4);
  ctx.fill();
  ctx.stroke();
  ctx.font = '600 11px "Instrument Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = `rgb(${INK})`;
  ctx.fillText(p.key, capX + capWidth / 2, y + 0.5);
  ctx.restore();
}

// A glowing tip and short trail on each index finger: your drumsticks.
export function drawSticks(ctx, trails, now) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const trail of trails.values()) {
    const points = trail.filter((point) => now - point.time < 140);
    for (let i = 1; i < points.length; i++) {
      const a = i / points.length;
      ctx.strokeStyle = `rgba(${GOLD}, ${a * 0.8})`;
      ctx.lineWidth = 2 + a * 6;
      ctx.beginPath();
      ctx.moveTo(points[i - 1].x, points[i - 1].y);
      ctx.lineTo(points[i].x, points[i].y);
      ctx.stroke();
    }
    const tip = trail[trail.length - 1];
    if (tip && now - tip.time < 250) {
      ctx.shadowColor = 'rgba(255, 190, 70, 0.9)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#ffe3a3';
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }
  ctx.restore();
}

// A faint ring where a strike landed but missed every pad, so you can see
// where your hits are going.
export function drawMisses(ctx, misses, now) {
  for (let i = misses.length - 1; i >= 0; i--) {
    const age = (now - misses[i].time) / 1000;
    if (age > 0.35) {
      misses.splice(i, 1);
      continue;
    }
    const t = age / 0.35;
    ctx.lineWidth = 2;
    ctx.strokeStyle = `rgba(${INK}, ${(1 - t) * 0.6})`;
    ctx.beginPath();
    ctx.ellipse(misses[i].x, misses[i].y, 10 + t * 18, (10 + t * 18) * 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}
