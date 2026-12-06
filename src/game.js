import {
  $, cam, view, game, player, input, world, traffic, peds, cops, bullets,
  particles, pickups, grenades, wrecks, WEAPONS, clamp, lerp, rand, randInt,
  pick, dist, normAngle, TAU, fmtMoney, fmtTime, ROADS, ROAD_HALF, WORLD_SIZE,
  PLAYER_START, onRoad, isInBuilding, pointInRect, resize, playerPos,
  screenToWorld, clampCamera, addShake, addFlash, saveBest
} from './shared.js';
import { audio } from './audio.js';
import { generateWorld, lineBlockedByBuildings } from './world.js';
import { render } from './render.js';

const ui = {
  cash: $('cashVal'), mission: $('mission'), missionTag: $('missionTag'),
  missionTitle: $('missionTitle'), missionDist: $('missionDist'), missionBar: $('missionBar'),
  wanted: [...document.querySelectorAll('#wanted span')],
  healthBar: $('healthBar'), carBar: $('carBar'), carRow: $('carRow'),
  weaponName: $('weaponName'), weaponAmmo: $('weaponAmmo'),
  speedo: $('speedo'), speedVal: $('speedVal'), prompt: $('prompt'), toast: $('toast'),
  bFire: $('bFire'), bEnter: $('bEnter'), bWpn: $('bWpn'), bBomb: $('bBomb'),
  bBrake: $('bBrake'), bHorn: $('bHorn'), bPause: $('bPause'), bCode: $('bCode'),
  start: $('start'), startBtn: $('startBtn'), bestStart: $('bestStart'),
  end: $('end'), endTitle: $('endTitle'), endSub: $('endSub'), endCash: $('endCash'),
  endDrops: $('endDrops'), endWanted: $('endWanted'), endBest: $('endBest'),
  restartBtn: $('restartBtn'), menuBtn: $('menuBtn'), resumeBtn: $('resumeBtn'),
  pauseQuit: $('pauseQuit'), pauseMenu: $('pauseMenu'), codeBox: $('codeBox'),
  codeInput: $('codeInput'), codeGo: $('codeGo'), codeClose: $('codeClose'),
  hurt: $('hurt'), zone: $('zone'), joybase: $('joybase'), joyknob: $('joyknob')
};

const TRAFFIC_COLORS = ['#4c7895', '#8d4b54', '#c7c1b4', '#477c68', '#746598', '#b37d3d', '#59626f', '#9d4f42', '#486a80'];
const SHIRTS = ['#c75d4a', '#4e84a0', '#8765a0', '#578968', '#b89648', '#9b594c', '#72819b', '#c58045'];
const SKINS = ['#d4a27f', '#b98262', '#e0b892', '#8d5c3f', '#c99572', '#a86d4e'];
const PANTS = ['#292c34', '#363b46', '#41424a', '#23303a'];
const HAIRS = ['#1d1b1b', '#342820', '#54402c', '#191c21', '#6a5a45'];

function createPlayerCar(x, y, angle, color = '#ffb81f') {
  return {
    kind: 'player', x, y, angle, vx: 0, vy: 0,
    hp: 140, maxHp: 140, color, hitFlash: 0, brake: false,
    dead: false, sirenPhase: 0, speed: 0, stuck: 0
  };
}

function createTrafficCar() {
  const axis = Math.random() < 0.5 ? 'h' : 'v';
  const ri = randInt(0, ROADS.length - 1);
  const dir = Math.random() < 0.5 ? 1 : -1;
  const along = rand(30, WORLD_SIZE - 30);
  const tr = {
    kind: 'traffic', axis, ri, dir, along,
    speed: rand(65, 120), color: pick(TRAFFIC_COLORS),
    hp: 38, hitFlash: 0, brake: false, dead: false, angle: 0, x: 0, y: 0, vx: 0, vy: 0
  };
  placeTraffic(tr);
  return tr;
}

function placeTraffic(tr) {
  const road = ROADS[tr.ri];
  const lane = 38;
  if (tr.axis === 'h') {
    tr.x = tr.along;
    tr.y = road + tr.dir * lane;
    tr.angle = tr.dir > 0 ? 0 : Math.PI;
  } else {
    tr.x = road + (tr.dir > 0 ? -lane : lane);
    tr.y = tr.along;
    tr.angle = tr.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
  }
  tr.vx = Math.cos(tr.angle) * tr.speed;
  tr.vy = Math.sin(tr.angle) * tr.speed;
}

function spawnTraffic(count = 34) {
  for (let i = 0; i < count; i++) {
    const tr = createTrafficCar();
    const p = playerPos();
    if (Math.hypot(tr.x - p.x, tr.y - p.y) < 190) {
      tr.along = (tr.along + 420) % WORLD_SIZE;
      placeTraffic(tr);
    }
    traffic.push(tr);
  }
}

function spawnPeds(count = 72) {
  for (let i = 0; i < count; i++) {
    let x = 0, y = 0, ok = false;
    for (let attempt = 0; attempt < 30 && !ok; attempt++) {
      const b = pick(world.blocks);
      const side = randInt(0, 3);
      if (side === 0) { x = rand(b.x0 + 8, b.x1 - 8); y = b.y0 + rand(7, 19); }
      else if (side === 1) { x = rand(b.x0 + 8, b.x1 - 8); y = b.y1 - rand(7, 19); }
      else if (side === 2) { x = b.x0 + rand(7, 19); y = rand(b.y0 + 8, b.y1 - 8); }
      else { x = b.x1 - rand(7, 19); y = rand(b.y0 + 8, b.y1 - 8); }
      if (!isInBuilding(x, y, 4)) ok = true;
    }
    if (!ok) continue;
    const p = {
      x, y, angle: rand(0, TAU), speed: rand(17, 32), baseSpeed: 0,
      shirt: pick(SHIRTS), skin: pick(SKINS), pants: pick(PANTS), hair: pick(HAIRS),
      walk: rand(0, 10), wander: rand(0.6, 3.5), panic: 0, panicFrom: null,
      dead: false, deadAngle: 0
    };
    p.baseSpeed = p.speed;
    peds.push(p);
  }
}

function roadPoint() {
  if (Math.random() < 0.5) return { x: rand(85, WORLD_SIZE - 85), y: pick(ROADS) };
  return { x: pick(ROADS), y: rand(85, WORLD_SIZE - 85) };
}

function findMissionPoint(minDist, maxDist, from = playerPos()) {
  let best = null;
  for (let i = 0; i < 70; i++) {
    const p = roadPoint();
    const d = Math.hypot(p.x - from.x, p.y - from.y);
    if (d >= minDist && d <= maxDist) {
      if (!best || Math.random() < 0.2) best = p;
      if (Math.random() < 0.22) break;
    }
  }
  if (!best) {
    best = { x: from.x + rand(-1, 1) * maxDist, y: from.y + rand(-1, 1) * maxDist };
    best.x = clamp(best.x, 80, WORLD_SIZE - 80);
    best.y = clamp(best.y, 80, WORLD_SIZE - 80);
  }
  return best;
}

function setPickupMission(first = false) {
  let p;
  if (first) p = { x: ROADS[1], y: 1040 };
  else p = findMissionPoint(560, 1550);
  game.mission = {
    phase: 'pickup', x: p.x, y: p.y, timer: 0, maxTimer: 0,
    reward: 0, delay: 0, dropX: 0, dropY: 0
  };
}

function spawnPickups() {
  const types = ['cash', 'cash', 'cash', 'cash', 'ammo', 'health', 'bomb'];
  for (let i = 0; i < 27; i++) {
    let x, y, placed = false;
    for (let attempt = 0; attempt < 35 && !placed; attempt++) {
      if (Math.random() < 0.25) {
        const p = roadPoint();
        x = p.x + rand(-40, 40);
        y = p.y + rand(-40, 40);
      } else {
        const b = pick(world.blocks);
        const side = randInt(0, 3);
        if (side < 2) { x = rand(b.x0 + 12, b.x1 - 12); y = side === 0 ? b.y0 + rand(12, 25) : b.y1 - rand(12, 25); }
        else { y = rand(b.y0 + 12, b.y1 - 12); x = side === 2 ? b.x0 + rand(12, 25) : b.x1 - rand(12, 25); }
      }
      const p = playerPos();
      if (!isInBuilding(x, y, 3) && Math.hypot(x - p.x, y - p.y) > 170) placed = true;
    }
    if (!placed) continue;
    const type = pick(types);
    pickups.push({ type, x, y, active: true, phase: rand(0, TAU), r: type === 'cash' ? 45 : 36 });
  }
}

