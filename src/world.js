import {
  ROADS, ROAD_HALF, WORLD_SIZE, TAU, clamp, rand, pick, mulberry32,
  world, pointInRect
} from './shared.js';

const PALETTES = [
  { body: '#252a35', roof: '#353c4b', trim: '#626d84', dark: '#171b23' },
  { body: '#2c2931', roof: '#3d3944', trim: '#76697a', dark: '#1c1a20' },
  { body: '#1f2c2b', roof: '#2d3e3c', trim: '#53706a', dark: '#141d1c' },
  { body: '#2f2921', roof: '#41382c', trim: '#776345', dark: '#211c16' },
  { body: '#242b37', roof: '#313c4f', trim: '#5d7291', dark: '#171c24' },
  { body: '#30252a', roof: '#443139', trim: '#835a68', dark: '#21181c' }
];

const SIGN_WORDS = ['NOODLES', 'MOTEL', '24 HOURS', 'PAWN', 'GARAGE', 'LIQUOR', 'TATTOO', 'BOWL', 'HOTEL', 'DINER', 'ARCADE', 'BAIL BONDS', 'LAUNDRY', 'RAMEN'];
const SIGN_COLORS = ['amber', 'pink', 'teal', 'red', 'blue'];

function lineBlockedByBuildings(x1, y1, x2, y2) {
  const steps = 8;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t;
    for (const b of world.buildings) if (pointInRect(x, y, b, -2)) return b;
  }
  return null;
}

function buildingAt(x, y, pad = 0) {
  for (const b of world.buildings) if (pointInRect(x, y, b, pad)) return b;
  return null;
}

function addBuilding(rng, x, y, w, h, block) {
  if (w < 44 || h < 44) return null;
  const p = PALETTES[Math.floor(rng() * PALETTES.length)];
  const height = 32 + rng() * 124;
  const b = {
    id: world.buildCount++,
    x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h),
    height,
    body: p.body, roof: p.roof, trim: p.trim, dark: p.dark,
    block,
    details: [],
    seed: Math.floor(rng() * 1e9)
  };
  const details = [];
  const count = 2 + Math.floor(rng() * 4);
  for (let i = 0; i < count; i++) {
    const kindR = rng();
    const kind = kindR < 0.45 ? 'vent' : kindR < 0.72 ? 'ac' : kindR < 0.88 ? 'skylight' : 'antenna';
    if (kind === 'antenna') {
      details.push({ kind, x: b.x + 12 + rng() * Math.max(1, b.w - 24), y: b.y + 12 + rng() * Math.max(1, b.h - 24), r: 3 + rng() * 3 });
    } else {
      const dw = kind === 'vent' ? 10 + rng() * 22 : 14 + rng() * 24;
      const dh = kind === 'vent' ? 6 + rng() * 12 : 10 + rng() * 16;
      details.push({ kind, x: b.x + 9 + rng() * Math.max(1, b.w - dw - 18), y: b.y + 9 + rng() * Math.max(1, b.h - dh - 18), w: dw, h: dh });
    }
  }
  if (b.w > 150 && b.h > 150 && rng() < 0.22) {
    details.push({ kind: 'helipad', x: b.x + b.w / 2, y: b.y + b.h / 2, r: Math.min(b.w, b.h) * 0.27 });
  }
  b.details = details;
  world.buildings.push(b);

  // Neon signs are attached to the street-facing edge of some buildings.
  if (rng() < 0.72) {
    const top = b.y - block.y0;
    const bottom = block.y1 - (b.y + b.h);
    const left = b.x - block.x0;
    const right = block.x1 - (b.x + b.w);
    const nearest = Math.min(top, bottom, left, right);
    let angle = 0;
    let sx = b.x + b.w / 2;
    let sy = b.y + 4;
    if (nearest === bottom) { sy = b.y + b.h - 4; angle = 0; }
    else if (nearest === left) { sx = b.x + 4; sy = b.y + b.h / 2; angle = Math.PI / 2; }
    else if (nearest === right) { sx = b.x + b.w - 4; sy = b.y + b.h / 2; angle = Math.PI / 2; }
    const length = clamp((angle ? b.h : b.w) * 0.56, 42, 116);
    world.signs.push({
      x: sx, y: sy, angle,
      w: length, h: 12 + rng() * 5,
      color: pick(SIGN_COLORS),
      text: pick(SIGN_WORDS),
      phase: rng() * TAU
    });
  }
  return b;
}

function addSidewalkProp(rng, block, kind) {
  for (let attempt = 0; attempt < 12; attempt++) {
    const edge = Math.floor(rng() * 4);
    let x, y;
    if (edge === 0) { x = block.x0 + 8 + rng() * (block.x1 - block.x0 - 16); y = block.y0 + 8 + rng() * 15; }
    else if (edge === 1) { x = block.x0 + 8 + rng() * (block.x1 - block.x0 - 16); y = block.y1 - 8 - rng() * 15; }
    else if (edge === 2) { x = block.x0 + 8 + rng() * 15; y = block.y0 + 8 + rng() * (block.y1 - block.y0 - 16); }
    else { x = block.x1 - 8 - rng() * 15; y = block.y0 + 8 + rng() * (block.y1 - block.y0 - 16); }
    if (!buildingAt(x, y, 5)) {
      world.props.push({ kind, x, y, r: kind === 'tree' ? 8 + rng() * 10 : 3 + rng() * 3, phase: rng() * TAU });
      return;
    }
  }
}

