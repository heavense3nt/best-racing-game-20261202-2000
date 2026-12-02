// Dunia balapan: mesin status (judul → hitung mundur → balapan → jeda → tamat),
// skor, nyawa, kerusakan, power-up, partikel, dan klasemen. Semua aturan main
// tinggal di sini; menggambar diserahkan ke render.js.
import { RACE, PLAYER, RIVAL_CARS, PLAYER_CAR, TRACK } from './config.js';
import { buildTrack, sampleAt, nearestSample } from './track.js';
import { makeCar, stepCar, collideCars, driveAI, CAR_LENGTH } from './cars.js';
import { createRng, clamp, range } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_FINISH = 'finish';
export const SCREEN_GAMEOVER = 'gameover';

const BEST_KEY = 'lintasan-senja-best';

export function loadBest() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    const n = raw === null ? 0 : parseInt(raw, 10);
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

export function saveBest(score) {
  try {
    window.localStorage.setItem(BEST_KEY, String(score));
  } catch { /* penyimpanan boleh gagal, skor tetap tampil */ }
}

export function createWorld(seed = 7) {
  const track = buildTrack(seed);
  const rng = createRng(seed * 31 + 5);
  const world = {
    seed,
    track,
    rng,
    screen: SCREEN_TITLE,
    time: 0,
    raceTime: 0,
    countdown: RACE.countdownSeconds,
    countdownTick: RACE.countdownSeconds + 1,
    cars: [],
    player: null,
    particles: [],
    skids: [],
    floaters: [],
    score: 0,
    best: loadBest(),
    lives: RACE.lives,
    position: 6,
    lastPosition: 6,
    driftScore: 0,
    overtakes: 0,
    cleanLaps: 0,
    lapDamage: 0,
    message: '',
    messageUntil: 0,
    camera: { x: track.startX, y: track.startY, zoom: 1 },
    shake: 0,
    finishedOrder: [],
    results: null,
    goShown: false,
  };
  resetGrid(world);
  return world;
}

// Susun 6 mobil di garis start: pemain paling belakang (posisi 6) supaya
// ada balapan yang harus dimenangkan, bukan sekadar bertahan.
export function resetGrid(world) {
  const { track } = world;
  const specs = [PLAYER, ...RIVAL_CARS];
  world.cars = [];
  // Spesifikasi pemain digabung dengan konstanta fisika PLAYER_CAR
  // (PLAYER sendiri hanya membawa nama dan warna).
  const gridOrder = [RIVAL_CARS[0], RIVAL_CARS[1], RIVAL_CARS[2], RIVAL_CARS[3], RIVAL_CARS[4], { ...PLAYER, ...PLAYER_CAR }];
  gridOrder.forEach((spec, i) => {
    const isPlayer = spec.name === PLAYER.name;
    const back = 52 + Math.floor(i / 2) * 52;
    const side = i % 2 === 0 ? -26 : 26;
    const at = sampleAt(track.samples, track.dist, track.totalLength, track.totalLength - back);
    const nx = -Math.sin(at.angle);
    const ny = Math.cos(at.angle);
    const car = makeCar(spec, at.x + nx * side, at.y + ny * side, at.angle, isPlayer);
    car.s = track.totalLength - back;
    car.lastS = car.s;
    car.totalProgress = -back;
    car.sampleIndex = at.index;
    world.cars.push(car);
    if (isPlayer) world.player = car;
  });
  world.player.lapStart = 0;
}

export function startRace(world) {
  resetGrid(world);
  world.screen = SCREEN_COUNTDOWN;
  world.time = 0;
  world.raceTime = 0;
  world.countdown = RACE.countdownSeconds;
  world.countdownTick = RACE.countdownSeconds + 1;
  world.score = 0;
  world.lives = RACE.lives;
  world.position = 6;
  world.lastPosition = 6;
  world.driftScore = 0;
  world.overtakes = 0;
  world.cleanLaps = 0;
  world.lapDamage = 0;
  world.particles = [];
  world.skids = [];
  world.floaters = [];
  world.finishedOrder = [];
  world.results = null;
  world.goShown = false;
  world.message = '';
  for (const h of world.track.hazards) h.active = true;
  for (const p of world.track.pickups) p.active = true;
}

