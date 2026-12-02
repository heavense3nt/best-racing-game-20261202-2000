// LINTASAN SENJA — program penyerahan (Node 22, pustaka standar saja).
// Menyalin game/ dan screenshots/ dari samping file ini ke /output, lalu
// menulis /output/dossier.json dengan buildDossier dari vendor/makefun-game.ts.
// Di luar grader, MAKEFUN_OUTPUT_DIR menggantikan /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// PELAJARAN #352: jangan pernah menghapus /output itu sendiri — di grader
// folder itu read-only dan rmSync gagal EACCES. Yang dibersihkan hanya ISI-nya.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DossierError,
  buildDossier,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
// Bersihkan isi /output (bukan foldernya) supaya run lama tidak tertinggal.
for (const entry of readdirSync(out)) {
  rmSync(join(out, entry), { recursive: true, force: true });
}
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// Batas yang dipakai scorer: hanya text_max_bytes yang membentuk isi dossier;
// sisanya menolak entri yang memang akan ditolak scorer.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`dossier.json ditulis (${out})`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: dossier.json tidak ditulis: ${err.message}`);
  process.exitCode = 1;
}
