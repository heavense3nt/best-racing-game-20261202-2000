// Boot dan loop utama LINTASAN SENJA: pasang kanvas, jalankan dunia 60x/detik,
// gambar tiap frame, dan buka hook debug untuk play-test dan tangkapan layar.
import { VIEW } from './config.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createWorld, handleActions, updateWorld, debugWorld, SCREEN_TITLE } from './race.js';
import { drawWorld } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(window.location.search);
const seedParam = parseInt(params.get('seed') || '', 10);
const world = createWorld(Number.isFinite(seedParam) ? seedParam : 7);
const audio = createAudio();
const input = createInput(canvas);

// Mode tangkapan layar deterministik: ?shot=cover|title|drift|gameover|finish
// menyiapkan satu frame balapan sungguhan, lalu diam di frame itu.
const shot = params.get('shot');
let shotReady = false;
if (shot) {
  try {
    stageShot(shot, world, audio);
  } catch (err) {
    console.error('stageShot gagal:', err);
  }
  shotReady = true;
  drawWorld(ctx, world);
  window.__shotReady = true;
}

let last = performance.now();
let fps = 60;
let frames = 0;
let fpsTimer = 0;

function frame(now) {
  const rawDt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  frames += 1;
  fpsTimer += rawDt;
  if (fpsTimer >= 0.5) {
    fps = Math.round(frames / fpsTimer);
    frames = 0;
    fpsTimer = 0;
  }
  if (!shotReady) {
    handleActions(world, input, audio);
    updateWorld(world, input, audio, rawDt);
    drawWorld(ctx, world);
  }
  input.endFrame();
  window.requestAnimationFrame(frame);
}

if (!shotReady) window.requestAnimationFrame(frame);

// Hook untuk play-test otomatis lewat CDP: membaca state dan mengemudi.
window.__race = {
  debug: debugWorld(world, audio),
  input,
  world,
  fps: () => fps,
  state: () => ({
    screen: world.screen,
    score: Math.floor(world.score),
    lives: world.lives,
    position: world.position,
    lap: world.player.lap,
    speed: Math.abs(world.player.speed),
    damage: Math.floor(world.player.damage),
    raceTime: world.raceTime,
    best: world.best,
    cars: world.cars.length,
    results: world.results,
  }),
  version: 'lintasan-senja/1.0.0',
};
