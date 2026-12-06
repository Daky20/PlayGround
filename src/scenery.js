import {
  ctx, cam, view, world, ROADS, ROAD_HALF, WORLD_SIZE, TAU, clamp,
  rr, drawGlow, visibleRect
} from './shared.js';

let asphaltPattern = null;
let pavementPattern = null;

function buildPatterns() {
  const a = document.createElement('canvas');
  a.width = a.height = 256;
  const ac = a.getContext('2d');
  ac.fillStyle = '#15181e';
  ac.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const v = Math.random();
    ac.fillStyle = v < 0.5 ? 'rgba(255,255,255,.018)' : 'rgba(0,0,0,.07)';
    ac.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 2);
  }
  ac.strokeStyle = 'rgba(0,0,0,.12)';
  for (let i = 0; i < 4; i++) {
    ac.beginPath();
    let x = Math.random() * 256, y = Math.random() * 256;
    ac.moveTo(x, y);
    for (let k = 0; k < 4; k++) {
      x += Math.random() * 40 - 20;
      y += Math.random() * 40 - 20;
      ac.lineTo(x, y);
    }
    ac.stroke();
  }
  asphaltPattern = ctx.createPattern(a, 'repeat');

  const p = document.createElement('canvas');
  p.width = p.height = 192;
  const pc = p.getContext('2d');
  pc.fillStyle = '#292d35';
  pc.fillRect(0, 0, 192, 192);
  pc.strokeStyle = 'rgba(255,255,255,.035)';
  pc.lineWidth = 1;
  for (let i = 0; i <= 192; i += 48) {
    pc.beginPath(); pc.moveTo(i + 0.5, 0); pc.lineTo(i + 0.5, 192); pc.stroke();
    pc.beginPath(); pc.moveTo(0, i + 0.5); pc.lineTo(192, i + 0.5); pc.stroke();
  }
  for (let i = 0; i < 140; i++) {
    pc.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,.09)' : 'rgba(255,255,255,.025)';
    pc.fillRect(Math.random() * 192, Math.random() * 192, 1 + Math.random() * 4, 1 + Math.random() * 3);
  }
  pavementPattern = ctx.createPattern(p, 'repeat');
}

function nearIntersection(v) {
  for (const r of ROADS) if (Math.abs(v - r) < ROAD_HALF + 14) return true;
  return false;
}

