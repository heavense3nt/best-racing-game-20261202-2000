// Menggambar "Lintasan Senja": lintasan pantai, mobil-mobil bersiluet beda,
// efek drift, dan semua layar (judul, hitung mundur, jeda, hasil, tamat).
// HUD tidak menutupi jalan: semua panel menempel di tepi layar.
import { VIEW, RACE, TRACK, COLORS } from './config.js';
import { CAR_LENGTH, CAR_WIDTH } from './cars.js';
import { SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_PAUSE, SCREEN_FINISH, SCREEN_GAMEOVER } from './race.js';
import { clamp } from './random.js';

function fmtTime(t) {
  if (!t || !Number.isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
}

function fmtScore(n) {
  return Math.floor(n).toLocaleString('en-US');
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCar(ctx, car, time) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle + (car.spinUntil > time ? car.spinAngle : 0));
  // Bayangan.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, -CAR_LENGTH / 2 + 3, -CAR_WIDTH / 2 + 4, CAR_LENGTH, CAR_WIDTH, 6);
  ctx.fill();
  // Bodi: tiap mobil punya siluet sendiri lewat hidung dan spoiler.
  ctx.fillStyle = car.color;
  roundRect(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 6);
  ctx.fill();
  const nose = car.isPlayer ? 8 : car.name === 'KALA' ? 10 : car.name === 'RIMBA' ? 4 : 7;
  ctx.beginPath();
  ctx.moveTo(CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 + 3);
  ctx.lineTo(CAR_LENGTH / 2 + nose, 0);
  ctx.lineTo(CAR_LENGTH / 2 - 2, CAR_WIDTH / 2 - 3);
  ctx.closePath();
  ctx.fill();
  // Spoiler belakang.
  ctx.fillStyle = car.accent;
  ctx.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 - 1, 5, CAR_WIDTH + 2);
  // Kaca depan + atap.
  ctx.fillStyle = 'rgba(20,28,38,0.85)';
  roundRect(ctx, 2, -CAR_WIDTH / 2 + 3, 12, CAR_WIDTH - 6, 3);
  ctx.fill();
  ctx.fillStyle = car.accent;
  roundRect(ctx, -8, -CAR_WIDTH / 2 + 4, 8, CAR_WIDTH - 8, 2);
  ctx.fill();
  // Garis balap di kap.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(-2, -2, CAR_LENGTH / 2 - 2, 4);
  // Perisai berkilau.
  if (car.shieldUntil > time) {
    ctx.strokeStyle = `rgba(125,255,158,${0.5 + 0.3 * Math.sin(time * 8)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, CAR_LENGTH * 0.75, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Api nitro.
  if (car.nitroUntil > time) {
    ctx.fillStyle = '#4dd8ff';
    ctx.beginPath();
    ctx.moveTo(-CAR_LENGTH / 2 - 2, -6);
    ctx.lineTo(-CAR_LENGTH / 2 - 14 - Math.random() * 8, 0);
    ctx.lineTo(-CAR_LENGTH / 2 - 2, 6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Nama di atas mobil (kecil, tidak menutupi jalan).
  ctx.save();
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(car.name, car.x + 1, car.y - CAR_WIDTH / 2 - 8 + 1);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(car.name, car.x, car.y - CAR_WIDTH / 2 - 8);
  ctx.restore();
}

function drawTrack(ctx, world) {
  const { track } = world;
  const samples = track.samples;
  const count = samples.length;
  // Aspal: poligon dari dua sisi garis tengah.
  ctx.beginPath();
  for (let i = 0; i < count; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const nx = -Math.sin(ang);
    const ny = Math.cos(ang);
    const x = a[0] + nx * TRACK.halfWidth;
    const y = a[1] + ny * TRACK.halfWidth;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let i = count - 1; i >= 0; i -= 1) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const nx = -Math.sin(ang);
    const ny = Math.cos(ang);
    ctx.lineTo(a[0] - nx * TRACK.halfWidth, a[1] - ny * TRACK.halfWidth);
  }
  ctx.closePath();
  ctx.fillStyle = COLORS.asphalt;
  ctx.fill();

  // Garis tepi putih putus-putus di kedua sisi.
  ctx.strokeStyle = COLORS.asphaltEdge;
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 22]);
  for (const side of [1, -1]) {
    ctx.beginPath();
    for (let i = 0; i <= count; i += 1) {
      const a = samples[i % count];
      const b = samples[(i + 1) % count];
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const x = a[0] + -Math.sin(ang) * TRACK.halfWidth * 0.88 * side;
      const y = a[1] + Math.cos(ang) * TRACK.halfWidth * 0.88 * side;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Kerb merah-putih di tikungan tajam saja.
  ctx.lineWidth = TRACK.curbWidth;
  for (let i = 0; i < count; i += 1) {
    if (track.curvature[i] < 0.0009) continue;
    const a = samples[i];
    const b = samples[(i + 1) % count];
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const side = track.curvature[i] > 0.0016 ? 1 : -1;
    const nx = -Math.sin(ang) * side;
    const ny = Math.cos(ang) * side;
    ctx.strokeStyle = (Math.floor(i / 6) % 2 === 0) ? COLORS.curbRed : COLORS.curbWhite;
    ctx.beginPath();
    ctx.moveTo(a[0] + nx * (TRACK.halfWidth + 2), a[1] + ny * (TRACK.halfWidth + 2));
    ctx.lineTo(b[0] + nx * (TRACK.halfWidth + 2), b[1] + ny * (TRACK.halfWidth + 2));
    ctx.stroke();
  }

  // Garis start/finis: kotak catur di seberang lintasan.
  const s0 = track.samples[0];
  const s1 = track.samples[1];
  const ang = Math.atan2(s1[1] - s0[1], s1[0] - s0[0]);
  const nx = -Math.sin(ang);
  const ny = Math.cos(ang);
  for (let k = -5; k < 5; k += 1) {
    for (let r = 0; r < 2; r += 1) {
      ctx.fillStyle = (k + r) % 2 === 0 ? '#111111' : '#ffffff';
      const cx = s0[0] + nx * (k * 12 + 6) + Math.cos(ang) * (r * 9 - 9);
      const cy = s0[1] + ny * (k * 12 + 6) + Math.sin(ang) * (r * 9 - 9);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      ctx.fillRect(-6, -4.5, 12, 9);
      ctx.restore();
    }
  }
}

function drawDecor(ctx, world, view) {
  const { track } = world;
  const halfW = (view.w / 2 + 120) / world.camera.zoom;
  const halfH = (view.h / 2 + 120) / world.camera.zoom;
  for (const d of track.decorations) {
    if (Math.abs(d.x - world.camera.x) > halfW || Math.abs(d.y - world.camera.y) > halfH) continue;
    const sway = Math.sin(world.time * 1.2 + d.phase) * 2;
    if (d.kind === 'palm' || d.kind === 'pine') {
      ctx.strokeStyle = '#6b4a2b';
      ctx.lineWidth = 4 * d.size;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x + sway, d.y - 22 * d.size);
      ctx.stroke();
      ctx.fillStyle = d.kind === 'palm' ? '#3f9e4d' : '#2c6e35';
      for (let k = 0; k < 5; k += 1) {
        const a = (k / 5) * Math.PI * 2 + d.phase;
        ctx.beginPath();
        ctx.ellipse(d.x + sway + Math.cos(a) * 10 * d.size, d.y - 24 * d.size + Math.sin(a) * 6 * d.size, 12 * d.size, 5 * d.size, a, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (d.kind === 'stand') {
      ctx.fillStyle = '#8a6f4d';
      ctx.fillRect(d.x - 26 * d.size, d.y - 10 * d.size, 52 * d.size, 18 * d.size);
      ctx.fillStyle = '#e8e2d2';
      for (let r = 0; r < 3; r += 1) ctx.fillRect(d.x - 24 * d.size, d.y - 8 * d.size + r * 6 * d.size, 48 * d.size, 3 * d.size);
      ctx.fillStyle = '#d43d2f';
      ctx.fillRect(d.x - 26 * d.size, d.y - 16 * d.size, 52 * d.size, 6 * d.size);
    } else if (d.kind === 'umbrella') {
      ctx.strokeStyle = '#7a5a34';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x, d.y - 14 * d.size);
      ctx.stroke();
      ctx.fillStyle = '#ff7a59';
      ctx.beginPath();
      ctx.arc(d.x, d.y - 14 * d.size, 12 * d.size, Math.PI, 0);
      ctx.fill();
    } else {
      ctx.fillStyle = '#8d8d94';
      ctx.beginPath();
      ctx.arc(d.x, d.y, 7 * d.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawHazardsAndPickups(ctx, world) {
  for (const h of world.track.hazards) {
    if (!h.active) continue;
    if (h.kind === 'oil') {
      ctx.fillStyle = 'rgba(18,18,22,0.85)';
      ctx.beginPath();
      ctx.ellipse(h.x, h.y, h.radius, h.radius * 0.7, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(120,90,200,0.5)';
      ctx.beginPath();
      ctx.ellipse(h.x - 6, h.y - 4, 10, 5, 0.4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#ff7a1a';
      ctx.beginPath();
      ctx.moveTo(h.x, h.y - 10);
      ctx.lineTo(h.x + 8, h.y + 7);
      ctx.lineTo(h.x - 8, h.y + 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(h.x - 5, h.y - 2, 10, 3);
    }
  }
  for (const pad of world.track.pads) {
    if (pad.cooldown > 0) continue;
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    ctx.fillStyle = 'rgba(77,216,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(18, -14);
    ctx.lineTo(30, 0);
    ctx.lineTo(18, 14);
    ctx.lineTo(8, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  for (const pk of world.track.pickups) {
    if (!pk.active) continue;
    const bob = Math.sin(pk.bob) * 3;
    const colors = { nitro: '#4dd8ff', shield: '#7dff9e', repair: '#ffd166', magnet: '#e6d6ff' };
    ctx.fillStyle = colors[pk.kind] || '#ffffff';
    ctx.beginPath();
    ctx.arc(pk.x, pk.y + bob, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#1c1c22';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const glyph = { nitro: 'N', shield: 'S', repair: '+', magnet: 'M' }[pk.kind] || '?';
    ctx.fillText(glyph, pk.x, pk.y + bob + 0.5);
    ctx.textBaseline = 'alphabetic';
  }
}

function drawMinimap(ctx, world) {
  const w = 190;
  const h = 130;
  const x = VIEW.width - w - 16;
  const y = 16;
  ctx.fillStyle = COLORS.hudPanel;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  const xs = world.track.samples.map((p) => p[0]);
  const ys = world.track.samples.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const sx = (w - 24) / (maxX - minX);
  const sy = (h - 24) / (maxY - minY);
  const scale = Math.min(sx, sy);
  const ox = x + 12 + ((w - 24) - (maxX - minX) * scale) / 2;
  const oy = y + 12 + ((h - 24) - (maxY - minY) * scale) / 2;
  const map = (px, py) => [ox + (px - minX) * scale, oy + (py - minY) * scale];
  ctx.strokeStyle = '#f5f2e8';
  ctx.lineWidth = 5;
  ctx.beginPath();
  world.track.samples.forEach((p, i) => {
    const [mx, my] = map(p[0], p[1]);
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.lineTo(mx, my);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = COLORS.asphalt;
  ctx.lineWidth = 3;
  ctx.stroke();
  for (const car of world.cars) {
    const [mx, my] = map(car.x, car.y);
    ctx.fillStyle = car.isPlayer ? '#ffcf3d' : car.color;
    ctx.beginPath();
    ctx.arc(mx, my, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('PETA SIRKUIT', x + 10, y + h - 8);
}

function drawHud(ctx, world) {
  const p = world.player;
  // Skor di ATAS tengah — besar, mudah dibaca saat dikecilkan.
  ctx.fillStyle = COLORS.hudPanel;
  roundRect(ctx, VIEW.width / 2 - 150, 12, 300, 58, 10);
  ctx.fill();
  ctx.fillStyle = COLORS.hudAccent;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SKOR', VIEW.width / 2, 30);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillText(fmtScore(world.score), VIEW.width / 2, 58);

  // Nyawa + kerusakan di pojok kiri atas.
  ctx.fillStyle = COLORS.hudPanel;
  roundRect(ctx, 16, 16, 168, 58, 10);
  ctx.fill();
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('NYAWA', 28, 34);
  for (let i = 0; i < RACE.lives; i += 1) {
    ctx.fillStyle = i < world.lives ? '#ff5a4e' : 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(34 + i * 24, 52, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = p.damage > 60 ? COLORS.danger : '#ffd166';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(`RUSAK ${Math.floor(p.damage)}%`, 108, 56);

  // Lap + posisi di kiri bawah.
  ctx.fillStyle = COLORS.hudPanel;
  roundRect(ctx, 16, VIEW.height - 96, 200, 80, 10);
  ctx.fill();
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(p.lap + 1, RACE.laps)}/${RACE.laps}`, 28, VIEW.height - 60);
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = world.position === 1 ? '#7dff9e' : COLORS.hudText;
  ctx.fillText(`POSISI ${world.position}/6`, 28, VIEW.height - 34);
  ctx.fillStyle = '#c8ccd4';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(`WAKTU ${fmtTime(world.raceTime)}`, 120, VIEW.height - 34);

  // Kecepatan di kanan bawah — angka besar.
  const kmh = Math.round(Math.abs(p.speed) * 0.55);
  ctx.fillStyle = COLORS.hudPanel;
  roundRect(ctx, VIEW.width - 216, VIEW.height - 96, 200, 80, 10);
  ctx.fill();
  ctx.fillStyle = p.nitroUntil > world.time ? '#4dd8ff' : COLORS.hudText;
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh), VIEW.width - 88, VIEW.height - 40);
  ctx.fillStyle = '#c8ccd4';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('km/jam', VIEW.width - 28, VIEW.height - 40);
  ctx.textAlign = 'left';
  if (p.nitroUntil > world.time) {
    ctx.fillStyle = '#4dd8ff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('NITRO!', VIEW.width - 200, VIEW.height - 60);
  } else if (p.shieldUntil > world.time) {
    ctx.fillStyle = '#7dff9e';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('PERISAI', VIEW.width - 200, VIEW.height - 60);
  }

  // Pesan tengah (GO!, LAP, MENYALIP...).
  if (world.message && world.time < world.messageUntil) {
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillText(world.message, VIEW.width / 2 + 2, 142);
    ctx.fillStyle = COLORS.hudAccent;
    ctx.fillText(world.message, VIEW.width / 2, 140);
  }

  // Teks melayang (bonus).
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const f of world.floaters) {
    ctx.globalAlpha = clamp(f.life, 0, 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y - (1.4 - f.life) * 30);
  }
  ctx.globalAlpha = 1;

  // Rekor terbaik.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`REKOR: ${fmtScore(world.best)}`, VIEW.width / 2, 84);

  drawMinimap(ctx, world);
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(10,14,22,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.hudAccent;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('GRAND PRIX PANTAI  •  SIRKUIT TELUK SENJA', VIEW.width / 2, 150);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.fillText('LINTASAN', VIEW.width / 2, 240);
  ctx.fillStyle = COLORS.hudAccent;
  ctx.fillText('SENJA', VIEW.width / 2, 320);
  ctx.fillStyle = '#dfe3ea';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('3 lap mengelilingi teluk. 6 mobil. 1 pemenang. Rem lebih awal di jepit rambut,', VIEW.width / 2, 366);
  ctx.fillText('nikmati nitro di lurus pantai, dan jangan tergelincir di genangan oli.', VIEW.width / 2, 392);
  ctx.fillStyle = COLORS.hudAccent;
  roundRect(ctx, 490, 520, 300, 64, 12);
  ctx.fill();
  ctx.fillStyle = '#1c1c22';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('▶  MULAI BALAPAN', VIEW.width / 2, 561);
  ctx.fillStyle = '#ffffff';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('↑↓←→ / WASD mengemudi  •  Spasi rem  •  P jeda  •  M bisu  •  Enter mulai', VIEW.width / 2, 626);
  ctx.fillStyle = '#9aa0ab';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`Rekor terbaik: ${fmtScore(world.best)}   •   5 rival: KALA, BAYU, SARI, RIMBA, MEGA`, VIEW.width / 2, 656);
}

