import { ctx, rr, TAU, clamp, drawGlow, player } from './shared.js';

export function drawCar(car, isPlayer = false) {
  const L = car.kind === 'cop' ? 55 : car.kind === 'player' ? 54 : 49;
  const Wd = car.kind === 'cop' ? 27 : car.kind === 'player' ? 27 : 24;
  const angle = car.angle || 0;

  if (isPlayer) drawGlow('amber', car.x, car.y, 64, 0.19);
  if (car.kind === 'cop') drawGlow(car.sirenPhase < 0.5 ? 'red' : 'blue', car.x, car.y, 54, 0.22);

  // Long soft shadow.
  ctx.save();
  ctx.translate(car.x + 4, car.y + 7);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(0,0,0,.38)';
  rr(ctx, -L / 2, -Wd / 2, L, Wd, 8);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(angle);

  // Tyres.
  ctx.fillStyle = '#080a0d';
  for (const sx of [-L * 0.29, L * 0.28]) {
    for (const sy of [-Wd * 0.49, Wd * 0.49]) {
      rr(ctx, sx - 5.5, sy - 3.1, 11, 6.2, 2.4);
      ctx.fill();
    }
  }

  // Body.
  const grad = ctx.createLinearGradient(0, -Wd / 2, 0, Wd / 2);
  const base = car.color || '#c9ced8';
  grad.addColorStop(0, shade(base, 1.23));
  grad.addColorStop(0.38, base);
  grad.addColorStop(0.72, shade(base, 0.83));
  grad.addColorStop(1, shade(base, 0.55));
  ctx.fillStyle = grad;
  ctx.strokeStyle = 'rgba(2,4,7,.6)';
  ctx.lineWidth = 1.4;
  rr(ctx, -L / 2, -Wd / 2, L, Wd, 7.5);
  ctx.fill();
  ctx.stroke();

  // Bonnet / boot planes.
  ctx.fillStyle = 'rgba(255,255,255,.1)';
  rr(ctx, L * 0.16, -Wd * 0.36, L * 0.27, Wd * 0.72, 3.5);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.1)';
  rr(ctx, -L * 0.46, -Wd * 0.37, L * 0.24, Wd * 0.74, 3.5);
  ctx.fill();

  // Cabin glass.
  ctx.fillStyle = 'rgba(8,14,22,.78)';
  rr(ctx, -L * 0.12, -Wd * 0.37, L * 0.34, Wd * 0.74, 4.5);
  ctx.fill();
  ctx.fillStyle = 'rgba(110,180,220,.16)';
  rr(ctx, L * 0.06, -Wd * 0.32, L * 0.1, Wd * 0.64, 2);
  ctx.fill();

  // Windscreen highlight.
  ctx.strokeStyle = 'rgba(255,255,255,.15)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(L * 0.2, -Wd * 0.32);
  ctx.lineTo(L * 0.2, Wd * 0.31);
  ctx.stroke();

  // Player racing stripe.
  if (isPlayer) {
    ctx.fillStyle = 'rgba(21,20,16,.75)';
    ctx.fillRect(-L * 0.47, -2.2, L * 0.93, 4.4);
    ctx.fillStyle = 'rgba(255,248,222,.7)';
    ctx.fillRect(-L * 0.47, -0.6, L * 0.93, 1.2);
    ctx.fillStyle = '#1a1711';
    ctx.beginPath();
    ctx.arc(-L * 0.06, 0, 3.2, 0, TAU);
    ctx.fill();
  }

  // Side mirrors.
  ctx.fillStyle = shade(base, 0.7);
  ctx.fillRect(L * 0.18, -Wd * 0.61, 5, 3);
  ctx.fillRect(L * 0.18, Wd * 0.61 - 3, 5, 3);

  // Lights.
  ctx.fillStyle = '#fff3c4';
  ctx.shadowColor = '#ffe4a0';
  ctx.shadowBlur = 7;
  ctx.fillRect(L / 2 - 3.5, -Wd * 0.34, 3, 4);
  ctx.fillRect(L / 2 - 3.5, Wd * 0.34 - 4, 3, 4);
  ctx.shadowBlur = 0;
  const braking = car.brake || car.kind === 'cop';
  ctx.fillStyle = braking ? '#ff4c38' : '#8a1c18';
  ctx.fillRect(-L / 2 + 1.5, -Wd * 0.34, 2.5, 4);
  ctx.fillRect(-L / 2 + 1.5, Wd * 0.34 - 4, 2.5, 4);

  // Police livery and light bar.
  if (car.kind === 'cop') {
    ctx.fillStyle = 'rgba(9,11,15,.82)';
    ctx.fillRect(-L * 0.46, -Wd * 0.39, L * 0.91, Wd * 0.78);
    ctx.fillStyle = 'rgba(238,241,245,.88)';
    ctx.fillRect(-L * 0.35, -Wd * 0.37, L * 0.36, Wd * 0.74);
    ctx.fillStyle = '#20252e';
    rr(ctx, -L * 0.12, -Wd * 0.37, L * 0.34, Wd * 0.74, 4.5);
    ctx.fill();
    ctx.fillStyle = 'rgba(210,220,235,.55)';
    ctx.fillRect(-L * 0.28, -Wd * 0.05, L * 0.18, 2);
    const red = car.sirenPhase < 0.5;
    ctx.shadowBlur = 13;
    ctx.shadowColor = red ? '#ff3c33' : '#3f7dff';
    ctx.fillStyle = red ? '#ff3c33' : '#2e56c9';
    ctx.fillRect(-5, -Wd * 0.31, 8, 5);
    ctx.shadowColor = red ? '#3f7dff' : '#ff3c33';
    ctx.fillStyle = red ? '#17357c' : '#8f201d';
    ctx.fillRect(-5, Wd * 0.31 - 5, 8, 5);
    ctx.shadowBlur = 0;
  }

  // Dents / damage overlay.
  if (car.hitFlash > 0) {
    ctx.fillStyle = `rgba(255,90,60,${Math.min(0.5, car.hitFlash * 3)})`;
    rr(ctx, -L / 2, -Wd / 2, L, Wd, 7.5);
    ctx.fill();
  }
  if (car.hp < 45 && car.hp > 0) {
    ctx.strokeStyle = 'rgba(5,6,8,.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-L * 0.32, -Wd * 0.3);
    ctx.lineTo(-L * 0.2, -Wd * 0.08);
    ctx.lineTo(-L * 0.3, Wd * 0.2);
    ctx.moveTo(L * 0.3, -Wd * 0.34);
    ctx.lineTo(L * 0.24, Wd * 0.12);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawWreck(w) {
  ctx.save();
  ctx.translate(w.x, w.y);
  ctx.rotate(w.angle);
  ctx.fillStyle = 'rgba(0,0,0,.4)';
  rr(ctx, -24, -12, 54, 28, 8);
  ctx.fill();
  ctx.fillStyle = '#16181b';
  rr(ctx, -26, -13, 52, 26, 7);
  ctx.fill();
  ctx.strokeStyle = '#30343a';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#0a0b0d';
  rr(ctx, -9, -9, 18, 18, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,120,38,.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(18, -7);
  ctx.lineTo(8, 0);
  ctx.lineTo(17, 7);
  ctx.stroke();
  ctx.restore();
  if (w.smoke > 0) drawGlow('red', w.x, w.y, 42, 0.16);
}

export function drawPed(p) {
  if (p.dead) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = 'rgba(58,5,8,.35)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 10, p.deadAngle || 0, 0, TAU);
    ctx.fill();
    ctx.rotate((p.deadAngle || 0) + Math.PI / 2);
    ctx.fillStyle = p.shirt;
    ctx.beginPath();
    ctx.ellipse(0, 0, 6.5, 13, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = p.skin;
    ctx.beginPath();
    ctx.arc(0, -10, 4.4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#16171b';
    ctx.fillRect(-4, 6, 3, 8);
    ctx.fillRect(2, 6, 3, 8);
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.translate(p.x + 1.5, p.y + 2.5);
  ctx.rotate(p.angle || 0);
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 11, 5, 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle || 0);
  const bob = Math.sin(p.walk || 0) * 2.4;
  // Legs.
  ctx.strokeStyle = p.pants;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-2, -3);
  ctx.lineTo(-7, -4 + bob);
  ctx.moveTo(-2, 3);
  ctx.lineTo(-7, 4 - bob);
  ctx.stroke();
  // Arms.
  ctx.strokeStyle = p.skin;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(2, -5);
  ctx.lineTo(5, -8 - bob * 0.4);
  ctx.moveTo(2, 5);
  ctx.lineTo(5, 8 + bob * 0.4);
  ctx.stroke();
  // Torso.
  ctx.fillStyle = p.shirt;
  ctx.beginPath();
  ctx.ellipse(0, 0, 5.5, 7.5, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.12)';
  ctx.beginPath();
  ctx.ellipse(1, -2, 3, 3.6, 0, 0, TAU);
  ctx.fill();
  // Head.
  ctx.fillStyle = p.skin;
  ctx.beginPath();
  ctx.arc(5.5, 0, 4.2, 0, TAU);
  ctx.fill();
  ctx.fillStyle = p.hair;
  ctx.beginPath();
  ctx.arc(4.8, 0, 3.7, Math.PI * 0.55, Math.PI * 1.45);
  ctx.fill();
  ctx.restore();
}

export function drawFoot(p, isPlayer = false) {
  ctx.save();
  ctx.translate(p.x + 2, p.y + 3);
  ctx.rotate(p.angle || 0);
  ctx.fillStyle = 'rgba(0,0,0,.36)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 14, 6.5, 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle || 0);
  const speed = Math.hypot(p.vx || 0, p.vy || 0);
  const bob = speed > 8 ? Math.sin(p.walk || 0) : 0;
  const pants = isPlayer ? '#10131a' : '#23262d';
  ctx.strokeStyle = pants;
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-3, -3.6);
  ctx.lineTo(-9, -4.4 + bob * 2.8);
  ctx.moveTo(-3, 3.6);
  ctx.lineTo(-9, 4.4 - bob * 2.8);
  ctx.stroke();
  ctx.strokeStyle = isPlayer ? '#ffb81f' : '#cbd0d8';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(2, -6);
  ctx.lineTo(6, -10 - bob * 1.2);
  ctx.moveTo(2, 6);
  ctx.lineTo(6, 10 + bob * 1.2);
  ctx.stroke();
  ctx.fillStyle = isPlayer ? '#f2b326' : '#d7dbe2';
  ctx.beginPath();
  ctx.ellipse(0, 0, 7.5, 9.5, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.28)';
  ctx.beginPath();
  ctx.ellipse(1.4, -2.5, 4, 3.4, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = isPlayer ? '#17130a' : '#e0c1a0';
  ctx.beginPath();
  ctx.arc(7.3, 0, 5, 0, TAU);
  ctx.fill();
  if (isPlayer) {
    ctx.fillStyle = '#2e2414';
    ctx.beginPath();
    ctx.arc(6.8, 0, 4.5, Math.PI * 0.52, Math.PI * 1.48);
    ctx.fill();
    // Sidearm.
    ctx.strokeStyle = '#111419';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(8, 5);
    ctx.lineTo(19, 5);
    ctx.stroke();
    ctx.strokeStyle = '#6d747f';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(18.5, 4);
    ctx.lineTo(21.5, 4);
    ctx.stroke();
  }
  ctx.restore();

  if (isPlayer) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(player.aimAngle);
    ctx.strokeStyle = 'rgba(255,184,31,.16)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 7]);
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(78, 0);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
}

function shade(hex, factor) {
  let c = hex.replace('#', '');
  if (c.length === 3) c = c.split('').map((v) => v + v).join('');
  const n = parseInt(c, 16);
  if (Number.isNaN(n)) return hex;
  const r = clamp(Math.round(((n >> 16) & 255) * factor), 0, 255);
  const g = clamp(Math.round(((n >> 8) & 255) * factor), 0, 255);
  const b = clamp(Math.round((n & 255) * factor), 0, 255);
  return `rgb(${r},${g},${b})`;
}