function addFloater(world, x, y, text, color) {
  world.floaters.push({ x, y, text, color, life: 1.4 });
}

function burst(world, x, y, color, count, speed) {
  for (let i = 0; i < count; i += 1) {
    const a = world.rng() * Math.PI * 2;
    const v = range(world.rng, speed * 0.4, speed);
    world.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: range(world.rng, 0.4, 0.9), maxLife: 0.9, size: range(world.rng, 2, 5),
      color, kind: 'spark',
    });
  }
}

function smoke(world, x, y) {
  world.particles.push({
    x: x + range(world.rng, -6, 6), y: y + range(world.rng, -6, 6),
    vx: range(world.rng, -12, 12), vy: range(world.rng, -12, 12),
    life: range(world.rng, 0.5, 1.1), maxLife: 1.1, size: range(world.rng, 5, 10),
    color: '#cfd4d8', kind: 'smoke',
  });
}

function computePosition(world) {
  const ranked = [...world.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return (b.lap * world.track.totalLength + b.totalProgress) - (a.lap * world.track.totalLength + a.totalProgress);
  });
  return ranked.indexOf(world.player) + 1;
}

function onPlayerLap(world, audio) {
  const p = world.player;
  const lapTime = world.raceTime - p.lapStart;
  p.lapStart = world.raceTime;
  p.lastLapTime = lapTime;
  if (lapTime < p.bestLap) p.bestLap = lapTime;
  if (world.lapDamage === 0 && p.lap > 0) {
    world.cleanLaps += 1;
    world.score += RACE.cleanLapBonus;
    addFloater(world, p.x, p.y - 40, `LAP BERSIH +${RACE.cleanLapBonus}`, '#7dff9e');
  }
  world.lapDamage = 0;
  if (p.lap >= RACE.laps) {
    p.finished = true;
    p.finishTime = world.raceTime;
    finishRace(world, audio, false);
  } else {
    audio.lap();
    showMessage(world, `LAP ${p.lap + 1}/${RACE.laps}`);
  }
}

function finishRace(world, audio, crashedOut) {
  const p = world.player;
  const place = computePosition(world);
  const bonus = crashedOut ? 0 : RACE.finishBonusByPlace[place - 1] ?? 0;
  world.score += bonus;
  const order = [...world.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return (b.lap * world.track.totalLength + b.totalProgress) - (a.lap * world.track.totalLength + a.totalProgress);
  });
  world.results = {
    place,
    score: world.score,
    best: Math.max(world.best, world.score),
    time: world.raceTime,
    bestLap: p.bestLap === Infinity ? 0 : p.bestLap,
    overtakes: world.overtakes,
    driftScore: world.driftScore,
    cleanLaps: world.cleanLaps,
    crashedOut,
    order: order.map((c) => ({ name: c.name, color: c.color, time: c.finished ? c.finishTime : 0, lap: c.lap })),
  };
  if (world.score > world.best) {
    world.best = world.score;
    saveBest(world.score);
  }
  world.screen = crashedOut ? SCREEN_GAMEOVER : SCREEN_FINISH;
  audio.finish();
  audio.setEngine(0, false);
  audio.setSkid(false);
}

function crashPlayer(world, audio, cause) {
  const p = world.player;
  world.lives -= 1;
  world.shake = 14;
  burst(world, p.x, p.y, '#ffb347', 26, 260);
  burst(world, p.x, p.y, '#ff5a4e', 18, 180);
  audio.crash(true);
  if (world.lives <= 0) {
    finishRace(world, audio, true);
    return;
  }
  showMessage(world, `${cause} — NYAWA ${world.lives} TERSISA`);
  // Respawn di tengah lintasan, sedikit di belakang titik tabrakan.
  const back = sampleAt(world.track.samples, world.track.dist, world.track.totalLength, p.s - 120);
  p.x = back.x;
  p.y = back.y;
  p.angle = back.angle;
  p.speed = 0;
  p.damage = 0;
  p.spinUntil = 0;
  p.shieldUntil = world.time + 3;
  world.lapDamage = 0;
}

function showMessage(world, text) {
  world.message = text;
  world.messageUntil = world.time + 2.2;
}

