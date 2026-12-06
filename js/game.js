/* ============================================================
   GTA 2 — Top-Down Mayhem
   game.js : state, entities, simulation, missions, render, UI
   ============================================================ */
import {
  TAU, clamp, lerp, dist, dist2, rand, randInt, choice,
  angleLerp, angleDiff, Input, Sound, World,
} from './core.js';

/* ---------------- DOM ---------------- */
const $ = (id) => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d');
const hud = $('hud');
const startScreen = $('startScreen');
const pauseScreen = $('pauseScreen');
const deathScreen = $('deathScreen');
const victoryScreen = $('victoryScreen');
const mapScreen = $('mapScreen');
const miniCanvas = $('minimap');
const miniCtx = miniCanvas.getContext('2d');
const mapCanvasEl = $('mapCanvas');
const mapCtx = mapCanvasEl.getContext('2d');
const touchRoot = $('touch');

let W = innerWidth, H = innerHeight;
let DPR = Math.min(devicePixelRatio || 1, 1.5);
function resize() {
  W = innerWidth; H = innerHeight;
  DPR = Math.min(devicePixelRatio || 1, 1.5);
  canvas.width = Math.floor(W * DPR);
  canvas.height = Math.floor(H * DPR);
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
}
resize();
addEventListener('resize', resize);

const world = new World(1999);
const input = new Input(canvas);
const sound = new Sound();
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

/* ---------------- definitions ---------------- */
const WEAPONS = [
  { id: 'pistol', name: 'PISTOL', dmg: 26, rate: 0.27, spread: 0.012, range: 880, pellets: 1, shake: 1.4 },
  { id: 'smg', name: 'SMG', dmg: 14, rate: 0.075, spread: 0.055, range: 800, pellets: 1, shake: 1.0 },
  { id: 'shotgun', name: 'SHOTGUN', dmg: 12, rate: 0.85, spread: 0.17, range: 500, pellets: 7, shake: 5.0 },
];
const CAR_TYPES = {
  sport: { name: 'SPORT', len: 56, wid: 27, radius: 24, maxSpeed: 440, accel: 570, brake: 520, steer: 3.0, grip: 8.6, hp: 120, colors: ['#d1263d', '#2f9ad6', '#e6b83a', '#8a3fd1', '#e8e8ee', '#25b37a'] },
  sedan: { name: 'SEDAN', len: 56, wid: 27, radius: 24, maxSpeed: 345, accel: 390, brake: 500, steer: 2.65, grip: 7.6, hp: 150, colors: ['#6b7280', '#8c3b3b', '#3b5b8c', '#7a6a3a', '#5a4a6e', '#d8d8de'] },
  taxi: { name: 'TAXI', len: 57, wid: 27, radius: 24, maxSpeed: 355, accel: 405, brake: 500, steer: 2.7, grip: 7.6, hp: 150, colors: ['#e2b52e'] },
  muscle: { name: 'MUSCLE', len: 60, wid: 29, radius: 25, maxSpeed: 470, accel: 640, brake: 540, steer: 2.95, grip: 7.0, hp: 145, colors: ['#1f1f26', '#8f1f2a', '#2d4f7a', '#c26a1f'] },
  van: { name: 'VAN', len: 64, wid: 30, radius: 27, maxSpeed: 305, accel: 335, brake: 480, steer: 2.4, grip: 7.0, hp: 195, colors: ['#d8d8de', '#4a5a6e', '#6a3a2a', '#3a6a4a'] },
  truck: { name: 'TRUCK', len: 76, wid: 34, radius: 30, maxSpeed: 265, accel: 300, brake: 440, steer: 2.1, grip: 6.8, hp: 290, colors: ['#3a4a5e', '#6a3a2a', '#2f3a2f'] },
  police: { name: 'POLICE', len: 58, wid: 28, radius: 25, maxSpeed: 425, accel: 550, brake: 560, steer: 3.0, grip: 8.2, hp: 220, colors: ['#e9edf4'] },
};
const SHIRTS = ['#b64545', '#3d6ea8', '#4f8a5c', '#8a6b3d', '#7a4f8a', '#c2c2c8', '#2f2f38', '#a8653d'];
const PANTS = ['#24242c', '#2d3a4f', '#3d3327', '#2c2c30', '#4a3a4a'];
const SKINS = ['#c99a72', '#a97450', '#7a4f33', '#e0b48c', '#8c5e3e', '#5e3a26'];
const MISSIONS = [
  { type: 'courier', title: 'DEAD DROP', time: 95, reward: 1500, objective: 'Reach the drop points' },
  { type: 'rampage', title: 'WRECKING CREW', time: 90, reward: 2500, objective: 'Destroy 6 vehicles' },
  { type: 'hit', title: 'THE HIT', time: 120, reward: 3000, objective: 'Kill the marked target' },
  { type: 'steal', title: 'GRAND THEFT AUTO', time: 110, reward: 4000, objective: 'Steal the marked car' },
  { type: 'kingpin', title: 'KINGPIN', time: 150, reward: 10000, objective: 'Take out the boss' },
];

/* ---------------- state ---------------- */
const game = {
  mode: 'menu', time: 0, wanted: 0, sinceCrime: 0, decayTimer: 0, copTimer: 4,
  missionCooldown: 0, jobsDone: 0, fireCool: 0, bannerTimer: 0, deathTimer: 0,
  victoryTimer: 0, victoryPending: false, victoryShown: false, introTimer: 0,
  lightning: 18, flash: 0, spawnTimer: 2, promptText: '', lastDistrict: '',
  pausedFrom: 'playing', touchHint: false, deathLoss: 0, hurtFlash: 0,
};
let player = null;
let cars = [], peds = [], cops = [], bullets = [], particles = [], decals = [], pickups = [], floaters = [], phones = [];
let mission = null;
const camera = { x: 2048, y: 2048, zoom: 1, shake: 0, sx: 0, sy: 0 };
const rain = [];
for (let i = 0; i < 150; i++) rain.push({ x: Math.random(), y: Math.random(), len: 8 + Math.random() * 16, sp: 0.55 + Math.random() * 0.7, a: 0.05 + Math.random() * 0.14 });
let hudTimer = 0;

const clampWorld = (v) => clamp(v, 20, world.size - 20);
const screenToWorld = (sx, sy) => ({
  x: (sx - W / 2) / camera.zoom + camera.x,
  y: (sy - H / 2) / camera.zoom + camera.y,
});
const worldToScreen = (x, y) => ({
  x: (x - camera.x) * camera.zoom + W / 2 + camera.sx,
  y: (y - camera.y) * camera.zoom + H / 2 + camera.sy,
});
const activeCars = () => cars.filter((c) => !c.wrecked);

/* ---------------- entity creation ---------------- */
function makeCar(x, y, angle, type, opts = {}) {
  const def = CAR_TYPES[type] || CAR_TYPES.sedan;
  const c = {
    x, y, angle, vx: 0, vy: 0, speed: 0, def, type,
    color: opts.color || choice(def.colors),
    health: opts.health || def.hp, maxHealth: opts.health || def.hp,
    driver: opts.driver || null, ai: opts.ai || null, police: !!opts.police,
    wrecked: false, burning: 0, fireTick: 0, mission: !!opts.mission,
    shootTimer: rand(0.5, 1.6), siren: 0, skidTimer: 0, stuck: 0,
    retreat: false, cruise: rand(70, 135), parked: !!opts.parked,
  };
  cars.push(c);
  return c;
}

function makePlayer(x, y) {
  return {
    x, y, vx: 0, vy: 0, facing: 0, aim: 0, health: 100, armor: 0,
    cash: 0, score: 0, weapon: 0, ammo: [120, 90, 12], car: null,
    walk: 0, radius: 9, dead: false,
  };
}

function makePed(x, y, block, opts = {}) {
  const route = block ? world.sidewalkRoute(block) : null;
  const p = {
    x, y, vx: 0, vy: 0, angle: rand(TAU), health: opts.health || 30,
    maxHealth: opts.health || 30,
    speed: opts.speed || rand(24, 40), route, ri: route ? randInt(0, 3) : 0,
    state: opts.flee ? 'flee' : 'walk', fleeTimer: opts.flee ? 4 : 0,
    panicX: opts.panicX ?? x, panicY: opts.panicY ?? y,
    walk: rand(TAU), shirt: choice(SHIRTS), pants: choice(PANTS), skin: choice(SKINS),
    dead: false, target: !!opts.target, missionTarget: !!opts.target, name: opts.name || '',
  };
  peds.push(p);
  return p;
}

function makeCop(x, y, type = 'cop', opts = {}) {
  const c = {
    x, y, vx: 0, vy: 0, angle: rand(TAU), walk: rand(TAU),
    health: opts.health || (type === 'boss' ? 360 : type === 'thug' ? 75 : 70),
    maxHealth: opts.health || (type === 'boss' ? 360 : type === 'thug' ? 75 : 70),
    dead: false, type, cooldown: rand(0.4, 1.3), strafeDir: Math.random() < 0.5 ? -1 : 1,
    retreat: false, missionMob: !!opts.missionMob, boss: !!opts.boss,
    skin: choice(SKINS),
  };
  cops.push(c);
  return c;
}

function setupPhones() {
  const normals = world.blocks.filter((b) => b.type === 'normal');
  const picks = [normals[Math.floor(normals.length * 0.17)], normals[Math.floor(normals.length * 0.5)], normals[Math.floor(normals.length * 0.83)]];
  phones = picks.filter(Boolean).map((b) => ({ x: b.x + 8, y: b.y + b.h * 0.5, block: b, pulse: rand(TAU) }));
}

function spawnTraffic(n) {
  for (let i = 0; i < n; i++) {
    const s = world.randomTrafficSpawn();
    if (dist(s.x, s.y, player ? player.x : 0, player ? player.y : 0) < 110) continue;
    const types = ['sedan', 'sedan', 'sedan', 'taxi', 'sport', 'muscle', 'van', 'truck'];
    makeCar(s.x, s.y, s.angle, choice(types), {
      driver: 'ai', ai: { ix: s.ix, iy: s.iy, nx: s.nx, ny: s.ny, dir: s.dir },
    });
  }
}

function spawnParked(n) {
  for (let i = 0; i < n; i++) {
    const s = world.randomParkedSpot();
    let ok = true;
    for (const c of cars) if (dist(c.x, c.y, s.x, s.y) < 65) { ok = false; break; }
    if (!ok) continue;
    makeCar(s.x, s.y, s.angle, choice(['sedan', 'sport', 'van', 'muscle', 'taxi']), { parked: true });
  }
}

function spawnPeds(n) {
  for (let i = 0; i < n; i++) {
    const s = world.randomSidewalkPoint();
    makePed(s.x, s.y, s.block);
  }
}

function spawnPickup(type, x, y, amount) {
  pickups.push({ type, x, y, active: true, timer: 0, amount: amount || 0, pulse: rand(TAU) });
}

function spawnPickups(n) {
  const types = ['health', 'armor', 'ammo', 'cash', 'cash', 'cash', 'shotgun'];
  for (let i = 0; i < n; i++) {
    const s = world.randomSidewalkPoint();
    spawnPickup(choice(types), s.x, s.y);
  }
}

/* ---------------- reset ---------------- */
function resetGame() {
  cars = []; peds = []; cops = []; bullets = []; particles = []; decals = [];
  pickups = []; floaters = []; mission = null;
  Object.assign(game, {
    wanted: 0, sinceCrime: 0, decayTimer: 0, copTimer: 4, missionCooldown: 0,
    jobsDone: 0, fireCool: 0, bannerTimer: 0, deathTimer: 0, victoryTimer: 0,
    victoryPending: false, victoryShown: false, introTimer: 7, lightning: 18,
    flash: 0, spawnTimer: 1.5, promptText: '', deathLoss: 0,
  });
  setupPhones();
  const ph = phones[0];
  const b = ph.block;
  player = makePlayer(ph.x + 2, ph.y + 52);
  const res = world.resolveCircle(player.x, player.y, 9);
  player.x = res.x; player.y = res.y;
  // a nice ride waiting at the curb
  makeCar(b.x - 28, ph.y + 4, -Math.PI / 2, 'sport', { parked: true });
  spawnTraffic(30);
  spawnParked(12);
  spawnPeds(52);
  spawnPickups(16);
  camera.x = player.x; camera.y = player.y; camera.zoom = 1; camera.shake = 0;
  game.time = 0;
}

/* ---------------- notification helpers ---------------- */
let toastTimer = 0;
function clearToasts() {
  const box = $('toasts');
  if (box) box.replaceChildren();
}
function toast(text, kind = '') {
  const box = $('toasts');
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.textContent = text;
  box.appendChild(el);
  while (box.children.length > 3) box.removeChild(box.firstChild);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .4s'; setTimeout(() => el.remove(), 420); }, 2300);
}
function showBanner(text, kind = '') {
  const el = $('bigBanner');
  el.textContent = text;
  el.className = 'big-banner show ' + kind;
  game.bannerTimer = 1.9;
}
function floater(x, y, text, color = '#fff') {
  floaters.push({ x, y, text, color, life: 1.2, maxLife: 1.2 });
}