function resetGame(playing) {
  traffic.length = 0;
  peds.length = 0;
  cops.length = 0;
  bullets.length = 0;
  particles.length = 0;
  pickups.length = 0;
  grenades.length = 0;
  wrecks.length = 0;

  player.mode = 'car';
  player.car = createPlayerCar(PLAYER_START.x, PLAYER_START.y, PLAYER_START.angle);
  player.foot.x = PLAYER_START.x;
  player.foot.y = PLAYER_START.y;
  player.foot.angle = PLAYER_START.angle;
  player.foot.vx = 0;
  player.foot.vy = 0;
  player.foot.walk = 0;
  player.health = player.maxHealth;
  player.ammo = [Infinity, 60, 10];
  player.weapon = 0;
  player.bombs = 2;
  player.fireCd = 0;
  player.invuln = 0;
  player.aimAngle = PLAYER_START.angle;
  player.aimTarget = null;
  player.lastMoveAngle = PLAYER_START.angle;
  player.drift = 0;
  player.damageFlash = 0;
  player.hornCd = 0;

  game.cash = 0;
  game.runTime = 0;
  game.wanted = 0;
  game.wantedLevel = 0;
  game.heat = 0;
  game.drops = 0;
  game.copTimer = 1.5;
  game.hudTimer = 0;
  game.mapTimer = 0;
  game.toastTimer = 0;
  game.intro = 1.25;
  game.overReason = '';
  game.endShown = false;
  game.codeOpen = false;
  game.lastCrime = 0;

  cam.shake = 0;
  cam.flash = 0;
  cam.x = PLAYER_START.x;
  cam.y = PLAYER_START.y;
  cam.zoom = clamp(Math.min(view.w / 1450, view.h / 850), 0.58, 1.1);

  setPickupMission(true);
  spawnTraffic();
  spawnPeds();
  spawnPickups();

  input.up = input.down = input.left = input.right = false;
  input.fire = input.brake = false;
  input.joyX = input.joyY = 0;
  ui.joybase.style.display = 'none';
  ui.bBomb.style.display = 'none';
  ui.hurt.style.opacity = '0';
  hideToast();

  document.body.classList.remove('over', 'paused', 'code');
  document.body.classList.toggle('menu', !playing);
  if (playing) {
    game.phase = 'playing';
  } else {
    game.phase = 'menu';
    cam.x = 1430;
    cam.y = 1450;
  }
  refreshBest();
  updateHUD(true);
  syncPrompt();
}

function refreshBest() {
  game.best = Math.max(game.best, 0);
  ui.bestStart.textContent = fmtMoney(game.best);
  ui.endBest.textContent = fmtMoney(game.best);
}

function startGame() {
  audio.init();
  audio.resume();
  resetGame(true);
  showToast('PACKAGE MARKED', 'FOLLOW THE GOLD SIGNAL', false, 2.5);
  setTimeout(() => audio.levelUp(), 120);
}

function restartGame() {
  if (game.phase !== 'over') return;
  audio.init();
  audio.resume();
  resetGame(true);
  showToast('FRESH START', 'THE CITY NEVER SLEEPS', false, 1.8);
}

