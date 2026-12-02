// Geometri lintasan "Teluk Senja": sebuah loop tertutup dari spline Catmull-Rom
// melalui titik kontrol, disampel rapat supaya mobil bisa menanyakan posisi,
// arah, kelengkungan, dan jarak tempuh di titik mana pun.
import { TRACK } from './config.js';
import { createRng, range, clamp } from './random.js';

const SAMPLES_PER_SEGMENT = 48;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Membangun seluruh data lintasan dari satu seed: sampel tengah, panjang total,
// dekorasi pinggir (pohon, tribun, payung pantai), genangan oli, kerucut,
// bantalan nitro, dan paket power-up.
export function buildTrack(seed) {
  const pts = TRACK.controlPoints;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k += 1) {
      samples.push(catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT));
    }
  }
  const count = samples.length;
  const dist = new Float64Array(count + 1);
  for (let i = 1; i <= count; i += 1) {
    const a = samples[i - 1];
    const b = samples[i % count];
    dist[i] = dist[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const totalLength = dist[count];
  // Kelengkungan tiap sampel, dipakai AI untuk tahu kapan harus mengerem.
  const curvature = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    const a = samples[(i - 6 + count) % count];
    const b = samples[(i + 6) % count];
    const headingA = Math.atan2(samples[(i + 1) % count][1] - samples[i][1], samples[(i + 1) % count][0] - samples[i][0]);
    const headingB = Math.atan2(b[1] - samples[i][1], b[0] - samples[i][0]);
    let d = headingB - headingA;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    const seg = Math.max(1, dist[Math.min(i + 6, count)] - dist[Math.max(i - 6, 0)]);
    curvature[i] = Math.abs(d) / seg;
    void a;
  }

  const rng = createRng(seed);
  const decorations = [];
  const kinds = ['palm', 'pine', 'stand', 'umbrella', 'rock'];
  for (let i = 0; i < 150; i += 1) {
    const s = rng() * totalLength;
    const side = rng() < 0.5 ? -1 : 1;
    const off = TRACK.halfWidth + 26 + rng() * 150;
    const at = sampleAt(samples, dist, totalLength, s);
    const nx = -Math.sin(at.angle);
    const ny = Math.cos(at.angle);
    decorations.push({
      kind: kinds[Math.floor(rng() * kinds.length)],
      x: at.x + nx * side * off,
      y: at.y + ny * side * off,
      size: range(rng, 0.7, 1.4),
      phase: rng() * Math.PI * 2,
    });
  }

  const hazards = [];
  const used = new Set();
  function spreadS(countItems, minGap) {
    const out = [];
    let guard = 0;
    while (out.length < countItems && guard < 400) {
      guard += 1;
      const s = 120 + rng() * (totalLength - 240);
      const bucket = Math.floor(s / minGap);
      if (used.has(bucket)) continue;
      used.add(bucket);
      out.push(s);
    }
    return out;
  }
  for (const s of spreadS(TRACK.oilSlicks, 260)) {
    const at = sampleAt(samples, dist, totalLength, s);
    hazards.push({ kind: 'oil', s, x: at.x + range(rng, -28, 28), y: at.y + range(rng, -28, 28), radius: 26, active: true });
  }
  for (const s of spreadS(TRACK.cones, 200)) {
    const at = sampleAt(samples, dist, totalLength, s);
    hazards.push({ kind: 'cone', s, x: at.x + range(rng, -34, 34), y: at.y + range(rng, -34, 34), radius: 9, active: true });
  }

  const pads = [];
  for (const s of spreadS(TRACK.nitroPads, 320)) {
    const at = sampleAt(samples, dist, totalLength, s);
    pads.push({ s, x: at.x, y: at.y, angle: at.angle, cooldown: 0 });
  }

  const pickups = [];
  const pickupKinds = ['nitro', 'shield', 'repair', 'magnet'];
  for (const s of spreadS(TRACK.pickups, 240)) {
    const at = sampleAt(samples, dist, totalLength, s);
    pickups.push({
      kind: pickupKinds[Math.floor(rng() * pickupKinds.length)],
      s,
      x: at.x + range(rng, -30, 30),
      y: at.y + range(rng, -30, 30),
      active: true,
      bob: rng() * Math.PI * 2,
    });
  }

  const start = sampleAt(samples, dist, totalLength, 0);
  return {
    samples, dist, totalLength, curvature, decorations, hazards, pads, pickups,
    startX: start.x, startY: start.y, startAngle: start.angle,
  };
}

// Posisi + arah lintasan pada jarak tempuh s (0..totalLength).
export function sampleAt(samples, dist, totalLength, s) {
  const count = samples.length;
  let wrapped = ((s % totalLength) + totalLength) % totalLength;
  let lo = 0;
  let hi = count;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (dist[mid] < wrapped) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.max(1, lo);
  const segLen = Math.max(0.0001, dist[i] - dist[i - 1]);
  const t = clamp((wrapped - dist[i - 1]) / segLen, 0, 1);
  const a = samples[i - 1];
  const b = samples[i % count];
  const x = a[0] + (b[0] - a[0]) * t;
  const y = a[1] + (b[1] - a[1]) * t;
  const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
  return { x, y, angle, index: i % count, s: wrapped };
}

// Sampel terdekat dari sebuah titik, mulai dari tebakan indeks terakhir
// (mobil bergerak maju, jadi pencarian lokal hampir selalu cukup).
export function nearestSample(track, x, y, hint) {
  const count = track.samples.length;
  let best = hint % count;
  let bestD = Infinity;
  const span = 40;
  for (let k = -span; k <= span; k += 1) {
    const i = (((hint + k) % count) + count) % count;
    const p = track.samples[i];
    const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  // Kalau tebakan meleset jauh (misalnya habis respawn), cari menyeluruh.
  if (bestD > 400 * 400) {
    for (let i = 0; i < count; i += 1) {
      const p = track.samples[i];
      const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  const p = track.samples[best];
  const q = track.samples[(best + 1) % count];
  const angle = Math.atan2(q[1] - p[1], q[0] - p[0]);
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);
  const lateral = (x - p[0]) * nx + (y - p[1]) * ny;
  const s = track.dist[best];
  return { index: best, s, angle, lateral, distance: Math.sqrt(bestD), offTrack: Math.abs(lateral) > TRACK.halfWidth };
}
