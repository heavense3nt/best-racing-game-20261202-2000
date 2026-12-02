// LINTASAN SENJA — konfigurasi pusat: ukuran layar, lintasan, fisika mobil,
// balapan, skor, dan palet warna. Satu-satunya tempat angka-angka ajaib tinggal.
export const VIEW = { width: 1280, height: 720 };

export const RACE = {
  laps: 3,
  rivals: 5,
  lives: 3,
  maxDamage: 100,
  countdownSeconds: 3,
  pointsPerMetre: 1,
  overtakeBonus: 150,
  cleanLapBonus: 500,
  driftPointPerSecond: 120,
  pickupBonus: 100,
  finishBonusByPlace: [3000, 2200, 1600, 1100, 700, 400],
};

// Fisika mobil pemain: akselerasi (px/detik^2), kecepatan puncak (px/detik),
// cengkeraman saat belok, dan rem. 1 px kira-kira 0,12 meter di dunia game.
export const PLAYER_CAR = {
  accel: 420,
  brake: 760,
  topSpeed: 560,
  reverseSpeed: 140,
  grip: 3.4,
  turnRate: 2.9,
  drag: 0.35,
  offTrackDrag: 1.6,
  offTrackTop: 230,
};

// Lima rival punya karakter berkendara sendiri: ada yang kencang tapi goyah,
// ada yang pelan tapi rapi, ada yang agresif menempel.
export const RIVAL_CARS = [
  { name: 'KALA', color: '#e5484d', accent: '#ffd166', topSpeed: 545, accel: 400, grip: 3.1, turnRate: 2.7, aggression: 0.9, lineOffset: -26 },
  { name: 'BAYU', color: '#2f6fed', accent: '#9ec5ff', topSpeed: 530, accel: 415, grip: 3.5, turnRate: 3.0, aggression: 0.55, lineOffset: 22 },
  { name: 'SARI', color: '#f2a541', accent: '#fff3d6', topSpeed: 520, accel: 430, grip: 3.8, turnRate: 3.2, aggression: 0.4, lineOffset: 0 },
  { name: 'RIMBA', color: '#3fa66a', accent: '#d8f7e3', topSpeed: 555, accel: 385, grip: 2.9, turnRate: 2.6, aggression: 0.75, lineOffset: -12 },
  { name: 'MEGA', color: '#8e5bd6', accent: '#e6d6ff', topSpeed: 540, accel: 405, grip: 3.3, turnRate: 2.8, aggression: 0.65, lineOffset: 30 },
];

export const PLAYER = { name: 'SENJA', color: '#ffcf3d', accent: '#1c1c22' };

export const TRACK = {
  halfWidth: 58,
  curbWidth: 9,
  // Titik kontrol lintasan "Teluk Senja": bentuk loop yang mudah diingat —
  // lurus panjang di pantai, S ganda, jepit rambut, lalu tikungan cepat pulang.
  controlPoints: [
    [0, -620], [420, -600], [760, -470], [880, -220], [700, -40],
    [780, 260], [520, 430], [180, 380], [-80, 520], [-420, 430],
    [-640, 200], [-760, -120], [-560, -420], [-260, -520],
  ],
  // Rintangan dan power-up yang diletakkan di sepanjang lintasan (jarak s).
  oilSlicks: 6,
  cones: 10,
  nitroPads: 4,
  pickups: 8,
};

export const COLORS = {
  grass: '#4d8a4a',
  grassDark: '#438040',
  sand: '#d9c08a',
  water: '#2f7fb8',
  waterDeep: '#256a9e',
  asphalt: '#3a3d44',
  asphaltEdge: '#f5f2e8',
  curbRed: '#d43d2f',
  curbWhite: '#f5f2e8',
  startLine: '#ffffff',
  hudPanel: 'rgba(12, 16, 24, 0.72)',
  hudText: '#ffffff',
  hudAccent: '#ffcf3d',
  danger: '#ff5a4e',
};

export const AUDIO = {
  musicTempo: 132,
  engineBaseHz: 55,
  engineTopHz: 220,
};
