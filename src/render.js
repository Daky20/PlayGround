import {
  ctx, mmCtx, cam, view, game, player, world, traffic, peds, cops, bullets,
  particles, pickups, grenades, wrecks, TAU, clamp, worldToScreen, drawGlow, rr,
  WEAPONS, fmtMoney
} from './shared.js';
import {
  drawGround, drawBlocks, drawRoadMarkings, drawPuddles, drawBuildings,
  drawProps, drawLampGlow
} from './scenery.js';
import { drawCar, drawWreck, drawPed, drawFoot } from './cars.js';

let rain = [];
let mapClock = 0;

function updateRain(dt) {
  if (!rain.length) {
    for (let i = 0; i < 115; i++) {
      rain.push({ x: Math.random() * view.w, y: Math.random() * view.h, l: 8 + Math.random() * 18, s: 260 + Math.random() * 460, a: 0.07 + Math.random() * 0.16 });
    }
  }
  for (const d of rain) {
    d.y += d.s * dt;
    d.x -= d.s * 0.12 * dt;
    if (d.y > view.h + 30) {
      d.y = -30;
      d.x = Math.random() * (view.w + 80);
    }
    if (d.x < -30) d.x = view.w + 20;
  }
}

function drawRain() {
  ctx.save();
  ctx.strokeStyle = 'rgba(188,215,240,.35)';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  for (const d of rain) {
    ctx.globalAlpha = d.a;
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x - d.l * 0.13, d.y + d.l);
  }
  ctx.stroke();
  ctx.restore();
}

function drawMissionMarker() {
  const m = game.mission;
  if (m.phase !== 'pickup' && m.phase !== 'dropoff') return;
  const pickup = m.phase === 'pickup';
  const col = pickup ? 'amber' : 'green';
  const rgb = pickup ? '255,184,31' : '74,255,168';
  const pulse = 0.5 + 0.5 * Math.sin(cam.time * 4.2);
  const pulse2 = 0.5 + 0.5 * Math.sin(cam.time * 3.1 + 1);

  drawGlow(col, m.x, m.y, 82 + pulse * 16, 0.18);

  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.strokeStyle = `rgba(${rgb},${0.4 + pulse * 0.25})`;
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 7]);
  ctx.lineDashOffset = -cam.time * 24;
  ctx.beginPath();
  ctx.arc(0, 0, 42 + pulse * 8, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = `rgba(${rgb},.18)`;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(0, 0, 52 + pulse2 * 11, 0, TAU);
  ctx.stroke();

  if (pickup) {
    ctx.save();
    ctx.translate(0, -4 - pulse * 3);
    ctx.rotate(cam.time * 0.7);
    ctx.fillStyle = '#2b1c0d';
    ctx.fillRect(-12, -12, 24, 24);
    ctx.strokeStyle = `rgba(${rgb},.9)`;
    ctx.lineWidth = 2;
    ctx.strokeRect(-11, -11, 22, 22);
    ctx.fillStyle = '#f5b73a';
    ctx.fillRect(-3, -12, 6, 24);
    ctx.fillRect(-12, -3, 24, 6);
    ctx.fillStyle = 'rgba(255,255,255,.25)';
    ctx.fillRect(-10, -10, 8, 2);
    ctx.restore();
    ctx.fillStyle = `rgba(${rgb},.9)`;
    ctx.font = '900 8px ui-sans-serif, system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('PACKAGE', 0, 38);
  } else {
    ctx.fillStyle = 'rgba(7,24,18,.8)';
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = `rgba(${rgb},.9)`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = `rgba(${rgb},.95)`;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(7, 3);
    ctx.lineTo(2, 3);
    ctx.lineTo(2, 9);
    ctx.lineTo(-2, 9);
    ctx.lineTo(-2, 3);
    ctx.lineTo(-7, 3);
    ctx.closePath();
    ctx.fill();
    ctx.font = '900 8px ui-sans-serif, system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('DROP', 0, 38);
  }
  ctx.restore();
}