function quitToMenu() {
  if (game.cash > game.best) {
    game.best = game.cash;
    saveBest(game.best);
  }
  resetGame(false);
  audio.engine(false, 0, 0);
  audio.siren(0);
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
let lastPrompt = '';

function updateHUD(force = false) {
  const p = playerPos();
  ui.cash.textContent = fmtMoney(game.cash);

  const hp = clamp(player.health / player.maxHealth, 0, 1);
  ui.healthBar.style.width = (hp * 100).toFixed(1) + '%';
  ui.healthBar.className = hp > 0.55 ? 'good' : hp > 0.25 ? 'warn' : '';

  const inCar = player.mode === 'car' && player.car && !player.car.dead;
  ui.carRow.classList.toggle('dim', !inCar);
  if (inCar) {
    const cp = clamp(player.car.hp / player.car.maxHp, 0, 1);
    ui.carBar.style.width = (cp * 100).toFixed(1) + '%';
    ui.carBar.className = cp > 0.5 ? 'good' : cp > 0.22 ? 'warn' : '';
  } else {
    ui.carBar.style.width = '0%';
  }

  const wpn = WEAPONS[player.weapon];
  ui.weaponName.textContent = wpn.name;
  const ammo = player.ammo[player.weapon];
  ui.weaponAmmo.textContent = ammo === Infinity ? '∞' : String(ammo).padStart(2, '0');

  let speed = 0;
  if (inCar) speed = Math.round(Math.hypot(player.car.vx, player.car.vy) * 0.4);
  ui.speedVal.textContent = String(speed);
  ui.speedo.style.setProperty('--p', clamp(speed / 210 * 74, 0, 74).toFixed(1));

  const m = game.mission;
  let tag = '', title = '', distText = '', bar = 100, low = false;
  if (m.phase === 'pickup') {
    tag = 'PICKUP'; title = 'GRAB THE PACKAGE';
    distText = Math.round(Math.hypot(m.x - p.x, m.y - p.y)) + 'm';
    bar = 100;
  } else if (m.phase === 'dropoff') {
    tag = 'DELIVERY'; title = 'DELIVER THE PACKAGE';
    distText = fmtTime(m.timer);
    bar = clamp(m.timer / m.maxTimer, 0, 1) * 100;
    low = m.timer < 13;
  } else if (m.phase === 'done') {
    tag = 'COMPLETE'; title = 'DROP COMPLETE'; distText = 'PAID'; bar = 100;
  } else {
    tag = 'FAILED'; title = 'DEADLINE MISSED'; distText = 'LATE'; bar = 0; low = true;
  }
  ui.missionTag.textContent = tag;
  ui.missionTitle.textContent = title;
  ui.missionDist.textContent = distText;
  ui.missionBar.style.width = bar.toFixed(1) + '%';
  ui.mission.classList.toggle('low', low);

  const level = Math.min(5, Math.ceil(game.wanted - 0.001));
  game.wantedLevel = level;
  for (let i = 0; i < ui.wanted.length; i++) ui.wanted[i].classList.toggle('on', i < level);

  ui.bBomb.style.display = player.bombs > 0 ? 'block' : 'none';
  ui.bBomb.textContent = 'BOMB ' + player.bombs;
  ui.bWpn.textContent = wpn.short;

  syncPrompt();
}

function nearbyRide() {
  if (player.mode !== 'foot') return null;
  if (player.car && !player.car.dead) {
    const d = Math.hypot(player.foot.x - player.car.x, player.foot.y - player.car.y);
    if (d < 105) return { type: 'own', car: player.car };
  }
  let best = null, bd = 82;
  for (const tr of traffic) {
    if (tr.dead) continue;
    const d = Math.hypot(player.foot.x - tr.x, player.foot.y - tr.y);
    if (d < bd) { bd = d; best = tr; }
  }
  return best ? { type: 'traffic', car: best } : null;
}

function syncPrompt() {
  const ride = nearbyRide();
  let key = '';
  if (player.mode === 'car') {
    ui.bEnter.textContent = 'EXIT';
    ui.bEnter.classList.remove('hint');
  } else if (ride) {
    ui.bEnter.textContent = ride.type === 'own' ? 'DRIVE' : 'JACK';
    ui.bEnter.classList.add('hint');
    key = ride.type;
    ui.prompt.innerHTML = input.precise
      ? `PRESS <b>E</b> TO ${ride.type === 'own' ? 'DRIVE' : 'CARJACK'}`
      : `TAP <b>${ride.type === 'own' ? 'DRIVE' : 'JACK'}</b> TO TAKE THE WHEEL`;
    ui.prompt.classList.add('show');
  } else {
    ui.bEnter.textContent = 'ENTER';
    ui.bEnter.classList.remove('hint');
  }
  if (!ride || player.mode === 'car') {
    if (lastPrompt) ui.prompt.classList.remove('show');
    key = '';
  }
  if (lastPrompt !== key && key === '') ui.prompt.classList.remove('show');
  lastPrompt = key;
}

function showToast(title, sub = '', danger = false, time = 2.2) {
  ui.toast.innerHTML = title + (sub ? `<small>${sub}</small>` : '');
  ui.toast.classList.toggle('danger', danger);
  ui.toast.classList.add('show');
  game.toastTimer = time;
}

function hideToast() {
  ui.toast.classList.remove('show');
  game.toastTimer = 0;
}

function flashHurt(amount) {
  ui.hurt.style.opacity = String(clamp(amount, 0, 0.75));
  setTimeout(() => { ui.hurt.style.opacity = '0'; }, 150);
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------
function enterExit() {
  if (game.phase !== 'playing') return;
  audio.resume();
  if (player.mode === 'car' && player.car) {
    const car = player.car;
    car.brake = true;
    let fx = car.x + Math.cos(car.angle + Math.PI / 2) * 36;
    let fy = car.y + Math.sin(car.angle + Math.PI / 2) * 36;
    if (isInBuilding(fx, fy, 10)) {
      fx = car.x - Math.cos(car.angle + Math.PI / 2) * 36;
      fy = car.y - Math.sin(car.angle + Math.PI / 2) * 36;
    }
    if (isInBuilding(fx, fy, 10)) {
      fx = car.x;
      fy = car.y;
    }
    player.mode = 'foot';
    player.foot.x = fx;
    player.foot.y = fy;
    player.foot.angle = car.angle;
    player.foot.vx = 0;
    player.foot.vy = 0;
    player.foot.walk = 0;
    player.invuln = 0.5;
    audio.click();
    showToast('ON FOOT', 'STAY CLOSE TO A RIDE', false, 1.35);
    return;
  }

  const ride = nearbyRide();
  if (!ride) return;
  let car;
  if (ride.type === 'own') {
    car = ride.car;
  } else {
    const idx = traffic.indexOf(ride.car);
    if (idx >= 0) traffic.splice(idx, 1);
    car = ride.car;
    car.kind = 'player';
    car.color = Math.random() < 0.55 ? '#ffb81f' : car.color;
    car.hp = 95;
    car.maxHp = 110;
    car.hitFlash = 0;
    car.brake = false;
    car.dead = false;
    car.vx = Math.cos(car.angle) * Math.min(car.speed, 180);
    car.vy = Math.sin(car.angle) * Math.min(car.speed, 180);
    addWanted(0.35);
    audio.levelUp();
    showToast('NEW RIDE', 'KEEP IT MOVING', false, 1.5);
  }
  player.car = car;
  player.mode = 'car';
  player.foot.vx = 0;
  player.foot.vy = 0;
  player.aimAngle = car.angle;
  cam.x = lerp(cam.x, car.x, 0.55);
  cam.y = lerp(cam.y, car.y, 0.55);
  audio.click();
}

function cycleWeapon() {
  if (game.phase !== 'playing') return;
  let next = player.weapon;
  for (let i = 1; i <= WEAPONS.length; i++) {
    const idx = (player.weapon + i) % WEAPONS.length;
    if (player.ammo[idx] > 0) { next = idx; break; }
  }
  player.weapon = next;
  audio.click();
  updateHUD(true);
}

function throwBomb() {
  if (game.phase !== 'playing' || player.bombs <= 0) return;
  const p = playerPos();
  const a = player.aimAngle;
  player.bombs--;
  const baseVx = player.mode === 'car' && player.car ? player.car.vx : 0;
  const baseVy = player.mode === 'car' && player.car ? player.car.vy : 0;
  grenades.push({
    x: p.x + Math.cos(a) * 20,
    y: p.y + Math.sin(a) * 20,
    vx: Math.cos(a) * 440 + baseVx * 0.35,
    vy: Math.sin(a) * 440 + baseVy * 0.35,
    z: 5, vz: 115, fuse: 1.45, spin: 0
  });
  particles.push({ type: 'ring', x: p.x, y: p.y, vx: 0, vy: 0, life: 0.22, maxLife: 0.22, size: 12 });
  audio.click();
  updateHUD(true);
}

function horn() {
  if (game.phase !== 'playing' || player.mode !== 'car' || player.hornCd > 0) return;
  player.hornCd = 0.5;
  audio.horn();
  const p = playerPos();
  for (const ped of peds) {
    if (Math.hypot(ped.x - p.x, ped.y - p.y) < 300) {
      ped.panic = Math.max(ped.panic, 1.6);
      ped.panicFrom = { x: p.x, y: p.y };
    }
  }
  for (const tr of traffic) {
    if (Math.hypot(tr.x - p.x, tr.y - p.y) < 150) tr.brake = true;
  }
}

function openCodes() {
  if (game.phase !== 'playing') return;
  game.codeOpen = true;
  game.phase = 'paused';
  document.body.classList.add('code');
  input.up = input.down = input.left = input.right = false;
  input.fire = input.brake = false;
  input.joyX = input.joyY = 0;
  ui.codeBox.classList.add('open');
  ui.codeInput.value = '';
  ui.codeInput.placeholder = 'TYPE CODE';
  ui.codeInput.style.borderColor = '';
  audio.engine(false, 0, 0);
  audio.siren(0);
  setTimeout(() => ui.codeInput.focus(), 30);
}

function closeCodes() {
  if (!game.codeOpen) return;
  game.codeOpen = false;
  game.phase = 'playing';
  ui.codeBox.classList.remove('open');
  document.body.classList.remove('code');
  ui.codeInput.blur();
  audio.resume();
}

function applyCode() {
  const code = ui.codeInput.value.trim().toUpperCase();
  if (!code) return;
  if (code === 'RUSH') {
    closeCodes();
    game.cash += 5000;
    audio.cash();
    showToast('CASH DROP', '+$5,000', false, 2);
  } else if (code === 'REPAIR') {
    closeCodes();
    player.health = player.maxHealth;
    if (player.car) player.car.hp = player.car.maxHp;
    audio.pickup();
    showToast('FULL REPAIR', 'BODY AND FRAME', false, 1.7);
  } else if (code === 'AMMO') {
    closeCodes();
    player.ammo[1] = Math.max(player.ammo[1], 150);
    player.ammo[2] = Math.max(player.ammo[2], 24);
    audio.pickup();
    showToast('AMMO CACHE', 'SMG + SHOTGUN', false, 1.7);
  } else if (code === 'BOMBS') {
    closeCodes();
    player.bombs += 5;
    audio.pickup();
    showToast('POCKET ARTILLERY', '+5 BOMBS', false, 1.7);
  } else if (code === 'HEAT') {
    closeCodes();
    game.wanted = 5;
    game.heat = 30;
    game.copTimer = 0.2;
    audio.levelUp();
    showToast('MAXIMUM HEAT', 'GOOD LUCK', true, 2);
  } else if (code === 'GHOST') {
    closeCodes();
    game.wanted = 0;
    game.heat = 0;
    for (const c of cops) c.retreat = true;
    audio.pickup();
    showToast('HEAT CLEARED', 'YOU WERE NEVER HERE', false, 2);
  } else {
    audio.error();
    ui.codeInput.value = '';
    ui.codeInput.placeholder = 'NO SUCH CODE';
    ui.codeInput.style.borderColor = 'rgba(255,75,62,.8)';
    setTimeout(() => { ui.codeInput.style.borderColor = ''; }, 500);
  }
}

function pauseGame() {
  if (game.phase !== 'playing') return;
  game.phase = 'paused';
  document.body.classList.add('paused');
  input.up = input.down = input.left = input.right = false;
  input.fire = input.brake = false;
  input.joyX = input.joyY = 0;
  ui.joybase.style.display = 'none';
  audio.engine(false, 0, 0);
  audio.siren(0);
}

function resumeGame() {
  if (game.phase !== 'paused' || game.codeOpen) return;
  game.phase = 'playing';
  document.body.classList.remove('paused');
  audio.resume();
}

function togglePause() {
  if (game.phase === 'playing') pauseGame();
  else if (game.phase === 'paused' && !game.codeOpen) resumeGame();
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
let fireMouse = false;
let joyPointer = null;
let joyCX = 0, joyCY = 0;

function clearMovement() {
  input.up = input.down = input.left = input.right = false;
  input.fire = input.brake = false;
  input.joyX = input.joyY = 0;
}

window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (game.codeOpen) {
    if (key === 'enter') { e.preventDefault(); applyCode(); }
    if (key === 'escape') { e.preventDefault(); closeCodes(); }
    return;
  }
  if (key === 'm' && !e.repeat) {
    audio.setMuted(!audio.muted);
    return;
  }
  if (game.phase === 'menu') {
    if ((key === 'enter' || key === ' ') && !e.repeat) {
      e.preventDefault();
      startGame();
    }
    return;
  }
  if (game.phase === 'over') {
    if (key === 'r' && !e.repeat) restartGame();
    if (key === 'escape' && !e.repeat) quitToMenu();
    return;
  }
  if (game.phase === 'paused') {
    if ((key === 'escape' || key === 'p') && !e.repeat) resumeGame();
    return;
  }
  if (game.phase !== 'playing') return;

  switch (key) {
    case 'w': case 'arrowup': input.up = true; e.preventDefault(); break;
    case 's': case 'arrowdown': input.down = true; e.preventDefault(); break;
    case 'a': case 'arrowleft': input.left = true; e.preventDefault(); break;
    case 'd': case 'arrowright': input.right = true; e.preventDefault(); break;
    case ' ': input.fire = true; e.preventDefault(); break;
    case 'shift': input.brake = true; e.preventDefault(); break;
    case 'e': if (!e.repeat) enterExit(); break;
    case 'q': if (!e.repeat) cycleWeapon(); break;
    case 'b': if (!e.repeat) throwBomb(); break;
    case 'h': if (!e.repeat) horn(); break;
    case 'c': if (!e.repeat) openCodes(); break;
    case 'p': case 'escape': if (!e.repeat) pauseGame(); break;
  }
});

window.addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase();
  switch (key) {
    case 'w': case 'arrowup': input.up = false; break;
    case 's': case 'arrowdown': input.down = false; break;
    case 'a': case 'arrowleft': input.left = false; break;
    case 'd': case 'arrowright': input.right = false; break;
    case ' ': input.fire = false; break;
    case 'shift': input.brake = false; break;
  }
});

window.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  input.mouseX = e.clientX;
  input.mouseY = e.clientY;
  input.mouseActive = true;
});

$('c').addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse' || e.button !== 0) return;
  audio.resume();
  if (game.phase === 'playing') {
    input.fire = true;
    fireMouse = true;
    e.preventDefault();
  }
});

