// TUMBLESKY: hand-in for make-minecraft-01 (Node 22, standard library only).
//
// The game is this directory's game/ folder: three.js (vendored under game/vendor) plus the ES
// modules under game/src, served as static files and loaded by a desktop browser with no network
// request of its own. One world, two islands: a meadow below and the same island again, upside
// down, hanging overhead, with six sky crystals grown under it. The player's rule is the twist:
// gravity can be flipped, so they fall up to the far island and its underside becomes their floor.
//
// This entrypoint copies game/ and screenshots/ beside it into /output and writes
// /output/dossier.json (the summary the judge reads) through the vendored make.fun library, which
// is kept unchanged. Screenshots are real renders of the game in a desktop browser, never edited.
//
// Play it locally: `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of game
// files, in all, or a path under game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);