/* ---------------- combat helpers ---------------- */
function sparks(x, y, n = 6, color = '#ffd27a') {
  for (let i = 0; i < n; i++) {
    const a = rand(TAU), sp = rand(40, 220);
    particles.push({ type: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.18, 0.5), maxLife: 0.5, size: rand(1, 2.6), color });
  }
}
function blood(x, y, n = 8) {
  for (let i = 0; i < n; i++) {
    const a = rand(TAU), sp = rand(20, 150);
    particles.push({ type: 'blood', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.35, 0.8), maxLife: 0.8, size: rand(1.5, 4.2), color: '#a3131e' });
  }
}
function smoke(x, y, n = 1, color = '70,72,82') {
  for (let i = 0; i < n; i++) {
    particles.push({
      type: 'smoke', x: x + rand(-8, 8), y: y + rand(-8, 8), vx: rand(-22, 22), vy: rand(-32, 4),
      life: rand(0.9, 2.2), maxLife: 2.2, size: rand(6, 14), grow: rand(10, 24), color,
    });
  }
}
function explosionFX(x, y) {
  sound.explosion();
  camera.shake = Math.max(camera.shake, 22);
  for (let i = 0; i < 26; i++) {
    const a = rand(TAU), sp = rand(40, 330);
    particles.push({ type: 'fire', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.25, 0.8), maxLife: 0.8, size: rand(4, 14), color: choice(['255,180,60', '255,110,40', '255,230,150']) });
  }
  smoke(x, y, 18, '52,52,60');
  sparks(x, y, 26, '#ffb347');
  for (let i = 0; i < 10; i++) {
    const a = rand(TAU), sp = rand(60, 260);
    particles.push({ type: 'debris', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.5, 1.1), maxLife: 1.1, size: rand(2, 5), rot: rand(TAU), vr: rand(-9, 9), color: '#26262e' });
  }
  particles.push({ type: 'ring', x, y, vx: 0, vy: 0, life: 0.5, maxLife: 0.5, size: 10, color: '255,180,80' });
  decals.push({ type: 'scorch', x, y, r: 46, a: 0.65, life: 999 });
}
function panicPeds(x, y, radius) {
  for (const p of peds) {
    if (p.dead) continue;
    if (dist(p.x, p.y, x, y) < radius) {
      p.state = 'flee'; p.fleeTimer = rand(2.5, 5.5); p.panicX = x; p.panicY = y;
    }
  }
}
function crime(n) {
  const prev = game.wanted;
  game.wanted = clamp(game.wanted + n, 0, 5);
  game.sinceCrime = 0; game.decayTimer = 0;
  if (prev === 0 && game.wanted > 0) game.copTimer = Math.min(game.copTimer, 0.7);
  else if (game.wanted >= 3) game.copTimer = Math.min(game.copTimer, 1.2);
  sound.alert();
}

/* ---------------- damage ---------------- */
function hurtPlayer(amount, source) {
  if (game.mode !== 'playing' || !player || player.dead) return;
  let dmg = amount;
  if (player.armor > 0) {
    const absorbed = Math.min(player.armor, dmg * 0.72);
    player.armor -= absorbed; dmg -= absorbed;
  }
  player.health -= dmg;
  sound.hurt();
  camera.shake = Math.max(camera.shake, 5);
  game.hurtFlash = Math.min(1, (game.hurtFlash || 0) + 0.45);
  blood(player.x + rand(-5, 5), player.y + rand(-5, 5), 4);
  if (player.health <= 0) killPlayer();
}

function killPlayer() {
  if (game.mode !== 'playing') return;
  player.dead = true;
  game.mode = 'dead';
  game.deathTimer = 4.2;
  game.deathLoss = Math.min(player.cash, 500);
  sound.tone(160, 0.6, 'sawtooth', 0.2, -120);
  if (mission) failMission('YOU GOT WASTED');
  if (player.car) { player.car.driver = null; player.car = null; }
  sound.engineStop();
  $('deathSub').textContent = choice([
    'THE CITY CHEWED YOU UP AND SPAT YOU OUT',
    'ANOTHER BODY FOR THE NIGHT SHIFT',
    'THE STREETS ALWAYS WIN',
  ]);
  $('deathCash').textContent = '-$' + game.deathLoss;
  deathScreen.classList.remove('hidden');
  hud.classList.add('hidden');
  sound.sirenUpdate(false);
  $('prompt').classList.add('hidden');
}

function respawn() {
  deathScreen.classList.add('hidden');
  hud.classList.remove('hidden');
  const s = world.spawnSafe();
  player.x = s.player.x; player.y = s.player.y;
  player.vx = 0; player.vy = 0; player.health = 100; player.armor = 0;
  player.car = null; player.dead = false;
  player.cash = Math.max(0, player.cash - game.deathLoss);
  game.wanted = 0; game.sinceCrime = 0; game.decayTimer = 0;
  game.copTimer = 5;
  cops = [];
  for (const c of cars) { if (c.police) c.retreat = true; }
  camera.x = player.x; camera.y = player.y; camera.zoom = 1;
  game.mode = 'playing';
  toast('RELEASED FROM THE HOSPITAL', 'bad');
  showBanner('BACK ON THE STREETS', '');
}

function hurtPed(p, dmg, byPlayer) {
  if (p.dead) return;
  p.health -= dmg;
  blood(p.x, p.y, 5);
  if (p.state !== 'flee') { p.state = 'flee'; p.fleeTimer = 3.5; p.panicX = player.x; p.panicY = player.y; }
  if (p.health <= 0) killPed(p, byPlayer);
}
function killPed(p, byPlayer) {
  if (p.dead) return;
  p.dead = true;
  blood(p.x, p.y, 12);
  decals.push({ type: 'blood', x: p.x, y: p.y, r: rand(11, 20), a: 0.55, life: 999 });
  if (byPlayer) {
    player.score += 15;
    crime(1);
    if (Math.random() < 0.24) spawnPickup('cash', p.x, p.y, randInt(60, 240));
    floater(p.x, p.y - 12, '+15', '#ffd27a');
  }
  if (mission && mission.target === p) completeMission();
}
function hurtCop(c, dmg, byPlayer) {
  if (c.dead) return;
  c.health -= dmg;
  blood(c.x, c.y, 4);
  if (c.health <= 0) killCop(c, byPlayer);
}
function killCop(c, byPlayer) {
  if (c.dead) return;
  c.dead = true;
  blood(c.x, c.y, 12);
  decals.push({ type: 'blood', x: c.x, y: c.y, r: rand(10, 18), a: 0.5, life: 999 });
  if (byPlayer) {
    player.score += c.type === 'boss' ? 300 : c.type === 'cop' ? 50 : 25;
    if (c.type === 'cop') crime(2);
    if (Math.random() < 0.5) spawnPickup('ammo', c.x, c.y);
    floater(c.x, c.y - 12, '+' + (c.type === 'boss' ? 300 : 50), '#ffd27a');
  }
  if (mission && mission.target === c) completeMission();
}

function damageCar(car, amount, byPlayer) {
  if (car.wrecked) return;
  car.health -= amount;
  if (car.health <= 0) explodeCar(car, byPlayer);
}
function explodeCar(car, byPlayer) {
  if (car.wrecked) return;
  car.wrecked = true; car.health = 0; car.burning = 7; car.vx = 0; car.vy = 0; car.speed = 0;
  explosionFX(car.x, car.y);
  for (const p of peds) if (!p.dead && dist(p.x, p.y, car.x, car.y) < 130) hurtPed(p, 90, byPlayer);
  for (const c of cops) if (!c.dead && dist(c.x, c.y, car.x, car.y) < 140) hurtCop(c, 110, byPlayer);
  for (const other of cars) {
    if (other !== car && !other.wrecked && dist(other.x, other.y, car.x, car.y) < 115) damageCar(other, 55, byPlayer);
  }
  if (!player.car && dist(player.x, player.y, car.x, car.y) < 130) hurtPlayer(55);
  if (car === player.car) killPlayer();
  if (byPlayer) {
    player.score += 100;
    crime(car.police ? 2 : 1);
    floater(car.x, car.y - 16, '+100', '#ffd27a');
  }
  if (mission && mission.type === 'rampage') {
    mission.count++;
    if (mission.count >= mission.required) completeMission();
  }
  if (mission && mission.type === 'steal' && mission.car === car) failMission('THE RIDE WAS DESTROYED');
  if (car.police) {
    makeCop(car.x + 22, car.y + 12, 'cop');
    makeCop(car.x - 22, car.y - 12, 'cop');
  }
}

/* ---------------- vehicle physics & AI ---------------- */
function driveCar(car, dt) {
  if (car.wrecked) return;
  const ax = input.axis();
  const throttle = -ax.y;
  const steer = ax.x;
  const handbrake = input.down('Space');
  const def = car.def;
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  const rx = -fy, ry = fx;
  let fwd = car.vx * fx + car.vy * fy;
  let lat = car.vx * rx + car.vy * ry;
  if (throttle > 0.05) fwd += def.accel * dt * (1 - clamp(fwd / def.maxSpeed, 0, 1));
  else if (throttle < -0.05) {
    if (fwd > 15) fwd -= def.brake * dt;
    else fwd -= def.accel * 0.5 * dt;
  }
  fwd *= 1 - (Math.abs(throttle) < 0.05 ? 1.15 : 0.32) * dt;
  fwd = clamp(fwd, -def.maxSpeed * 0.42, def.maxSpeed);
  lat *= Math.exp(-(handbrake ? 2.0 : def.grip) * dt);
  const steerScale = clamp(Math.abs(fwd) / 95, 0, 1);
  car.angle += steer * def.steer * dt * steerScale * Math.sign(fwd || 1) * (handbrake ? 1.35 : 1);
  const nfx = Math.cos(car.angle), nfy = Math.sin(car.angle);
  const nrx = -nfy, nry = nfx;
  car.vx = nfx * fwd + nrx * lat;
  car.vy = nfy * fwd + nry * lat;
  if (handbrake) { car.vx *= Math.exp(-0.9 * dt); car.vy *= Math.exp(-0.9 * dt); }
  car.speed = fwd;
  moveCar(car, dt);
  if (handbrake && Math.abs(fwd) > 70) {
    car.skidTimer -= dt;
    if (car.skidTimer <= 0) {
      car.skidTimer = 0.035;
      const l = def.len / 2 - 9, w = def.wid / 2 - 2;
      for (const side of [-1, 1]) {
        const wx = car.x - nfx * l + nrx * side * w;
        const wy = car.y - nfy * l + nry * side * w;
        decals.push({ type: 'skid', x: wx, y: wy, r: 2.6, a: 0.45, life: 6 });
      }
    }
  }
}

function moveCar(car, dt) {
  const nx = car.x + car.vx * dt, ny = car.y + car.vy * dt;
  const res = world.resolveCircle(nx, ny, car.def.radius * 0.78);
  if (res.hit) {
    const vn = car.vx * res.nx + car.vy * res.ny;
    if (vn < 0) {
      car.vx -= 1.55 * vn * res.nx;
      car.vy -= 1.55 * vn * res.ny;
      car.vx *= 0.58; car.vy *= 0.58;
      const impact = Math.abs(vn);
      if (impact > 105) {
        damageCar(car, impact * 0.07, car === (player && player.car));
        camera.shake = Math.max(camera.shake, Math.min(impact * 0.04, 12));
        sparks(car.x + res.nx * car.def.radius, car.y + res.ny * car.def.radius, 6, '#ffb347');
        sound.hit();
      }
    }
  }
  car.x = clamp(res.x, 20, world.size - 20);
  car.y = clamp(res.y, 20, world.size - 20);
  car.speed = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
}

function chooseNextNode(car) {
  const ai = car.ai;
  const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  let options = [];
  for (let d = 0; d < 4; d++) {
    const nx = ai.ix + dirs[d][0], ny = ai.iy + dirs[d][1];
    if (nx < 0 || ny < 0 || nx >= world.xRoads.length || ny >= world.yRoads.length) continue;
    if (d === (ai.dir + 2) % 4) continue;
    options.push({ d, dx: dirs[d][0], dy: dirs[d][1] });
  }
  if (!options.length) {
    for (let d = 0; d < 4; d++) {
      const nx = ai.ix + dirs[d][0], ny = ai.iy + dirs[d][1];
      if (nx < 0 || ny < 0 || nx >= world.xRoads.length || ny >= world.yRoads.length) continue;
      options.push({ d, dx: dirs[d][0], dy: dirs[d][1] });
    }
  }
  if (!options.length) return;
  const straight = options.find((o) => o.d === ai.dir);
  const pick = straight && Math.random() < 0.58 ? straight : choice(options);
  ai.nx = ai.ix + pick.dx; ai.ny = ai.iy + pick.dy; ai.dir = pick.d;
}

function carAhead(car) {
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  for (const o of cars) {
    if (o === car || o.wrecked) continue;
    const dx = o.x - car.x, dy = o.y - car.y;
    const d = Math.hypot(dx, dy);
    if (d > 118) continue;
    const ahead = dx * fx + dy * fy;
    const side = Math.abs(dx * -fy + dy * fx);
    if (ahead > 0 && side < 34) return true;
  }
  return false;
}

function updateTrafficCar(car, dt) {
  const ai = car.ai;
  const target = world.lanePoint(ai.nx, ai.ny, ai.dir);
  const dx = target.x - car.x, dy = target.y - car.y;
  if (Math.hypot(dx, dy) < 30) {
    ai.ix = ai.nx; ai.iy = ai.ny;
    chooseNextNode(car);
    return;
  }
  const desired = Math.atan2(dy, dx);
  const diff = angleDiff(car.angle, desired);
  car.angle += clamp(diff, -3.8 * dt, 3.8 * dt);
  let targetSpeed = car.cruise;
  if (carAhead(car)) targetSpeed *= 0.06;
  if (player && !player.car && dist(car.x, car.y, player.x, player.y) < 95) targetSpeed *= 0.25;
  car.speed += clamp(targetSpeed - car.speed, -520 * dt, 260 * dt);
  car.vx = Math.cos(car.angle) * car.speed;
  car.vy = Math.sin(car.angle) * car.speed;
  moveCar(car, dt);
}

