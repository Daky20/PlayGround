export const $ = (id) => document.getElementById(id);

export const TAU = Math.PI * 2;
export const WORLD_SIZE = 3840;
export const ROADS = [320, 960, 1600, 2240, 2880, 3520];
export const ROAD_HALF = 95;
export const PLAYER_START = { x: ROADS[1], y: 1380, angle: -Math.PI / 2 };

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
export const normAngle = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
export const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
export const fmtMoney = (v) => '$' + Math.max(0, Math.round(v)).toLocaleString('en-US');
export const fmtTime = (s) => {
  s = Math.max(0, Math.ceil(s));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rr(c, x, y, w, h, r) {
  r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

export function pointInRect(x, y, r, pad = 0) {
  return x > r.x - pad && x < r.x + r.w + pad && y > r.y - pad && y < r.y + r.h + pad;
}

export function nearestRoadDistance(x, y) {
  let d = Infinity;
  for (const r of ROADS) {
    d = Math.min(d, Math.abs(x - r), Math.abs(y - r));
  }
  return d;
}

export function onRoad(x, y, pad = 0) {
  return nearestRoadDistance(x, y) <= ROAD_HALF + pad;
}

export function getLoadBest() {
  try {
    return Math.max(0, Number(localStorage.getItem('streetRushBest')) || 0);
  } catch {
    return 0;
  }
}

export function saveBest(value) {
  try {
    localStorage.setItem('streetRushBest', String(Math.max(0, Math.round(value))));
  } catch {}
}

export const cv = $('c');
export const ctx = cv.getContext('2d');
export const mm = $('mm');
export const mmCtx = mm.getContext('2d');

export const view = { w: innerWidth, h: innerHeight, dpr: 1, mw: 142, mh: 142 };
export const cam = { x: PLAYER_START.x, y: PLAYER_START.y, zoom: 1, shake: 0, flash: 0, time: 0 };

export const world = {
  blocks: [],
  buildings: [],
  lamps: [],
  props: [],
  puddles: [],
  signs: [],
  buildCount: 0
};

export const traffic = [];
export const peds = [];
export const cops = [];
export const bullets = [];
export const particles = [];
export const pickups = [];
export const grenades = [];
export const wrecks = [];

export const WEAPONS = [
  { key: 'pistol', name: 'PISTOL', short: 'PISTOL', rate: 0.23, damage: 24, spread: 0.018, speed: 1180, pellets: 1, color: '#ffe08a' },
  { key: 'smg', name: 'SMG', short: 'SMG', rate: 0.075, damage: 11, spread: 0.055, speed: 1280, pellets: 1, color: '#ffd267' },
  { key: 'shotgun', name: 'SHOTGUN', short: 'SHOTGUN', rate: 0.74, damage: 11, spread: 0.16, speed: 980, pellets: 6, color: '#ffc35a' }
];

export const player = {
  mode: 'car',
  car: null,
  foot: { x: PLAYER_START.x, y: PLAYER_START.y, angle: -Math.PI / 2, vx: 0, vy: 0, walk: 0 },
  health: 100,
  maxHealth: 100,
  ammo: [Infinity, 60, 10],
  weapon: 0,
  bombs: 2,
  fireCd: 0,
  invuln: 0,
  aimAngle: -Math.PI / 2,
  aimTarget: null,
  drift: 0,
  lastMoveAngle: -Math.PI / 2,
  damageFlash: 0,
  hornCd: 0
};

export const input = {
  up: false,
  down: false,
  left: false,
  right: false,
  fire: false,
  brake: false,
  joyX: 0,
  joyY: 0,
  mouseX: innerWidth / 2,
  mouseY: innerHeight / 2,
  mouseActive: false,
  precise: matchMedia('(pointer:fine)').matches
};

export const game = {
  phase: 'menu',
  codeOpen: false,
  cash: 0,
  best: getLoadBest(),
  runTime: 0,
  wanted: 0,
  heat: 0,
  wantedLevel: 0,
  drops: 0,
  mission: { phase: 'pickup', x: ROADS[1], y: 1040, timer: 0, maxTimer: 0, reward: 0, delay: 0 },
  toastTimer: 0,
  copTimer: 0,
  hudTimer: 0,
  mapTimer: 0,
  menuTime: 0,
  intro: 0,
  overReason: '',
  endShown: false,
  lastCrime: 0,
  flash: 0,
  silence: false,
  dispatch: 0
};

export function resize() {
  view.w = Math.max(320, innerWidth);
  view.h = Math.max(320, innerHeight);
  view.dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.round(view.w * view.dpr);
  cv.height = Math.round(view.h * view.dpr);
  cv.style.width = view.w + 'px';
  cv.style.height = view.h + 'px';
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  const rect = mm.getBoundingClientRect();
  view.mw = Math.max(72, Math.round(rect.width || 142));
  view.mh = Math.max(72, Math.round(rect.height || 142));
  mm.width = Math.round(view.mw * view.dpr);
  mm.height = Math.round(view.mh * view.dpr);
  mmCtx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  cam.zoom = clamp(Math.min(view.w / 1450, view.h / 850), 0.58, 1.1);
}

export function playerPos() {
  return player.mode === 'car' && player.car ? player.car : player.foot;
}

export function isTouch() {
  return !input.precise;
}

export function screenToWorld(sx, sy) {
  const z = cam.zoom;
  return { x: (sx - view.w / 2) / z + cam.x, y: (sy - view.h / 2) / z + cam.y };
}

export function worldToScreen(x, y) {
  return { x: (x - cam.x) * cam.zoom + view.w / 2, y: (y - cam.y) * cam.zoom + view.h / 2 };
}

export function visible(x, y, pad = 100) {
  return Math.abs(x - cam.x) < view.w / (2 * cam.zoom) + pad && Math.abs(y - cam.y) < view.h / (2 * cam.zoom) + pad;
}

export function visibleRect(x, y, w, h, pad = 120) {
  const hw = view.w / (2 * cam.zoom) + pad;
  const hh = view.h / (2 * cam.zoom) + pad;
  return x + w > cam.x - hw && x < cam.x + hw && y + h > cam.y - hh && y < cam.y + hh;
}

export function isInBuilding(x, y, pad = 0) {
  for (const b of world.buildings) {
    if (pointInRect(x, y, b, pad)) return b;
  }
  return null;
}

export function randomRoadPoint(rng = Math.random, min = 100, max = WORLD_SIZE - 100) {
  if (rng() < 0.5) {
    return { x: rand(min, max), y: pick(ROADS) };
  }
  return { x: pick(ROADS), y: rand(min, max) };
}

export function makeGlowSprite(color, size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,.95)');
  grad.addColorStop(0.14, color.replace('ALPHA', '0.85'));
  grad.addColorStop(0.42, color.replace('ALPHA', '0.28'));
  grad.addColorStop(1, color.replace('ALPHA', '0'));
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

export const GLOW_COLORS = {
  amber: 'rgba(255,190,80,ALPHA)',
  red: 'rgba(255,74,54,ALPHA)',
  blue: 'rgba(74,142,255,ALPHA)',
  white: 'rgba(255,246,220,ALPHA)',
  green: 'rgba(74,255,168,ALPHA)',
  pink: 'rgba(255,68,150,ALPHA)',
  teal: 'rgba(66,235,210,ALPHA)'
};

export const glows = {};
for (const [key, value] of Object.entries(GLOW_COLORS)) glows[key] = makeGlowSprite(value);

export function drawGlow(key, x, y, radius, alpha = 1) {
  const sprite = glows[key] || glows.amber;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}

export function clampCamera() {
  const hw = view.w / (2 * cam.zoom);
  const hh = view.h / (2 * cam.zoom);
  cam.x = clamp(cam.x, hw - 300, WORLD_SIZE - hw + 300);
  cam.y = clamp(cam.y, hh - 300, WORLD_SIZE - hh + 300);
}

export function addShake(amount) {
  cam.shake = Math.max(cam.shake, amount);
}

export function addFlash(amount) {
  cam.flash = Math.max(cam.flash, amount);
}