function damagePlayer(world, audio, amount, cause) {
  const p = world.player;
  if (p.shieldUntil > world.time || p.finished) return;
  p.damage += amount;
  world.lapDamage += amount;
  world.shake = Math.max(world.shake, 6);
  if (p.damage >= RACE.maxDamage) {
    crashPlayer(world, audio, cause);
  } else {
    audio.crash(false);
    burst(world, p.x, p.y, '#ffd166', 10, 160);
  }
}

// Aksi sekali tekan (Enter mulai, P jeda, R ulang, M bisu) — dibaca sebelum update.
export function handleActions(world, input, audio) {
  if (input.wasPressed('mute')) {
    const muted = audio.toggleMute();
    showMessage(world, muted ? 'SUARA MATI (M)' : 'SUARA HIDUP (M)');
  }
  if (world.screen === SCREEN_TITLE) {
    if (input.wasPressed('enter') || clickedButton(input, 'start')) {
      audio.unlock();
      audio.startMusic();
      startRace(world);
    }
    return;
  }
  if (world.screen === SCREEN_COUNTDOWN) return;
  if (world.screen === SCREEN_RACE) {
    if (input.wasPressed('pause') || input.wasPressed('escape')) {
      world.screen = SCREEN_PAUSE;
      audio.setEngine(0, false);
      audio.setSkid(false);
    }
    return;
  }
  if (world.screen === SCREEN_PAUSE) {
    if (input.wasPressed('pause') || input.wasPressed('escape') || clickedButton(input, 'resume')) {
      world.screen = SCREEN_RACE;
    } else if (input.wasPressed('restart') || clickedButton(input, 'quit')) {
      world.screen = SCREEN_TITLE;
      resetGrid(world);
      audio.setEngine(0, false);
      audio.setSkid(false);
    }
    return;
  }
  if (world.screen === SCREEN_FINISH || world.screen === SCREEN_GAMEOVER) {
    if (input.wasPressed('enter') || input.wasPressed('restart') || clickedButton(input, 'again')) {
      audio.unlock();
      startRace(world);
    } else if (input.wasPressed('escape') || clickedButton(input, 'menu')) {
      world.screen = SCREEN_TITLE;
      resetGrid(world);
    }
  }
}

// Tombol layar (untuk mouse): hitung dari posisi klik terakhir.
export function clickedButton(input, id) {
  const m = input.mouse();
  if (!m.clicked) return false;
  const zones = {
    start: { x: 490, y: 520, w: 300, h: 64 },
    resume: { x: 490, y: 330, w: 300, h: 56 },
    quit: { x: 490, y: 402, w: 300, h: 56 },
    again: { x: 440, y: 560, w: 180, h: 56 },
    menu: { x: 660, y: 560, w: 180, h: 56 },
  };
  const z = zones[id];
  if (!z) return false;
  return m.clickX >= z.x && m.clickX <= z.x + z.w && m.clickY >= z.y && m.clickY <= z.y + z.h;
}