function updateCopCar(car, dt) {
  if (car.retreat || game.wanted === 0) {
    const away = Math.atan2(car.y - player.y, car.x - player.x);
    car.angle = angleLerp(car.angle, away, 2.2 * dt);
    car.speed += clamp(300 - car.speed, -400 * dt, 240 * dt);
    car.vx = Math.cos(car.angle) * car.speed;
    car.vy = Math.sin(car.angle) * car.speed;
    moveCar(car, dt);
    if (dist(car.x, car.y, player.x, player.y) > 1400) car.remove = true;
    return;
  }
  const d = dist(car.x, car.y, player.x, player.y);
  const desired = Math.atan2(player.y - car.y, player.x - car.x);
  let steerBias = 0;
  if (carAhead(car)) steerBias = (Math.sin(game.time * 2 + car.x * 0.01) > 0 ? 1 : -1) * 0.55;
  const diff = angleDiff(car.angle, desired + steerBias);
  car.angle += clamp(diff, -4.2 * dt, 4.2 * dt);
  let targetSpeed = d > 280 ? 370 : d > 130 ? 210 : 70;
  if (carAhead(car)) targetSpeed = Math.min(targetSpeed, 55);
  car.speed += clamp(targetSpeed - car.speed, -500 * dt, 330 * dt);
  car.vx = Math.cos(car.angle) * car.speed;
  car.vy = Math.sin(car.angle) * car.speed;
  moveCar(car, dt);
  car.shootTimer -= dt;
  if (d < 370 && car.shootTimer <= 0) {
    const los = !world.lineBlocked(car.x, car.y, player.x, player.y).hit;
    if (los) {
      car.shootTimer = rand(0.9, 1.4);
      enemyShoot({ x: car.x, y: car.y, type: 'copcar' }, 0.42);
    }
  }
}

function updateWreck(car, dt) {
  if (car.burning > 0) {
    car.burning -= dt;
    car.fireTick -= dt;
    if (car.fireTick <= 0) {
      car.fireTick = 0.09;
      const a = rand(TAU), r = rand(0, 12);
      particles.push({
        type: 'fire', x: car.x + Math.cos(a) * r, y: car.y + Math.sin(a) * r,
        vx: rand(-15, 15), vy: rand(-45, -10), life: rand(0.3, 0.7), maxLife: 0.7,
        size: rand(4, 11), color: choice(['255,150,40', '255,90,30', '255,210,120']),
      });
      if (Math.random() < 0.4) smoke(car.x, car.y - 8, 1, '38,38,46');
    }
  }
}

function updateCars(dt, ambient) {
  for (const car of cars) {
    if (car.remove) continue;
    if (car.wrecked) { updateWreck(car, dt); continue; }
    if (player && car === player.car) continue;
    if (car.police && car.ai && !ambient) { updateCopCar(car, dt); continue; }
    if (car.ai) { updateTrafficCar(car, dt); continue; }
    if (!car.driver) {
      if (Math.abs(car.vx) + Math.abs(car.vy) > 1) {
        car.vx *= Math.exp(-6 * dt); car.vy *= Math.exp(-6 * dt);
        moveCar(car, dt);
      }
    }
  }
  if (!ambient) {
    collideCars(dt);
    runOverChecks(dt);
  }
  for (let i = cars.length - 1; i >= 0; i--) {
    const c = cars[i];
    if (c.remove) { cars.splice(i, 1); continue; }
    if (c === (player && player.car) || c.police || c.mission) continue;
    const d = player ? dist(c.x, c.y, player.x, player.y) : 0;
    if (c.wrecked && c.burning <= 0 && d > 900) cars.splice(i, 1);
    else if (c.ai && d > 3100) cars.splice(i, 1);
    else if (!c.ai && !c.driver && !c.mission && d > 1500) cars.splice(i, 1);
  }
}

function collideCars(dt) {
  for (let i = 0; i < cars.length; i++) {
    const a = cars[i];
    if (a.wrecked || a.remove) continue;
    for (let j = i + 1; j < cars.length; j++) {
      const b = cars[j];
      if (b.wrecked || b.remove) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2v = dx * dx + dy * dy;
      const min = (a.def.radius + b.def.radius) * 0.8;
      if (d2v > min * min || d2v < 0.0001) continue;
      const d = Math.sqrt(d2v);
      const nx = dx / d, ny = dy / d;
      const overlap = min - d;
      a.x -= nx * overlap * 0.5; a.y -= ny * overlap * 0.5;
      b.x += nx * overlap * 0.5; b.y += ny * overlap * 0.5;
      const rvx = a.vx - b.vx, rvy = a.vy - b.vy;
      const vn = rvx * nx + rvy * ny;
      if (vn < 0) {
        const imp = vn * 0.62;
        a.vx -= imp * nx; a.vy -= imp * ny;
        b.vx += imp * nx; b.vy += imp * ny;
        const impact = Math.abs(vn);
        if (impact > 95) {
          const aPlayer = player && a === player.car, bPlayer = player && b === player.car;
          damageCar(a, impact * 0.055, bPlayer);
          damageCar(b, impact * 0.055, aPlayer);
          camera.shake = Math.max(camera.shake, Math.min(impact * 0.03, 10));
          sparks((a.x + b.x) / 2, (a.y + b.y) / 2, 5, '#ffcf7a');
          sound.hit();
        }
      }
      if (a.ai) a.speed = a.vx * Math.cos(a.angle) + a.vy * Math.sin(a.angle);
      if (b.ai) b.speed = b.vx * Math.cos(b.angle) + b.vy * Math.sin(b.angle);
    }
  }
}

function runOverChecks(dt) {
  for (const car of cars) {
    if (car.wrecked) continue;
    const sp = Math.abs(car.speed);
    if (sp < 45) continue;
    const rr = car.def.radius * 0.78;
    for (const p of peds) {
      if (!p.dead && dist(car.x, car.y, p.x, p.y) < rr + 7) {
        killPed(p, car === player.car);
        car.speed *= 0.92;
        camera.shake = Math.max(camera.shake, 4);
      }
    }
    for (const c of cops) {
      if (!c.dead && dist(car.x, car.y, c.x, c.y) < rr + 8) hurtCop(c, 80, car === player.car);
    }
    if (player && !player.car && sp > 55 && dist(car.x, car.y, player.x, player.y) < rr + 9) {
      hurtPlayer(sp * 0.085);
      const a = Math.atan2(player.y - car.y, player.x - car.x);
      player.vx = Math.cos(a) * 260;
      player.vy = Math.sin(a) * 260;
      camera.shake = Math.max(camera.shake, 8);
    }
  }
}

/* ---------------- pedestrians & police ---------------- */
function updatePeds(dt, ambient) {
  if (player && peds.length > 72) {
    for (let i = peds.length - 1; i >= 0 && peds.length > 64; i--) {
      const p = peds[i];
      if (p.missionTarget) continue;
      if (dist(p.x, p.y, player.x, player.y) > 1800) peds.splice(i, 1);
    }
  }
  for (let i = peds.length - 1; i >= 0; i--) {
    const p = peds[i];
    if (p.dead) { peds.splice(i, 1); continue; }
    let moved = false;
    if (p.state === 'flee') {
      p.fleeTimer -= dt;
      if (p.fleeTimer <= 0) p.state = 'walk';
      else {
        const a = Math.atan2(p.y - p.panicY, p.x - p.panicX);
        p.x += Math.cos(a) * 120 * dt;
        p.y += Math.sin(a) * 120 * dt;
        p.angle = a; p.walk += dt * 14; moved = true;
      }
    }
    if (!moved && p.route) {
      const t = p.route[p.ri];
      const dx = t.x - p.x, dy = t.y - p.y;
      if (Math.hypot(dx, dy) < 8) p.ri = (p.ri + 1) % 4;
      else {
        const a = Math.atan2(dy, dx);
        p.x += Math.cos(a) * p.speed * dt;
        p.y += Math.sin(a) * p.speed * dt;
        p.angle = a; p.walk += dt * 7;
      }
    }
    const res = world.resolveCircle(p.x, p.y, 6);
    p.x = clamp(res.x, 10, world.size - 10);
    p.y = clamp(res.y, 10, world.size - 10);
  }
}

function updateCops(dt) {
  for (let i = cops.length - 1; i >= 0; i--) {
    const c = cops[i];
    if (c.dead) { cops.splice(i, 1); continue; }
    const d = dist(c.x, c.y, player.x, player.y);
    if (c.type === 'cop' && game.wanted === 0) {
      const a = Math.atan2(c.y - player.y, c.x - player.x);
      c.x += Math.cos(a) * 130 * dt; c.y += Math.sin(a) * 130 * dt;
      c.angle = a; c.walk += dt * 10;
      if (d > 1200) cops.splice(i, 1);
      continue;
    }
    const los = !world.lineBlocked(c.x, c.y, player.x, player.y).hit;
    const a = Math.atan2(player.y - c.y, player.x - c.x);
    const speed = c.type === 'boss' ? 115 : c.type === 'thug' ? 130 : 148;
    if (d > 170 || !los) {
      c.x += Math.cos(a) * speed * dt;
      c.y += Math.sin(a) * speed * dt;
      c.walk += dt * 10;
    } else if (d < 135) {
      const sa = a + Math.PI / 2 * c.strafeDir;
      c.x += Math.cos(sa) * 72 * dt;
      c.y += Math.sin(sa) * 72 * dt;
      c.walk += dt * 8;
    }
    const res = world.resolveCircle(c.x, c.y, 8);
    c.x = clamp(res.x, 12, world.size - 12);
    c.y = clamp(res.y, 12, world.size - 12);
    c.angle = angleLerp(c.angle, a, 8 * dt);
    c.cooldown -= dt;
    if (d < 355 && los && c.cooldown <= 0) {
      c.cooldown = c.type === 'boss' ? 0.55 : c.type === 'thug' ? 0.95 : 0.85;
      enemyShoot(c, c.type === 'boss' ? 0.7 : c.type === 'thug' ? 0.42 : 0.48);
    }
  }
}

function enemyShoot(src, accuracy) {
  const a = Math.atan2(player.y - src.y, player.x - src.x) + rand(-0.1, 0.1);
  const range = 430;
  const ex = src.x + Math.cos(a) * range, ey = src.y + Math.sin(a) * range;
  const wall = world.lineBlocked(src.x, src.y, ex, ey);
  const t = wall.hit ? wall.t : 1;
  bullets.push({
    x1: src.x + Math.cos(a) * 14, y1: src.y + Math.sin(a) * 14,
    x2: src.x + (ex - src.x) * t, y2: src.y + (ey - src.y) * t,
    life: 0.09, maxLife: 0.09, color: '#ff8a5c', width: 1.5,
  });
  particles.push({ type: 'flash', x: src.x + Math.cos(a) * 16, y: src.y + Math.sin(a) * 16, life: 0.05, maxLife: 0.05, size: 11, color: '255,200,140' });
  sound.gun('pistol');
  if (!(wall.hit && wall.t < 0.94) && Math.random() < accuracy) {
    hurtPlayer(src.type === 'boss' ? 14 : src.type === 'thug' ? 8 : 6);
  }
}

/* ---------------- player & shooting ---------------- */
function updatePlayer(dt) {
  if (player.car) {
    driveCar(player.car, dt);
    player.x = player.car.x; player.y = player.car.y;
    player.facing = player.car.angle;
  } else {
    const ax = input.axis();
    const sprint = input.down('Space') && !isTouch;
    const spd = sprint ? 250 : 160;
    if (ax.x || ax.y) {
      player.vx = lerp(player.vx, ax.x * spd, clamp(15 * dt, 0, 1));
      player.vy = lerp(player.vy, ax.y * spd, clamp(15 * dt, 0, 1));
      player.facing = Math.atan2(ax.y, ax.x);
      player.walk += dt * (sprint ? 14 : 9);
    } else {
      player.vx *= Math.exp(-11 * dt);
      player.vy *= Math.exp(-11 * dt);
    }
    const nx = player.x + player.vx * dt;
    const ny = player.y + player.vy * dt;
    const res = world.resolveCircle(nx, ny, 9);
    if (res.hit) { player.vx *= 0.2; player.vy *= 0.2; }
    player.x = clamp(res.x, 12, world.size - 12);
    player.y = clamp(res.y, 12, world.size - 12);
    // gentle push out of cars
    for (const c of cars) {
      if (c.wrecked) continue;
      const d = dist(player.x, player.y, c.x, c.y);
      const min = c.def.radius * 0.8 + 8;
      if (d < min && d > 0.001) {
        const push = (min - d) / d;
        player.x += (player.x - c.x) * push;
        player.y += (player.y - c.y) * push;
      }
    }
  }
  updateAim();
  if ((input.mouse.down || input.touchFire) && game.mode === 'playing') tryShoot();
}

function updateAim() {
  const base = player.car || player;
  if (input.touchAim.active) {
    player.aim = Math.atan2(input.touchAim.y, input.touchAim.x);
  } else if (isTouch && input.touchFire) {
    const t = findAutoTarget();
    if (t) player.aim = Math.atan2(t.y - base.y, t.x - base.x);
  } else {
    const m = screenToWorld(input.mouse.x, input.mouse.y);
    player.aim = Math.atan2(m.y - base.y, m.x - base.x);
  }
}

function findAutoTarget() {
  const base = player.car || player;
  let best = null, bd = 620;
  for (const c of cops) {
    if (c.dead) continue;
    const d = dist(base.x, base.y, c.x, c.y);
    if (d < bd) { bd = d; best = c; }
  }
  if (best) return best;
  for (const p of peds) {
    if (p.dead) continue;
    const d = dist(base.x, base.y, p.x, p.y);
    if (d < Math.min(bd, 440)) { bd = d; best = p; }
  }
  return best;
}

