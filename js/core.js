/* ============================================================
   GTA 2 — Top-Down Mayhem
   core.js : math, input, audio, procedural city
   ============================================================ */

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
export const dist2 = (x1, y1, x2, y2) => (x2 - x1) ** 2 + (y2 - y1) ** 2;
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const choice = (arr) => arr[Math.floor(Math.random() * arr.length)];

export function angleLerp(a, b, t) {
  let d = ((b - a + Math.PI * 3) % TAU) - Math.PI;
  return a + d * t;
}
export function angleDiff(a, b) {
  return ((b - a + Math.PI * 3) % TAU) - Math.PI;
}
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ============================================================
   INPUT
   ============================================================ */
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { x: innerWidth / 2, y: innerHeight / 2, down: false, clicked: false };
    this.touchMove = { x: 0, y: 0 };
    this.touchAim = { x: 0, y: 0, active: false };
    this.touchFire = false;
    this.touchEnter = false;
    this.touchSwap = false;
    this.enabled = true;

    addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); });
    addEventListener('blur', () => { this.keys.clear(); this.mouse.down = false; });
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - r.left;
      this.mouse.y = e.clientY - r.top;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) { this.mouse.down = true; this.mouse.clicked = true; }
      e.preventDefault();
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.down = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { this.wheel = Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  }
  down(code) { return this.keys.has(code); }
  hit(code) { return this.pressed.has(code); }
  axis() {
    let x = 0, y = 0;
    if (this.down('KeyA') || this.down('ArrowLeft')) x -= 1;
    if (this.down('KeyD') || this.down('ArrowRight')) x += 1;
    if (this.down('KeyW') || this.down('ArrowUp')) y -= 1;
    if (this.down('KeyS') || this.down('ArrowDown')) y += 1;
    if (this.touchMove.x || this.touchMove.y) { x = this.touchMove.x; y = this.touchMove.y; }
    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    return { x, y };
  }
  endFrame() {
    this.pressed.clear();
    this.mouse.clicked = false;
    this.wheel = 0;
    this.touchEnter = false;
    this.touchSwap = false;
  }
}

/* ============================================================
   AUDIO — all synthesized, no external assets
   ============================================================ */
export class Sound {
  constructor() { this.ctx = null; this.engine = null; this.siren = null; this.muted = false; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.62;
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    // low city rumble
    const amb = this.ctx.createBufferSource(); amb.buffer = buf; amb.loop = true;
    const af = this.ctx.createBiquadFilter(); af.type = 'lowpass'; af.frequency.value = 200;
    const ag = this.ctx.createGain(); ag.gain.value = 0.05;
    amb.connect(af); af.connect(ag); ag.connect(this.master); amb.start();
    // slow rain hiss
    const rain = this.ctx.createBufferSource(); rain.buffer = buf; rain.loop = true;
    const rf = this.ctx.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 2600;
    const rg = this.ctx.createGain(); rg.gain.value = 0.012;
    rain.connect(rf); rf.connect(rg); rg.connect(this.master); rain.start();
  }
  tone(freq, dur, type = 'sine', vol = 0.15, slide = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, vol, freq, q = 1, type = 'lowpass', slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  gun(kind = 'pistol') {
    if (!this.ctx) return;
    if (kind === 'shotgun') { this.noise(0.28, 0.5, 1800, 0.7, 'lowpass', 180); this.tone(90, 0.2, 'square', 0.2, -50); }
    else if (kind === 'smg') { this.noise(0.07, 0.24, 2600, 0.8, 'bandpass', 900); }
    else { this.noise(0.12, 0.32, 2200, 0.8, 'bandpass', 500); this.tone(140, 0.08, 'square', 0.12, -80); }
  }
  explosion() {
    this.noise(0.9, 0.85, 900, 0.6, 'lowpass', 90);
    this.tone(64, 0.7, 'sine', 0.4, -30);
    this.tone(38, 0.9, 'triangle', 0.3, -10);
  }
  hit() { this.noise(0.06, 0.2, 1400, 1, 'bandpass'); }
  hurt() { this.tone(180, 0.18, 'sawtooth', 0.16, -90); }
  pickup() { this.tone(660, 0.08, 'square', 0.1); setTimeout(() => this.tone(990, 0.12, 'square', 0.1), 70); }
  cash() { this.tone(880, 0.07, 'square', 0.09); setTimeout(() => this.tone(1320, 0.12, 'square', 0.08), 60); }
  alert() { this.tone(420, 0.12, 'square', 0.1); setTimeout(() => this.tone(560, 0.16, 'square', 0.1), 130); }
  fail() { this.tone(220, 0.3, 'sawtooth', 0.14, -120); }
  success() {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.22, 'square', 0.1), i * 110));
  }
  ui() { this.tone(740, 0.04, 'square', 0.05); }
  engineStart() {
    if (!this.ctx || this.engine) return;
    const t = this.ctx.currentTime;
    const o1 = this.ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 55;
    const o2 = this.ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 56; o2.detune.value = 8;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 280; f.Q.value = 4;
    const g = this.ctx.createGain(); g.gain.value = 0.0001;
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(this.master);
    o1.start(t); o2.start(t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.25);
    this.engine = { o1, o2, f, g };
  }
  engineUpdate(speed, throttle, on) {
    if (!this.engine) return;
    const t = this.ctx.currentTime;
    const sp = Math.abs(speed);
    this.engine.o1.frequency.setTargetAtTime(48 + sp * 0.36, t, 0.09);
    this.engine.o2.frequency.setTargetAtTime(49 + sp * 0.37, t, 0.09);
    this.engine.f.frequency.setTargetAtTime(240 + sp * 1.5, t, 0.1);
    const target = on ? 0.028 + Math.min(sp / 420, 1) * 0.055 + (throttle ? 0.012 : 0) : 0.0001;
    this.engine.g.gain.setTargetAtTime(target, t, 0.12);
  }
  engineStop() {
    if (!this.engine) return;
    const e = this.engine; this.engine = null;
    const t = this.ctx.currentTime;
    e.g.gain.setTargetAtTime(0.0001, t, 0.08);
    try { e.o1.stop(t + 0.5); e.o2.stop(t + 0.5); } catch (err) { /* noop */ }
  }
  sirenUpdate(active, proximity = 1, time = 0) {
    if (!this.ctx) return;
    if (active && !this.siren) {
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = 760;
      const g = this.ctx.createGain(); g.gain.value = 0.0001;
      o.connect(g); g.connect(this.master); o.start(t);
      this.siren = { o, g };
    }
    if (!this.siren) return;
    const t = this.ctx.currentTime;
    if (active) {
      const f = Math.sin(time * 7) > 0 ? 980 : 690;
      this.siren.o.frequency.setTargetAtTime(f, t, 0.04);
      this.siren.g.gain.setTargetAtTime(0.012 * clamp(proximity, 0, 1), t, 0.15);
    } else {
      this.siren.g.gain.setTargetAtTime(0.0001, t, 0.15);
    }
  }
}