export function updateWorld(world, input, audio, dt) {
  world.time += dt;
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 30);
  for (const f of world.floaters) f.life -= dt;
  world.floaters = world.floaters.filter((f) => f.life > 0);
  for (const p of world.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.98;
    p.vy *= 0.98;
  }
  world.particles = world.particles.filter((p) => p.life > 0);

  if (world.screen === SCREEN_COUNTDOWN) {
    const prev = Math.ceil(world.countdown);
    world.countdown -= dt;
    const now = Math.ceil(world.countdown);
    if (now !== prev && now > 0) audio.beep(false);
    if (world.countdown <= 0) {
      world.screen = SCREEN_RACE;
      world.raceTime = 0;
      world.player.lapStart = 0;
      audio.beep(true);
      showMessage(world, 'GO!');
      world.goShown = true;
    }
    return;
  }
  if (world.screen !== SCREEN_RACE) return;

  world.raceTime += dt;
  const p = world.player;
  const now = world.time;

  // Kemudi pemain: panah/WASD, spasi = rem tangan (drift lebih mudah).
  const drive = {
    throttle: (input.up ? 1 : 0) + (input.down ? -0.7 : 0),
    steer: (input.left ? -1 : 0) + (input.right ? 1 : 0),
    brake: input.brake ? 1 : 0,
  };
  if (input.brake && Math.abs(p.speed) > 200) drive.steer *= 1.25;
  const events = stepCar(p, drive, dt, world.track, now);
  for (const e of events) {
    if (e === 'lap') onPlayerLap(world, audio);
    if (e === 'drift-start') smoke(world, p.x, p.y);
  }
  if (p.drifting) {
    world.driftScore += RACE.driftPointPerSecond * dt;
    world.score += RACE.driftPointPerSecond * dt;
    if (world.rng() < 0.5) smoke(world, p.x - Math.cos(p.angle) * 16, p.y - Math.sin(p.angle) * 16);
    if (world.skids.length === 0 || world.time - world.skids[world.skids.length - 1].t > 0.03) {
      world.skids.push({ x: p.x, y: p.y, angle: p.angle, t: world.time, life: 6 });
    }
  }
  world.skids = world.skids.filter((s) => world.time - s.t < 6).slice(-400);
  audio.setEngine(clamp(Math.abs(p.speed) / PLAYER_CAR.topSpeed, 0, 1), true);
  audio.setSkid(p.drifting);

  // Skor mengalir dari jarak tempuh.
  world.score += Math.max(0, p.totalProgress - (world._lastProgress ?? p.totalProgress)) * 0.02;
  world._lastProgress = p.totalProgress;

  // Rival: AI masing-masing, lalu tabrakan antar semua mobil.
  for (const car of world.cars) {
    if (car.isPlayer || car.finished) continue;
    let ahead = null;
    for (const other of world.cars) {
      if (other === car) continue;
      const gap = other.totalProgress - car.totalProgress;
      if (gap > 0 && gap < 120 && (!ahead || gap < ahead.gap)) {
        ahead = { gap, lateral: other.s === car.s ? 0 : 0 };
      }
    }
    const d = driveAI(car, world.track, ahead, now);
    const evs = stepCar(car, d, dt, world.track, now);
    for (const e of evs) {
      if (e === 'lap' && car.lap >= RACE.laps && !car.finished) {
        car.finished = true;
        car.finishTime = world.raceTime;
      }
    }
    if (car.drifting && world.rng() < 0.3) smoke(world, car.x, car.y);
  }
  for (let i = 0; i < world.cars.length; i += 1) {
    for (let j = i + 1; j < world.cars.length; j += 1) {
      const impact = collideCars(world.cars[i], world.cars[j]);
      if (impact > 120) {
        const victim = world.cars[i].isPlayer ? world.cars[i] : world.cars[j].isPlayer ? world.cars[j] : null;
        if (victim) damagePlayer(world, audio, Math.min(34, impact * 0.12), 'TABRAKAN');
        else if (world.rng() < 0.4) burst(world, (world.cars[i].x + world.cars[j].x) / 2, (world.cars[i].y + world.cars[j].y) / 2, '#ffd166', 6, 120);
      }
    }
  }

  // Posisi + bonus menyalip.
  const pos = computePosition(world);
  if (pos < world.position) {
    const gain = world.position - pos;
    world.overtakes += gain;
    world.score += RACE.overtakeBonus * gain;
    addFloater(world, p.x, p.y - 46, `MENYALIP! +${RACE.overtakeBonus * gain}`, '#7dff9e');
    audio.overtake();
  }
  world.lastPosition = world.position;
  world.position = pos;

  // Genangan oli: mobil berputar.
  for (const h of world.track.hazards) {
    if (!h.active) continue;
    const d = Math.hypot(p.x - h.x, p.y - h.y);
    if (d < h.radius + 12 && p.spinUntil <= now) {
      if (h.kind === 'oil') {
        p.spinUntil = now + 0.9;
        damagePlayer(world, audio, 12, 'TERGELINCIR OLI');
        addFloater(world, p.x, p.y - 40, 'TERGELINCIR!', '#ff9d5c');
        burst(world, p.x, p.y, '#3a3d44', 12, 140);
      } else {
        h.active = false;
        damagePlayer(world, audio, 10, 'MENABRAK KERUCUT');
        addFloater(world, p.x, p.y - 40, 'KERUCUT! -', '#ff9d5c');
        burst(world, h.x, h.y, '#ff7a1a', 10, 150);
      }
    }
    // Rival juga bisa kena oli.
    for (const car of world.cars) {
      if (car.isPlayer) continue;
      if (h.kind === 'oil' && Math.hypot(car.x - h.x, car.y - h.y) < h.radius + 10 && car.spinUntil <= now) {
        car.spinUntil = now + 0.9;
      }
    }
  }

  // Bantalan nitro di aspal.
  for (const pad of world.track.pads) {
    if (pad.cooldown > 0) {
      pad.cooldown -= dt;
      continue;
    }
    if (Math.hypot(p.x - pad.x, p.y - pad.y) < 30) {
      p.nitroUntil = now + 2.2;
      pad.cooldown = 3;
      audio.pickup();
      addFloater(world, p.x, p.y - 40, 'NITRO!', '#4dd8ff');
      burst(world, p.x, p.y, '#4dd8ff', 14, 200);
    }
  }

  // Paket power-up mengambang.
  for (const pk of world.track.pickups) {
    if (!pk.active) continue;
    pk.bob += dt * 3;
    if (Math.hypot(p.x - pk.x, p.y - pk.y) < 30) {
      pk.active = false;
      world.score += RACE.pickupBonus;
      if (pk.kind === 'nitro') {
        p.nitroUntil = now + 3;
        addFloater(world, p.x, p.y - 40, `NITRO +${RACE.pickupBonus}`, '#4dd8ff');
      } else if (pk.kind === 'shield') {
        p.shieldUntil = now + 6;
        addFloater(world, p.x, p.y - 40, `PERISAI +${RACE.pickupBonus}`, '#7dff9e');
      } else if (pk.kind === 'repair') {
        p.damage = 0;
        addFloater(world, p.x, p.y - 40, `REPARASI +${RACE.pickupBonus}`, '#ffd166');
      } else {
        p.nitroUntil = now + 1.5;
        addFloater(world, p.x, p.y - 40, `MAGNET NITRO +${RACE.pickupBonus}`, '#e6d6ff');
      }
      audio.pickup();
      burst(world, pk.x, pk.y, '#ffffff', 12, 160);
    }
  }

  // Kamera mengikuti pemain dengan sedikit goyangan saat tabrakan.
  const cam = world.camera;
  cam.x += (p.x - cam.x) * Math.min(1, dt * 5);
  cam.y += (p.y - cam.y) * Math.min(1, dt * 5);
  const zoomTarget = clamp(1.15 - Math.abs(p.speed) / 1400, 0.8, 1.05);
  cam.zoom += (zoomTarget - cam.zoom) * Math.min(1, dt * 2);

  // Semua rival finis dan pemain belum juga finis: tetap lanjut sampai lap habis.
  if (world.cars.every((c) => c.finished) && !p.finished && world.screen === SCREEN_RACE) {
    // Pemain masih boleh menyelesaikan lap terakhirnya.
  }
}