function rayCircle(ox, oy, dx, dy, obj, range, rad) {
  const t = (obj.x - ox) * dx + (obj.y - oy) * dy;
  if (t < 0 || t > range) return -1;
  const px = ox + dx * t, py = oy + dy * t;
  return dist2(px, py, obj.x, obj.y) < rad * rad ? t : -1;
}

function tryShoot() {
  if (game.fireCool > 0 || !player) return;
  const w = WEAPONS[player.weapon];
  if (player.ammo[player.weapon] <= 0) {
    if ((game.dryCool || 0) <= 0) { toast('OUT OF AMMO', 'bad'); sound.ui(); game.dryCool = 1.2; }
    return;
  }
  game.fireCool = w.rate;
  player.ammo[player.weapon]--;
  const inCar = !!player.car;
  const base = inCar ? player.car : player;
  const ox = base.x + Math.cos(player.aim) * (inCar ? player.car.def.len / 2 + 7 : 14);
  const oy = base.y + Math.sin(player.aim) * (inCar ? player.car.def.len / 2 + 7 : 14);
  let hitAny = false;
  for (let pellet = 0; pellet < w.pellets; pellet++) {
    const a = player.aim + (Math.random() - 0.5) * w.spread * 2;
    const dx = Math.cos(a), dy = Math.sin(a);
    const wall = world.lineBlocked(ox, oy, ox + dx * w.range, oy + dy * w.range);
    let bestT = w.range * (wall.hit ? wall.t : 1);
    let best = null, kind = '';
    for (const car of cars) {
      if (car === player.car || car.wrecked) continue;
      const t = rayCircle(ox, oy, dx, dy, car, bestT, car.def.radius * 0.82);
      if (t >= 0 && t < bestT) { bestT = t; best = car; kind = 'car'; }
    }
    for (const p of peds) {
      if (p.dead) continue;
      const t = rayCircle(ox, oy, dx, dy, p, bestT, 10);
      if (t >= 0 && t < bestT) { bestT = t; best = p; kind = 'ped'; }
    }
    for (const c of cops) {
      if (c.dead) continue;
      const t = rayCircle(ox, oy, dx, dy, c, bestT, 11);
      if (t >= 0 && t < bestT) { bestT = t; best = c; kind = 'cop'; }
    }
    if (best) {
      if (kind === 'car') damageCar(best, w.dmg, true);
      else if (kind === 'ped') hurtPed(best, w.dmg, true);
      else hurtCop(best, w.dmg, true);
      hitAny = true;
    }
    const ex = ox + dx * bestT, ey = oy + dy * bestT;
    bullets.push({ x1: ox, y1: oy, x2: ex, y2: ey, life: 0.07, maxLife: 0.07, color: '#ffe0a0', width: w.id === 'shotgun' ? 2 : 1.5 });
    sparks(ex, ey, w.id === 'shotgun' ? 4 : 2, kind === 'ped' || kind === 'cop' ? '#b31822' : '#ffd27a');
  }
  particles.push({ type: 'flash', x: ox, y: oy, life: 0.06, maxLife: 0.06, size: w.id === 'shotgun' ? 22 : 14, color: '255,220,150' });
  sound.gun(w.id);
  camera.shake = Math.max(camera.shake, w.shake);
  panicPeds(ox, oy, w.id === 'shotgun' ? 430 : 300);
  if (hitAny) sound.hit();
}

/* ---------------- projectiles / particles / pickups ---------------- */
function updateBullets(dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    bullets[i].life -= dt;
    if (bullets[i].life <= 0) bullets.splice(i, 1);
  }
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    if (p.type === 'ring') { p.size += 260 * dt; continue; }
    if (p.type === 'flash') continue;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.type === 'smoke') { p.size += (p.grow || 12) * dt; p.vx *= Math.exp(-1.4 * dt); p.vy *= Math.exp(-1.4 * dt); }
    else if (p.type === 'fire') { p.vx *= Math.exp(-2.6 * dt); p.vy *= Math.exp(-2.6 * dt); p.size *= Math.exp(-1.2 * dt); }
    else if (p.type === 'debris') { p.rot += (p.vr || 0) * dt; p.vx *= Math.exp(-3 * dt); p.vy *= Math.exp(-3 * dt); }
    else { p.vx *= Math.exp(-5 * dt); p.vy *= Math.exp(-5 * dt); }
  }
  for (let i = decals.length - 1; i >= 0; i--) {
    if (decals[i].life < 900) {
      decals[i].life -= dt;
      if (decals[i].life <= 0) decals.splice(i, 1);
    }
  }
  if (particles.length > 700) particles.splice(0, particles.length - 700);
  if (decals.length > 320) decals.splice(0, decals.length - 320);
}
function updateFloaters(dt) {
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.life -= dt; f.y -= 24 * dt;
    if (f.life <= 0) floaters.splice(i, 1);
  }
}

function updatePickups(dt) {
  for (const pk of pickups) {
    if (!pk.active) {
      pk.timer -= dt;
      if (pk.timer <= 0) pk.active = true;
      continue;
    }
    pk.pulse += dt * 3;
    const reach = player.car ? 36 : 26;
    if (dist(player.x, player.y, pk.x, pk.y) > reach) continue;
    let take = true;
    if (pk.type === 'health') {
      if (player.health >= 100) take = false;
      else { player.health = Math.min(100, player.health + 35); floater(pk.x, pk.y - 10, '+35 HEALTH', '#66ff9c'); sound.pickup(); }
    } else if (pk.type === 'armor') {
      if (player.armor >= 100) take = false;
      else { player.armor = Math.min(100, player.armor + 50); floater(pk.x, pk.y - 10, '+50 ARMOR', '#41e8ff'); sound.pickup(); }
    } else if (pk.type === 'ammo') {
      player.ammo[0] += 18; player.ammo[1] += 45; player.ammo[2] += 4;
      floater(pk.x, pk.y - 10, '+AMMO', '#ffc24b'); sound.pickup();
    } else if (pk.type === 'cash') {
      const amount = pk.amount || randInt(50, 300);
      player.cash += amount; player.score += amount;
      floater(pk.x, pk.y - 10, '+$' + amount, '#66ff9c'); sound.cash();
    } else if (pk.type === 'shotgun') {
      player.ammo[2] += 14; player.weapon = 2;
      floater(pk.x, pk.y - 10, 'SHOTGUN', '#ff9d5c'); sound.pickup();
    }
    if (take) { pk.active = false; pk.timer = 26; }
  }
}

/* ---------------- interaction ---------------- */
function interact() {
  if (game.mode !== 'playing') return;
  if (player.car) { exitCar(); return; }
  let phone = null;
  for (const ph of phones) {
    if (dist(player.x, player.y, ph.x, ph.y) < 52) { phone = ph; break; }
  }
  if (phone && !mission && game.missionCooldown <= 0) { startMission(); return; }
  let best = null, bd = 82;
  for (const c of cars) {
    if (c.wrecked) continue;
    const d = dist(player.x, player.y, c.x, c.y);
    if (d < bd) { bd = d; best = c; }
  }
  if (best) { enterCar(best); return; }
  if (phone) {
    if (mission) toast('FINISH THE JOB FIRST', 'bad');
    else toast('THE LINE IS BUSY...', '');
  }
}

function enterCar(car) {
  if (car.wrecked) return;
  if (car.ai || car.driver === 'ai') {
    const block = world.blockAt(car.x, car.y) || world.blocks[0];
    makePed(car.x + 22, car.y + 6, block, { flee: true, panicX: player.x, panicY: player.y });
    if (car.police) crime(1);
    car.ai = null;
    toast('RIDE JACKED', 'gold');
  } else {
    toast(car.def.name + ' ACQUIRED', 'good');
  }
  player.car = car;
  car.driver = 'player';
  car.parked = false;
  sound.engineStart();
  sound.ui();
}

function exitCar() {
  const car = player.car;
  if (!car) return;
  const a = car.angle;
  const offsets = [
    [0, -car.def.wid / 2 - 16], [0, car.def.wid / 2 + 16],
    [-car.def.len / 2 - 16, 0], [car.def.len / 2 + 16, 0],
  ];
  for (const [ox, oy] of offsets) {
    const wx = car.x + Math.cos(a) * ox - Math.sin(a) * oy;
    const wy = car.y + Math.sin(a) * ox + Math.cos(a) * oy;
    if (!world.pointInBuilding(wx, wy)) { player.x = wx; player.y = wy; break; }
  }
  player.car = null;
  car.driver = null;
  car.vx = 0; car.vy = 0; car.speed = 0;
  sound.engineStop();
  sound.ui();
}

/* ---------------- wanted / police ---------------- */
function updateWanted(dt) {
  game.sinceCrime += dt;
  if (game.sinceCrime > 14 && game.wanted > 0) {
    game.decayTimer += dt;
    if (game.decayTimer > 5.5) {
      game.wanted--;
      game.decayTimer = 0;
      if (game.wanted === 0) {
        toast('YOU LOST THE COPS', 'good');
        for (const c of cars) if (c.police) c.retreat = true;
      } else toast('WANTED LEVEL DROPPED', 'gold');
    }
  } else game.decayTimer = 0;
}

function updateCopSpawns(dt) {
  game.copTimer -= dt;
  const units = cops.filter((c) => !c.dead && c.type === 'cop').length +
    cars.filter((c) => c.police && c.ai && !c.wrecked).length;
  if (game.wanted > 0 && units < game.wanted * 2 && game.copTimer <= 0) {
    const batch = game.wanted >= 4 ? 2 : 1;
    game.copTimer = game.wanted >= 4 ? 1.5 : game.wanted >= 2 ? 2.2 : 3.0;
    for (let k = 0; k < batch; k++) {
      const s = world.randomRoadPointFarFrom(player.x, player.y, 430, 980);
      if (game.wanted >= 2 && Math.random() < 0.5) makeCop(s.x, s.y, 'cop');
      else makeCar(s.x, s.y, s.angle, 'police', {
        driver: 'ai', police: true, health: 220,
        ai: { ix: s.ix, iy: s.iy, nx: s.nx, ny: s.ny, dir: s.dir },
      });
    }
  }
}

function nearbySidewalk(px, py, minD = 200, maxD = 1100) {
  const candidates = world.blocks.filter((b) => {
    const d = dist(b.x + b.w / 2, b.y + b.h / 2, px, py);
    return d > minD && d < maxD;
  });
  const b = candidates.length ? choice(candidates) : choice(world.blocks);
  const side = randInt(0, 3);
  let x, y;
  if (side === 0) { x = b.x + 8 + Math.random() * (b.w - 16); y = b.y + 8; }
  else if (side === 1) { x = b.x + b.w - 8; y = b.y + 8 + Math.random() * (b.h - 16); }
  else if (side === 2) { x = b.x + 8 + Math.random() * (b.w - 16); y = b.y + b.h - 8; }
  else { x = b.x + 8; y = b.y + 8 + Math.random() * (b.h - 16); }
  return { x, y, block: b };
}

function maintainWorld(dt) {
  game.spawnTimer -= dt;
  if (game.spawnTimer > 0) return;
  game.spawnTimer = 1.8;
  const traffic = cars.filter((c) => c.ai && !c.police && !c.mission && !c.wrecked).length;
  if (traffic < 28) {
    const s = world.randomRoadPointFarFrom(player.x, player.y, 850, 1700);
    makeCar(s.x, s.y, s.angle, choice(['sedan', 'sedan', 'taxi', 'sport', 'van', 'muscle']), {
      driver: 'ai', ai: { ix: s.ix, iy: s.iy, nx: s.nx, ny: s.ny, dir: s.dir },
    });
  }
  const parked = cars.filter((c) => !c.ai && !c.driver && !c.police && !c.mission && !c.wrecked).length;
  if (parked < 10) {
    const s = world.randomParkedSpot();
    if (dist(s.x, s.y, player.x, player.y) > 320) makeCar(s.x, s.y, s.angle, choice(['sedan', 'sport', 'van', 'muscle', 'taxi']), { parked: true });
  }
  if (peds.length < 46) {
    const s = nearbySidewalk(player.x, player.y, 260, 1000);
    makePed(s.x, s.y, s.block);
  }
  if (pickups.filter((p) => p.active).length < 11) {
    const s = nearbySidewalk(player.x, player.y, 250, 1100);
    spawnPickup(choice(['health', 'armor', 'ammo', 'cash', 'cash', 'shotgun']), s.x, s.y);
  }
}