window.addEventListener('pointerup', () => {
  if (!fireMouse) return;
  fireMouse = false;
  input.fire = false;
});

$('c').addEventListener('contextmenu', (e) => e.preventDefault());

function bindHold(id, onDown, onUp) {
  const el = $(id);
  const down = (e) => {
    e.preventDefault();
    e.stopPropagation();
    audio.resume();
    try { el.setPointerCapture(e.pointerId); } catch {}
    el.classList.add('down');
    onDown();
  };
  const up = (e) => {
    e.preventDefault();
    e.stopPropagation();
    el.classList.remove('down');
    if (onUp) onUp();
  };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('lostpointercapture', up);
}

function bindTap(id, fn) {
  const el = $(id);
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    audio.resume();
    el.classList.add('down');
    setTimeout(() => el.classList.remove('down'), 110);
    fn();
  });
}

bindHold('bFire', () => { if (game.phase === 'playing') input.fire = true; }, () => { input.fire = false; });
bindHold('bBrake', () => { if (game.phase === 'playing') input.brake = true; }, () => { input.brake = false; });
bindTap('bEnter', enterExit);
bindTap('bWpn', cycleWeapon);
bindTap('bBomb', throwBomb);
bindTap('bHorn', horn);
bindTap('bPause', togglePause);
bindTap('bCode', openCodes);

$('zone').addEventListener('pointerdown', (e) => {
  if (game.phase !== 'playing') return;
  if (joyPointer !== null) return;
  e.preventDefault();
  audio.resume();
  joyPointer = e.pointerId;
  joyCX = e.clientX;
  joyCY = e.clientY;
  try { $('zone').setPointerCapture(e.pointerId); } catch {}
  ui.joybase.style.display = 'block';
  ui.joybase.style.left = joyCX + 'px';
  ui.joybase.style.top = joyCY + 'px';
  ui.joyknob.style.transform = 'translate(-50%,-50%)';
});

function updateJoy(e) {
  if (e.pointerId !== joyPointer) return;
  let dx = e.clientX - joyCX;
  let dy = e.clientY - joyCY;
  const max = 42;
  const mag = Math.hypot(dx, dy);
  if (mag > max) { dx = dx / mag * max; dy = dy / mag * max; }
  const strength = Math.min(1, mag / max);
  const dead = mag < 7;
  input.joyX = dead ? 0 : (dx / (mag || 1)) * strength;
  input.joyY = dead ? 0 : (dy / (mag || 1)) * strength;
  ui.joyknob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
}

$('zone').addEventListener('pointermove', updateJoy);
function endJoy(e) {
  if (e.pointerId !== joyPointer) return;
  joyPointer = null;
  input.joyX = 0;
  input.joyY = 0;
  ui.joybase.style.display = 'none';
}
$('zone').addEventListener('pointerup', endJoy);
$('zone').addEventListener('pointercancel', endJoy);
$('zone').addEventListener('lostpointercapture', endJoy);

$('startBtn').addEventListener('click', (e) => {
  e.preventDefault();
  startGame();
});
$('restartBtn').addEventListener('click', (e) => { e.preventDefault(); restartGame(); });
$('menuBtn').addEventListener('click', (e) => { e.preventDefault(); quitToMenu(); });
$('resumeBtn').addEventListener('click', (e) => { e.preventDefault(); resumeGame(); });
$('pauseQuit').addEventListener('click', (e) => { e.preventDefault(); quitToMenu(); });
$('codeGo').addEventListener('click', (e) => { e.preventDefault(); applyCode(); });
$('codeClose').addEventListener('click', (e) => { e.preventDefault(); closeCodes(); });
$('codeBox').addEventListener('pointerdown', (e) => {
  if (e.target === $('codeBox')) closeCodes();
});
$('codeInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); applyCode(); }
  if (e.key === 'Escape') { e.preventDefault(); closeCodes(); }
});

window.addEventListener('resize', () => {
  resize();
  clampCamera();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.phase === 'playing') pauseGame();
});

// ---------------------------------------------------------------------------
// Vehicle physics
// ---------------------------------------------------------------------------
function driveVehicle(car, dt, ctrl) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const rx = -fy;
  const ry = fx;
  let vf = car.vx * fx + car.vy * fy;
  let vl = car.vx * rx + car.vy * ry;
  const maxForward = car.kind === 'cop' ? 455 : 520;
  const maxReverse = 185;
  const throttle = ctrl.throttle || 0;
  const steer = ctrl.steer || 0;
  const brake = !!ctrl.brake;

  if (throttle > 0) {
    if (vf < maxForward) vf += (car.kind === 'cop' ? 390 : 465) * throttle * dt;
  } else if (throttle < 0) {
    if (vf > 12) vf -= 780 * dt;
    else if (vf > -maxReverse) vf -= 240 * dt;
  }
  if (brake) {
    const decel = Math.min(Math.abs(vf), 1020 * dt);
    vf -= Math.sign(vf) * decel;
  }
  if (throttle === 0 && !brake) vf *= Math.exp(-0.72 * dt);
  if (!onRoad(car.x, car.y)) vf *= Math.exp(-0.55 * dt);
  vf = clamp(vf, -maxReverse, maxForward);

  const speedRatio = clamp(Math.abs(vf) / 230, 0, 1);
  const turnRate = 2.45 - 0.88 * clamp(Math.abs(vf) / maxForward, 0, 1);
  const turn = steer * turnRate * dt * speedRatio * Math.sign(vf || 1) * (brake ? 1.5 : 1);
  car.angle = normAngle(car.angle + turn);

  const grip = brake ? 2.5 : 8.6;
  vl *= Math.exp(-grip * dt);
  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  car.vx = nfx * vf - nfy * vl;
  car.vy = nfy * vf + nfx * vl;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = vf;
  return { vf, vl };
}

function resolveCircleBuildings(ent, radius) {
  let impact = 0;
  for (const b of world.buildings) {
    if (ent.x + radius < b.x || ent.x - radius > b.x + b.w || ent.y + radius < b.y || ent.y - radius > b.y + b.h) continue;
    const cx = clamp(ent.x, b.x, b.x + b.w);
    const cy = clamp(ent.y, b.y, b.y + b.h);
    let dx = ent.x - cx;
    let dy = ent.y - cy;
    let d = Math.hypot(dx, dy);
    let nx, ny, pen;
    if (d < 0.0001) {
      const left = ent.x - b.x, right = b.x + b.w - ent.x, top = ent.y - b.y, bottom = b.y + b.h - ent.y;
      const m = Math.min(left, right, top, bottom);
      if (m === left) { nx = -1; ny = 0; } else if (m === right) { nx = 1; ny = 0; } else if (m === top) { nx = 0; ny = -1; } else { nx = 0; ny = 1; }
      pen = radius + m;
    } else {
      nx = dx / d;
      ny = dy / d;
      pen = radius - d;
    }
    ent.x += nx * pen;
    ent.y += ny * pen;
    const vx = ent.vx || 0;
    const vy = ent.vy || 0;
    const vn = vx * nx + vy * ny;
    if (vn < 0) {
      impact = Math.max(impact, -vn);
      ent.vx = vx - vn * nx * 1.25;
      ent.vy = vy - vn * ny * 1.25;
      ent.angle = ent.angle || 0;
    }
  }
  return impact;
}

function clampEntity(ent, radius) {
  let hit = false;
  if (ent.x < radius) { ent.x = radius; if ((ent.vx || 0) < 0) ent.vx = Math.abs(ent.vx) * 0.25; hit = true; }
  if (ent.x > WORLD_SIZE - radius) { ent.x = WORLD_SIZE - radius; if ((ent.vx || 0) > 0) ent.vx = -Math.abs(ent.vx) * 0.25; hit = true; }
  if (ent.y < radius) { ent.y = radius; if ((ent.vy || 0) < 0) ent.vy = Math.abs(ent.vy) * 0.25; hit = true; }
  if (ent.y > WORLD_SIZE - radius) { ent.y = WORLD_SIZE - radius; if ((ent.vy || 0) > 0) ent.vy = -Math.abs(ent.vy) * 0.25; hit = true; }
  return hit;
}

// ---------------------------------------------------------------------------
// Aiming and shooting
// ---------------------------------------------------------------------------
function findAimTarget() {
  const p = playerPos();
  let best = null, bestD = Infinity;
  for (const c of cops) {
    if (c.dead) continue;
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    if (d < 760 && d < bestD) { best = c; bestD = d; }
  }
  if (best) return best;
  for (const t of traffic) {
    if (t.dead) continue;
    const d = Math.hypot(t.x - p.x, t.y - p.y);
    if (d < 480 && d < bestD) { best = t; bestD = d; }
  }
  return best;
}

function updateAim() {
  const target = findAimTarget();
  player.aimTarget = target;
  const p = playerPos();
  if (input.precise && input.mouseActive) {
    const m = screenToWorld(input.mouseX, input.mouseY);
    player.aimAngle = Math.atan2(m.y - p.y, m.x - p.x);
  } else if (target) {
    player.aimAngle = Math.atan2(target.y - p.y, target.x - p.x);
  } else if (player.mode === 'car' && player.car) {
    player.aimAngle = player.car.angle;
  } else if (Math.hypot(player.foot.vx, player.foot.vy) > 8) {
    player.aimAngle = Math.atan2(player.foot.vy, player.foot.vx);
  }
}