function drawPickups() {
  for (const p of pickups) {
    if (!p.active) continue;
    if (Math.abs(p.x - cam.x) > view.w / (2 * cam.zoom) + 60 || Math.abs(p.y - cam.y) > view.h / (2 * cam.zoom) + 60) continue;
    const bob = Math.sin(cam.time * 3 + p.phase) * 2.8;
    const col = p.type === 'cash' ? 'green' : p.type === 'health' ? 'red' : p.type === 'bomb' ? 'pink' : 'amber';
    drawGlow(col, p.x, p.y + bob, 32, 0.15);
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.rotate(Math.sin(cam.time * 1.6 + p.phase) * 0.18);
    ctx.fillStyle = 'rgba(7,10,14,.8)';
    ctx.strokeStyle = 'rgba(255,255,255,.18)';
    ctx.lineWidth = 1;
    rr(ctx, -9, -9, 18, 18, 4);
    ctx.fill();
    ctx.stroke();
    if (p.type === 'cash') {
      ctx.fillStyle = '#53d88c';
      ctx.font = '900 13px ui-sans-serif, system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', 0, 1);
    } else if (p.type === 'health') {
      ctx.fillStyle = '#ff5547';
      ctx.fillRect(-2.5, -6, 5, 12);
      ctx.fillRect(-6, -2.5, 12, 5);
    } else if (p.type === 'ammo') {
      ctx.fillStyle = '#f0c14e';
      for (let i = -1; i <= 1; i++) {
        ctx.fillRect(i * 4 - 1.2, -5, 2.4, 10);
      }
    } else {
      ctx.fillStyle = '#ff4d7e';
      ctx.beginPath();
      ctx.arc(0, 1, 5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#1a1114';
      ctx.beginPath();
      ctx.arc(-1.5, -0.5, 1.5, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawBullets() {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const b of bullets) {
    if (Math.abs(b.x - cam.x) > view.w / (2 * cam.zoom) + 80 || Math.abs(b.y - cam.y) > view.h / (2 * cam.zoom) + 80) continue;
    ctx.strokeStyle = b.owner === 'player' ? 'rgba(255,224,138,.9)' : 'rgba(255,86,66,.85)';
    ctx.lineWidth = b.owner === 'player' ? 2 : 1.8;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x - b.vx * 0.016, b.y - b.vy * 0.016);
    ctx.stroke();
    ctx.fillStyle = '#fff6d2';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 1.25, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawGrenades() {
  for (const g of grenades) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.38)';
    ctx.beginPath();
    ctx.ellipse(g.x + 3, g.y + 4, 5, 3, 0, 0, TAU);
    ctx.fill();
    ctx.translate(g.x, g.y - (g.z || 0));
    ctx.fillStyle = '#1c2028';
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#4d5665';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = g.fuse < 0.4 && Math.sin(g.fuse * 50) > 0 ? '#ff3d2e' : '#7d3030';
    ctx.beginPath();
    ctx.arc(0, -4, 1.4, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

function drawParticles() {
  for (const p of particles) {
    if (p.life <= 0) continue;
    const t = clamp(p.life / p.maxLife, 0, 1);
    if (p.type === 'smoke') {
      ctx.fillStyle = `rgba(${p.color || '86,92,104'},${0.24 * t})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.8 - t * 0.8), 0, TAU);
      ctx.fill();
    } else if (p.type === 'fire') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255,${Math.round(80 + 120 * t)},30,${0.62 * t})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + t * 0.6), 0, TAU);
      ctx.fill();
      ctx.restore();
    } else if (p.type === 'spark') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(255,220,140,${0.8 * t})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.025, p.y - p.vy * 0.025);
      ctx.stroke();
      ctx.restore();
    } else if (p.type === 'blood') {
      ctx.fillStyle = `rgba(92,14,18,${0.4 * t})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, TAU);
      ctx.fill();
    } else if (p.type === 'ring') {
      ctx.strokeStyle = `rgba(255,170,65,${t * 0.58})`;
      ctx.lineWidth = 3 * t + 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.8 - t * 1.3), 0, TAU);
      ctx.stroke();
    } else if (p.type === 'glass') {
      ctx.fillStyle = `rgba(180,220,240,${0.6 * t})`;
      ctx.fillRect(p.x, p.y, p.size, p.size * 0.45);
    } else if (p.type === 'cash') {
      ctx.fillStyle = `rgba(88,230,145,${0.8 * t})`;
      ctx.font = '900 9px ui-sans-serif, system-ui';
      ctx.fillText('+$', p.x, p.y);
    }
  }
}

function drawAim() {
  if (player.mode === 'car') return;
  const target = player.aimTarget;
  if (target) {
    const x = target.x, y = target.y;
    const s = 9 + Math.sin(cam.time * 10) * 1.5;
    ctx.strokeStyle = 'rgba(255,184,31,.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x - s, y - s + 4); ctx.lineTo(x - s, y - s); ctx.lineTo(x - s + 4, y - s);
    ctx.moveTo(x + s - 4, y - s); ctx.lineTo(x + s, y - s); ctx.lineTo(x + s, y - s + 4);
    ctx.moveTo(x - s, y + s - 4); ctx.lineTo(x - s, y + s); ctx.lineTo(x - s + 4, y + s);
    ctx.moveTo(x + s - 4, y + s); ctx.lineTo(x + s, y + s); ctx.lineTo(x + s, y + s - 4);
    ctx.stroke();
  } else {
    const origin = player.foot;
    const x = origin.x + Math.cos(player.aimAngle) * 105;
    const y = origin.y + Math.sin(player.aimAngle) * 105;
    ctx.strokeStyle = 'rgba(255,230,172,.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, TAU);
    ctx.moveTo(x - 9, y); ctx.lineTo(x - 5, y);
    ctx.moveTo(x + 5, y); ctx.lineTo(x + 9, y);
    ctx.moveTo(x, y - 9); ctx.lineTo(x, y - 5);
    ctx.moveTo(x, y + 5); ctx.lineTo(x, y + 9);
    ctx.stroke();
  }
}

function drawHeadlights() {
  const cars = [];
  if (player.mode === 'car' && player.car && !player.car.dead) cars.push(player.car);
  for (const c of cops) if (Math.abs(c.x - cam.x) < view.w / cam.zoom + 300 && Math.abs(c.y - cam.y) < view.h / cam.zoom + 300) cars.push(c);
  for (const c of cars) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.angle);
    const grad = ctx.createLinearGradient(18, 0, 330, 0);
    grad.addColorStop(0, 'rgba(255,239,188,.15)');
    grad.addColorStop(0.55, 'rgba(255,225,150,.06)');
    grad.addColorStop(1, 'rgba(255,225,150,0)');
    ctx.fillStyle = grad;
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    ctx.moveTo(22, -7);
    ctx.lineTo(340, -92);
    ctx.lineTo(340, 92);
    ctx.lineTo(22, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  for (const c of cops) {
    drawGlow(c.sirenPhase < 0.5 ? 'red' : 'blue', c.x, c.y, 72, 0.32);
  }

  // Warm points from traffic headlights.
  for (const c of traffic) {
    if (Math.abs(c.x - cam.x) > view.w / (2 * cam.zoom) + 80 || Math.abs(c.y - cam.y) > view.h / (2 * cam.zoom) + 80) continue;
    const fx = c.x + Math.cos(c.angle) * 25;
    const fy = c.y + Math.sin(c.angle) * 25;
    drawGlow('white', fx, fy, 18, 0.11);
  }
}

function drawWaypointArrow() {
  const m = game.mission;
  if (m.phase !== 'pickup' && m.phase !== 'dropoff') return;
  const s = worldToScreen(m.x, m.y);
  const pad = 62;
  if (s.x > pad && s.x < view.w - pad && s.y > pad && s.y < view.h - pad) return;
  const cx = view.w / 2, cy = view.h / 2;
  let dx = s.x - cx, dy = s.y - cy;
  const len = Math.hypot(dx, dy) || 1;
  dx /= len; dy /= len;
  let t = Infinity;
  if (Math.abs(dx) > 0.001) t = Math.min(t, (view.w / 2 - pad) / Math.abs(dx));
  if (Math.abs(dy) > 0.001) t = Math.min(t, (view.h / 2 - pad) / Math.abs(dy));
  const x = cx + dx * t, y = cy + dy * t;
  const col = m.phase === 'pickup' ? '255,184,31' : '74,255,168';
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.fillStyle = `rgba(${col},.9)`;
  ctx.shadowColor = `rgba(${col},.6)`;
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.moveTo(13, 0);
  ctx.lineTo(-5, -8);
  ctx.lineTo(-1, 0);
  ctx.lineTo(-5, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.font = '900 9px ui-sans-serif, system-ui';
  ctx.textAlign = 'center';
  ctx.fillStyle = `rgba(${col},.9)`;
  ctx.fillText(m.phase === 'pickup' ? 'PACKAGE' : 'DROP', x, y + 20);
  const d = Math.round(Math.hypot(m.x - cam.x, m.y - cam.y));
  ctx.fillStyle = 'rgba(235,240,248,.62)';
  ctx.font = '800 8px ui-sans-serif, system-ui';
  ctx.fillText(d + 'm', x, y + 30);
}

function drawMinimap() {
  const w = view.mw, h = view.mh;
  mmCtx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  mmCtx.clearRect(0, 0, w, h);
  mmCtx.fillStyle = '#0d1117';
  mmCtx.fillRect(0, 0, w, h);
  const scale = (w - 10) / 3840;
  const ox = 5, oy = 5;

  // City blocks.
  mmCtx.fillStyle = '#1a202a';
  for (const b of world.blocks) {
    mmCtx.fillRect(ox + b.x0 * scale, oy + b.y0 * scale, (b.x1 - b.x0) * scale, (b.y1 - b.y0) * scale);
  }

  // Road network.
  mmCtx.strokeStyle = '#394250';
  mmCtx.lineWidth = 2;
  for (const r of [320, 960, 1600, 2240, 2880, 3520]) {
    mmCtx.beginPath();
    mmCtx.moveTo(ox + r * scale, oy);
    mmCtx.lineTo(ox + r * scale, oy + 3840 * scale);
    mmCtx.stroke();
    mmCtx.beginPath();
    mmCtx.moveTo(ox, oy + r * scale);
    mmCtx.lineTo(ox + 3840 * scale, oy + r * scale);
    mmCtx.stroke();
  }

  const dot = (x, y, color, size = 2.2) => {
    mmCtx.fillStyle = color;
    mmCtx.beginPath();
    mmCtx.arc(ox + x * scale, oy + y * scale, size, 0, TAU);
    mmCtx.fill();
  };

  // Traffic.
  for (const c of traffic) dot(c.x, c.y, 'rgba(190,201,218,.4)', 1.1);
  // Heat.
  for (const c of cops) dot(c.x, c.y, '#ff4b3e', 2.6);

  // Delivery target.
  const m = game.mission;
  if (m.phase === 'pickup' || m.phase === 'dropoff') {
    const x = ox + m.x * scale, y = oy + m.y * scale;
    const pulse = 0.6 + 0.4 * Math.sin(cam.time * 5);
    mmCtx.save();
    mmCtx.translate(x, y);
    mmCtx.rotate(Math.PI / 4);
    mmCtx.fillStyle = m.phase === 'pickup' ? `rgba(255,184,31,${pulse})` : `rgba(74,255,168,${pulse})`;
    mmCtx.fillRect(-3.4, -3.4, 6.8, 6.8);
    mmCtx.restore();
  }

  // Player arrow.
  const pp = player.mode === 'car' && player.car ? player.car : player.foot;
  const ang = pp.angle || 0;
  mmCtx.save();
  mmCtx.translate(ox + pp.x * scale, oy + pp.y * scale);
  mmCtx.rotate(ang);
  mmCtx.fillStyle = '#ffce4a';
  mmCtx.shadowColor = '#ffb81f';
  mmCtx.shadowBlur = 8;
  mmCtx.beginPath();
  mmCtx.moveTo(5.6, 0);
  mmCtx.lineTo(-3.4, -3.5);
  mmCtx.lineTo(-2, 0);
  mmCtx.lineTo(-3.4, 3.5);
  mmCtx.closePath();
  mmCtx.fill();
  mmCtx.restore();

  // Viewport outline.
  mmCtx.strokeStyle = 'rgba(255,255,255,.13)';
  mmCtx.lineWidth = 1;
  const vw = view.w / cam.zoom * scale, vh = view.h / cam.zoom * scale;
  mmCtx.strokeRect(ox + cam.x * scale - vw / 2, oy + cam.y * scale - vh / 2, vw, vh);
}

export function render(dt) {
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  ctx.fillStyle = '#090c11';
  ctx.fillRect(0, 0, view.w, view.h);

  const shake = cam.shake;
  const sx = shake > 0 ? (Math.random() * 2 - 1) * shake : 0;
  const sy = shake > 0 ? (Math.random() * 2 - 1) * shake : 0;

  ctx.save();
  ctx.translate(view.w / 2 + sx, view.h / 2 + sy);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  drawGround();
  drawBlocks();
  drawRoadMarkings();
  drawPuddles();
  drawBuildings();
  drawProps();
  drawMissionMarker();
  drawPickups();

  for (const w of wrecks) {
    if (Math.abs(w.x - cam.x) < view.w / (2 * cam.zoom) + 100 && Math.abs(w.y - cam.y) < view.h / (2 * cam.zoom) + 100) drawWreck(w);
  }
  for (const p of peds) drawPed(p);
  for (const c of traffic) {
    if (Math.abs(c.x - cam.x) > view.w / (2 * cam.zoom) + 80 || Math.abs(c.y - cam.y) > view.h / (2 * cam.zoom) + 80) continue;
    drawCar(c, false);
  }
  for (const c of cops) drawCar(c, false);
  if (player.mode === 'car' && player.car && !player.car.dead) drawCar(player.car, true);
  else drawFoot(player.foot, true);

  drawBullets();
  drawGrenades();
  drawParticles();
  drawAim();
  drawLampGlow();
  drawHeadlights();

  ctx.restore();

  updateRain(dt);
  drawRain();
  drawWaypointArrow();

  if (cam.flash > 0) {
    ctx.fillStyle = `rgba(255,245,214,${clamp(cam.flash, 0, 0.45)})`;
    ctx.fillRect(0, 0, view.w, view.h);
  }

  mapClock -= dt;
  if (mapClock <= 0) {
    mapClock = 0.11;
    drawMinimap();
  }
}