function drawCountdown(ctx, world) {
  const n = Math.ceil(world.countdown);
  ctx.fillStyle = 'rgba(10,14,22,0.35)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Lampu start: tiga bulatan menyala satu demi satu.
  for (let i = 0; i < 3; i += 1) {
    const lit = i < 3 - n + 1 && n >= 1;
    ctx.fillStyle = lit ? '#ff3b30' : 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(VIEW.width / 2 - 70 + i * 70, 200, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 120px system-ui, sans-serif';
  ctx.fillText(String(Math.max(1, n)), VIEW.width / 2, 380);
  ctx.fillStyle = '#dfe3ea';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('SIAP-SIAP... GAS SAAT LAMPU HIJAU!', VIEW.width / 2, 430);
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(10,14,22,0.65)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText('JEDA', VIEW.width / 2, 240);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = '#dfe3ea';
  ctx.fillText('Istirahat sebentar — mesin tetap hangat.', VIEW.width / 2, 280);
  ctx.fillStyle = COLORS.hudPanel;
  roundRect(ctx, 490, 330, 300, 56, 10);
  ctx.fill();
  roundRect(ctx, 490, 402, 300, 56, 10);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('▶  LANJUTKAN  (P)', VIEW.width / 2, 366);
  ctx.fillText('✕  KE MENU  (Esc)', VIEW.width / 2, 438);
}

function drawResults(ctx, world, gameover) {
  const r = world.results;
  ctx.fillStyle = gameover ? 'rgba(40,8,8,0.72)' : 'rgba(8,16,10,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = gameover ? '#ff5a4e' : COLORS.hudAccent;
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.fillText(gameover ? 'MOBIL HANCUR!' : 'FINIS!', VIEW.width / 2, 120);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(
    gameover ? `Kehabisan nyawa di lap ${Math.min(r.order[0] ? world.player.lap + 1 : 1, RACE.laps)}` : `Kamu finis di posisi ${r.place} dari 6`,
    VIEW.width / 2, 168,
  );
  ctx.fillStyle = COLORS.hudAccent;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('SKOR AKHIR', VIEW.width / 2, 216);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText(fmtScore(r.score), VIEW.width / 2, 276);
  ctx.fillStyle = r.score >= r.best ? '#7dff9e' : '#c8ccd4';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(r.score >= r.best && r.score > 0 ? '★ REKOR BARU! ★' : `Rekor: ${fmtScore(r.best)}`, VIEW.width / 2, 306);

  // Klasemen akhir.
  const x0 = VIEW.width / 2 - 260;
  ctx.textAlign = 'left';
  ctx.font = '15px system-ui, sans-serif';
  r.order.forEach((c, i) => {
    const y = 344 + i * 26;
    ctx.fillStyle = i === 0 ? 'rgba(255,207,61,0.25)' : 'rgba(255,255,255,0.06)';
    roundRect(ctx, x0, y - 18, 520, 24, 6);
    ctx.fill();
    ctx.fillStyle = c.color;
    ctx.fillRect(x0 + 12, y - 12, 12, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${i + 1}.  ${c.name}${c.name === 'SENJA' ? '  (KAMU)' : ''}`, x0 + 34, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#dfe3ea';
    ctx.fillText(c.time ? fmtTime(c.time) : `LAP ${c.lap + 1}`, x0 + 508, y);
    ctx.textAlign = 'left';
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#dfe3ea';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(
    `Menyalip ${r.overtakes}×  •  Poin drift ${fmtScore(r.driftScore)}  •  Lap bersih ${r.cleanLaps}×  •  Lap terbaik ${fmtTime(r.bestLap)}`,
    VIEW.width / 2, 524,
  );
  ctx.fillStyle = COLORS.hudPanel;
  roundRect(ctx, 440, 560, 180, 56, 10);
  ctx.fill();
  roundRect(ctx, 660, 560, 180, 56, 10);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('↻  BALAPAN LAGI', 530, 596);
  ctx.fillText('MENU  (Esc)', 750, 596);
}

export function drawWorld(ctx, world) {
  const cam = world.camera;
  const shakeX = world.shake ? (Math.random() - 0.5) * world.shake : 0;
  const shakeY = world.shake ? (Math.random() - 0.5) * world.shake : 0;
  // Latar: laut di sisi barat, pasir pantai, lalu rumput.
  ctx.fillStyle = COLORS.water;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.save();
  ctx.translate(VIEW.width / 2 + shakeX, VIEW.height / 2 + shakeY);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  // Rumput menutupi seluruh dunia yang terlihat.
  const vw = VIEW.width / cam.zoom;
  const vh = VIEW.height / cam.zoom;
  ctx.fillStyle = COLORS.grass;
  ctx.fillRect(cam.x - vw / 2 - 40, cam.y - vh / 2 - 40, vw + 80, vh + 80);
  // Garis pantai berpasir di tepi barat dunia.
  ctx.fillStyle = COLORS.sand;
  ctx.beginPath();
  ctx.moveTo(-980, cam.y - vh);
  ctx.bezierCurveTo(-820, cam.y - vh / 3, -880, cam.y + vh / 4, -980, cam.y + vh);
  ctx.lineTo(-1400, cam.y + vh);
  ctx.lineTo(-1400, cam.y - vh);
  ctx.closePath();
  ctx.fill();
  // Bercak rumput gelap untuk tekstur.
  ctx.fillStyle = COLORS.grassDark;
  const rngSeed = 12345;
  for (let i = 0; i < 40; i += 1) {
    const gx = cam.x + (((i * 7919 + rngSeed) % 2000) - 1000);
    const gy = cam.y + (((i * 104729 + rngSeed) % 1400) - 700);
    ctx.beginPath();
    ctx.ellipse(gx, gy, 60 + (i % 5) * 14, 34 + (i % 3) * 10, (i % 7) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  drawTrack(ctx, world);
  drawDecor(ctx, world, { w: VIEW.width, h: VIEW.height });
  // Bekas ban drift (pudar perlahan).
  for (const s of world.skids) {
    const age = (world.time - s.t) / 6;
    ctx.strokeStyle = `rgba(20,20,24,${0.55 * (1 - age)})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(s.x - Math.cos(s.angle) * 12, s.y - Math.sin(s.angle) * 12);
    ctx.lineTo(s.x + Math.cos(s.angle) * 12, s.y + Math.sin(s.angle) * 12);
    ctx.stroke();
  }
  drawHazardsAndPickups(ctx, world);
  // Mobil diurutkan: yang di belakang digambar dulu.
  const sorted = [...world.cars].sort((a, b) => a.y - b.y);
  for (const car of sorted) drawCar(ctx, car, world.time);
  // Partikel.
  for (const p of world.particles) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(207,212,216,${a * 0.5})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = a;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();

  if (world.screen === SCREEN_TITLE) drawTitle(ctx, world);
  else if (world.screen === SCREEN_COUNTDOWN) {
    drawHud(ctx, world);
    drawCountdown(ctx, world);
  } else if (world.screen === SCREEN_RACE) drawHud(ctx, world);
  else if (world.screen === SCREEN_PAUSE) {
    drawHud(ctx, world);
    drawPause(ctx);
  } else if (world.screen === SCREEN_FINISH) drawResults(ctx, world, false);
  else if (world.screen === SCREEN_GAMEOVER) drawResults(ctx, world, true);
}