export function generateWorld() {
  const rng = mulberry32(0x51ee7);
  world.blocks.length = 0;
  world.buildings.length = 0;
  world.lamps.length = 0;
  world.props.length = 0;
  world.puddles.length = 0;
  world.signs.length = 0;
  world.buildCount = 0;

  for (let ix = 0; ix < 5; ix++) {
    for (let iy = 0; iy < 5; iy++) {
      const x0 = ROADS[ix] + ROAD_HALF;
      const y0 = ROADS[iy] + ROAD_HALF;
      const x1 = ROADS[ix + 1] - ROAD_HALF;
      const y1 = ROADS[iy + 1] - ROAD_HALF;
      const block = { x0, y0, x1, y1, kind: 'city', id: ix * 5 + iy };
      world.blocks.push(block);

      const inset = 25 + rng() * 10;
      const ax = x0 + inset, ay = y0 + inset;
      const aw = x1 - x0 - inset * 2, ah = y1 - y0 - inset * 2;
      const mode = rng();

      if (mode < 0.1) {
        block.kind = 'lot';
        if (rng() < 0.55) {
          const cw = clamp(aw * (0.42 + rng() * 0.2), 60, 190);
          const ch = clamp(ah * (0.42 + rng() * 0.2), 60, 190);
          addBuilding(rng, ax, ay, cw, ch, block);
        }
        // Extra two low warehouses on some lots.
        if (rng() < 0.3) addBuilding(rng, ax + aw * 0.58, ay + ah * 0.5, aw * 0.3, ah * 0.24, block);
      } else if (mode < 0.45) {
        const shrink = rng() * 16;
        addBuilding(rng, ax + shrink, ay + rng() * 8, aw - shrink * 2, ah - rng() * 18, block);
      } else if (mode < 0.76) {
        const gap = 17 + rng() * 12;
        if (rng() < 0.5) {
          addBuilding(rng, ax, ay, aw * 0.52 - gap / 2, ah, block);
          addBuilding(rng, ax + aw * 0.52 + gap / 2, ay + 7 + rng() * 15, aw * 0.48 - gap / 2, ah - 14, block);
        } else {
          addBuilding(rng, ax, ay, aw, ah * 0.5 - gap / 2, block);
          addBuilding(rng, ax + 5 + rng() * 12, ay + ah * 0.5 + gap / 2, aw - 10, ah * 0.5 - gap / 2 - rng() * 10, block);
        }
      } else {
        const gap = 14 + rng() * 8;
        const midX = ax + aw * 0.5;
        const midY = ay + ah * 0.5;
        const q = [
          [ax, ay, midX - ax - gap / 2, midY - ay - gap / 2],
          [midX + gap / 2, ay, ax + aw - (midX + gap / 2), midY - ay - gap / 2],
          [ax, midY + gap / 2, midX - ax - gap / 2, ay + ah - (midY + gap / 2)],
          [midX + gap / 2, midY + gap / 2, ax + aw - (midX + gap / 2), ay + ah - (midY + gap / 2)]
        ];
        for (const [x, y, w, h] of q) {
          if (rng() < 0.9 && w > 48 && h > 48) addBuilding(rng, x + rng() * 4, y + rng() * 4, w - 4, h - 4, block);
        }
      }

      // Street furniture around every block.
      for (let k = 0; k < 2; k++) {
        const left = k === 0;
        world.lamps.push({
          x: left ? x0 + 13 : x1 - 13,
          y: left ? y1 - 13 : y0 + 13,
          phase: rng() * TAU,
          color: rng() < 0.08 ? 'pink' : 'amber'
        });
      }
      const trees = Math.floor(rng() * 4);
      for (let i = 0; i < trees; i++) addSidewalkProp(rng, block, 'tree');
      if (rng() < 0.55) addSidewalkProp(rng, block, 'hydrant');
      if (rng() < 0.5) addSidewalkProp(rng, block, 'trash');
      if (rng() < 0.32) addSidewalkProp(rng, block, 'bench');
      if (block.kind === 'lot') {
        block.lotLines = [];
        for (let i = 0; i < 6; i++) {
          block.lotLines.push({ x: ax + 20 + rng() * (aw - 40), y: ay + 20 + rng() * (ah - 40), a: rng() < 0.5 ? 0 : Math.PI / 2 });
        }
      }
    }
  }

  // A few low outer-edge buildings make the street feel enclosed.
  for (let i = 0; i < 5; i++) {
    const r = mulberry32(1000 + i);
    const low = 34 + r() * 50;
    addBuilding(r, ROADS[i] + ROAD_HALF + 30, 16, 190, 52, world.blocks[i * 5]);
    addBuilding(r, 16, ROADS[i] + ROAD_HALF + 30, 52, 190, world.blocks[i]);
    addBuilding(r, ROADS[i] + ROAD_HALF + 30, WORLD_SIZE - 68, 180, 52, world.blocks[20 + i]);
    addBuilding(r, WORLD_SIZE - 68, ROADS[i] + ROAD_HALF + 30, 52, 180, world.blocks[i * 5 + 4]);
  }

  // Puddles and road wear.
  for (let i = 0; i < 42; i++) {
    const x = 70 + rng() * (WORLD_SIZE - 140);
    const y = 70 + rng() * (WORLD_SIZE - 140);
    if (nearestRoad(x, y) < ROAD_HALF - 8) {
      world.puddles.push({ x, y, rx: 8 + rng() * 34, ry: 4 + rng() * 11, a: rng() * TAU, alpha: 0.08 + rng() * 0.1 });
    }
  }
}

function nearestRoad(x, y) {
  let d = Infinity;
  for (const r of ROADS) d = Math.min(d, Math.abs(x - r), Math.abs(y - r));
  return d;
}

export { lineBlockedByBuildings, buildingAt };