function spawnBullet(x, y, angle, speed, damage, owner) {
  bullets.push({
    x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
    life: 0.95, damage, owner
  });
}

function scarePeds(x, y, radius) {
  for (const p of peds) {
    if (p.dead) continue;
    if (Math.hypot(p.x - x, p.y - y) < radius) {
      p.panic = Math.max(p.panic, 2.2);
      p.panicFrom = { x, y };
    }
  }
}

function fireWeapon() {
  if (game.phase !== 'playing' || player.fireCd > 0) return;
  const wi = player.weapon;
  const wpn = WEAPONS[wi];
  if (player.ammo[wi] <= 0) {
    player.weapon = 0;
    player.fireCd = 0.25;
    audio.error();
    return;
  }
  player.fireCd = wpn.rate;
  if (player.ammo[wi] !== Infinity) player.ammo[wi]--;
  const p = playerPos();
  const angle = player.aimAngle;
  const muzzleX = p.x + Math.cos(angle) * (player.mode === 'car' ? 30 : 18);
  const muzzleY = p.y + Math.sin(angle) * (player.mode === 'car' ? 30 : 18);
  for (let i = 0; i < wpn.pellets; i++) {
    const spread = wpn.pellets > 1 ? (Math.random() - 0.5) * wpn.spread * 2.2 : (Math.random() - 0.5) * wpn.spread * 2;
    spawnBullet(muzzleX, muzzleY, angle + spread, wpn.speed, wpn.damage, 'player');
  }
  particles.push({
    type: 'spark', x: muzzleX, y: muzzleY,
    vx: Math.cos(angle) * 100 + (Math.random() - 0.5) * 80,
    vy: Math.sin(angle) * 100 + (Math.random() - 0.5) * 80,
    life: 0.1, maxLife: 0.1, size: 2
  });
  audio.shot(wpn.key);
  addShake(player.mode === 'car' ? 1.4 : 2);
  scarePeds(p.x, p.y, 300);
  if (player.mode === 'foot') player.foot.angle = angle;
}

// ---------------------------------------------------------------------------
// Damage, wrecks, explosions
// ---------------------------------------------------------------------------
function damagePlayer(amount) {
  if (game.phase !== 'playing' || player.invuln > 0) return;
  player.health = clamp(player.health - amount, 0, player.maxHealth);
  player.invuln = 0.34;
  flashHurt(0.32 + amount / 80);
  audio.hurt();
  addShake(5);
  if (player.health <= 0) endRun('wasted');
}

function damagePlayerCar(amount) {
  if (!player.car || player.car.dead) return;
  player.car.hp -= amount;
  player.car.hitFlash = 0.18;
  if (player.car.hp <= 0) wreckPlayerCar();
}

function wreckPlayerCar() {
  if (!player.car || player.car.dead) return;
  const car = player.car;
  car.dead = true;
  car.hp = 0;
  wrecks.push({ x: car.x, y: car.y, angle: car.angle, smoke: 3.5 });
  if (wrecks.length > 22) wrecks.shift();
  const side = Math.random() < 0.5 ? 1 : -1;
  let fx = car.x + Math.cos(car.angle + Math.PI / 2) * side * 48;
  let fy = car.y + Math.sin(car.angle + Math.PI / 2) * side * 48;
  if (isInBuilding(fx, fy, 12)) {
    fx = car.x - Math.cos(car.angle + Math.PI / 2) * side * 48;
    fy = car.y - Math.sin(car.angle + Math.PI / 2) * side * 48;
  }
  if (isInBuilding(fx, fy, 12)) { fx = car.x; fy = car.y; }
  player.car = null;
  player.mode = 'foot';
  player.foot.x = fx;
  player.foot.y = fy;
  player.foot.angle = car.angle;
  player.foot.vx = 0;
  player.foot.vy = 0;
  player.invuln = 0.9;
  player.health = clamp(player.health - 16, 0, player.maxHealth);
  explode(car.x, car.y, 118, 'wreck');
  showToast('RIDE WRECKED', 'FIND NEW WHEELS', true, 2.3);
  if (player.health <= 0) endRun('wasted');
}

function damageTraffic(tr, amount) {
  if (tr.dead) return;
  tr.hp -= amount;
  tr.hitFlash = 0.18;
  if (tr.hp <= 0) destroyTraffic(tr);
}

function destroyTraffic(tr) {
  if (tr.dead) return;
  tr.dead = true;
  wrecks.push({ x: tr.x, y: tr.y, angle: tr.angle, smoke: 2.6 });
  if (wrecks.length > 22) wrecks.shift();
  explode(tr.x, tr.y, 95, 'traffic');
  addWanted(0.35);
}

function damageCop(c, amount) {
  if (c.dead) return;
  c.hp -= amount;
  c.hitFlash = 0.2;
  addWanted(0.17);
  audio.hit();
  if (c.hp <= 0) destroyCop(c);
}

function destroyCop(c) {
  if (c.dead) return;
  c.dead = true;
  wrecks.push({ x: c.x, y: c.y, angle: c.angle, smoke: 3 });
  if (wrecks.length > 22) wrecks.shift();
  game.cash += 180;
  showToast('UNIT DOWN', '+$180', false, 1.35);
  explode(c.x, c.y, 112, 'cop');
  addWanted(0.45);
}

function killPed(ped) {
  if (ped.dead) return;
  ped.dead = true;
  ped.deadAngle = ped.angle + Math.PI / 2 + rand(-0.7, 0.7);
  for (let i = 0; i < 5; i++) {
    particles.push({
      type: 'blood', x: ped.x + rand(-4, 4), y: ped.y + rand(-4, 4),
      vx: rand(-30, 30), vy: rand(-30, 30), life: rand(0.35, 0.8),
      maxLife: 0.8, size: rand(2, 5)
    });
  }
  addWanted(1);
  addShake(2);
}

function explode(x, y, radius, source = 'player') {
  addShake(14);
  addFlash(0.28);
  audio.explosion();
  particles.push({ type: 'ring', x, y, vx: 0, vy: 0, life: 0.55, maxLife: 0.55, size: radius });
  for (let i = 0; i < 26; i++) {
    const a = rand(0, TAU), sp = rand(30, 280);
    particles.push({
      type: 'fire', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: rand(0.2, 0.65), maxLife: 0.65, size: rand(5, 15)
    });
  }
  for (let i = 0; i < 20; i++) {
    const a = rand(0, TAU), sp = rand(16, 120);
    particles.push({
      type: 'smoke', x: x + rand(-10, 10), y: y + rand(-10, 10),
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 14,
      life: rand(0.7, 1.6), maxLife: 1.6, size: rand(9, 23), color: i % 3 ? '74,78,88' : '37,40,47'
    });
  }
  for (let i = 0; i < 16; i++) {
    const a = rand(0, TAU), sp = rand(140, 460);
    particles.push({
      type: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: rand(0.2, 0.5), maxLife: 0.5, size: 2
    });
  }

  for (const c of cops) {
    if (c.dead) continue;
    if (Math.hypot(c.x - x, c.y - y) < radius + 20) damageCop(c, 78);
  }
  for (const tr of traffic) {
    if (tr.dead) continue;
    if (Math.hypot(tr.x - x, tr.y - y) < radius + 14) destroyTraffic(tr);
  }
  for (const p of peds) {
    if (p.dead) continue;
    if (Math.hypot(p.x - x, p.y - y) < radius) killPed(p);
  }
  const pp = playerPos();
  const pd = Math.hypot(pp.x - x, pp.y - y);
  if (pd < radius + 10) {
    if (player.mode === 'car' && player.car) damagePlayerCar(46);
    else damagePlayer(34);
  }
  addWanted(0.3);
}