export function drawGround() {
  if (!asphaltPattern) buildPatterns();
  const hw = view.w / (2 * cam.zoom) + 160;
  const hh = view.h / (2 * cam.zoom) + 160;
  const x = cam.x - hw, y = cam.y - hh;
  ctx.fillStyle = asphaltPattern;
  ctx.fillRect(x, y, hw * 2, hh * 2);

  // Faint wet sheen across the roadway.
  const g = ctx.createLinearGradient(cam.x - hw, 0, cam.x + hw, 0);
  g.addColorStop(0, 'rgba(66,91,115,.025)');
  g.addColorStop(0.5, 'rgba(140,175,205,.045)');
  g.addColorStop(1, 'rgba(66,91,115,.01)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, hw * 2, hh * 2);
}

export function drawBlocks() {
  for (const b of world.blocks) {
    if (!visibleRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0, 80)) continue;
    ctx.fillStyle = pavementPattern || '#292d35';
    ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);

    if (b.kind === 'lot') {
      ctx.fillStyle = '#1b1e24';
      ctx.fillRect(b.x0 + 26, b.y0 + 26, b.x1 - b.x0 - 52, b.y1 - b.y0 - 52);
      ctx.strokeStyle = 'rgba(255,184,31,.16)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([7, 9]);
      for (const l of b.lotLines || []) {
        ctx.beginPath();
        ctx.moveTo(l.x, l.y);
        ctx.lineTo(l.x + Math.cos(l.a) * 22, l.y + Math.sin(l.a) * 22);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // Curb edge.
    ctx.strokeStyle = 'rgba(0,0,0,.38)';
    ctx.lineWidth = 5;
    ctx.strokeRect(b.x0 + 1.5, b.y0 + 1.5, b.x1 - b.x0 - 3, b.y1 - b.y0 - 3);
    ctx.strokeStyle = 'rgba(196,202,214,.13)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(b.x0 + 4.5, b.y0 + 4.5, b.x1 - b.x0 - 9, b.y1 - b.y0 - 9);

    // Corner drains.
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.fillRect(b.x0 + 6, b.y0 + 6, 13, 3);
    ctx.fillRect(b.x1 - 19, b.y1 - 9, 13, 3);
  }
}

export function drawRoadMarkings() {
  const hw = view.w / (2 * cam.zoom) + 100;
  const hh = view.h / (2 * cam.zoom) + 100;
  const minX = cam.x - hw, maxX = cam.x + hw, minY = cam.y - hh, maxY = cam.y + hh;

  // Long centre dashes, clipped out of intersections.
  ctx.strokeStyle = 'rgba(223,180,76,.47)';
  ctx.lineWidth = 3;
  ctx.setLineDash([22, 30]);
  for (const x of ROADS) {
    if (x < minX || x > maxX) continue;
    const start = Math.floor(minY / 52) * 52;
    ctx.beginPath();
    let drawing = false;
    for (let y = start; y <= maxY; y += 6) {
      if (nearIntersection(y)) {
        drawing = false;
        continue;
      }
      if (!drawing) {
        ctx.moveTo(x, y);
        drawing = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
  }
  for (const y of ROADS) {
    if (y < minY || y > maxY) continue;
    const start = Math.floor(minX / 52) * 52;
    ctx.beginPath();
    let drawing = false;
    for (let x = start; x <= maxX; x += 6) {
      if (nearIntersection(x)) {
        drawing = false;
        continue;
      }
      if (!drawing) {
        ctx.moveTo(x, y);
        drawing = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Intersections: crosswalks, stop bars, and corner scuffs.
  for (const cx of ROADS) {
    for (const cy of ROADS) {
      if (cx < minX - ROAD_HALF || cx > maxX + ROAD_HALF || cy < minY - ROAD_HALF || cy > maxY + ROAD_HALF) continue;
      ctx.fillStyle = 'rgba(255,255,255,.11)';
      // Four zebra crossings around the intersection.
      for (let side = 0; side < 4; side++) {
        for (let i = 0; i < 6; i++) {
          if (side === 0) ctx.fillRect(cx - ROAD_HALF + 8 + i * 29, cy - ROAD_HALF - 19, 17, 7);
          else if (side === 1) ctx.fillRect(cx - ROAD_HALF + 8 + i * 29, cy + ROAD_HALF + 12, 17, 7);
          else if (side === 2) ctx.fillRect(cx - ROAD_HALF - 19, cy - ROAD_HALF + 8 + i * 29, 7, 17);
          else ctx.fillRect(cx + ROAD_HALF + 12, cy - ROAD_HALF + 8 + i * 29, 7, 17);
        }
      }
      ctx.fillStyle = 'rgba(255,255,255,.18)';
      ctx.fillRect(cx - ROAD_HALF + 3, cy - ROAD_HALF - 4, ROAD_HALF - 12, 3);
      ctx.fillRect(cx + 9, cy + ROAD_HALF + 1, ROAD_HALF - 12, 3);
      ctx.fillRect(cx - ROAD_HALF - 4, cy + 9, 3, ROAD_HALF - 12);
      ctx.fillRect(cx + ROAD_HALF + 1, cy - ROAD_HALF + 3, 3, ROAD_HALF - 12);
    }
  }

  // Edge lines along the blocks.
  ctx.strokeStyle = 'rgba(232,236,242,.075)';
  ctx.lineWidth = 2;
  for (const x of ROADS) {
    if (x < minX || x > maxX) continue;
    ctx.beginPath();
    ctx.moveTo(x - ROAD_HALF + 4, Math.max(0, minY));
    ctx.lineTo(x - ROAD_HALF + 4, Math.min(WORLD_SIZE, maxY));
    ctx.moveTo(x + ROAD_HALF - 4, Math.max(0, minY));
    ctx.lineTo(x + ROAD_HALF - 4, Math.min(WORLD_SIZE, maxY));
    ctx.stroke();
  }
  for (const y of ROADS) {
    if (y < minY || y > maxY) continue;
    ctx.beginPath();
    ctx.moveTo(Math.max(0, minX), y - ROAD_HALF + 4);
    ctx.lineTo(Math.min(WORLD_SIZE, maxX), y - ROAD_HALF + 4);
    ctx.moveTo(Math.max(0, minX), y + ROAD_HALF - 4);
    ctx.lineTo(Math.min(WORLD_SIZE, maxX), y + ROAD_HALF - 4);
    ctx.stroke();
  }

  // World edge hazard line.
  ctx.strokeStyle = 'rgba(255,184,31,.24)';
  ctx.lineWidth = 3;
  ctx.setLineDash([16, 13]);
  ctx.strokeRect(9, 9, WORLD_SIZE - 18, WORLD_SIZE - 18);
  ctx.setLineDash([]);
}

export function drawPuddles() {
  for (const p of world.puddles) {
    if (!visibleRect(p.x - p.rx, p.y - p.ry, p.rx * 2, p.ry * 2, 20)) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    ctx.fillStyle = `rgba(103,150,177,${p.alpha})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = `rgba(180,220,240,${p.alpha * 0.55})`;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }
}

export function drawBuildings() {
  for (const b of world.buildings) {
    if (!visibleRect(b.x, b.y, b.w, b.h, 260)) continue;
    const sx = b.height * 0.12 + 5;
    const sy = b.height * 0.16 + 6;
    const g = ctx.createLinearGradient(b.x + sx, b.y + sy, b.x + sx + b.w, b.y + sy + b.h);
    g.addColorStop(0, 'rgba(0,0,0,.38)');
    g.addColorStop(1, 'rgba(0,0,0,.14)');
    ctx.fillStyle = g;
    ctx.fillRect(b.x + sx, b.y + sy, b.w, b.h);
  }

  for (const b of world.buildings) {
    if (!visibleRect(b.x, b.y, b.w, b.h, 80)) continue;
    ctx.fillStyle = b.dark;
    ctx.fillRect(b.x - 2, b.y - 2, b.w + 4, b.h + 4);
    ctx.fillStyle = b.body;
    ctx.fillRect(b.x, b.y, b.w, b.h);

    // Lit edge nearest the street.
    ctx.strokeStyle = 'rgba(255,255,255,.06)';
    ctx.lineWidth = 1;
    ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);

    const inset = 5;
    ctx.fillStyle = b.roof;
    ctx.fillRect(b.x + inset, b.y + inset, b.w - inset * 2, b.h - inset * 2);
    ctx.strokeStyle = b.trim;
    ctx.globalAlpha = 0.28;
    ctx.strokeRect(b.x + inset + 0.5, b.y + inset + 0.5, b.w - inset * 2 - 1, b.h - inset * 2 - 1);
    ctx.globalAlpha = 1;

    // Roof lip highlight.
    ctx.fillStyle = 'rgba(255,255,255,.045)';
    ctx.fillRect(b.x + inset, b.y + inset, b.w - inset * 2, 2);

    for (const d of b.details) {
      if (d.kind === 'vent') {
        ctx.fillStyle = 'rgba(8,10,14,.52)';
        rr(ctx, d.x, d.y, d.w, d.h, 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.07)';
        ctx.lineWidth = 1;
        for (let i = 4; i < d.w - 3; i += 5) {
          ctx.beginPath();
          ctx.moveTo(d.x + i, d.y + 2);
          ctx.lineTo(d.x + i, d.y + d.h - 2);
          ctx.stroke();
        }
      } else if (d.kind === 'ac') {
        ctx.fillStyle = '#4a505b';
        rr(ctx, d.x, d.y, d.w, d.h, 2);
        ctx.fill();
        ctx.fillStyle = '#252a31';
        ctx.beginPath();
        ctx.ellipse(d.x + d.w / 2, d.y + d.h / 2, d.w * 0.29, d.h * 0.29, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.12)';
        ctx.beginPath();
        ctx.moveTo(d.x + d.w / 2 - d.w * 0.2, d.y + d.h / 2);
        ctx.lineTo(d.x + d.w / 2 + d.w * 0.2, d.y + d.h / 2);
        ctx.stroke();
      } else if (d.kind === 'skylight') {
        const sg = ctx.createLinearGradient(d.x, d.y, d.x + d.w, d.y + d.h);
        sg.addColorStop(0, 'rgba(83,143,177,.4)');
        sg.addColorStop(1, 'rgba(24,56,80,.45)');
        ctx.fillStyle = sg;
        rr(ctx, d.x, d.y, d.w, d.h, 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(182,234,255,.25)';
        ctx.stroke();
      } else if (d.kind === 'antenna') {
        ctx.fillStyle = 'rgba(0,0,0,.3)';
        ctx.beginPath();
        ctx.arc(d.x + 4, d.y + 5, d.r, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#8d96a2';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r * 0.6, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#ff5b4d';
        ctx.shadowColor = '#ff3e2b';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(d.x, d.y, 1.3, 0, TAU);
        ctx.fill();
        ctx.shadowBlur = 0;
      } else if (d.kind === 'helipad') {
        ctx.fillStyle = 'rgba(10,12,16,.38)';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,184,31,.4)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r * 0.82, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,184,31,.48)';
        ctx.font = `900 ${Math.round(d.r * 0.75)}px ui-sans-serif, system-ui`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('H', d.x, d.y + 1);
      }
    }

    if (b.height > 105) {
      ctx.fillStyle = 'rgba(255,255,255,.012)';
      ctx.fillRect(b.x + 5, b.y + 5, b.w - 10, b.h - 10);
    }
  }

  // Neon signs and their glow.
  for (const s of world.signs) {
    if (!visibleRect(s.x - 30, s.y - 30, 60, 60, 80)) continue;
    const color = s.color;
    const rgb = color === 'amber' ? '255,184,31' : color === 'pink' ? '255,80,160' : color === 'teal' ? '69,224,192' : color === 'red' ? '255,74,54' : '83,147,255';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(color, s.x, s.y, 42, 0.16 + Math.sin(cam.time * 2 + s.phase) * 0.03);
    ctx.restore();

    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    ctx.fillStyle = 'rgba(8,10,14,.74)';
    rr(ctx, -s.w / 2, -s.h / 2, s.w, s.h, 2.5);
    ctx.fill();
    ctx.strokeStyle = `rgba(${rgb},.65)`;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = `rgba(${rgb},.92)`;
    ctx.font = `800 ${Math.round(s.h * 0.52)}px ui-sans-serif, system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.text, 0, 0.5);
    ctx.restore();
  }
}

export function drawProps() {
  for (const p of world.props) {
    if (!visibleRect(p.x - 24, p.y - 24, 48, 48, 30)) continue;
    if (p.kind === 'tree') {
      ctx.fillStyle = 'rgba(0,0,0,.3)';
      ctx.beginPath();
      ctx.ellipse(p.x + 6, p.y + 7, p.r * 1.05, p.r * 0.7, 0.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#4a3828';
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      ctx.fillStyle = '#193327';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#244735';
      ctx.beginPath();
      ctx.arc(p.x - p.r * 0.26, p.y - p.r * 0.26, p.r * 0.66, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(126,182,104,.18)';
      ctx.beginPath();
      ctx.arc(p.x - p.r * 0.3, p.y - p.r * 0.38, p.r * 0.32, 0, TAU);
      ctx.fill();
    } else if (p.kind === 'hydrant') {
      ctx.fillStyle = 'rgba(0,0,0,.28)';
      ctx.beginPath();
      ctx.arc(p.x + 2, p.y + 2, 5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#b9342e';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#e85b4e';
      ctx.fillRect(p.x - 4, p.y - 1.5, 8, 2);
    } else if (p.kind === 'trash') {
      ctx.fillStyle = 'rgba(0,0,0,.28)';
      ctx.beginPath();
      ctx.ellipse(p.x + 3, p.y + 3, 8, 4.4, 0.3, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#202329';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 6.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#2e3239';
      ctx.beginPath();
      ctx.arc(p.x - 2, p.y - 2, 4.3, 0, TAU);
      ctx.fill();
    } else if (p.kind === 'bench') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.fillStyle = 'rgba(0,0,0,.3)';
      ctx.fillRect(-10, 2, 22, 6);
      ctx.fillStyle = '#4b3a27';
      rr(ctx, -11, -2, 22, 5, 1.5);
      ctx.fill();
      ctx.fillStyle = '#7a6041';
      ctx.fillRect(-9, -1, 18, 1.5);
      ctx.restore();
    }
  }

  for (const l of world.lamps) {
    if (!visibleRect(l.x - 20, l.y - 20, 40, 40, 30)) continue;
    ctx.fillStyle = 'rgba(0,0,0,.34)';
    ctx.beginPath();
    ctx.ellipse(l.x + 4, l.y + 6, 8, 4, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#1a1d22';
    ctx.beginPath();
    ctx.arc(l.x, l.y, 4.6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#5d626b';
    ctx.beginPath();
    ctx.arc(l.x - 1, l.y - 1, 2.4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffe6a6';
    ctx.beginPath();
    ctx.arc(l.x - 1, l.y - 1, 1.1, 0, TAU);
    ctx.fill();
  }
}

export function drawLampGlow() {
  for (const l of world.lamps) {
    if (!visibleRect(l.x - 170, l.y - 170, 340, 340, 20)) continue;
    drawGlow(l.color || 'amber', l.x, l.y, 150, 0.13 + Math.sin(cam.time * 1.8 + l.phase) * 0.015);
    drawGlow(l.color || 'amber', l.x, l.y, 420, 0.025);
  }
}
