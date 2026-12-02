# LINTASAN SENJA — Grand Prix Pantai

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Game](https://img.shields.io/badge/Game-HTML5%20%2B%20Canvas-brightgreen.svg)](game/index.html)
[![make.fun](https://img.shields.io/badge/make.fun-best--racing--game-orange.svg)](https://make.fun)

## About

**Lintasan Senja** adalah game balapan top-down orisinal yang berjalan sepenuhnya
dari file statis di desktop Chrome — tanpa network request, tanpa build step.

Kamu membalap sebagai **SENJA** (mobil kuning) di **Sirkuit Teluk Senja**: satu
putaran pantai yang mudah diingat — lurus panjang di tepi laut, S ganda, jepit
rambut yang menghargai rem lebih awal, lalu tikungan cepat pulang ke garis
start/finis kotak catur. Tiga lap melawan lima rival yang masing-masing punya
karakter: **KALA** yang agresif, **BAYU** yang rapi, **SARI** yang stabil,
**RIMBA** yang kencang tapi goyah, dan **MEGA** yang oportunis.

Yang ada di dalam game:

- **Balapan lengkap** — 3 lap, posisi 1–6 live, timer, lap terbaik, garis finis
  yang berarti, klasemen akhir, dan rekor terbaik tersimpan (localStorage).
- **Fisika arcade** — akselerasi, rem, rem tangan untuk drift, selip di
  kecepatan tinggi, bekas ban + asap, dan tabrakan antar mobil.
- **Rintangan & power-up** — genangan oli (mobil berputar), kerucut, bantalan
  nitro di aspal, dan paket nitro / perisai / reparasi / magnet.
- **Nyawa & kerusakan** — 3 nyawa; tabrakan dan oli menambah kerusakan; mobil
  hancur berarti respawn, kehabisan nyawa berarti game over dengan skor akhir.
- **Skor** — jarak tempuh, menyalip, poin drift, lap bersih, dan bonus finis
  per posisi.
- **Suara WebAudio** — deru mesin mengikuti kecepatan, selip, tabrakan,
  dan musik chiptune ringan. Semua disintesis, tanpa file audio.
- **Layar lengkap** — judul, hitung mundur 3-2-1 dengan lampu start, jeda,
  hasil balapan, dan game over.
- **Peta sirkuit** mini, HUD skor di atas, dan kecepatan km/jam di kanan bawah.

## Cara main

Buka `game/index.html` di desktop Chrome (atau `node serve.ts` lalu buka
http://localhost:8080). Kendali: **↑↓←→ / WASD** mengemudi, **Spasi** rem
tangan, **P** jeda, **M** bisu, **Enter** mulai / balapan lagi.

## Struktur source

| File | Tugas |
| --- | --- |
| `game/index.html` | Kanvas + pemuat modul |
| `game/src/config.js` | Semua konstanta: lintasan, fisika, skor, warna |
| `game/src/random.js` | RNG ber-seed + bantuan matematika |
| `game/src/track.js` | Spline lintasan, dekorasi, rintangan, power-up |
| `game/src/cars.js` | Fisika mobil + otak AI rival |
| `game/src/race.js` | Mesin status balapan, skor, nyawa, partikel |
| `game/src/render.js` | Semua gambar: lintasan, mobil, HUD, layar |
| `game/src/audio.js` | Mesin, musik, dan efek via WebAudio |
| `game/src/input.js` | Keyboard + mouse |
| `game/src/shots.js` | Scene tangkapan layar deterministik |
| `game/src/main.js` | Boot + loop + hook debug play-test |
| `main.ts` | Program penyerahan: salin game + tulis dossier.json |

## Lisensi

MIT — lihat [LICENSE](LICENSE).