// ---------------------------------------------------------------------------
// Player update
// ---------------------------------------------------------------------------
function updatePlayer(dt) {
  player.fireCd = Math.max(0, player.fireCd - dt);
  player.invuln = Math.max(0, player.invuln - dt);
  player.hornCd = Math.max(0, player.hornCd - dt);
  player.damageFlash = Math.max(0, player.damageFlash - dt);

  let throttle = clamp((input.up ? 1 : 0) - (input.down ? 1 : 0) - input.joyY, -1, 1);
  let steer = clamp((input.right ? 1 : 0) - (input.left ? 1 : 0) + input.joyX, -1, 1);
  player.lastThrottle = throttle;

  if (player.mode === 'car' && player.car && !player.car.dead) {
    const car = player.car;
    car.crashCd = Math.max(0, (car.crashCd || 0) - dt);
    const res = driveVehicle(car, dt, { throttle, steer, brake: input.brake });
    const lat = Math.abs(-car.vx * Math.sin(car.angle) + car.vy * Math.cos(car.angle));
    player.drift = lat;
    car.brake = input.brake || throttle < 0;

    const impact = resolveCircleBuildings(car, 20);
    clampEntity(car, 28);
    if (impact > 170 && car.crashCd <= 0) {
      damagePlayerCar(impact * 0.024);
      car.crashCd = 0.4;
      addShake(4);
      audio.hit();
      for (let i = 0; i < 5; i++) {
        particles.push({
          type: 'spark', x: car.x + rand(-18, 18), y: car.y + rand(-18, 18),
          vx: rand(-120, 120), vy: rand(-120, 120), life: 0.35, maxLife: 0.35, size: 2
        });
      }
    }

    // Smash through civilian traffic.
    for (const tr of traffic) {
      if (tr.dead) continue;
      const dx = car.x - tr.x, dy = car.y - tr.y;
      const d = Math.hypot(dx, dy);
      if (d < 44) {
        const nx = d > 0.01 ? dx / d : 1;
        const ny = d > 0.01 ? dy / d : 0;
        const overlap = 44 - d;
        car.x += nx * overlap * 0.82;
        car.y += ny * overlap * 0.82;
        tr.x -= nx * overlap * 0.18;
        tr.y -= ny * overlap * 0.18;
        const closing = -((car.vx - tr.vx) * nx + (car.vy - tr.vy) * ny);
        if (closing > 85 && car.crashCd <= 0) {
          car.crashCd = 0.32;
          damagePlayerCar(closing * 0.037);
          damageTraffic(tr, closing * 0.065);
          addShake(3);
          audio.hit();
          for (let i = 0; i < 4; i++) {
            particles.push({ type: 'spark', x: tr.x + rand(-12, 12), y: tr.y + rand(-12, 12), vx: rand(-100, 100), vy: rand(-100, 100), life: 0.3, maxLife: 0.3, size: 2 });
          }
        }
      }
    }

    // Sidewalks are dangerous.
    const carSpeed = Math.hypot(car.vx, car.vy);
    if (carSpeed > 92) {
      for (const ped of peds) {
        if (ped.dead) continue;
        if (Math.hypot(ped.x - car.x, ped.y - car.y) < 25) {
          killPed(ped);
          addShake(3);
        }
      }
    }

    if (player.drift > 60 && carSpeed > 55 && Math.random() < dt * 26) {
      particles.push({
        type: 'smoke', x: car.x - Math.cos(car.angle) * 18 + rand(-6, 6),
        y: car.y - Math.sin(car.angle) * 18 + rand(-6, 6),
        vx: rand(-15, 15), vy: rand(-15, 15) - 4, life: 0.7, maxLife: 0.7,
        size: rand(5, 10), color: '112,117,126'
      });
    }
    if (car.hp < 48 && Math.random() < dt * 11) {
      particles.push({
        type: 'smoke', x: car.x + rand(-10, 10), y: car.y + rand(-10, 10),
        vx: rand(-10, 10), vy: -12, life: 1.1, maxLife: 1.1, size: rand(7, 13),
        color: car.hp < 26 ? '66,56,54' : '82,87,96'
      });
    }

    updateAim();
    if (input.fire) fireWeapon();
    resolveCircleBuildings(car, 20);
    clampEntity(car, 28);
  } else {
    const foot = player.foot;
    let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0) + input.joyX;
    let my = (input.down ? 1 : 0) - (input.up ? 1 : 0) + input.joyY;
    let mag = Math.hypot(mx, my);
    if (mag > 1) { mx /= mag; my /= mag; mag = 1; }
    if (mag < 0.08) { mx = 0; my = 0; mag = 0; }
    const speed = 185;
    foot.vx = mx * speed;
    foot.vy = my * speed;
    foot.x += foot.vx * dt;
    foot.y += foot.vy * dt;
    foot.walk += mag * speed * dt * 0.085;
    if (mag > 0) player.lastMoveAngle = Math.atan2(my, mx);
    clampEntity(foot, 12);
    resolveCircleBuildings(foot, 9);

    // Being clipped by traffic hurts.
    for (const tr of traffic) {
      if (tr.dead) continue;
      if (Math.hypot(tr.x - foot.x, tr.y - foot.y) < 30 && tr.speed > 35 && player.invuln <= 0) {
        damagePlayer(27);
        const a = Math.atan2(foot.y - tr.y, foot.x - tr.x);
        foot.x += Math.cos(a) * 22;
        foot.y += Math.sin(a) * 22;
        addShake(5);
        break;
      }
    }

    updateAim();
    foot.angle += normAngle(player.aimAngle - foot.angle) * Math.min(1, dt * 13);
    if (input.fire) fireWeapon();
  }
}

// ---------------------------------------------------------------------------
// Traffic / pedestrians
// ---------------------------------------------------------------------------
function updateTraffic(dt) {
  for (let i = traffic.length - 1; i >= 0; i--) {
    if (traffic[i].dead) traffic.splice(i, 1);
  }
  for (const tr of traffic) {
    tr.hitFlash = Math.max(0, tr.hitFlash - dt);
    if (tr.brakeTimer > 0) tr.brakeTimer -= dt;
    tr.brake = tr.brakeTimer > 0;
    const speed = tr.brake ? tr.speed * 0.25 : tr.speed;
    tr.along += tr.dir * speed * dt;
    if (tr.along > WORLD_SIZE + 50) tr.along = -50;
    if (tr.along < -50) tr.along = WORLD_SIZE + 50;
    placeTraffic(tr);
    tr.vx = Math.cos(tr.angle) * speed;
    tr.vy = Math.sin(tr.angle) * speed;
  }
}

function updatePeds(dt) {
  const ppos = playerPos();
  for (const p of peds) {
    if (p.dead) continue;
    p.wander -= dt;
    p.panic = Math.max(0, p.panic - dt);
    if (p.panic > 0 && p.panicFrom) {
      p.angle = Math.atan2(p.y - p.panicFrom.y, p.x - p.panicFrom.x) + Math.sin(cam.time * 9 + p.walk) * 0.28;
      p.speed = 86;
    } else {
      p.speed = p.baseSpeed;
      if (p.wander <= 0) {
        p.wander = rand(1.6, 5.2);
        p.angle += rand(-1.5, 1.5);
      }
      if (player.mode === 'car' && player.car && Math.hypot(player.car.vx, player.car.vy) > 80) {
        const d = Math.hypot(p.x - ppos.x, p.y - ppos.y);
        if (d < 105) {
          p.panic = 1.5;
          p.panicFrom = { x: ppos.x, y: ppos.y };
        }
      }
    }
    const sp = p.panic > 0 ? p.speed : p.baseSpeed;
    p.x += Math.cos(p.angle) * sp * dt;
    p.y += Math.sin(p.angle) * sp * dt;
    p.walk += sp * dt * 0.1;
    const hit = resolveCircleBuildings(p, 8);
    if (hit) p.angle += Math.PI / 2 + rand(-0.3, 0.3);
    if (clampEntity(p, 22)) p.angle += Math.PI / 2;
  }
}

// ---------------------------------------------------------------------------
// Police
// ---------------------------------------------------------------------------
function spawnCop() {
  const p = playerPos();
  let spot = null;
  for (let i = 0; i < 45; i++) {
    const q = roadPoint();
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d > 560 && d < 1320) { spot = q; break; }
  }
  if (!spot) {
    spot = { x: clamp(p.x + rand(-1, 1) * 900, 80, WORLD_SIZE - 80), y: clamp(p.y + rand(-1, 1) * 900, 80, WORLD_SIZE - 80) };
  }
  const c = {
    kind: 'cop', x: spot.x, y: spot.y,
    angle: Math.atan2(p.y - spot.y, p.x - spot.x),
    vx: 0, vy: 0, hp: 100, maxHp: 100, color: '#e7ebf2',
    hitFlash: 0, brake: true, dead: false, sirenPhase: Math.random(),
    shootCd: 1.3 + rand(0, 0.9), hitCd: 0, crashCd: 0,
    stuck: 0, recover: 0, retreat: false, retreatTime: 0, sirenOn: true
  };
  cops.push(c);
  audio.siren(0.8);
}

