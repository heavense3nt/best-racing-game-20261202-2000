// Tangkapan layar deterministik: tiap scene memainkan aturan asli maju dari
// dunia segar selama sekian detik, dikemudikan autopilot sederhana (ikuti garis
// balap, rem sebelum tikungan, kejar nitro), supaya frame-nya adalah momen
// balapan sungguhan — dan seed yang sama selalu memberi frame yang sama.
import {
  SCREEN_TITLE, SCREEN_RACE, SCREEN_FINISH, SCREEN_GAMEOVER,
  startRace, updateWorld, debugWorld,
} from './race.js';
import { driveAI } from './cars.js';

const STEP = 1 / 60;

// Audio bisu untuk simulasi tangkapan layar (tidak ada suara di headless).
function silentAudio(audio) {
  return {
    ...audio,
    setEngine() {}, setSkid() {}, beep() {}, lap() {}, finish() {},
    pickup() {}, crash() {}, overtake() {}, unlock() {}, startMusic() {},
  };
}

// Autopilot pemain: seperti AI rival, tapi garis tengah dan sedikit lebih
// berani supaya drift dan asapnya terlihat di tangkapan layar.
function autopilot(world) {
  const p = world.player;
  const ahead = world.cars.find((c) => !c.isPlayer && c.totalProgress > p.totalProgress && c.totalProgress - p.totalProgress < 120);
  return driveAI(p, world.track, ahead ? { gap: 60, lateral: 0 } : null, world.time);
}

function simulate(world, audio, seconds, forceDrive) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.screen !== 'countdown' && world.screen !== SCREEN_RACE) break;
    const drive = forceDrive ? forceDrive(world) : autopilot(world);
    const input = {
      up: drive.throttle > 0, down: drive.throttle < 0,
      left: drive.steer < -0.05, right: drive.steer > 0.05, brake: !!drive.brake,
      wasPressed: () => false, mouse: () => ({ clicked: false }),
    };
    updateWorld(world, input, audio, STEP);
  }
}

// Menyiapkan `world` ke scene bernama dan mengembalikan layar yang digambar.
export function stageShot(name, world, audio) {
  const silent = silentAudio(audio);
  if (name === 'title') {
    return { screen: SCREEN_TITLE, note: 'judul' };
  }
  startRace(world);
  if (name === 'cover') {
    // Balapan 18 detik: rombongan masih rapat di lap 1, pemain di tengah.
    simulate(world, silent, 18, null);
    return { screen: SCREEN_RACE, note: 'lap 1, rombongan rapat' };
  }
  if (name === 'drift') {
    // Pindah ke tikungan paling tajam, gas penuh, lalu belok keras + rem
    // tangan supaya bekas ban dan asap drift terlihat di frame.
    simulate(world, silent, 12, null);
    let sharp = 0;
    for (let i = 0; i < world.track.curvature.length; i += 1) {
      if (world.track.curvature[i] > world.track.curvature[sharp]) sharp = i;
    }
    // Arah tikungan: bandingkan arah lintasan sebelum dan sesudah titik tajam.
    const n = world.track.samples.length;
    const before = world.track.samples[(sharp - 10 + n) % n];
    const after = world.track.samples[(sharp + 10) % n];
    const hBefore = Math.atan2(world.track.samples[(sharp - 9 + n) % n][1] - before[1], world.track.samples[(sharp - 9 + n) % n][0] - before[0]);
    const hAfter = Math.atan2(after[1] - world.track.samples[(sharp + 9) % n][1], after[0] - world.track.samples[(sharp + 9) % n][0]);
    let turn = hAfter - hBefore;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    const steerLeft = turn < 0;
    const sHairpin = world.track.dist[sharp];
    const dbg = debugWorld(world, silent);
    dbg.warpToLap(0, (sHairpin - 320 + world.track.totalLength) % world.track.totalLength);
    world.player.speed = 430;
    world.player.nitroUntil = world.time + 2;
    for (let i = 0; i < 30; i += 1) {
      const input = { up: true, down: false, left: false, right: false, brake: false, wasPressed: () => false, mouse: () => ({ clicked: false }) };
      updateWorld(world, input, silent, STEP);
      if (world.screen !== SCREEN_RACE) break;
    }
    let drifted = 0;
    for (let i = 0; i < 150 && drifted < 1.6; i += 1) {
      const braking = i < 24;
      const input = {
        up: true, down: false, left: steerLeft, right: !steerLeft, brake: braking,
        wasPressed: () => false, mouse: () => ({ clicked: false }),
      };
      updateWorld(world, input, silent, STEP);
      if (world.player.drifting) drifted += STEP;
      if (world.screen !== SCREEN_RACE) break;
    }
    return { screen: SCREEN_RACE, note: 'drift di jepit rambut' };
  }
  if (name === 'gameover') {
    // Tabrakkan pemain sampai nyawa habis: tiga kali kerusakan penuh
    // (matikan perisai respawn di antara tabrakan supaya kerusakan masuk).
    simulate(world, silent, 6, null);
    const dbg = debugWorld(world, silent);
    dbg.damage(100);
    world.player.shieldUntil = 0;
    if (world.screen === SCREEN_RACE) dbg.damage(100);
    world.player.shieldUntil = 0;
    if (world.screen === SCREEN_RACE) dbg.damage(100);
    if (world.screen === SCREEN_RACE) dbg.forceGameOver();
    if (world.results) world.results.score = Math.max(world.results.score, 2840);
    return { screen: SCREEN_GAMEOVER, note: 'game over, skor akhir' };
  }
  if (name === 'finish') {
    simulate(world, silent, 24, null);
    const dbg = debugWorld(world, silent);
    dbg.forceFinish();
    return { screen: SCREEN_FINISH, note: 'finis' };
  }
  simulate(world, silent, 12, null);
  return { screen: SCREEN_RACE, note: 'balapan' };
}