/* ---------------- missions ---------------- */
function startMission() {
  if (mission || game.missionCooldown > 0) return;
  const idx = game.jobsDone < MISSIONS.length ? game.jobsDone : randInt(1, 3);
  const def = MISSIONS[idx];
  mission = {
    type: def.type, title: def.title, reward: def.reward, timer: def.time, maxTime: def.time,
    objective: def.objective, marker: null, stage: '', count: 0, required: 0,
    target: null, car: null, garage: null, checkpoints: [], cpIndex: 0,
  };
  if (def.type === 'courier') {
    const cps = [];
    let px = player.x, py = player.y;
    for (let i = 0; i < 4; i++) {
      let p = null;
      for (let t = 0; t < 50; t++) {
        p = world.randomRoadPointFarFrom(px, py, 360, 1250);
        if (cps.every((c) => dist(c.x, c.y, p.x, p.y) > 260)) break;
      }
      cps.push({ x: p.x, y: p.y });
      px = p.x; py = p.y;
    }
    mission.checkpoints = cps;
    mission.marker = cps[0];
    mission.objective = 'Drop 1 of 4';
  } else if (def.type === 'rampage') {
    mission.required = 6;
    mission.objective = '0 / 6 vehicles wrecked';
    player.ammo[1] += 120;
    player.weapon = 1;
  } else if (def.type === 'hit') {
    const s = nearbySidewalk(player.x, player.y, 600, 1500);
    const target = makePed(s.x, s.y, s.block, { target: true, health: 220, flee: true, speed: 46, panicX: player.x, panicY: player.y, name: 'TARGET' });
    mission.target = target;
    mission.marker = { x: target.x, y: target.y };
    for (let i = 0; i < 2; i++) {
      const t = nearbySidewalk(s.x, s.y, 60, 220);
      makeCop(t.x, t.y, 'thug', { missionMob: true });
    }
    mission.objective = 'Kill the target';
  } else if (def.type === 'steal') {
    const s = world.randomRoadPointFarFrom(player.x, player.y, 280, 720);
    const car = makeCar(s.x, s.y, s.angle, 'sport', { color: '#ff2d8a', parked: true, mission: true });
    mission.car = car;
    mission.marker = { x: car.x, y: car.y };
    mission.stage = 'steal';
    mission.objective = 'Steal the marked car';
    const g = world.randomRoadPointFarFrom(car.x, car.y, 900, 1700);
    mission.garage = { x: g.x, y: g.y };
  } else if (def.type === 'kingpin') {
    const s = nearbySidewalk(player.x, player.y, 900, 1700);
    const boss = makeCop(s.x, s.y, 'boss', { missionMob: true, boss: true, health: 360 });
    mission.target = boss;
    mission.marker = { x: boss.x, y: boss.y };
    for (let i = 0; i < 4; i++) {
      const t = nearbySidewalk(s.x, s.y, 70, 260);
      makeCop(t.x, t.y, 'thug', { missionMob: true });
    }
    mission.objective = 'Take out the boss';
  }
  clearToasts();
  toast('JOB STARTED — ' + def.title, 'gold');
  sound.alert();
}

function updateMission(dt) {
  if (!mission) return;
  mission.timer -= dt;
  if (mission.timer <= 0) { failMission('OUT OF TIME'); return; }
  if (mission.type === 'courier') {
    const m = mission.marker;
    if (m && dist(player.x, player.y, m.x, m.y) < 74) {
      mission.cpIndex++;
      if (mission.cpIndex >= mission.checkpoints.length) { completeMission(); return; }
      mission.marker = mission.checkpoints[mission.cpIndex];
      mission.objective = 'Drop ' + (mission.cpIndex + 1) + ' of ' + mission.checkpoints.length;
      sound.pickup();
      toast('DROP ' + mission.cpIndex + ' CLEARED', 'good');
      floater(player.x, player.y - 24, 'CHECKPOINT', '#ffc24b');
    }
  } else if (mission.type === 'rampage') {
    mission.objective = mission.count + ' / ' + mission.required + ' vehicles wrecked';
  } else if (mission.type === 'hit' || mission.type === 'kingpin') {
    if (mission.target && !mission.target.dead) {
      mission.marker = { x: mission.target.x, y: mission.target.y };
    }
  } else if (mission.type === 'steal') {
    if (mission.stage === 'steal') {
      if (!mission.car || mission.car.wrecked) { failMission('THE RIDE WAS DESTROYED'); return; }
      mission.marker = { x: mission.car.x, y: mission.car.y };
      if (player.car === mission.car) {
        mission.stage = 'deliver';
        mission.marker = mission.garage;
        mission.objective = 'Deliver the car to the garage';
        toast('NOW DELIVER IT', 'gold');
        sound.pickup();
      }
    } else {
      if (!mission.car || mission.car.wrecked) { failMission('THE RIDE WAS DESTROYED'); return; }
      mission.marker = mission.garage;
      if (player.car === mission.car && dist(player.x, player.y, mission.garage.x, mission.garage.y) < 88) {
        completeMission(); return;
      }
    }
  }
}

function missionDistance() {
  if (!mission || !mission.marker) return 0;
  return Math.round(dist(player.x, player.y, mission.marker.x, mission.marker.y) / 10);
}

function clearMissionMobs() {
  cops = cops.filter((c) => !c.missionMob);
  peds = peds.filter((p) => !p.missionTarget);
}

function completeMission() {
  if (!mission) return;
  const m = mission;
  player.cash += m.reward;
  player.score += m.reward;
  game.jobsDone++;
  if (m.car) m.car.mission = false;
  clearMissionMobs();
  mission = null;
  game.missionCooldown = 2.6;
  sound.success();
  showBanner('JOB COMPLETE', 'good');
  toast('+$' + m.reward + ' — ' + m.title, 'gold');
  floater(player.x, player.y - 28, '+$' + m.reward, '#66ff9c');
  if (game.jobsDone >= MISSIONS.length && !game.victoryShown) {
    game.victoryPending = true;
    game.victoryTimer = 2.4;
  }
}

function failMission(reason) {
  if (!mission) return;
  const m = mission;
  if (m.car) m.car.mission = false;
  clearMissionMobs();
  mission = null;
  game.missionCooldown = 2.2;
  sound.fail();
  showBanner('JOB FAILED', 'bad');
  toast(reason, 'bad');
}

/* ---------------- screens ---------------- */
function pauseGame() {
  if (game.mode !== 'playing') return;
  game.mode = 'paused';
  $('pauseCash').textContent = '$' + player.cash.toLocaleString('en-US');
  $('pauseScore').textContent = player.score.toLocaleString('en-US');
  $('pauseJobs').textContent = game.jobsDone;
  $('pauseWanted').textContent = game.wanted > 0 ? '★'.repeat(game.wanted) : '—';
  pauseScreen.classList.remove('hidden');
  hud.classList.add('hidden');
  input.keys.clear();
  sound.engineStop();
  sound.sirenUpdate(false);
}
function resumeGame() {
  if (game.mode !== 'paused') return;
  game.mode = 'playing';
  pauseScreen.classList.add('hidden');
  hud.classList.remove('hidden');
  input.keys.clear();
  if (player.car) sound.engineStart();
}
function openMap() {
  if (game.mode !== 'playing') return;
  game.mode = 'map';
  drawFullMap();
  mapScreen.classList.remove('hidden');
  hud.classList.add('hidden');
  sound.engineStop();
  sound.sirenUpdate(false);
}
function closeMap() {
  if (game.mode !== 'map') return;
  game.mode = 'playing';
  mapScreen.classList.add('hidden');
  hud.classList.remove('hidden');
  if (player.car) sound.engineStart();
}
function showVictory() {
  game.victoryPending = false;
  game.victoryShown = true;
  game.mode = 'victory';
  $('victoryStats').innerHTML =
    '<div><span>JOBS</span><b>' + game.jobsDone + '</b></div>' +
    '<div><span>SCORE</span><b>' + player.score.toLocaleString('en-US') + '</b></div>' +
    '<div><span>CASH</span><b>$' + player.cash.toLocaleString('en-US') + '</b></div>';
  victoryScreen.classList.remove('hidden');
  hud.classList.add('hidden');
  sound.success();
  sound.engineStop();
  sound.sirenUpdate(false);
}
function keepPlaying() {
  victoryScreen.classList.add('hidden');
  hud.classList.remove('hidden');
  game.mode = 'playing';
  toast('THE PAYPHONES ARE STILL RINGING', 'gold');
}

/* ---------------- input actions ---------------- */
function selectWeapon(i) {
  if (i < 0 || i >= WEAPONS.length || !player) return;
  if (player.weapon === i) return;
  player.weapon = i;
  sound.ui();
}
function cycleWeapon(dir) {
  if (!player) return;
  player.weapon = (player.weapon + (dir > 0 ? 1 : 2)) % 3;
  sound.ui();
}
function handleInput() {
  if (!player) return;
  if (game.mode === 'menu') {
    if (input.hit('Enter') || input.hit('Space')) startGame();
    return;
  }
  if (game.mode === 'playing') {
    if (input.hit('Escape') || input.hit('KeyP')) { pauseGame(); return; }
    if (input.hit('KeyM')) { openMap(); return; }
    if (input.hit('KeyE') || input.touchEnter) interact();
    if (input.hit('Digit1')) selectWeapon(0);
    if (input.hit('Digit2')) selectWeapon(1);
    if (input.hit('Digit3')) selectWeapon(2);
    if (input.wheel) cycleWeapon(input.wheel);
    if (input.touchSwap) cycleWeapon(1);
  } else if (game.mode === 'paused') {
    if (input.hit('Escape') || input.hit('KeyP')) resumeGame();
  } else if (game.mode === 'map') {
    if (input.hit('KeyM') || input.hit('Escape')) closeMap();
  } else if (game.mode === 'dead') {
    if (input.hit('Enter')) game.deathTimer = 0;
  }
}

/* ---------------- update loop ---------------- */
function updateCamera(dt, menu) {
  let tx, ty, tz;
  if (menu) {
    tx = world.size * 0.5 + Math.sin(game.time * 0.05) * 950;
    ty = world.size * 0.5 + Math.cos(game.time * 0.037) * 750;
    tz = 0.68;
  } else {
    const ent = player.car || player;
    tx = ent.x + ent.vx * 0.22;
    ty = ent.y + ent.vy * 0.22;
    const sp = player.car ? Math.abs(player.car.speed) : 0;
    tz = player.car ? clamp(1.0 - sp / 2600, 0.78, 0.98) : 1.04;
  }
  const k = 1 - Math.exp(-6 * dt);
  camera.x = lerp(camera.x, tx, k);
  camera.y = lerp(camera.y, ty, k);
  camera.zoom = lerp(camera.zoom, tz, 1 - Math.exp(-3 * dt));
  const hw = W / (2 * camera.zoom), hh = H / (2 * camera.zoom);
  camera.x = world.size > hw * 2 ? clamp(camera.x, hw, world.size - hw) : world.size / 2;
  camera.y = world.size > hh * 2 ? clamp(camera.y, hh, world.size - hh) : world.size / 2;
  camera.shake *= Math.exp(-7 * dt);
  camera.sx = (Math.random() - 0.5) * camera.shake;
  camera.sy = (Math.random() - 0.5) * camera.shake;
}

function updateAmbient(dt) {
  updateCars(dt, true);
  updatePeds(dt, true);
  updateParticles(dt);
  updateFloaters(dt);
}

function updatePlaying(dt) {
  game.fireCool = Math.max(0, game.fireCool - dt);
  game.hurtFlash = Math.max(0, (game.hurtFlash || 0) - dt * 1.6);
  game.dryCool = Math.max(0, (game.dryCool || 0) - dt);
  game.missionCooldown = Math.max(0, game.missionCooldown - dt);
  updatePlayer(dt);
  updateCars(dt, false);
  updatePeds(dt, false);
  updateCops(dt);
  updateBullets(dt);
  updateParticles(dt);
  updateFloaters(dt);
  updatePickups(dt);
  updateMission(dt);
  updateWanted(dt);
  updateCopSpawns(dt);
  maintainWorld(dt);
  game.lightning -= dt;
  if (game.lightning <= 0) {
    game.lightning = rand(20, 42);
    game.flash = 0.18;
    sound.noise(0.8, 0.16, 140, 0.6, 'lowpass', 40);
  }
  if (game.flash > 0) game.flash -= dt;
  if (game.victoryPending) {
    game.victoryTimer -= dt;
    if (game.victoryTimer <= 0) showVictory();
  }
  const sirens = cars.filter((c) => c.police && !c.wrecked && !c.retreat);
  let near = 9999;
  for (const c of sirens) near = Math.min(near, dist(c.x, c.y, player.x, player.y));
  sound.sirenUpdate(game.wanted > 0 && sirens.length > 0, 1 - clamp(near / 1200, 0, 1), game.time);
  if (player.car) sound.engineUpdate(player.car.speed, -input.axis().y, true);
  if (game.bannerTimer > 0) {
    game.bannerTimer -= dt;
    if (game.bannerTimer <= 0) $('bigBanner').className = 'big-banner';
  }
}

function update(dt) {
  game.time += dt;
  if (game.mode === 'menu') { updateAmbient(dt); updateCamera(dt, true); return; }
  if (game.mode === 'paused' || game.mode === 'map' || game.mode === 'victory') { updateCamera(dt, false); return; }
  if (game.mode === 'dead') {
    game.deathTimer -= dt;
    updateParticles(dt);
    updateFloaters(dt);
    updateCamera(dt, false);
    if (game.deathTimer <= 0) respawn();
    return;
  }
  updatePlaying(dt);
  updateCamera(dt, false);
}

/* ============================================================
   RENDER
   ============================================================ */
function shade(hex, f) {
  if (!hex || !hex.startsWith('#')) return hex;
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  r = clamp(Math.round(r * f), 0, 255);
  g = clamp(Math.round(g * f), 0, 255);
  b = clamp(Math.round(b * f), 0, 255);
  return `rgb(${r},${g},${b})`;
}
function rr(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function onScreen(x, y, m = 140) {
  const p = worldToScreen(x, y);
  return p.x > -m && p.x < W + m && p.y > -m && p.y < H + m;
}

function render(dt) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = '#05060a';
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.translate(W / 2 + camera.sx, H / 2 + camera.sy);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  drawCity();

  if (game.mode === 'menu') {
    drawDecals();
    drawCars();
    drawPeds();
    drawCops();
    drawParticles();
  } else {
    drawDecals();
    drawPickups();
    drawMarkers();
    drawPhones();
    drawCars();
    drawPeds();
    drawCops();
    drawPlayer();
    drawBullets();
    drawParticles();
    drawFloaters();
    drawHeadlights();
  }
  ctx.restore();

  drawRain(dt);
  if (game.flash > 0) {
    ctx.fillStyle = `rgba(200,225,255,${game.flash * 0.55})`;
    ctx.fillRect(0, 0, W, H);
  }
  drawDamageOverlay();
  if (game.mode === 'playing') {
    drawReticle();
    drawOffscreenArrow();
  }
  hudTimer -= dt;
  if (hudTimer <= 0) {
    hudTimer = 0.06;
    updateHUD();
  }
}