function updateCops(dt) {
  const p = playerPos();
  for (let i = cops.length - 1; i >= 0; i--) {
    const c = cops[i];
    if (c.dead) { cops.splice(i, 1); continue; }
    c.hitFlash = Math.max(0, c.hitFlash - dt);
    c.shootCd -= dt;
    c.hitCd = Math.max(0, (c.hitCd || 0) - dt);
    c.crashCd = Math.max(0, (c.crashCd || 0) - dt);
    c.sirenPhase = (cam.time * 4.8 + c.y * 0.001) % 1;

    const distToPlayer = Math.hypot(p.x - c.x, p.y - c.y);
    if (c.retreat) {
      c.retreatTime -= dt;
      const away = Math.atan2(c.y - p.y, c.x - p.x);
      const diff = normAngle(away - c.angle);
      driveVehicle(c, dt, { throttle: 0.8, steer: clamp(diff * 1.8, -1, 1), brake: false });
      clampEntity(c, 26);
      resolveCircleBuildings(c, 19);
      if (c.retreatTime <= 0 || distToPlayer > 1600) cops.splice(i, 1);
      continue;
    }

    const desired = Math.atan2(p.y - c.y, p.x - c.x);
    let diff = normAngle(desired - c.angle);
    let steer = clamp(diff * 2.1, -1, 1);
    let throttle = 1;
    if (distToPlayer < 90) throttle = 0.45;

    const probeX = c.x + Math.cos(c.angle) * 74;
    const probeY = c.y + Math.sin(c.angle) * 74;
    if (isInBuilding(probeX, probeY, 10)) {
      throttle = 0.38;
      steer = diff > 0 ? 1 : -1;
    }

    if (c.recover > 0) {
      c.recover -= dt;
      throttle = -0.9;
      steer = -steer;
    } else if (Math.hypot(c.vx, c.vy) < 16 && distToPlayer > 90) {
      c.stuck += dt;
      if (c.stuck > 1.35) { c.recover = 1.05; c.stuck = 0; }
    } else {
      c.stuck = Math.max(0, c.stuck - dt * 2);
    }

    driveVehicle(c, dt, { throttle, steer, brake: false });
    c.brake = throttle < 0;
    const impact = resolveCircleBuildings(c, 19);
    clampEntity(c, 27);
    if (impact > 200 && (c.crashCd || 0) <= 0) {
      c.crashCd = 0.5;
      c.hp -= impact * 0.03;
      if (c.hp <= 0) { destroyCop(c); cops.splice(i, 1); continue; }
    }

    // Contact with the player.
    const dx = p.x - c.x, dy = p.y - c.y;
    const d = Math.hypot(dx, dy);
    if (d < 49) {
      const nx = d > 0.01 ? dx / d : 1;
      const ny = d > 0.01 ? dy / d : 0;
      const overlap = 49 - d;
      c.x -= nx * overlap * 0.45;
      c.y -= ny * overlap * 0.45;
      if (player.mode === 'car' && player.car) {
        player.car.x += nx * overlap * 0.55;
        player.car.y += ny * overlap * 0.55;
      } else {
        player.foot.x += nx * overlap * 0.55;
        player.foot.y += ny * overlap * 0.55;
        resolveCircleBuildings(player.foot, 9);
      }
      if (c.hitCd <= 0) {
        c.hitCd = 0.45;
        const closing = Math.abs(-(c.vx * nx + c.vy * ny));
        const dmg = 5 + closing * 0.035;
        if (player.mode === 'car' && player.car) damagePlayerCar(dmg);
        else damagePlayer(9);
        c.hp -= 7;
        addShake(3);
        audio.hit();
        if (c.hp <= 0) { destroyCop(c); cops.splice(i, 1); continue; }
      }
    }

    // Warning shots.
    if (distToPlayer < 430 && c.shootCd <= 0) {
      const clear = !lineBlockedByBuildings(c.x, c.y, p.x, p.y);
      if (clear) {
        c.shootCd = 1.15 + rand(0, 0.7);
        const a = Math.atan2(p.y - c.y, p.x - c.x) + rand(-0.04, 0.04);
        spawnBullet(c.x + Math.cos(a) * 31, c.y + Math.sin(a) * 31, a, 950, 11, 'cop');
        particles.push({ type: 'spark', x: c.x + Math.cos(a) * 31, y: c.y + Math.sin(a) * 31, vx: Math.cos(a) * 70, vy: Math.sin(a) * 70, life: 0.09, maxLife: 0.09, size: 2 });
        audio.shot('pistol');
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Projectiles and pickups
// ---------------------------------------------------------------------------
function updateBullets(dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.life -= dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.life <= 0 || b.x < 0 || b.x > WORLD_SIZE || b.y < 0 || b.y > WORLD_SIZE) {
      bullets.splice(i, 1);
      continue;
    }
    if (isInBuilding(b.x, b.y, 0)) {
      particles.push({ type: 'spark', x: b.x, y: b.y, vx: -b.vx * 0.08, vy: -b.vy * 0.08, life: 0.22, maxLife: 0.22, size: 2 });
      bullets.splice(i, 1);
      continue;
    }

    let hit = false;
    if (b.owner === 'player') {
      for (const c of cops) {
        if (c.dead) continue;
        if (Math.hypot(c.x - b.x, c.y - b.y) < 25) {
          damageCop(c, b.damage);
          hit = true;
          break;
        }
      }
      if (!hit) {
        for (const tr of traffic) {
          if (tr.dead) continue;
          if (Math.hypot(tr.x - b.x, tr.y - b.y) < 23) {
            damageTraffic(tr, b.damage);
            addWanted(0.12);
            hit = true;
            break;
          }
        }
      }
      if (!hit) {
        for (const ped of peds) {
          if (ped.dead) continue;
          if (Math.hypot(ped.x - b.x, ped.y - b.y) < 11) {
            killPed(ped);
            hit = true;
            break;
          }
        }
      }
    } else {
      const p = playerPos();
      if (player.mode === 'car' && player.car) {
        if (Math.hypot(player.car.x - b.x, player.car.y - b.y) < 29) {
          damagePlayerCar(b.damage);
          hit = true;
        }
      } else if (Math.hypot(player.foot.x - b.x, player.foot.y - b.y) < 13) {
        damagePlayer(b.damage);
        hit = true;
      }
    }

    if (hit) {
      particles.push({
        type: 'spark', x: b.x, y: b.y, vx: -b.vx * 0.05 + rand(-50, 50),
        vy: -b.vy * 0.05 + rand(-50, 50), life: 0.2, maxLife: 0.2, size: 2
      });
      bullets.splice(i, 1);
    }
  }
}

function updateGrenades(dt) {
  for (let i = grenades.length - 1; i >= 0; i--) {
    const g = grenades[i];
    g.fuse -= dt;
    g.x += g.vx * dt;
    g.y += g.vy * dt;
    g.vx *= Math.exp(-1.1 * dt);
    g.vy *= Math.exp(-1.1 * dt);
    g.z += g.vz * dt;
    g.vz -= 360 * dt;
    if (g.z < 0) { g.z = 0; g.vz = -g.vz * 0.32; }
    if (g.fuse <= 0) {
      grenades.splice(i, 1);
      explode(g.x, g.y, 142, 'player');
    }
  }
}

function updatePickups(dt) {
  const p = playerPos();
  for (const item of pickups) {
    if (!item.active) continue;
    if (Math.hypot(item.x - p.x, item.y - p.y) > (player.mode === 'car' ? 48 : 31)) continue;
    if (item.type === 'health' && player.health >= player.maxHealth) continue;
    item.active = false;
    if (item.type === 'cash') {
      const amount = Math.round(rand(55, 145));
      game.cash += amount;
      audio.cash();
      if (amount > 110) showToast('STREET CASH', '+' + fmtMoney(amount), false, 1.15);
    } else if (item.type === 'health') {
      player.health = clamp(player.health + 28, 0, player.maxHealth);
      audio.pickup();
      showToast('PATCHED UP', '+28 HEALTH', false, 1.25);
    } else if (item.type === 'ammo') {
      player.ammo[1] = Math.min(240, player.ammo[1] + 45);
      player.ammo[2] = Math.min(30, player.ammo[2] + 4);
      audio.pickup();
      showToast('AMMO', 'SMG + SHOTGUN SHELLS', false, 1.25);
    } else {
      player.bombs++;
      audio.pickup();
      showToast('BOMB', '+1 EXPLOSIVE', false, 1.2);
    }
    for (let i = 0; i < 7; i++) {
      particles.push({
        type: 'spark', x: item.x, y: item.y, vx: rand(-90, 90), vy: rand(-90, 90),
        life: rand(0.2, 0.45), maxLife: 0.45, size: 2
      });
    }
    updateHUD(true);
  }
}

// ---------------------------------------------------------------------------
// Mission, heat and ambient systems
// ---------------------------------------------------------------------------
function updateMission(dt) {
  const m = game.mission;
  const p = playerPos();
  if (m.phase === 'pickup') {
    if (Math.hypot(p.x - m.x, p.y - m.y) < (player.mode === 'car' ? 62 : 38)) {
      const drop = findMissionPoint(900, 1900);
      const dd = Math.hypot(drop.x - p.x, drop.y - p.y);
      m.phase = 'dropoff';
      m.x = drop.x;
      m.y = drop.y;
      m.maxTimer = clamp(52 + dd / 26, 58, 96);
      m.timer = m.maxTimer;
      m.reward = Math.round(300 + dd * 0.47 + rand(20, 180));
      showToast('PACKAGE SECURED', 'DELIVER IT. THE CLOCK IS RUNNING.', false, 2.3);
      audio.levelUp();
      addShake(1.5);
    }
  } else if (m.phase === 'dropoff') {
    m.timer -= dt;
    if (Math.hypot(p.x - m.x, p.y - m.y) < (player.mode === 'car' ? 67 : 40)) {
      game.cash += m.reward;
      game.drops++;
      m.phase = 'done';
      m.delay = 1.7;
      showToast('DROP COMPLETE', '+' + fmtMoney(m.reward), false, 2);
      audio.cash();
      addShake(1.8);
      for (let i = 0; i < 12; i++) {
        particles.push({
          type: 'cash', x: m.x + rand(-20, 20), y: m.y + rand(-20, 20),
          vx: rand(-50, 50), vy: rand(-70, -20), life: rand(0.5, 1.1), maxLife: 1.1, size: 2
        });
      }
    } else if (m.timer <= 0) {
      m.timer = 0;
      m.phase = 'failed';
      m.delay = 2.2;
      game.cash = Math.max(0, game.cash - 150);
      showToast('DEADLINE MISSED', '-$150 · FIND ANOTHER PACKAGE', true, 2.4);
      audio.error();
    }
  } else {
    m.delay -= dt;
    if (m.delay <= 0) {
      setPickupMission(false);
      showToast('NEW PACKAGE MARKED', 'FOLLOW THE GOLD SIGNAL', false, 1.6);
      audio.click();
    }
  }
}

function addWanted(amount) {
  if (game.phase !== 'playing') return;
  const before = Math.min(5, Math.ceil(game.wanted - 0.001));
  game.wanted = clamp(game.wanted + amount, 0, 5);
  game.heat = Math.max(game.heat, 19);
  const after = Math.min(5, Math.ceil(game.wanted - 0.001));
  if (after > before) {
    game.wantedLevel = after;
    game.copTimer = Math.min(game.copTimer, 0.65);
    showToast('WANTED ' + '★'.repeat(after), after >= 4 ? 'ALL UNITS RESPONDING' : 'POLICE DISPATCHED', true, 1.55);
    audio.levelUp();
  }
}

function updateWanted(dt) {
  if (game.wanted > 0) {
    if (game.heat > 0) {
      game.heat -= dt;
    } else {
      const before = Math.ceil(game.wanted - 0.001);
      game.wanted = Math.max(0, game.wanted - dt * 0.29);
      const after = Math.ceil(game.wanted - 0.001);
      if (after < before) {
        showToast('HEAT DROPPING', after > 0 ? 'WANTED ' + '★'.repeat(Math.max(0, after)) : 'YOU ARE CLEAR', false, 1.25);
        game.wantedLevel = Math.max(0, after);
      }
    }
    if (game.wanted <= 0.01) {
      game.wanted = 0;
      game.wantedLevel = 0;
      game.heat = 0;
      for (const c of cops) {
        if (!c.retreat) { c.retreat = true; c.retreatTime = 4.5; }
      }
      audio.siren(0);
      showToast('HEAT LOST', 'THE CITY FORGETS. FOR NOW.', false, 2);
    }
  } else {
    game.heat = 0;
  }

  const level = Math.ceil(game.wanted - 0.001);
  game.wantedLevel = level;
  if (level > 0) {
    const active = cops.filter((c) => !c.retreat && !c.dead).length;
    if (active < Math.min(5, level) && cops.length < 6) {
      game.copTimer -= dt;
      if (game.copTimer <= 0) {
        spawnCop();
        game.copTimer = Math.max(2.2, 5.6 - level * 0.55);
      }
    }
  } else {
    for (const c of cops) {
      if (!c.retreat) { c.retreat = true; c.retreatTime = 4.5; }
    }
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.x += (p.vx || 0) * dt;
    p.y += (p.vy || 0) * dt;
    if (p.type === 'smoke') {
      p.vx *= Math.exp(-1.5 * dt);
      p.vy = (p.vy || 0) * Math.exp(-1.5 * dt) - 5 * dt;
    } else if (p.type === 'spark' || p.type === 'blood') {
      p.vx *= Math.exp(-2.8 * dt);
      p.vy *= Math.exp(-2.8 * dt);
    } else if (p.type === 'cash') {
      p.vy += 80 * dt;
    }
  }
  if (particles.length > 650) particles.splice(0, particles.length - 650);
  for (const w of wrecks) {
    if (w.smoke > 0) w.smoke -= dt;
  }
}

function updateCamera(dt) {
  const baseZoom = clamp(Math.min(view.w / 1450, view.h / 850), 0.58, 1.1);
  if (game.phase === 'menu') {
    const tx = 1450 + Math.sin(cam.time * 0.075) * 420;
    const ty = 1450 + Math.cos(cam.time * 0.052) * 290;
    cam.x = lerp(cam.x, tx, 1 - Math.exp(-dt * 0.8));
    cam.y = lerp(cam.y, ty, 1 - Math.exp(-dt * 0.8));
    cam.zoom = lerp(cam.zoom, baseZoom, 1 - Math.exp(-dt * 2));
  } else {
    const p = playerPos();
    let leadX = 0, leadY = 0;
    let speed = 0;
    if (player.mode === 'car' && player.car) {
      leadX = clamp(player.car.vx * 0.2, -75, 75);
      leadY = clamp(player.car.vy * 0.2, -75, 75);
      speed = Math.hypot(player.car.vx, player.car.vy);
    }
    const tx = p.x + leadX;
    const ty = p.y + leadY;
    cam.x = lerp(cam.x, tx, 1 - Math.exp(-dt * 5.2));
    cam.y = lerp(cam.y, ty, 1 - Math.exp(-dt * 5.2));
    const targetZoom = baseZoom - clamp(speed / 600, 0, 1) * 0.055;
    cam.zoom = lerp(cam.zoom, targetZoom, 1 - Math.exp(-dt * 3));
  }
  clampCamera();
  cam.shake *= Math.exp(-7.2 * dt);
  if (cam.shake < 0.06) cam.shake = 0;
  cam.flash *= Math.exp(-4.8 * dt);
  if (cam.flash < 0.004) cam.flash = 0;
}

function updateAudio() {
  const inCar = game.phase === 'playing' && player.mode === 'car' && player.car && !player.car.dead;
  const speed = inCar ? Math.hypot(player.car.vx, player.car.vy) : 0;
  audio.engine(inCar, speed, player.lastThrottle || 0);
  audio.skid(inCar && speed > 55 && player.drift > 45, clamp(player.drift / 220, 0, 1));
  if (game.phase === 'playing') {
    let nearest = Infinity;
    for (const c of cops) nearest = Math.min(nearest, Math.hypot(c.x - playerPos().x, c.y - playerPos().y));
    audio.siren(nearest < 1400 ? clamp(1 - nearest / 1400, 0, 1) : 0);
  } else {
    audio.siren(0);
  }
}

function updateMenu(dt) {
  updateTraffic(dt);
  updatePeds(dt);
  updateParticles(dt);
  updateCamera(dt);
  audio.engine(false, 0, 0);
  audio.siren(0);
}

function updateOver(dt) {
  updateParticles(dt);
  updateCamera(dt);
  audio.engine(false, 0, 0);
  audio.siren(0);
}

function update(dt) {
  game.runTime += dt;
  game.intro = Math.max(0, game.intro - dt);
  if (game.toastTimer > 0) {
    game.toastTimer -= dt;
    if (game.toastTimer <= 0) hideToast();
  }

  updatePlayer(dt);
  if (game.phase !== 'playing') return;
  updateTraffic(dt);
  updatePeds(dt);
  updateCops(dt);
  updateBullets(dt);
  updateGrenades(dt);
  updatePickups(dt);
  updateMission(dt);
  updateWanted(dt);
  updateParticles(dt);
  updateCamera(dt);
  updateAudio();

  game.hudTimer -= dt;
  if (game.hudTimer <= 0) {
    game.hudTimer = 0.075;
    updateHUD();
  }
}

// ---------------------------------------------------------------------------
// End state
// ---------------------------------------------------------------------------
function endRun(reason) {
  if (game.phase === 'over') return;
  game.phase = 'over';
  game.overReason = reason;
  game.endShown = true;
  clearMovement();
  if (game.cash > game.best) {
    game.best = game.cash;
    saveBest(game.best);
  }
  ui.endTitle.textContent = reason === 'busted' ? 'BUSTED' : 'WASTED';
  ui.endSub.textContent = reason === 'busted' ? 'The city booked you. The night goes on.' : 'The city always collects.';
  ui.endCash.textContent = fmtMoney(game.cash);
  ui.endDrops.textContent = String(game.drops);
  ui.endWanted.textContent = Math.ceil(game.wanted) + '★';
  ui.endBest.textContent = fmtMoney(game.best);
  document.body.classList.remove('paused', 'code');
  document.body.classList.add('over');
  hideToast();
  audio.engine(false, 0, 0);
  audio.siren(0);
  addShake(12);
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------
let lastTime = performance.now();

function frame(now) {
  let dt = (now - lastTime) / 1000;
  lastTime = now;
  dt = Math.min(0.045, Math.max(0, dt));
  cam.time += dt;

  if (game.phase === 'playing') update(dt);
  else if (game.phase === 'menu') updateMenu(dt);
  else if (game.phase === 'over') updateOver(dt);

  render(dt);
  requestAnimationFrame(frame);
}

function init() {
  generateWorld();
  resize();
  resetGame(false);
  refreshBest();
  requestAnimationFrame(frame);
}

init();


