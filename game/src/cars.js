// Mobil: satu pabrik untuk pemain dan rival, fisika arcade yang sama untuk
// semua — akselerasi, rem, belok yang melemah di kecepatan tinggi, drift saat
// belok keras, dan tabrakan antar mobil yang saling dorong.
import { PLAYER_CAR, TRACK } from './config.js';
import { clamp, angleDelta } from './random.js';
import { sampleAt, nearestSample } from './track.js';

export const CAR_LENGTH = 36;
export const CAR_WIDTH = 18;

export function makeCar(spec, x, y, angle, isPlayer) {
  return {
    name: spec.name,
    color: spec.color,
    accent: spec.accent,
    isPlayer,
    x, y, angle,
    speed: 0,
    steer: 0,
    topSpeed: spec.topSpeed,
    accel: spec.accel,
    grip: spec.grip,
    turnRate: spec.turnRate,
    aggression: spec.aggression ?? 0.5,
    lineOffset: spec.lineOffset ?? 0,
    s: 0,
    lap: 0,
    totalProgress: 0,
    lastS: 0,
    sampleIndex: 0,
    drifting: false,
    driftTime: 0,
    offTrack: false,
    nitroUntil: 0,
    shieldUntil: 0,
    spinUntil: 0,
    damage: 0,
    finished: false,
    finishTime: 0,
    crashed: false,
    bestLap: Infinity,
    lapStart: 0,
    lastLapTime: 0,
    spinAngle: 0,
  };
}

// Satu langkah fisika. `drive` berisi throttle (-1..1), steer (-1..1) dan
// brake (0/1). Mengembalikan peristiwa yang terjadi pada langkah ini.
export function stepCar(car, drive, dt, track, now) {
  const events = [];
  if (car.spinUntil > now) {
    car.spinAngle += dt * 14;
    car.angle += dt * 9;
    car.speed = Math.max(0, car.speed - 500 * dt);
  } else {
    const nitro = car.nitroUntil > now;
    const top = car.topSpeed * (nitro ? 1.45 : 1);
    const onTrack = !car.offTrack;
    const topHere = onTrack ? top : Math.min(top, 230);
    if (drive.throttle > 0) car.speed += car.accel * (nitro ? 1.5 : 1) * drive.throttle * dt;
    if (drive.throttle < 0) car.speed += car.accel * 0.7 * drive.throttle * dt;
    if (drive.brake) car.speed -= 760 * dt;
    const drag = car.offTrack ? 1.6 : 0.35;
    car.speed -= car.speed * drag * dt;
    if (car.speed > topHere) car.speed = Math.max(topHere, car.speed - 900 * dt);
    if (car.speed < -140) car.speed = -140;
    if (Math.abs(car.speed) < 4 && drive.throttle === 0) car.speed = 0;

    const speedFactor = clamp(Math.abs(car.speed) / 320, 0, 1);
    const steerAmount = drive.steer * car.turnRate * (0.55 + 0.45 * (1 - speedFactor * 0.55));
    const direction = car.speed >= 0 ? 1 : -1;
    car.angle += steerAmount * direction * dt * clamp(Math.abs(car.speed) / 60, 0, 1);
    car.steer = drive.steer;

    // Drift: belok keras di kecepatan tinggi membuat mobil meluncur menyamping.
    const hardTurn = Math.abs(drive.steer) > 0.75 && Math.abs(car.speed) > 300;
    if (hardTurn && !car.drifting) {
      car.drifting = true;
      car.driftTime = 0;
      events.push('drift-start');
    }
    if (car.drifting) {
      car.driftTime += dt;
      if (!hardTurn || Math.abs(car.speed) < 180) {
        if (car.driftTime > 0.6) events.push('drift-end');
        car.drifting = false;
      }
    }
  }

  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;

  const near = nearestSample(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.offTrack = near.offTrack;
  const prevS = car.s;
  car.s = near.s;
  let ds = car.s - prevS;
  if (ds < -track.totalLength / 2) ds += track.totalLength;
  if (ds > track.totalLength / 2) ds -= track.totalLength;
  if (Math.abs(ds) < 200) {
    car.totalProgress += ds;
    // Garis start hanya menghitung lap bila mobil benar-benar sudah
    // mengelilingi sebagian besar lintasan (bukan saat start tepat di
    // belakang garis lalu langsung melintasinya).
    if (car.s < 200 && prevS > track.totalLength - 200 && car.totalProgress > track.totalLength * 0.5) {
      car.lap += 1;
      events.push('lap');
    }
  }
  return events;
}

// Tabrakan dua mobil: dorong menjauh dan kurangi kecepatan keduanya.
// Mengembalikan besarnya benturan (0 bila tidak bersentuhan).
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = CAR_LENGTH * 0.82;
  if (d >= min || d === 0) return 0;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const impact = Math.abs(a.speed - b.speed) + 60;
  const avg = (a.speed + b.speed) / 2;
  a.speed = avg * 0.82;
  b.speed = avg * 0.82;
  return impact;
}

// Otak rival: ikuti garis balap (tengah lintasan + offset pribadi), rem lebih
// awal sebelum tikungan tajam, dan tempel mobil di depan saat agresif.
export function driveAI(car, track, ahead, now) {
  const look = clamp(car.speed * 0.55 + 90, 120, 420);
  const target = sampleAt(track.samples, track.dist, track.totalLength, car.s + look);
  const tx = target.x + -Math.sin(target.angle) * car.lineOffset;
  const ty = target.y + Math.cos(target.angle) * car.lineOffset;
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const diff = angleDelta(car.angle, wantAngle);
  let steer = clamp(diff * 2.2, -1, 1);

  // Lihat kelengkungan di depan: tikungan tajam = rem lebih awal.
  let worst = 0;
  for (let d = 60; d <= 420; d += 60) {
    const at = sampleAt(track.samples, track.dist, track.totalLength, car.s + d);
    worst = Math.max(worst, track.curvature[at.index]);
  }
  const cornerSpeed = worst > 0.0016 ? 240 : worst > 0.0009 ? 360 : car.topSpeed;
  let throttle = 1;
  let brake = 0;
  if (car.speed > cornerSpeed) {
    throttle = 0;
    brake = 1;
    if (car.speed > cornerSpeed + 120) steer *= 0.7;
  }
  // Menempel: kalau ada mobil persis di depan, geser sedikit ke sisi kosong.
  if (ahead && ahead.gap < 70 && Math.abs(ahead.lateral) < 40) {
    steer += (ahead.lateral > 0 ? -0.35 : 0.35) * car.aggression;
    steer = clamp(steer, -1, 1);
  }
  // Hindari genangan oli di depan: geser ke sisi yang kosong.
  for (const h of track.hazards) {
    if (h.kind !== 'oil' || !h.active) continue;
    let ds = h.s - car.s;
    if (ds < -track.totalLength / 2) ds += track.totalLength;
    if (ds < 0 || ds > 230) continue;
    const lateral = (h.x - car.x) * -Math.sin(car.angle) + (h.y - car.y) * Math.cos(car.angle);
    if (Math.abs(lateral) < 48) {
      steer += (lateral > 0 ? -0.6 : 0.6);
      steer = clamp(steer, -1, 1);
    }
  }
  // Kembali ke lintasan kalau terlempar keluar.
  if (car.offTrack) {
    const back = sampleAt(track.samples, track.dist, track.totalLength, car.s + 40);
    const toTrack = Math.atan2(back.y - car.y, back.x - car.x);
    steer = clamp(angleDelta(car.angle, toTrack) * 2.5, -1, 1);
    throttle = 0.6;
  }
  return { throttle, steer, brake };
}