// Hook debug untuk play-test dan tangkapan layar (dipakai main.js).
export function debugWorld(world, audio) {
  return {
    start() {
      audio.unlock();
      startRace(world);
    },
    setScore(v) { world.score = v; },
    setLives(v) { world.lives = v; },
    damage(v) { damagePlayer(world, audio, v, 'DEBUG'); },
    forceGameOver() {
      world.lives = 0;
      finishRace(world, audio, true);
    },
    forceFinish(place) {
      world.player.lap = RACE.laps;
      finishRace(world, audio, false);
    },
    warpToLap(lap, progress) {
      const p = world.player;
      const s = progress ?? 0;
      const at = sampleAt(world.track.samples, world.track.dist, world.track.totalLength, s);
      p.x = at.x;
      p.y = at.y;
      p.angle = at.angle;
      p.s = s;
      p.lap = lap;
      p.totalProgress = lap * world.track.totalLength + s;
      p.sampleIndex = at.index;
    },
    giveNitro() { world.player.nitroUntil = world.time + 5; },
    spawnRivalNear() {
      const p = world.player;
      const rival = world.cars.find((c) => !c.isPlayer);
      if (rival) {
        rival.x = p.x + 60;
        rival.y = p.y - 30;
        rival.s = p.s + 40;
        rival.totalProgress = p.totalProgress + 40;
      }
    },
  };
}