/* ============================================================
   WORLD
   ============================================================ */
const ROAD_HALF = 55;
const CHUNK = 1024;

const BUILDING_PALS = [
  { body: '#33343e', body2: '#24252d', roof: '#3c3e49', trim: '#4d4f5c' },
  { body: '#3d3033', body2: '#2a2125', roof: '#46383b', trim: '#57474b' },
  { body: '#2c3838', body2: '#1f2828', roof: '#344241', trim: '#435553' },
  { body: '#35303f', body2: '#241f2d', roof: '#3f394b', trim: '#51495f' },
  { body: '#3a352b', body2: '#272319', roof: '#443e32', trim: '#565040' },
  { body: '#2b3340', body2: '#1e242e', roof: '#343d4d', trim: '#454f61' },
];
const NEON = ['#ff2d8a', '#41e8ff', '#ffb347', '#9b6bff', '#66ff9c', '#ff5a5a'];

export class World {
  constructor(seed = 1999) {
    this.size = 4096;
    this.chunkSize = CHUNK;
    this.rng = mulberry32(seed);
    this.xRoads = [];
    this.yRoads = [];
    this.blocks = [];
    this.buildings = [];
    this.lamps = [];
    this.props = [];
    this.bgrid = new Map();
    this.chunkCache = new Map();
    this._genRoads();
    this._genBlocks();
    this._genLamps();
    this._buildGrid();
    this._buildMap();
  }

  /* ---------------- generation ---------------- */
  _genRoads() {
    let x = 250;
    while (x < this.size - 240) {
      this.xRoads.push(Math.round(x));
      x += 350 + this.rng() * 170 + 110;
    }
    let y = 270;
    while (y < this.size - 240) {
      this.yRoads.push(Math.round(y));
      y += 360 + this.rng() * 170 + 110;
    }
  }
  _genBlocks() {
    for (let i = 0; i < this.xRoads.length - 1; i++) {
      for (let j = 0; j < this.yRoads.length - 1; j++) {
        const x = this.xRoads[i] + ROAD_HALF;
        const y = this.yRoads[j] + ROAD_HALF;
        const w = this.xRoads[i + 1] - ROAD_HALF - x;
        const h = this.yRoads[j + 1] - ROAD_HALF - y;
        if (w < 100 || h < 100) continue;
        const roll = this.rng();
        const type = roll < 0.075 ? 'park' : roll < 0.15 ? 'parking' : 'normal';
        const block = { x, y, w, h, type, ix: i, iy: j, buildings: [], trees: [], stalls: [] };
        if (type === 'normal') this._genBlockBuildings(block);
        else if (type === 'park') this._genPark(block);
        else this._genParking(block);
        this.blocks.push(block);
      }
    }
  }
  _genBlockBuildings(block) {
    const lot = { x: block.x + 20, y: block.y + 20, w: block.w - 40, h: block.h - 40 };
    const rects = [];
    const split = (r, depth) => {
      const min = 78;
      if (depth <= 0 || (r.w < 170 && r.h < 170) || this.rng() < 0.18) { rects.push(r); return; }
      const gap = 13;
      if (r.w > r.h) {
        if (r.w < min * 2 + gap) { rects.push(r); return; }
        const cut = r.x + min + this.rng() * (r.w - min * 2 - gap);
        split({ x: r.x, y: r.y, w: cut - r.x - gap / 2, h: r.h }, depth - 1);
        split({ x: cut + gap / 2, y: r.y, w: r.x + r.w - cut - gap / 2, h: r.h }, depth - 1);
      } else {
        if (r.h < min * 2 + gap) { rects.push(r); return; }
        const cut = r.y + min + this.rng() * (r.h - min * 2 - gap);
        split({ x: r.x, y: r.y, w: r.w, h: cut - r.y - gap / 2 }, depth - 1);
        split({ x: r.x, y: cut + gap / 2, w: r.w, h: r.y + r.h - cut - gap / 2 }, depth - 1);
      }
    };
    split(lot, 3);
    for (const r of rects) {
      if (r.w < 44 || r.h < 44) continue;
      if (this.rng() < 0.07) continue;
      const inset = 3 + this.rng() * 5;
      const b = {
        x: r.x + inset, y: r.y + inset,
        w: r.w - inset * 2, h: r.h - inset * 2,
        pal: BUILDING_PALS[Math.floor(this.rng() * BUILDING_PALS.length)],
        details: [], lit: [], sign: null, helipad: false,
      };
      if (b.w < 30 || b.h < 30) continue;
      // windows on each edge
      for (let s = 0; s < 4; s++) {
        const horiz = s === 0 || s === 2;
        const len = horiz ? b.w : b.h;
        const n = Math.floor(len / 17);
        for (let k = 1; k < n; k++) {
          if (this.rng() < 0.42) {
            b.lit.push({
              s, p: (k / n) * len + (this.rng() - 0.5) * 3,
              warm: this.rng() < 0.68, w: 3 + this.rng() * 4,
            });
          }
        }
      }
      // rooftop details
      const dn = clamp(2 + Math.floor(this.rng() * 4) + Math.floor((b.w * b.h) / 18000), 2, 12);
      for (let k = 0; k < dn; k++) {
        const t = this.rng();
        const dx = b.x + 10 + this.rng() * Math.max(1, b.w - 40);
        const dy = b.y + 10 + this.rng() * Math.max(1, b.h - 40);
        if (t < 0.32) b.details.push({ type: 'ac', x: dx, y: dy, w: 16 + this.rng() * 14, h: 11 + this.rng() * 9 });
        else if (t < 0.5) b.details.push({ type: 'vent', x: dx, y: dy, r: 3 + this.rng() * 5 });
        else if (t < 0.66) b.details.push({ type: 'stain', x: dx, y: dy, r: 8 + this.rng() * 18 });
        else if (t < 0.79) b.details.push({ type: 'skylight', x: dx, y: dy, w: 12 + this.rng() * 16, h: 8 + this.rng() * 10 });
        else if (t < 0.89) b.details.push({ type: 'crate', x: dx, y: dy, w: 8 + this.rng() * 8 });
        else if (t < 0.96) b.details.push({ type: 'tank', x: dx, y: dy, r: 7 + this.rng() * 7 });
        else b.details.push({ type: 'antenna', x: dx, y: dy, h: 12 + this.rng() * 20 });
      }
      if (b.w > 150 && b.h > 150 && this.rng() < 0.16) b.helipad = true;
      if (this.rng() < 0.4) {
        b.sign = {
          side: Math.floor(this.rng() * 4),
          color: NEON[Math.floor(this.rng() * NEON.length)],
          len: 18 + this.rng() * Math.min(70, (b.w + b.h) * 0.25),
          pos: 0.2 + this.rng() * 0.6,
        };
      }
      block.buildings.push(b);
      this.buildings.push({ x: b.x, y: b.y, w: b.w, h: b.h });
    }
    // sidewalk clutter
    this._genProps(block);
  }
  _genPark(block) {
    block.trees = [];
    const n = 10 + Math.floor(this.rng() * 10);
    for (let i = 0; i < n; i++) {
      block.trees.push({
        x: block.x + 28 + this.rng() * (block.w - 56),
        y: block.y + 28 + this.rng() * (block.h - 56),
        r: 12 + this.rng() * 14,
      });
    }
    block.pond = this.rng() < 0.6 ? {
      x: block.x + block.w * (0.3 + this.rng() * 0.35),
      y: block.y + block.h * (0.3 + this.rng() * 0.35),
      rx: 30 + this.rng() * 45, ry: 20 + this.rng() * 30,
    } : null;
    this._genProps(block);
  }
  _genParking(block) {
    block.stalls = [];
    const cols = Math.floor((block.w - 40) / 34);
    for (let i = 0; i < cols; i++) {
      block.stalls.push({ x: block.x + 26 + i * 34, y: block.y + 30 });
      block.stalls.push({ x: block.x + 26 + i * 34, y: block.y + block.h - 30 });
    }
  }
  _genProps(block) {
    const sides = [
      { x1: block.x, y1: block.y, x2: block.x + block.w, y2: block.y, nx: 0, ny: -1 },
      { x1: block.x + block.w, y1: block.y, x2: block.x + block.w, y2: block.y + block.h, nx: 1, ny: 0 },
      { x1: block.x, y1: block.y + block.h, x2: block.x + block.w, y2: block.y + block.h, nx: 0, ny: 1 },
      { x1: block.x, y1: block.y, x2: block.x, y2: block.y + block.h, nx: -1, ny: 0 },
    ];
    for (const s of sides) {
      const n = Math.floor(this.rng() * 4);
      for (let i = 0; i < n; i++) {
        const t = 0.12 + this.rng() * 0.76;
        const x = lerp(s.x1, s.x2, t) + s.nx * 8;
        const y = lerp(s.y1, s.y2, t) + s.ny * 8;
        const types = ['bin', 'hydrant', 'bench', 'news', 'crate', 'bag'];
        this.props.push({ type: types[Math.floor(this.rng() * types.length)], x, y, a: this.rng() * TAU });
      }
    }
  }
  _genLamps() {
    for (const x of this.xRoads) {
      for (let y = 140; y < this.size - 100; y += 300) {
        this.lamps.push({ x: x - 63, y, c: 0 });
        this.lamps.push({ x: x + 63, y: y + 150, c: 1 });
      }
    }
    for (const y of this.yRoads) {
      for (let x = 160; x < this.size - 100; x += 310) {
        this.lamps.push({ x, y: y - 63, c: 0 });
        this.lamps.push({ x: x + 155, y: y + 63, c: 1 });
      }
    }
  }
  _buildGrid() {
    const cell = 256;
    for (const b of this.buildings) {
      const x0 = Math.floor(b.x / cell), x1 = Math.floor((b.x + b.w) / cell);
      const y0 = Math.floor(b.y / cell), y1 = Math.floor((b.y + b.h) / cell);
      for (let cx = x0; cx <= x1; cx++) {
        for (let cy = y0; cy <= y1; cy++) {
          const k = cx + '|' + cy;
          if (!this.bgrid.has(k)) this.bgrid.set(k, []);
          this.bgrid.get(k).push(b);
        }
      }
    }
  }