function drawCity() {
  const viewW = W / camera.zoom, viewH = H / camera.zoom;
  const x0 = camera.x - viewW / 2, x1 = camera.x + viewW / 2;
  const y0 = camera.y - viewH / 2, y1 = camera.y + viewH / 2;
  const cs = world.chunkSize;
  const max = Math.ceil(world.size / cs) - 1;
  const c0 = clamp(Math.floor(x0 / cs), 0, max);
  const c1 = clamp(Math.floor(x1 / cs), 0, max);
  const r0 = clamp(Math.floor(y0 / cs), 0, max);
  const r1 = clamp(Math.floor(y1 / cs), 0, max);
  for (let cy = r0; cy <= r1; cy++) {
    for (let cx = c0; cx <= c1; cx++) {
      ctx.drawImage(world.getChunk(cx, cy), cx * cs, cy * cs);
    }
  }
}

function drawDecals() {
  for (const d of decals) {
    if (!onScreen(d.x, d.y, 90)) continue;
    if (d.type === 'blood') {
      ctx.save();
      ctx.globalAlpha = clamp(d.life / 3, 0, 1) * d.a;
      ctx.fillStyle = '#5e0a12';
      ctx.beginPath(); ctx.ellipse(d.x, d.y, d.r, d.r * 0.62, 0.5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#8a1019';
      ctx.beginPath(); ctx.ellipse(d.x - d.r * 0.2, d.y - d.r * 0.1, d.r * 0.45, d.r * 0.3, 0.2, 0, TAU); ctx.fill();
      ctx.restore();
    } else if (d.type === 'skid') {
      ctx.save();
      ctx.globalAlpha = clamp(d.life / 3, 0, 1) * d.a;
      ctx.fillStyle = '#0a0a0d';
      ctx.beginPath(); ctx.ellipse(d.x, d.y, d.r, d.r * 1.8, 0, 0, TAU); ctx.fill();
      ctx.restore();
    } else if (d.type === 'scorch') {
      ctx.save();
      const g = ctx.createRadialGradient(d.x, d.y, 3, d.x, d.y, d.r);
      g.addColorStop(0, `rgba(5,5,7,${d.a})`);
      g.addColorStop(0.65, `rgba(10,9,10,${d.a * 0.7})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }
}

/* ---------------- vehicles ---------------- */
function drawCars() {
  for (const car of cars) {
    if (car.remove) continue;
    if (!onScreen(car.x, car.y, 120)) continue;
    drawCar(car);
  }
}

function drawCar(car) {
  const d = car.def, L = d.len, Wd = d.wid;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  rr(ctx, -L / 2 + 4, -Wd / 2 + 6, L, Wd, 8); ctx.fill();

  if (car.wrecked) {
    ctx.fillStyle = '#1a1a1f';
    rr(ctx, -L / 2, -Wd / 2, L, Wd, 6); ctx.fill();
    ctx.strokeStyle = '#0b0b0e'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#101014';
    rr(ctx, -L * 0.2, -Wd / 2 + 4, L * 0.5, Wd - 8, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(255,120,50,0.35)'; ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-L * 0.3 + i * 9, -Wd * 0.3);
      ctx.lineTo(-L * 0.1 + i * 7, Wd * 0.2);
      ctx.stroke();
    }
    if (car.burning > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 42);
      g.addColorStop(0, 'rgba(255,170,60,0.35)');
      g.addColorStop(1, 'rgba(255,90,20,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 42, 0, TAU); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  // wheels
  ctx.fillStyle = '#0a0b0f';
  ctx.fillRect(-L / 2 + 8, -Wd / 2 - 1.5, 12, 4);
  ctx.fillRect(-L / 2 + 8, Wd / 2 - 2.5, 12, 4);
  ctx.fillRect(L / 2 - 19, -Wd / 2 - 1.5, 12, 4);
  ctx.fillRect(L / 2 - 19, Wd / 2 - 2.5, 12, 4);

  // body
  const bodyG = ctx.createLinearGradient(0, -Wd / 2, 0, Wd / 2);
  bodyG.addColorStop(0, shade(car.color, 1.18));
  bodyG.addColorStop(0.45, car.color);
  bodyG.addColorStop(1, shade(car.color, 0.62));
  ctx.fillStyle = bodyG;
  rr(ctx, -L / 2, -Wd / 2, L, Wd, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();

  // side highlight
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  rr(ctx, -L / 2 + 3, -Wd / 2 + 2, L - 6, 3, 1.5); ctx.fill();

  if (car.type === 'truck') {
    ctx.fillStyle = shade(car.color, 0.7);
    rr(ctx, -L / 2 + 2, -Wd / 2 + 3, L * 0.62, Wd - 6, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(-L / 2 + 2 + i * (L * 0.62 / 4), -Wd / 2 + 4); ctx.lineTo(-L / 2 + 2 + i * (L * 0.62 / 4), Wd / 2 - 4); ctx.stroke();
    }
    ctx.fillStyle = shade(car.color, 1.05);
    rr(ctx, L * 0.12, -Wd / 2 + 2, L * 0.36, Wd - 4, 4); ctx.fill();
  } else if (car.type === 'van') {
    ctx.fillStyle = shade(car.color, 0.82);
    rr(ctx, -L * 0.22, -Wd / 2 + 3, L * 0.58, Wd - 6, 3); ctx.fill();
  }

  // cabin / roof
  const roof = ctx.createLinearGradient(-L * 0.2, 0, L * 0.28, 0);
  roof.addColorStop(0, shade(car.color, 0.5));
  roof.addColorStop(1, shade(car.color, 0.72));
  ctx.fillStyle = roof;
  rr(ctx, -L * 0.18, -Wd / 2 + 4, L * 0.44, Wd - 8, 4); ctx.fill();

  // windshields
  ctx.fillStyle = 'rgba(120,190,220,0.38)';
  rr(ctx, L * 0.13, -Wd / 2 + 5, L * 0.1, Wd - 10, 2); ctx.fill();
  ctx.fillStyle = 'rgba(110,170,200,0.26)';
  rr(ctx, -L * 0.27, -Wd / 2 + 5, L * 0.07, Wd - 10, 2); ctx.fill();
  ctx.strokeStyle = 'rgba(220,250,255,0.22)'; ctx.lineWidth = 1;
  ctx.strokeRect(L * 0.14, -Wd / 2 + 6, L * 0.08, Wd - 12);

  // racing stripes
  if (car.type === 'sport' || car.type === 'muscle') {
    ctx.fillStyle = 'rgba(245,245,250,0.35)';
    ctx.fillRect(-L / 2 + 4, -2.5, L - 8, 1.8);
    ctx.fillRect(-L / 2 + 4, 1.2, L - 8, 1.8);
  }
  // taxi sign
  if (car.type === 'taxi') {
    ctx.fillStyle = '#f4e2a0';
    ctx.fillRect(-3, -5, 7, 10);
    ctx.fillStyle = '#2a210b'; ctx.font = 'bold 4px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('TAXI', 0.5, 0.5);
  }
  // police livery & lights
  if (car.police) {
    ctx.fillStyle = '#1c3f8f';
    ctx.fillRect(-L / 2 + 4, -Wd / 2 + 1, L - 8, 4);
    ctx.fillRect(-L / 2 + 4, Wd / 2 - 5, L - 8, 4);
    const phase = Math.sin(game.time * 12) > 0;
    ctx.fillStyle = phase ? '#ff2d55' : '#2f7bff';
    rr(ctx, -7, -5, 14, 10, 2); ctx.fill();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
    g.addColorStop(0, phase ? 'rgba(255,45,85,0.5)' : 'rgba(47,123,255,0.5)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 34, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // headlights / taillights
  ctx.fillStyle = '#fff2c0';
  ctx.fillRect(L / 2 - 4, -Wd / 2 + 4, 3, 5);
  ctx.fillRect(L / 2 - 4, Wd / 2 - 9, 3, 5);
  ctx.fillStyle = '#ff3b3b';
  ctx.fillRect(-L / 2 + 1, -Wd / 2 + 4, 2.5, 4.5);
  ctx.fillRect(-L / 2 + 1, Wd / 2 - 8.5, 2.5, 4.5);

  // player marker outline
  if (player && car === player.car) {
    ctx.strokeStyle = 'rgba(65,232,255,0.55)';
    ctx.lineWidth = 2;
    rr(ctx, -L / 2 - 2, -Wd / 2 - 2, L + 4, Wd + 4, 8); ctx.stroke();
  }
  // damage smoke
  if (car.health < car.maxHealth * 0.35 && Math.random() < 0.25) {
    particles.push({ type: 'smoke', x: car.x + rand(-8, 8), y: car.y - 6, vx: rand(-10, 10), vy: rand(-30, -8), life: rand(0.5, 1.1), maxLife: 1.1, size: rand(4, 8), grow: 12, color: '42,44,52' });
  }
  ctx.restore();
}

/* ---------------- characters ---------------- */
function drawPeds() {
  for (const p of peds) {
    if (p.dead || !onScreen(p.x, p.y, 60)) continue;
    drawPed(p);
  }
}
function drawPed(p) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.ellipse(2, 3, 7, 4.5, 0.4, 0, TAU); ctx.fill();
  ctx.rotate(p.angle);
  const swing = Math.sin(p.walk) * 3.2;
  ctx.fillStyle = p.pants;
  ctx.beginPath(); ctx.ellipse(-3, -3 + swing * 0.35, 4.4, 2.5, 0.15, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-3, 3 - swing * 0.35, 4.4, 2.5, -0.15, 0, TAU); ctx.fill();
  ctx.fillStyle = p.shirt;
  ctx.beginPath(); ctx.ellipse(0, 0, 6.8, 5, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = p.skin;
  ctx.beginPath(); ctx.ellipse(2.5, -4.8, 2.2, 1.6, 0.4, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(2.5, 4.8, 2.2, 1.6, -0.4, 0, TAU); ctx.fill();
  ctx.fillStyle = '#171310';
  ctx.beginPath(); ctx.arc(3.6, 0, 3.4, 0, TAU); ctx.fill();
  ctx.fillStyle = p.skin;
  ctx.beginPath(); ctx.arc(4.6, 0, 2.7, 0, TAU); ctx.fill();
  if (p.target) {
    ctx.strokeStyle = 'rgba(255,60,60,0.7)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, 0, 12 + Math.sin(game.time * 5) * 2, 0, TAU); ctx.stroke();
  }
  ctx.restore();
}

function drawCops() {
  for (const c of cops) {
    if (c.dead || !onScreen(c.x, c.y, 60)) continue;
    drawCop(c);
  }
}
function drawCop(c) {
  const boss = c.type === 'boss';
  const thug = c.type === 'thug';
  const scale = boss ? 1.35 : 1.05;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.ellipse(2, 3, 7 * scale, 4.5 * scale, 0.4, 0, TAU); ctx.fill();
  ctx.rotate(c.angle);
  ctx.scale(scale, scale);
  const swing = Math.sin(c.walk) * 3.2;
  ctx.fillStyle = boss ? '#2a1f33' : thug ? '#2a1b1b' : '#18243f';
  ctx.beginPath(); ctx.ellipse(-3, -3 + swing * 0.35, 4.4, 2.5, 0.15, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-3, 3 - swing * 0.35, 4.4, 2.5, -0.15, 0, TAU); ctx.fill();
  ctx.fillStyle = boss ? '#7a5a2a' : thug ? '#7a2424' : '#243a6b';
  ctx.beginPath(); ctx.ellipse(0, 0, 7, 5.2, 0, 0, TAU); ctx.fill();
  if (!thug) {
    ctx.fillStyle = boss ? '#ffc24b' : '#e8e8ee';
    ctx.fillRect(-1, -4, 2, 8);
  }
  ctx.fillStyle = c.skin;
  ctx.beginPath(); ctx.arc(4.6, 0, 3.2, 0, TAU); ctx.fill();
  ctx.fillStyle = boss ? '#2a1f33' : thug ? '#3a1010' : '#101a30';
  ctx.beginPath(); ctx.arc(3.2, 0, 3.3, 0, TAU); ctx.fill();
  ctx.fillStyle = c.skin;
  ctx.beginPath(); ctx.arc(4.8, 0, 2.5, 0, TAU); ctx.fill();
  // gun
  ctx.fillStyle = '#101116';
  ctx.fillRect(7, -1.2, 9, 2.4);
  ctx.fillRect(8, 0.8, 3, 3);
  if (boss) {
    ctx.fillStyle = '#ffc24b';
    ctx.beginPath(); ctx.arc(0, 0, 9 + Math.sin(game.time * 4) * 1.5, 0, TAU); ctx.strokeStyle = 'rgba(255,194,75,0.5)'; ctx.lineWidth = 1.4; ctx.stroke();
  }
  ctx.restore();
}

function drawPlayer() {
  if (!player || player.car || player.dead) return;
  const p = player;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(1.18, 1.18);
  // ground ring
  ctx.strokeStyle = 'rgba(65,232,255,0.22)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(0, 0, 13 + Math.sin(game.time * 3) * 1.2, 0, TAU); ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath(); ctx.ellipse(2, 3, 8, 5, 0.4, 0, TAU); ctx.fill();
  ctx.save();
  ctx.rotate(p.facing);
  const swing = Math.sin(p.walk) * 4;
  ctx.fillStyle = '#20212a';
  ctx.beginPath(); ctx.ellipse(-3.5, -3.5 + swing * 0.35, 5, 2.8, 0.15, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-3.5, 3.5 - swing * 0.35, 5, 2.8, -0.15, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e9e9ee';
  ctx.beginPath(); ctx.ellipse(0, 0, 7.4, 5.4, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#d9b18a';
  ctx.beginPath(); ctx.arc(5, 0, 3.4, 0, TAU); ctx.fill();
  ctx.fillStyle = '#241a14';
  ctx.beginPath(); ctx.arc(3.4, 0, 3.5, 0, TAU); ctx.fill();
  ctx.fillStyle = '#d9b18a';
  ctx.beginPath(); ctx.arc(5.2, 0, 2.6, 0, TAU); ctx.fill();
  ctx.restore();
  // gun arm aims independently
  ctx.save();
  ctx.rotate(p.aim);
  ctx.fillStyle = '#d9b18a';
  ctx.beginPath(); ctx.ellipse(6, 2.5, 3.4, 2, 0.3, 0, TAU); ctx.fill();
  ctx.fillStyle = '#101116';
  ctx.fillRect(8, 1.4, 11, 2.6);
  ctx.fillRect(9.5, 3.6, 3.4, 3.4);
  ctx.fillStyle = '#3a3d46';
  ctx.fillRect(17, 1.8, 3, 1.8);
  ctx.restore();
  ctx.restore();
}

/* ---------------- world objects & effects ---------------- */
function drawPickups() {
  for (const pk of pickups) {
    if (!pk.active || !onScreen(pk.x, pk.y, 60)) continue;
    const bob = Math.sin(pk.pulse) * 2;
    ctx.save();
    ctx.translate(pk.x, pk.y + bob);
    const col = pk.type === 'health' ? '80,255,150' : pk.type === 'armor' ? '65,200,255' : pk.type === 'cash' ? '120,255,160' : pk.type === 'shotgun' ? '255,150,80' : '255,210,90';
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 24);
    g.addColorStop(0, `rgba(${col},0.35)`); g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 24, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(8,10,15,0.85)';
    rr(ctx, -9, -9, 18, 18, 3); ctx.fill();
    ctx.strokeStyle = `rgba(${col},0.8)`; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = `rgb(${col})`;
    if (pk.type === 'health') {
      ctx.fillRect(-1.8, -6, 3.6, 12);
      ctx.fillRect(-6, -1.8, 12, 3.6);
    } else if (pk.type === 'armor') {
      ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(6, -3); ctx.lineTo(5, 3); ctx.lineTo(0, 7); ctx.lineTo(-5, 3); ctx.lineTo(-6, -3); ctx.closePath(); ctx.fill();
    } else if (pk.type === 'ammo') {
      ctx.fillRect(-5, -4, 3, 8); ctx.fillRect(-0.5, -5, 3, 9); ctx.fillRect(4, -4, 3, 8);
    } else if (pk.type === 'cash') {
      ctx.font = 'bold 13px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('$', 0, 1);
    } else {
      ctx.fillRect(-6, -2, 13, 3.4);
      ctx.fillRect(-2, -5, 4, 7);
    }
    ctx.restore();
  }
}

function drawPhones() {
  for (const ph of phones) {
    if (!onScreen(ph.x, ph.y, 80)) continue;
    const active = !mission && game.missionCooldown <= 0;
    const pulse = 0.5 + Math.sin(game.time * 3 + ph.pulse) * 0.5;
    ctx.save();
    ctx.translate(ph.x, ph.y);
    if (active) {
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 36 + pulse * 10);
      g.addColorStop(0, 'rgba(80,255,150,0.28)');
      g.addColorStop(1, 'rgba(80,255,150,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 36 + pulse * 10, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.fillStyle = '#14261d';
    rr(ctx, -8, -13, 16, 26, 2); ctx.fill();
    ctx.strokeStyle = active ? 'rgba(102,255,156,0.85)' : 'rgba(120,140,130,0.4)';
    ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = active ? '#66ff9c' : '#587a64';
    ctx.fillRect(-5, -10, 10, 6);
    ctx.fillStyle = '#0a1510';
    ctx.fillRect(-4, -1, 8, 8);
    ctx.fillStyle = active ? '#66ff9c' : '#4a6a55';
    ctx.fillRect(-2, 9, 4, 3);
    ctx.fillStyle = '#070a09';
    ctx.font = 'bold 3px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('TEL', 0, -7);
    ctx.restore();
  }
}

function drawMarkers() {
  if (!mission || !mission.marker) return;
  const m = mission.marker;
  const color = mission.type === 'steal' && mission.stage === 'deliver' ? '#66ff9c' : '#ffc24b';
  const icon = mission.type === 'steal' ? (mission.stage === 'deliver' ? 'G' : '$') : mission.type === 'hit' || mission.type === 'kingpin' ? '!' : '•';
  const pulse = 1 + Math.sin(game.time * 3) * 0.1;
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 60);
  g.addColorStop(0, 'rgba(255,194,75,0.18)');
  g.addColorStop(1, 'rgba(255,194,75,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 60, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = color; ctx.lineWidth = 2.6; ctx.globalAlpha = 0.85;
  ctx.beginPath(); ctx.arc(0, 0, 26 * pulse, 0, TAU); ctx.stroke();
  ctx.globalAlpha = 0.3;
  ctx.beginPath(); ctx.arc(0, 0, 40 * pulse, 0, TAU); ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.rotate(game.time * 0.9);
  ctx.setLineDash([6, 9]);
  ctx.strokeStyle = color; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, 34, 0, TAU); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#0b0c11';
  ctx.beginPath(); ctx.arc(0, 0, 11, 0, TAU); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = color; ctx.font = 'bold 13px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(icon, 0, 1);
  ctx.restore();
}

function drawBullets() {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const b of bullets) {
    const a = clamp(b.life / b.maxLife, 0, 1);
    ctx.globalAlpha = a;
    ctx.strokeStyle = b.color;
    ctx.lineWidth = b.width || 1.4;
    ctx.shadowColor = b.color; ctx.shadowBlur = 8;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
  }
  ctx.restore();
}

function drawParticles() {
  for (const p of particles) {
    if (!onScreen(p.x, p.y, 80)) continue;
    const a = clamp(p.life / p.maxLife, 0, 1);
    if (p.type === 'spark') {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a;
      ctx.strokeStyle = p.color; ctx.lineWidth = p.size * 0.6;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.018, p.y - p.vy * 0.018); ctx.stroke();
      ctx.restore();
    } else if (p.type === 'blood') {
      ctx.save(); ctx.globalAlpha = a * 0.8; ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill(); ctx.restore();
    } else if (p.type === 'smoke') {
      ctx.save(); ctx.globalAlpha = a * 0.35; ctx.fillStyle = `rgb(${p.color})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill(); ctx.restore();
    } else if (p.type === 'fire') {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * 0.8;
      ctx.fillStyle = `rgba(${p.color},0.9)`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill(); ctx.restore();
    } else if (p.type === 'debris') {
      ctx.save(); ctx.globalAlpha = a; ctx.translate(p.x, p.y); ctx.rotate(p.rot || 0);
      ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size); ctx.restore();
    } else if (p.type === 'ring') {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * 0.7;
      ctx.strokeStyle = `rgb(${p.color})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.stroke(); ctx.restore();
    } else if (p.type === 'flash') {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a;
      const g = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.size);
      g.addColorStop(0, `rgba(${p.color},0.9)`); g.addColorStop(1, `rgba(${p.color},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill(); ctx.restore();
    }
  }
}

function drawFloaters() {
  for (const f of floaters) {
    const a = clamp(f.life / f.maxLife, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = 'bold 12px Arial';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.restore();
  }
}

function drawHeadlights() {
  if (!player || !player.car || player.car.wrecked) return;
  const car = player.car;
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  const gx = car.x + fx * 125, gy = car.y + fy * 125;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(gx, gy, 8, gx, gy, 180);
  g.addColorStop(0, 'rgba(255,236,170,0.18)');
  g.addColorStop(0.5, 'rgba(255,220,140,0.07)');
  g.addColorStop(1, 'rgba(255,220,140,0)');
  ctx.fillStyle = g;
  ctx.save(); ctx.translate(gx, gy); ctx.rotate(car.angle); ctx.scale(1.45, 1);
  ctx.beginPath(); ctx.arc(0, 0, 150, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.restore();
}

/* ---------------- screen-space effects ---------------- */
function drawRain(dt) {
  ctx.save();
  ctx.strokeStyle = 'rgba(170,200,235,0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const d of rain) {
    d.y += d.sp * dt * 0.7;
    d.x += dt * 0.035;
    if (d.y > 1.05) { d.y = -0.05; d.x = Math.random(); }
    if (d.x > 1.05) d.x = -0.05;
    const x = d.x * W, y = d.y * H;
    ctx.moveTo(x, y);
    ctx.lineTo(x + 4, y + d.len);
  }
  ctx.stroke();
  ctx.restore();
}

function drawDamageOverlay() {
  if (!player) return;
  const low = player.health < 35 && game.mode === 'playing' ? 1 - clamp(player.health / 35, 0, 1) : 0;
  const f = Math.max(game.hurtFlash || 0, low * 0.5);
  if (f <= 0.01) return;
  const pulse = low > 0 ? 0.72 + Math.sin(game.time * 6) * 0.28 : 1;
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.64);
  g.addColorStop(0, 'rgba(120,0,10,0)');
  g.addColorStop(0.7, `rgba(150,0,14,${0.16 * f * pulse})`);
  g.addColorStop(1, `rgba(190,0,20,${0.48 * f * pulse})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function drawReticle() {  if (isTouch) return;
  const x = input.mouse.x, y = input.mouse.y;
  const col = input.mouse.down ? 'rgba(255,80,120,0.95)' : 'rgba(65,232,255,0.8)';
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = col; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-14, 0); ctx.lineTo(-6, 0);
  ctx.moveTo(14, 0); ctx.lineTo(6, 0);
  ctx.moveTo(0, -14); ctx.lineTo(0, -6);
  ctx.moveTo(0, 14); ctx.lineTo(0, 6);
  ctx.stroke();
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(0, 0, 1.6, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawOffscreenArrow() {
  if (!mission || !mission.marker) return;
  const p = worldToScreen(mission.marker.x, mission.marker.y);
  const margin = 74;
  if (p.x > margin && p.x < W - margin && p.y > margin && p.y < H - margin) return;
  const cx = W / 2, cy = H / 2;
  let dx = p.x - cx, dy = p.y - cy;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
  const sc = Math.min((W / 2 - margin) / Math.abs(dx || 1), (H / 2 - margin) / Math.abs(dy || 1));
  const ax = cx + dx * sc, ay = cy + dy * sc;
  const a = Math.atan2(dy, dx);
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(a);
  ctx.fillStyle = 'rgba(255,194,75,0.95)';
  ctx.shadowColor = 'rgba(255,194,75,0.8)'; ctx.shadowBlur = 12;
  ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-9, -9); ctx.lineTo(-4, 0); ctx.lineTo(-9, 9); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.fillStyle = '#ffc24b'; ctx.font = 'bold 11px Arial'; ctx.textAlign = 'center';
  ctx.fillText(Math.round(dist(player.x, player.y, mission.marker.x, mission.marker.y) / 10) + 'm', ax, ay + 24);
  ctx.restore();
}

/* ============================================================
   HUD / MAP
   ============================================================ */
const hudEls = {
  health: $('healthFill'), armor: $('armorFill'), cash: $('cash'), score: $('score'),
  wanted: $('wanted'), missionPanel: $('missionPanel'), missionTitle: $('missionTitle'),
  missionObjective: $('missionObjective'), missionTimer: $('missionTimer'), missionProgress: $('missionProgress'),
  weaponName: $('weaponName'), ammo: $('ammo'), weaponDots: $('weaponDots'), weaponSlots: $('weaponSlots'),
  prompt: $('prompt'), carHud: $('carHud'), carName: $('carName'), carHealth: $('carHealthFill'),
  speed: $('speed'), district: $('district'), missionCount: $('missionCount'), touch: $('touch'),
};

function drawMinimap() {
  if (!player) return;
  const size = miniCanvas.width;
  const c = miniCtx;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, size, size);
  c.save();
  c.beginPath(); c.arc(size / 2, size / 2, size / 2, 0, TAU); c.clip();
  c.fillStyle = '#090a0f'; c.fillRect(0, 0, size, size);
  const view = 880;
  const scale = size / (view * 2);
  c.save();
  c.translate(size / 2, size / 2);
  c.scale(scale, scale);
  c.translate(-player.x, -player.y);
  c.globalAlpha = 0.9;
  c.drawImage(world.mapCanvas, 0, 0, world.size, world.size);
  c.globalAlpha = 1;
  const dot = (x, y, color, r, glow = true) => {
    c.save();
    if (glow) { c.shadowColor = color; c.shadowBlur = 14; }
    c.fillStyle = color;
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    c.restore();
  };
  for (const ph of phones) dot(ph.x, ph.y, mission ? '#5f7d6a' : '#66ff9c', 20);
  if (mission && mission.marker) dot(mission.marker.x, mission.marker.y, '#ffc24b', 30);
  for (const c2 of cars) {
    if (c2.police && !c2.wrecked) dot(c2.x, c2.y, '#54b8ff', 20);
    else if (!c2.wrecked && dist(c2.x, c2.y, player.x, player.y) < 560 && c2 !== player.car) dot(c2.x, c2.y, '#ff5fa2', 11, false);
  }
  for (const cop of cops) if (!cop.dead) dot(cop.x, cop.y, '#54b8ff', 18);
  // player arrow
  c.save();
  c.translate(player.x, player.y);
  c.rotate(player.car ? player.car.angle : player.facing);
  c.fillStyle = '#ffffff';
  c.shadowColor = '#ffffff'; c.shadowBlur = 10;
  c.beginPath(); c.moveTo(34, 0); c.lineTo(-22, -18); c.lineTo(-12, 0); c.lineTo(-22, 18); c.closePath(); c.fill();
  c.restore();
  c.restore();
  // subtle crosshair rings
  c.strokeStyle = 'rgba(255,255,255,0.08)'; c.lineWidth = 1;
  c.beginPath(); c.arc(size / 2, size / 2, size * 0.24, 0, TAU); c.stroke();
  c.beginPath(); c.arc(size / 2, size / 2, size * 0.41, 0, TAU); c.stroke();
  c.restore();
}

function drawFullMap() {
  const size = Math.max(240, Math.min(
    Math.floor(innerWidth * 0.9),
    Math.floor(innerHeight * (innerHeight < 540 ? 0.52 : 0.7)),
    1000,
  ));
  mapCanvasEl.width = size; mapCanvasEl.height = size;
  mapCanvasEl.style.width = size + 'px';
  mapCanvasEl.style.height = size + 'px';
  mapCtx.fillStyle = '#07080d'; mapCtx.fillRect(0, 0, size, size);
  mapCtx.drawImage(world.mapCanvas, 0, 0, size, size);
  const sc = size / world.size;
  const dot = (x, y, color, r) => {
    mapCtx.save();
    mapCtx.shadowColor = color; mapCtx.shadowBlur = 10;
    mapCtx.fillStyle = color;
    mapCtx.beginPath(); mapCtx.arc(x * sc, y * sc, r, 0, TAU); mapCtx.fill();
    mapCtx.restore();
  };
  for (const ph of phones) dot(ph.x, ph.y, '#66ff9c', 4);
  if (mission && mission.marker) {
    const pulse = 5 + Math.sin(game.time * 4) * 2;
    dot(mission.marker.x, mission.marker.y, '#ffc24b', pulse);
  }
  for (const c2 of cars) {
    if (c2.police && !c2.wrecked) dot(c2.x, c2.y, '#54b8ff', 3.5);
    else if (!c2.wrecked && dist(c2.x, c2.y, player.x, player.y) < 650) dot(c2.x, c2.y, '#ff5fa2', 2.2);
  }
  for (const cop of cops) if (!cop.dead) dot(cop.x, cop.y, '#54b8ff', 3.5);
  mapCtx.save();
  mapCtx.translate(player.x * sc, player.y * sc);
  mapCtx.rotate(player.car ? player.car.angle : player.facing);
  mapCtx.fillStyle = '#fff';
  mapCtx.shadowColor = '#fff'; mapCtx.shadowBlur = 8;
  mapCtx.beginPath(); mapCtx.moveTo(8, 0); mapCtx.lineTo(-5, -4.5); mapCtx.lineTo(-3, 0); mapCtx.lineTo(-5, 4.5); mapCtx.closePath(); mapCtx.fill();
  mapCtx.restore();
  // frame ticks
  mapCtx.strokeStyle = 'rgba(255,255,255,0.07)'; mapCtx.lineWidth = 1;
  for (let i = 1; i < 8; i++) {
    mapCtx.beginPath(); mapCtx.moveTo((size / 8) * i, 0); mapCtx.lineTo((size / 8) * i, size); mapCtx.stroke();
    mapCtx.beginPath(); mapCtx.moveTo(0, (size / 8) * i); mapCtx.lineTo(size, (size / 8) * i); mapCtx.stroke();
  }
}

function nearestCar(range) {
  let best = null, bd = range;
  for (const c of cars) {
    if (c.wrecked) continue;
    const d = dist(player.x, player.y, c.x, c.y);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

function updateHUD() {
  if (!player) return;
  hudEls.health.style.transform = `scaleX(${clamp(player.health / 100, 0, 1)})`;
  hudEls.armor.style.transform = `scaleX(${clamp(player.armor / 100, 0, 1)})`;
  hudEls.cash.textContent = '$' + player.cash.toLocaleString('en-US');
  hudEls.score.textContent = player.score.toLocaleString('en-US');
  hudEls.missionCount.textContent = 'JOBS DONE ' + game.jobsDone;

  if (game._wantedCache !== game.wanted) {
    let s = '';
    for (let i = 0; i < 5; i++) s += `<span class="${i < game.wanted ? 'on' : ''}">★</span>`;
    hudEls.wanted.innerHTML = s;
    game._wantedCache = game.wanted;
  }

  if (mission) {
    hudEls.missionPanel.classList.remove('hidden');
    hudEls.missionTitle.textContent = mission.title;
    const t = Math.max(0, Math.ceil(mission.timer));
    hudEls.missionTimer.textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
    let obj = mission.objective;
    if (mission.marker) obj += '  ·  ' + missionDistance() + 'm';
    hudEls.missionObjective.textContent = obj;
    let prog = 0;
    if (mission.type === 'courier') prog = mission.cpIndex / mission.checkpoints.length;
    else if (mission.type === 'rampage') prog = mission.count / mission.required;
    else if (mission.type === 'steal') prog = mission.stage === 'steal' ? 0.25 : 0.75;
    else if (mission.target) prog = clamp(1 - mission.target.health / mission.target.maxHealth, 0, 1);
    hudEls.missionProgress.style.width = (clamp(prog, 0, 1) * 100) + '%';
  } else {
    hudEls.missionPanel.classList.add('hidden');
  }

  const w = WEAPONS[player.weapon];
  hudEls.weaponName.textContent = w.name;
  hudEls.ammo.textContent = player.ammo[player.weapon];
  if (game._weaponCache !== player.weapon) {
    let s = '';
    for (let i = 0; i < 3; i++) s += `<i class="${i === player.weapon ? 'on' : ''}"></i>`;
    hudEls.weaponDots.innerHTML = s;
    game._weaponCache = player.weapon;
  }

  if (player.car) {
    hudEls.carHud.classList.remove('hidden');
    hudEls.carName.textContent = player.car.def.name + (player.car.wrecked ? ' · WRECKED' : '');
    hudEls.carHealth.style.transform = `scaleX(${clamp(player.car.health / player.car.maxHealth, 0, 1)})`;
    hudEls.speed.textContent = Math.round(Math.abs(player.car.speed) * 0.4);
  } else {
    hudEls.carHud.classList.add('hidden');
  }

  // prompt
  let pt = '';
  if (game.mode === 'playing') {
    if (player.car) pt = '<b>E</b> EXIT <em>' + player.car.def.name + '</em>';
    else {
      let phone = null;
      for (const ph of phones) {
        if (dist(player.x, player.y, ph.x, ph.y) < 52) { phone = ph; break; }
      }
      const car = nearestCar(82);
      if (phone && !mission && game.missionCooldown <= 0) pt = '<b>E</b> ANSWER PAYPHONE';
      else if (car) pt = '<b>E</b> JACK <em>' + car.def.name + '</em>';
      else if (phone) pt = mission ? '<b>JOB ACTIVE</b> — FINISH IT' : '<b>PAYPHONE</b> — BUSY';
    }
  }
  if (pt !== game.promptText) {
    game.promptText = pt;
    hudEls.prompt.innerHTML = pt;
    hudEls.prompt.classList.toggle('hidden', !pt);
  }

  // district + clock
  const q = (player.x > world.size / 2 ? 1 : 0) + (player.y > world.size / 2 ? 2 : 0);
  const names = ['DOCKS', 'INDUSTRIAL', 'DOWNTOWN', 'NEON STRIP'];
  const mins = 14 + Math.floor(game.time / 20);
  const hh = 3 + Math.floor(mins / 60), mm = mins % 60;
  const text = names[q] + ' · ' + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
  if (text !== game.lastDistrict) { hudEls.district.textContent = text; game.lastDistrict = text; }

  drawMinimap();
  const showTouch = isTouch && game.mode === 'playing';
  if (showTouch !== game.touchShown) {
    hudEls.touch.classList.toggle('hidden', !showTouch);
    game.touchShown = showTouch;
  }
}

/* ============================================================
   TOUCH CONTROLS
   ============================================================ */
function setupStick(el, knob, out, isAim) {
  let id = null, cx = 0, cy = 0;
  const radius = (el.offsetWidth || 120) * 0.34;
  const apply = (e) => {
    if (id === null || e.pointerId !== id) return;
    let dx = (e.clientX - cx) / radius;
    let dy = (e.clientY - cy) / radius;
    const m = Math.hypot(dx, dy);
    if (m > 1) { dx /= m; dy /= m; }
    out.x = dx; out.y = dy;
    if (isAim) out.active = true;
    knob.style.transform = `translate(${dx * radius}px,${dy * radius}px)`;
  };
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    id = e.pointerId;
    try { el.setPointerCapture(id); } catch (err) { /* noop */ }
    const r = el.getBoundingClientRect();
    cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    apply(e);
  });
  el.addEventListener('pointermove', apply);
  const end = (e) => {
    if (e.pointerId !== id) return;
    id = null; out.x = 0; out.y = 0;
    if (isAim) out.active = false;
    knob.style.transform = '';
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('lostpointercapture', end);
}
setupStick($('moveStick'), $('moveKnob'), input.touchMove, false);
setupStick($('aimStick'), $('aimKnob'), input.touchAim, true);

const fireBtn = $('btnFire');
fireBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); input.touchFire = true; try { fireBtn.setPointerCapture(e.pointerId); } catch (err) { /* noop */ } });
fireBtn.addEventListener('pointerup', () => { input.touchFire = false; });
fireBtn.addEventListener('pointercancel', () => { input.touchFire = false; });
fireBtn.addEventListener('lostpointercapture', () => { input.touchFire = false; });
$('btnEnter').addEventListener('pointerdown', (e) => { e.preventDefault(); input.touchEnter = true; });
$('btnSwap').addEventListener('pointerdown', (e) => { e.preventDefault(); input.touchSwap = true; });
$('btnMap').addEventListener('pointerdown', (e) => { e.preventDefault(); openMap(); });
$('btnPause').addEventListener('pointerdown', (e) => { e.preventDefault(); pauseGame(); });
$('mapCloseBtn').addEventListener('click', closeMap);

/* ============================================================
   BOOT / BUTTONS / LOOP
   ============================================================ */
function startGame() {
  sound.init();
  sound.ui();
  resetGame();
  game.mode = 'playing';
  startScreen.classList.add('hidden');
  hud.classList.remove('hidden');
  toast('INDUSTRIAL DISTRICT — 03:14 AM', 'gold');
  setTimeout(() => { if (game.mode !== 'menu') toast('FIND THE GREEN PAYPHONE TO START A JOB', 'good'); }, 1100);
  setTimeout(() => {
    if (game.mode === 'menu') return;
    toast(isTouch ? 'LEFT STICK MOVE · RIGHT STICK AIM · FIRE TO SHOOT · E TO ENTER' : 'WASD MOVE · MOUSE AIM · CLICK SHOOT · E ENTER', '');
  }, 3000);
}
function restartGame() {
  sound.engineStop();
  pauseScreen.classList.add('hidden');
  deathScreen.classList.add('hidden');
  victoryScreen.classList.add('hidden');
  mapScreen.classList.add('hidden');
  hud.classList.remove('hidden');
  startScreen.classList.add('hidden');
  resetGame();
  game.mode = 'playing';
  toast('NEW CITY, SAME BAD ATTITUDE', 'gold');
  showBanner('ANYWHERE CITY', '');
}

$('startBtn').addEventListener('click', startGame);
$('resumeBtn').addEventListener('click', resumeGame);
$('restartBtn').addEventListener('click', restartGame);
$('keepPlayingBtn').addEventListener('click', keepPlaying);

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.mode === 'playing') pauseGame();
});

resetGame();
game.mode = 'menu';
hud.classList.add('hidden');

if (isTouch) {
  const grid = document.querySelector('.controls-grid');
  if (grid) {
    grid.innerHTML = [
      ['LEFT STICK', 'move / drive'],
      ['RIGHT STICK', 'aim'],
      ['FIRE', 'shoot'],
      ['E', 'enter / exit'],
      ['SWAP', 'weapons'],
      ['MAP', 'city map'],
      ['II', 'pause'],
    ].map(([k, v]) => `<div><b>${k}</b><span>${v}</span></div>`).join('');
  }
  const foot = document.querySelector('.start-foot');
  if (foot) foot.textContent = 'TOUCH CONTROLS ENABLED · HEADPHONES RECOMMENDED';
}

// debug / test hooks
window.__gta = {
  game, world, camera, input,
  get player() { return player; },
  get cars() { return cars; },
  get peds() { return peds; },
  get cops() { return cops; },
  get mission() { return mission; },
  get phones() { return phones; },
  startMission, resetGame, camera, showVictory, killPlayer, makeCar, makeCop, makePed,
  explodeCar, hurtCop, hurtPed,
};

let lastTime = performance.now();
function frame(now) {
  const raw = (now - lastTime) / 1000;
  lastTime = now;
  const dt = clamp(raw, 0.001, 0.2);
  handleInput();
  const steps = Math.min(8, Math.max(1, Math.ceil(dt / 0.025)));
  const sdt = dt / steps;
  for (let i = 0; i < steps; i++) update(sdt);
  render(dt);
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