  /* ---------------- queries ---------------- */
  isRoad(x, y) {
    if (x < 0 || y < 0 || x > this.size || y > this.size) return false;
    for (const rx of this.xRoads) if (Math.abs(x - rx) < ROAD_HALF) return true;
    for (const ry of this.yRoads) if (Math.abs(y - ry) < ROAD_HALF) return true;
    return false;
  }
  nearestRoad(x, y) {
    let best = null, bd = Infinity;
    for (const rx of this.xRoads) {
      const d = Math.abs(x - rx);
      if (d < bd) { bd = d; best = { axis: 'v', pos: rx, d }; }
    }
    for (const ry of this.yRoads) {
      const d = Math.abs(y - ry);
      if (d < bd) { bd = d; best = { axis: 'h', pos: ry, d }; }
    }
    return best;
  }
  pointInBuilding(x, y) {
    const cell = 256;
    const arr = this.bgrid.get(Math.floor(x / cell) + '|' + Math.floor(y / cell));
    if (!arr) return false;
    for (const b of arr) if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return true;
    return false;
  }
  resolveCircle(x, y, r) {
    const cell = 256;
    let nx = x, ny = y, hit = false, nX = 0, nY = 0;
    const x0 = Math.floor((x - r) / cell), x1 = Math.floor((x + r) / cell);
    const y0 = Math.floor((y - r) / cell), y1 = Math.floor((y + r) / cell);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const arr = this.bgrid.get(cx + '|' + cy);
        if (!arr) continue;
        for (const b of arr) {
          const px = clamp(nx, b.x, b.x + b.w);
          const py = clamp(ny, b.y, b.y + b.h);
          let dx = nx - px, dy = ny - py;
          let d2v = dx * dx + dy * dy;
          if (d2v < r * r) {
            hit = true;
            if (d2v > 0.0001) {
              const d = Math.sqrt(d2v);
              const push = r - d;
              nx += (dx / d) * push; ny += (dy / d) * push;
              nX += dx / d; nY += dy / d;
            } else {
              // inside rect: push out on nearest side
              const left = nx - b.x, right = b.x + b.w - nx;
              const top = ny - b.y, bottom = b.y + b.h - ny;
              const m = Math.min(left, right, top, bottom);
              if (m === left) { nx = b.x - r; nX -= 1; }
              else if (m === right) { nx = b.x + b.w + r; nX += 1; }
              else if (m === top) { ny = b.y - r; nY -= 1; }
              else { ny = b.y + b.h + r; nY += 1; }
            }
          }
        }
      }
    }
    if (hit) {
      const m = Math.hypot(nX, nY) || 1;
      nX /= m; nY /= m;
    }
    return { x: nx, y: ny, hit, nx: nX, ny: nY };
  }
  lineBlocked(x1, y1, x2, y2, step = 11) {
    const d = Math.hypot(x2 - x1, y2 - y1);
    const n = Math.max(1, Math.floor(d / step));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t;
      if (this.pointInBuilding(x, y)) return { hit: true, t, x, y };
    }
    return { hit: false, t: 1, x: x2, y: y2 };
  }
  lanePoint(ix, iy, dir) {
    const x = this.xRoads[clamp(ix, 0, this.xRoads.length - 1)];
    const y = this.yRoads[clamp(iy, 0, this.yRoads.length - 1)];
    const o = 26;
    if (dir === 0) return { x, y: y + o };
    if (dir === 1) return { x: x - o, y };
    if (dir === 2) return { x, y: y - o };
    return { x: x + o, y };
  }
  randomTrafficSpawn() {
    const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    for (let tries = 0; tries < 40; tries++) {
      const ix = randInt(0, this.xRoads.length - 1);
      const iy = randInt(0, this.yRoads.length - 1);
      const dir = randInt(0, 3);
      const [dx, dy] = dirs[dir];
      const nx = ix + dx, ny = iy + dy;
      if (nx < 0 || ny < 0 || nx >= this.xRoads.length || ny >= this.yRoads.length) continue;
      const p = this.lanePoint(ix, iy, dir);
      const q = this.lanePoint(nx, ny, dir);
      const t = 0.15 + Math.random() * 0.7;
      return {
        x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t),
        angle: dir * Math.PI / 2, ix, iy, nx, ny, dir,
      };
    }
    return { x: this.xRoads[0], y: this.yRoads[0], angle: 0, ix: 0, iy: 0, nx: 1, ny: 0, dir: 0 };
  }
  randomParkedSpot() {
    if (this.rng() < 0.5) {
      const x = this.xRoads[randInt(0, this.xRoads.length - 1)];
      const y = 120 + Math.random() * (this.size - 240);
      const side = Math.random() < 0.5 ? -1 : 1;
      return { x: x + side * 40, y, angle: Math.PI / 2 };
    }
    const y = this.yRoads[randInt(0, this.yRoads.length - 1)];
    const x = 120 + Math.random() * (this.size - 240);
    const side = Math.random() < 0.5 ? -1 : 1;
    return { x, y: y + side * 40, angle: 0 };
  }
  randomSidewalkPoint() {
    for (let i = 0; i < 30; i++) {
      const b = this.blocks[randInt(0, this.blocks.length - 1)];
      const side = randInt(0, 3);
      let x, y;
      if (side === 0) { x = b.x + 8 + Math.random() * (b.w - 16); y = b.y + 8; }
      else if (side === 1) { x = b.x + b.w - 8; y = b.y + 8 + Math.random() * (b.h - 16); }
      else if (side === 2) { x = b.x + 8 + Math.random() * (b.w - 16); y = b.y + b.h - 8; }
      else { x = b.x + 8; y = b.y + 8 + Math.random() * (b.h - 16); }
      if (!this.pointInBuilding(x, y)) return { x, y, block: b };
    }
    return { x: this.xRoads[0] + 70, y: this.yRoads[0] + 8, block: this.blocks[0] };
  }
  sidewalkRoute(block) {
    const o = 8;
    return [
      { x: block.x + o, y: block.y + o },
      { x: block.x + block.w - o, y: block.y + o },
      { x: block.x + block.w - o, y: block.y + block.h - o },
      { x: block.x + o, y: block.y + block.h - o },
    ];
  }
  blockAt(x, y) {
    for (const b of this.blocks) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
    }
    return null;
  }
  randomRoadPointFarFrom(px, py, minD = 600, maxD = 1500) {
    for (let i = 0; i < 60; i++) {
      const p = this.randomTrafficSpawn();
      const d = dist(p.x, p.y, px, py);
      if (d >= minD && d <= maxD) return p;
    }
    return this.randomTrafficSpawn();
  }
  spawnSafe() {
    const midX = this.xRoads[Math.floor(this.xRoads.length / 2)];
    const midY = this.yRoads[Math.floor(this.yRoads.length / 2)];
    let best = null, bd = Infinity;
    for (const b of this.blocks) {
      if (b.type !== 'normal') continue;
      const d = Math.abs(b.x + b.w / 2 - midX) + Math.abs(b.y + b.h / 2 - midY);
      if (d < bd) { bd = d; best = b; }
    }
    if (!best) best = this.blocks[0];
    return {
      player: { x: best.x + 9, y: best.y + best.h / 2 },
      car: { x: midX + 30, y: best.y + best.h / 2, angle: 0 },
      block: best,
    };
  }

  /* ---------------- chunk rendering ---------------- */
  getChunk(cx, cy) {
    const key = cx + '|' + cy;
    let c = this.chunkCache.get(key);
    if (c) return c;
    c = this._renderChunk(cx, cy);
    this.chunkCache.set(key, c);
    if (this.chunkCache.size > 40) {
      const first = this.chunkCache.keys().next().value;
      this.chunkCache.delete(first);
    }
    return c;
  }
  _renderChunk(cx, cy) {
    const X0 = cx * CHUNK, Y0 = cy * CHUNK;
    const c = document.createElement('canvas');
    c.width = CHUNK; c.height = CHUNK;
    const g = c.getContext('2d');
    g.save();
    g.translate(-X0, -Y0);
    const M = 190;
    const rx0 = X0 - M, ry0 = Y0 - M, rx1 = X0 + CHUNK + M, ry1 = Y0 + CHUNK + M;
    const rng = mulberry32(((cx + 7) * 374761393 + (cy + 13) * 668265263) >>> 0);
    const inter = (x, y, w, h) => x < rx1 && x + w > rx0 && y < ry1 && y + h > ry0;

    // ground
    g.fillStyle = '#0a0b10';
    g.fillRect(X0, Y0, CHUNK, CHUNK);
    // faint terrain variation
    g.fillStyle = 'rgba(255,255,255,0.012)';
    for (let i = 0; i < 26; i++) {
      const w = 40 + rng() * 160, h = 30 + rng() * 130;
      g.fillRect(X0 + rng() * CHUNK - 40, Y0 + rng() * CHUNK - 40, w, h);
    }

    // ---- roads ----
    g.fillStyle = '#1c1d25';
    for (const rx of this.xRoads) {
      if (rx + ROAD_HALF < rx0 || rx - ROAD_HALF > rx1) continue;
      g.fillRect(rx - ROAD_HALF, Y0 - 40, ROAD_HALF * 2, CHUNK + 80);
    }
    for (const ry of this.yRoads) {
      if (ry + ROAD_HALF < ry0 || ry - ROAD_HALF > ry1) continue;
      g.fillRect(X0 - 40, ry - ROAD_HALF, CHUNK + 80, ROAD_HALF * 2);
    }
    // asphalt grain
    for (let i = 0; i < 1400; i++) {
      const x = X0 + rng() * CHUNK, y = Y0 + rng() * CHUNK;
      if (!this.isRoad(x, y)) continue;
      g.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.12)';
      const s = 1 + rng() * 2.2;
      g.fillRect(x, y, s, s);
    }
    // cracks / patches
    for (let i = 0; i < 7; i++) {
      const p = this.randomTrafficSpawn();
      if (!inter(p.x, p.y, 1, 1)) continue;
      g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 1;
      g.beginPath(); let px = p.x, py = p.y; g.moveTo(px, py);
      for (let k = 0; k < 5; k++) { px += (rng() - 0.5) * 26; py += (rng() - 0.5) * 26; g.lineTo(px, py); }
      g.stroke();
    }
    // wet patches
    for (let i = 0; i < 5; i++) {
      const x = X0 + rng() * CHUNK, y = Y0 + rng() * CHUNK;
      if (!this.isRoad(x, y)) continue;
      const rx = 18 + rng() * 40, ry = 10 + rng() * 22;
      const grd = g.createRadialGradient(x, y, 1, x, y, rx);
      grd.addColorStop(0, 'rgba(80,120,160,0.13)');
      grd.addColorStop(1, 'rgba(80,120,160,0)');
      g.save(); g.translate(x, y); g.scale(1, ry / rx); g.translate(-x, -y);
      g.fillStyle = grd; g.beginPath(); g.arc(x, y, rx, 0, TAU); g.fill(); g.restore();
    }

    // ---- lane markings ----
    const nearY = (y) => this.yRoads.some((r) => Math.abs(y - r) < 92);
    const nearX = (x) => this.xRoads.some((r) => Math.abs(x - r) < 92);
    for (const rx of this.xRoads) {
      if (rx + 60 < rx0 || rx - 60 > rx1) continue;
      for (let y = Math.floor(ry0 / 62) * 62; y < ry1; y += 62) {
        if (nearY(y)) continue;
        if (y < 0 || y > this.size) continue;
        g.fillStyle = 'rgba(222,190,90,0.5)';
        g.fillRect(rx - 3, y, 2, 30);
        g.fillRect(rx + 1, y, 2, 30);
        g.fillStyle = 'rgba(200,206,220,0.22)';
        g.fillRect(rx - 30, y + 8, 2, 20);
        g.fillRect(rx + 28, y + 34, 2, 20);
      }
    }
    for (const ry of this.yRoads) {
      if (ry + 60 < ry0 || ry - 60 > ry1) continue;
      for (let x = Math.floor(rx0 / 62) * 62; x < rx1; x += 62) {
        if (nearX(x)) continue;
        if (x < 0 || x > this.size) continue;
        g.fillStyle = 'rgba(222,190,90,0.5)';
        g.fillRect(x, ry - 3, 30, 2);
        g.fillRect(x, ry + 1, 30, 2);
        g.fillStyle = 'rgba(200,206,220,0.22)';
        g.fillRect(x + 8, ry - 30, 20, 2);
        g.fillRect(x + 34, ry + 28, 20, 2);
      }
    }
    // crosswalks
    for (const ix of this.xRoads) {
      for (const iy of this.yRoads) {
        if (ix < rx0 - 100 || ix > rx1 + 100 || iy < ry0 - 100 || iy > ry1 + 100) continue;
        g.fillStyle = 'rgba(205,210,224,0.42)';
        for (let o = -44; o <= 44; o += 15) {
          g.fillRect(ix + o, iy - 92, 8, 28);
          g.fillRect(ix + o, iy + 64, 8, 28);
          g.fillRect(ix - 92, iy + o, 28, 8);
          g.fillRect(ix + 64, iy + o, 28, 8);
        }
        g.fillStyle = 'rgba(205,210,224,0.3)';
        g.fillRect(ix - 52, iy - 102, 46, 4);
        g.fillRect(ix + 6, iy + 98, 46, 4);
        g.fillRect(ix - 102, iy + 6, 4, 46);
        g.fillRect(ix + 98, iy - 52, 4, 46);
        // manhole
        g.fillStyle = 'rgba(0,0,0,0.3)';
        g.beginPath(); g.arc(ix + 14, iy - 16, 7, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(140,145,160,0.18)'; g.lineWidth = 1.5;
        g.beginPath(); g.arc(ix + 14, iy - 16, 7, 0, TAU); g.stroke();
      }
    }

    // ---- blocks ----
    for (const b of this.blocks) {
      if (!inter(b.x, b.y, b.w, b.h)) continue;
      if (b.type === 'park') this._drawPark(g, b, rng);
      else if (b.type === 'parking') this._drawParking(g, b, rng);
      else this._drawBlock(g, b, rng);
    }

    // ---- props ----
    for (const p of this.props) {
      if (p.x < rx0 || p.x > rx1 || p.y < ry0 || p.y > ry1) continue;
      this._drawProp(g, p);
    }

    // ---- street lamps ----
    for (const l of this.lamps) {
      if (l.x < rx0 || l.x > rx1 || l.y < ry0 || l.y > ry1) continue;
      this._drawLamp(g, l);
    }

    // graffiti / posters on sidewalk edges
    for (const b of this.blocks) {
      if (!inter(b.x, b.y, b.w, b.h) || b.type === 'park') continue;
      if (rng() < 0.55) {
        const side = Math.floor(rng() * 4);
        const t = 0.2 + rng() * 0.6;
        let x, y;
        if (side === 0) { x = b.x + b.w * t; y = b.y + 6; }
        else if (side === 1) { x = b.x + b.w - 6; y = b.y + b.h * t; }
        else if (side === 2) { x = b.x + b.w * t; y = b.y + b.h - 6; }
        else { x = b.x + 6; y = b.y + b.h * t; }
        this._drawGraffiti(g, x, y, rng);
      }
    }

    g.restore();
    return c;
  }

  _drawBlock(g, b, rng) {
    // sidewalk
    g.fillStyle = '#2e2f38';
    g.fillRect(b.x, b.y, b.w, b.h);
    // sidewalk tile seams
    g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 1;
    for (let x = b.x + 14; x < b.x + b.w; x += 34) {
      g.beginPath(); g.moveTo(x, b.y); g.lineTo(x, b.y + 18); g.moveTo(x, b.y + b.h - 18); g.lineTo(x, b.y + b.h); g.stroke();
    }
    for (let y = b.y + 14; y < b.y + b.h; y += 34) {
      g.beginPath(); g.moveTo(b.x, y); g.lineTo(b.x + 18, y); g.moveTo(b.x + b.w - 18, y); g.lineTo(b.x + b.w, y); g.stroke();
    }
    // inner lot
    g.fillStyle = '#191a20';
    g.fillRect(b.x + 18, b.y + 18, b.w - 36, b.h - 36);
    // curb highlight
    g.strokeStyle = 'rgba(190,195,210,0.16)'; g.lineWidth = 2;
    g.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
    // buildings
    for (const bl of b.buildings) this._drawBuilding(g, bl, rng);
    // alley junk
    for (let i = 0; i < 2; i++) {
      if (rng() < 0.4) continue;
      const x = b.x + 22 + rng() * (b.w - 50), y = b.y + 22 + rng() * (b.h - 50);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.beginPath(); g.ellipse(x + 4, y + 5, 11, 6, 0, 0, TAU); g.fill();
      g.fillStyle = '#22242b'; g.fillRect(x, y, 12, 9);
      g.fillStyle = '#343741'; g.fillRect(x, y, 12, 3);
    }
  }
  _drawBuilding(g, b, rng) {
    // shadow
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 22; g.shadowOffsetX = 12; g.shadowOffsetY = 16;
    g.fillStyle = '#05060a';
    g.fillRect(b.x, b.y, b.w, b.h);
    g.restore();
    // body gradient
    const grd = g.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
    grd.addColorStop(0, b.pal.body);
    grd.addColorStop(1, b.pal.body2);
    g.fillStyle = grd;
    g.fillRect(b.x, b.y, b.w, b.h);
    // roof
    g.fillStyle = b.pal.roof;
    g.fillRect(b.x + 4, b.y + 4, b.w - 8, b.h - 8);
    // parapet
    g.strokeStyle = b.pal.trim; g.lineWidth = 2;
    g.strokeRect(b.x + 3, b.y + 3, b.w - 6, b.h - 6);
    g.strokeStyle = 'rgba(255,255,255,0.06)'; g.lineWidth = 1;
    g.strokeRect(b.x + 6, b.y + 6, b.w - 12, b.h - 12);

    // windows on edges
    for (const w of b.lit) {
      const col = w.warm ? 'rgba(255,204,120,0.95)' : 'rgba(130,230,255,0.9)';
      g.fillStyle = col;
      if (w.s === 0) g.fillRect(b.x + w.p, b.y + 2, w.w, 2.4);
      else if (w.s === 1) g.fillRect(b.x + b.w - 4.4, b.y + w.p, 2.4, w.w);
      else if (w.s === 2) g.fillRect(b.x + w.p, b.y + b.h - 4.4, w.w, 2.4);
      else g.fillRect(b.x + 2, b.y + w.p, 2.4, w.w);
    }
    // a couple of glowing windows
    if (rng() < 0.5 && b.lit.length) {
      const w = b.lit[Math.floor(rng() * b.lit.length)];
      g.save(); g.shadowColor = w.warm ? '#ffcc78' : '#82e6ff'; g.shadowBlur = 10;
      g.fillStyle = w.warm ? 'rgba(255,220,150,0.5)' : 'rgba(150,240,255,0.5)';
      if (w.s === 0) g.fillRect(b.x + w.p, b.y + 1, w.w + 2, 4);
      else if (w.s === 1) g.fillRect(b.x + b.w - 6, b.y + w.p, 4, w.w + 2);
      else if (w.s === 2) g.fillRect(b.x + w.p, b.y + b.h - 5, w.w + 2, 4);
      else g.fillRect(b.x + 1, b.y + w.p, 4, w.w + 2);
      g.restore();
    }

    // rooftop details
    for (const d of b.details) {
      if (d.type === 'ac') {
        g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(d.x + 3, d.y + 4, d.w, d.h);
        g.fillStyle = '#666a76'; g.fillRect(d.x, d.y, d.w, d.h);
        g.fillStyle = '#7d8290'; g.fillRect(d.x, d.y, d.w, 3);
        g.strokeStyle = 'rgba(20,22,28,0.7)'; g.lineWidth = 1;
        for (let i = 4; i < d.w; i += 4) { g.beginPath(); g.moveTo(d.x + i, d.y + 4); g.lineTo(d.x + i, d.y + d.h - 2); g.stroke(); }
      } else if (d.type === 'vent') {
        g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(d.x + 2, d.y + 3, d.r, 0, TAU); g.fill();
        g.fillStyle = '#555a66'; g.beginPath(); g.arc(d.x, d.y, d.r, 0, TAU); g.fill();
        g.fillStyle = '#2a2d35'; g.beginPath(); g.arc(d.x, d.y, d.r * 0.55, 0, TAU); g.fill();
      } else if (d.type === 'stain') {
        g.fillStyle = 'rgba(0,0,0,0.18)';
        g.beginPath(); g.ellipse(d.x, d.y, d.r, d.r * 0.6, rng() * TAU, 0, TAU); g.fill();
      } else if (d.type === 'skylight') {
        g.fillStyle = '#1c2c34'; g.fillRect(d.x - 2, d.y - 2, d.w + 4, d.h + 4);
        const sg = g.createLinearGradient(d.x, d.y, d.x + d.w, d.y + d.h);
        sg.addColorStop(0, 'rgba(120,220,240,0.45)'); sg.addColorStop(0.5, 'rgba(60,130,160,0.3)'); sg.addColorStop(1, 'rgba(160,240,255,0.5)');
        g.fillStyle = sg; g.fillRect(d.x, d.y, d.w, d.h);
        g.strokeStyle = 'rgba(200,250,255,0.35)'; g.lineWidth = 1; g.strokeRect(d.x, d.y, d.w, d.h);
      } else if (d.type === 'crate') {
        g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(d.x + 2, d.y + 3, d.w, d.w);
        g.fillStyle = '#4a3f30'; g.fillRect(d.x, d.y, d.w, d.w);
        g.strokeStyle = '#2c251b'; g.lineWidth = 1; g.strokeRect(d.x + 1, d.y + 1, d.w - 2, d.w - 2);
      } else if (d.type === 'tank') {
        g.fillStyle = 'rgba(0,0,0,0.4)';
        g.beginPath(); g.arc(d.x + 3, d.y + 4, d.r + 2, 0, TAU); g.fill();
        g.fillStyle = '#3b332a'; g.beginPath(); g.arc(d.x, d.y, d.r, 0, TAU); g.fill();
        g.fillStyle = '#4e4438'; g.beginPath(); g.arc(d.x - 1, d.y - 1, d.r * 0.78, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(20,16,12,0.7)'; g.lineWidth = 1.4;
        g.beginPath(); g.arc(d.x, d.y, d.r * 0.55, 0, TAU); g.stroke();
        g.beginPath(); g.moveTo(d.x - d.r * 0.5, d.y); g.lineTo(d.x + d.r * 0.5, d.y); g.stroke();
      } else if (d.type === 'antenna') {
        g.strokeStyle = '#3a3d46'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(d.x + d.h * 0.3, d.y - d.h); g.stroke();
        g.fillStyle = '#ff3b3b';
        g.beginPath(); g.arc(d.x + d.h * 0.3, d.y - d.h, 2, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(d.x + 2, d.y); g.lineTo(d.x + d.h * 0.3 + 2, d.y - d.h); g.stroke();
      }
    }
    if (b.helipad) {
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      g.strokeStyle = 'rgba(255,200,80,0.5)'; g.lineWidth = 3;
      g.beginPath(); g.arc(cx, cy, Math.min(b.w, b.h) * 0.28, 0, TAU); g.stroke();
      g.fillStyle = 'rgba(255,200,80,0.5)'; g.font = `bold ${Math.min(b.w, b.h) * 0.22}px Arial`;
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', cx, cy + 1);
    }
    // rooftop watermark-ish grime
    if (rng() < 0.6) {
      g.fillStyle = 'rgba(0,0,0,0.09)';
      g.fillRect(b.x + 10, b.y + b.h - 20 - rng() * 20, b.w - 20, 6 + rng() * 8);
    }
    // neon sign
    if (b.sign) this._drawSign(g, b);
  }
  _drawSign(g, b) {
    const s = b.sign;
    const col = s.color;
    let x1, y1, x2, y2;
    if (s.side === 0) { x1 = b.x + 6 + s.pos * (b.w - 12); y1 = b.y + 1; x2 = x1 + s.len; y2 = y1; }
    else if (s.side === 2) { x1 = b.x + 6 + s.pos * (b.w - 12); y1 = b.y + b.h - 1; x2 = x1 + s.len; y2 = y1; }
    else if (s.side === 1) { x1 = b.x + b.w - 1; y1 = b.y + 6 + s.pos * (b.h - 12); x2 = x1; y2 = y1 + s.len; }
    else { x1 = b.x + 1; y1 = b.y + 6 + s.pos * (b.h - 12); x2 = x1; y2 = y1 + s.len; }
    g.save();
    g.strokeStyle = col; g.lineWidth = 5; g.lineCap = 'round';
    g.shadowColor = col; g.shadowBlur = 16;
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.lineWidth = 2; g.strokeStyle = '#fff';
    g.shadowBlur = 8; g.globalAlpha = 0.8;
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.globalAlpha = 1;
    // letter ticks
    const n = Math.floor(s.len / 12);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const x = lerp(x1, x2, t), y = lerp(y1, y2, t);
      g.fillStyle = '#fff';
      if (s.side === 0 || s.side === 2) g.fillRect(x - 1, y - 5, 3, 3);
      else g.fillRect(x - 5, y - 1, 3, 3);
    }
    g.restore();
  }
  _drawPark(g, b, rng) {
    g.fillStyle = '#1a2b21';
    g.fillRect(b.x, b.y, b.w, b.h);
    // grass texture
    for (let i = 0; i < 120; i++) {
      g.fillStyle = rng() < 0.5 ? 'rgba(70,120,80,0.10)' : 'rgba(0,0,0,0.12)';
      g.fillRect(b.x + rng() * b.w, b.y + rng() * b.h, 2, 2);
    }
    // path
    g.fillStyle = '#2d2c2a';
    g.fillRect(b.x + 8, b.y + b.h * 0.44, b.w - 16, 14);
    g.fillRect(b.x + b.w * 0.46, b.y + 8, 14, b.h - 16);
    g.fillStyle = 'rgba(255,255,255,0.04)';
    g.fillRect(b.x + 8, b.y + b.h * 0.44, b.w - 16, 2);
    // pond
    if (b.pond) {
      const p = b.pond;
      g.save(); g.translate(p.x, p.y); g.scale(1, p.ry / p.rx); g.translate(-p.x, -p.y);
      const wg = g.createRadialGradient(p.x - p.rx * 0.2, p.y - p.ry * 0.2, 2, p.x, p.y, p.rx);
      wg.addColorStop(0, 'rgba(70,130,150,0.75)'); wg.addColorStop(0.7, 'rgba(30,70,90,0.7)'); wg.addColorStop(1, 'rgba(20,45,60,0.2)');
      g.fillStyle = wg; g.beginPath(); g.arc(p.x, p.y, p.rx, 0, TAU); g.fill(); g.restore();
      g.strokeStyle = 'rgba(160,220,240,0.18)'; g.lineWidth = 1;
      g.beginPath(); g.ellipse(p.x, p.y, p.rx * 0.6, p.ry * 0.5, -0.3, 0, TAU); g.stroke();
    }
    // trees
    for (const t of b.trees) {
      g.fillStyle = 'rgba(0,0,0,0.4)';
      g.beginPath(); g.ellipse(t.x + 6, t.y + 8, t.r * 0.95, t.r * 0.7, 0.5, 0, TAU); g.fill();
      g.fillStyle = '#143522';
      g.beginPath(); g.arc(t.x, t.y, t.r, 0, TAU); g.fill();
      g.fillStyle = '#1d4c2f';
      g.beginPath(); g.arc(t.x - t.r * 0.2, t.y - t.r * 0.2, t.r * 0.78, 0, TAU); g.fill();
      g.fillStyle = '#2a6a40';
      g.beginPath(); g.arc(t.x - t.r * 0.32, t.y - t.r * 0.32, t.r * 0.46, 0, TAU); g.fill();
      g.fillStyle = '#3c8a54';
      g.beginPath(); g.arc(t.x - t.r * 0.38, t.y - t.r * 0.38, t.r * 0.18, 0, TAU); g.fill();
    }
    // fence
    g.strokeStyle = 'rgba(130,140,150,0.25)'; g.lineWidth = 1.5;
    g.strokeRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);
  }
  _drawParking(g, b, rng) {
    g.fillStyle = '#24252c';
    g.fillRect(b.x, b.y, b.w, b.h);
    g.fillStyle = '#1b1c22';
    g.fillRect(b.x + 16, b.y + 16, b.w - 32, b.h - 32);
    g.strokeStyle = 'rgba(210,215,225,0.18)'; g.lineWidth = 1;
    for (const s of b.stalls) {
      g.beginPath();
      if (s.y < b.y + b.h / 2) { g.moveTo(s.x, s.y); g.lineTo(s.x, s.y + 26); }
      else { g.moveTo(s.x, s.y); g.lineTo(s.x, s.y - 26); }
      g.stroke();
    }
    // oil stains
    for (let i = 0; i < 8; i++) {
      g.fillStyle = 'rgba(0,0,0,0.2)';
      g.beginPath(); g.ellipse(b.x + 24 + rng() * (b.w - 48), b.y + 24 + rng() * (b.h - 48), 5 + rng() * 9, 3 + rng() * 6, rng() * 3, 0, TAU); g.fill();
    }
    // chain fence border
    g.strokeStyle = 'rgba(150,155,170,0.2)'; g.lineWidth = 1;
    g.strokeRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);
  }
  _drawProp(g, p) {
    const { x, y } = p;
    g.fillStyle = 'rgba(0,0,0,0.4)';
    g.beginPath(); g.ellipse(x + 3, y + 3, 6, 3.5, 0, 0, TAU); g.fill();
    if (p.type === 'bin') {
      g.fillStyle = '#2c4a3a'; g.fillRect(x - 5, y - 5, 10, 10);
      g.fillStyle = '#3d6350'; g.fillRect(x - 5, y - 5, 10, 3);
    } else if (p.type === 'hydrant') {
      g.fillStyle = '#a32626'; g.beginPath(); g.arc(x, y, 4, 0, TAU); g.fill();
      g.fillStyle = '#d04a3a'; g.beginPath(); g.arc(x - 1, y - 1, 2.4, 0, TAU); g.fill();
    } else if (p.type === 'bench') {
      g.save(); g.translate(x, y); g.rotate(p.a);
      g.fillStyle = '#4a3826'; g.fillRect(-11, -3, 22, 6);
      g.fillStyle = '#5f4931'; g.fillRect(-11, -3, 22, 2);
      g.restore();
    } else if (p.type === 'news') {
      g.fillStyle = '#375a86'; g.fillRect(x - 4, y - 5, 8, 10);
      g.fillStyle = '#6d9ad0'; g.fillRect(x - 3, y - 4, 6, 3);
    } else if (p.type === 'crate') {
      g.fillStyle = '#4a3f30'; g.fillRect(x - 5, y - 5, 10, 10);
      g.strokeStyle = '#2c251b'; g.lineWidth = 1; g.strokeRect(x - 5, y - 5, 10, 10);
    } else {
      g.fillStyle = '#1c1d22'; g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill();
      g.fillStyle = '#2f3038'; g.beginPath(); g.arc(x - 1, y - 1, 3, 0, TAU); g.fill();
    }
  }
  _drawLamp(g, l) {
    const warm = l.c === 0;
    const col = warm ? '255,176,92' : '110,220,255';
    g.save();
    g.globalCompositeOperation = 'lighter';
    const grd = g.createRadialGradient(l.x, l.y, 2, l.x, l.y, 96);
    grd.addColorStop(0, `rgba(${col},0.20)`);
    grd.addColorStop(0.45, `rgba(${col},0.07)`);
    grd.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = grd;
    g.beginPath(); g.arc(l.x, l.y, 96, 0, TAU); g.fill();
    g.restore();
    g.fillStyle = '#16171c';
    g.beginPath(); g.arc(l.x, l.y, 5, 0, TAU); g.fill();
    g.fillStyle = '#0a0b0f';
    g.fillRect(l.x - 1.5, l.y - 1.5, 3, 3);
    g.fillStyle = warm ? '#ffd9a0' : '#c8f6ff';
    g.beginPath(); g.arc(l.x - 1, l.y - 1, 1.8, 0, TAU); g.fill();
  }
  _drawGraffiti(g, x, y, rng) {
    g.save(); g.translate(x, y); g.rotate((rng() - 0.5) * 0.8);
    g.strokeStyle = rng() < 0.5 ? 'rgba(255,60,160,0.35)' : 'rgba(80,230,255,0.3)';
    g.lineWidth = 2.2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-10, 2);
    for (let i = 0; i < 4; i++) g.lineTo(-10 + i * 7, (rng() - 0.5) * 8);
    g.stroke();
    g.restore();
  }

  /* ---------------- minimap ---------------- */
  _buildMap() {
    const scale = 1024 / this.size;
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 1024;
    const g = c.getContext('2d');
    g.fillStyle = '#0b0c11'; g.fillRect(0, 0, 1024, 1024);
    for (const b of this.blocks) {
      g.fillStyle = b.type === 'park' ? '#1d3d2b' : b.type === 'parking' ? '#1a1c24' : '#20232c';
      g.fillRect(b.x * scale, b.y * scale, b.w * scale, b.h * scale);
    }
    // building footprints
    for (const b of this.buildings) {
      g.fillStyle = '#2b2f3a';
      g.fillRect(b.x * scale, b.y * scale, b.w * scale, b.h * scale);
      g.strokeStyle = 'rgba(120,130,150,0.28)';
      g.lineWidth = 0.7;
      g.strokeRect(b.x * scale, b.y * scale, b.w * scale, b.h * scale);
    }
    g.fillStyle = '#4a5062';
    for (const x of this.xRoads) g.fillRect((x - ROAD_HALF) * scale, 0, ROAD_HALF * 2 * scale, 1024);
    for (const y of this.yRoads) g.fillRect(0, (y - ROAD_HALF) * scale, 1024, ROAD_HALF * 2 * scale);
    g.fillStyle = 'rgba(222,200,120,0.4)';
    for (const x of this.xRoads) g.fillRect(x * scale - 0.6, 0, 1.2, 1024);
    for (const y of this.yRoads) g.fillRect(0, y * scale - 0.6, 1024, 1.2);
    this.mapCanvas = c;
    this.mapScale = scale;
  }
}
