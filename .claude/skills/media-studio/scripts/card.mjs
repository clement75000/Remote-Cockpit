// Branded image from a spec: a YouTube thumbnail, a social card, a Reddit or Discord image.
// Layout (scaled to any size): background shot, dark gradient on the text side, headline in two
// lines (white, then brand yellow), a sub line, an optional framed inset (an app screenshot) at
// the bottom left, and the Remote Cockpit logo top right.
//
//   node card.mjs <spec.json>
//
// spec: { "out": "publish/thumbnail.png",          // relative to the spec's folder
//         "size": "1280x720",                     // 1280x720 YouTube · 1200x630 link card · 1080x1080 square
//         "background": { "file": "video/92/game.mkv", "at": 1272 },   // video + time, or an image
//         "headline": ["LFPG → CRUISE", "FULL DEPARTURE"],
//         "sub": "REMOTE COCKPIT · MSFS · FLYBYWIRE A32NX",
//         "inset": { "file": "video/92/app.mkv", "at": 900, "crop": [0.43, 0.32, 0.87, 0.78] },  // x0,y0,x1,y1 fractions
//         "logo": true }
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { BRAND, FONTS, esc, run } from './ff.mjs';

const specFile = resolve(process.argv[2] ?? '');
const spec = JSON.parse(readFileSync(specFile, 'utf8'));
const base = dirname(specFile);
const out = resolve(base, spec.out ?? 'card.png');
const work = join(dirname(out), '.card');
mkdirSync(work, { recursive: true });
const [W, H] = (spec.size ?? '1280x720').split('x').map(Number);
const u = W / 1280; // layout unit: 1 at YouTube size

/** One frame of a video, or an image, as input args. */
const source = (s) =>
  s.at !== undefined
    ? ['-ss', String(s.at), '-i', resolve(base, s.file)]
    : ['-i', resolve(base, s.file)];

const inputs = [...source(spec.background)];
const lines = (spec.headline ?? []).slice(0, 2);
// Shrink the headline until the longer line fits ~70 % of the width (Segoe UI Black ≈ 0.68 em).
const longest = Math.max(1, ...lines.map((l) => [...l].length));
const fs = Math.round(Math.min(96 * u, (0.7 * W) / (0.68 * longest)));
const m = Math.round(46 * u);
let graph =
  // setpts: a seek into a screencast (variable frame rate) can land after t=0, and overlay would
  // then write the background alone; both inputs start at 0.
  `[0:v]setpts=PTS-STARTPTS,scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1[bg];` +
  `gradients=s=${W}x${H}:c0=0x000000C0:c1=0x00000000:x0=0:y0=0:x1=${Math.round(W * 0.6)}:y1=0:d=1,format=rgba[grad];` +
  `[bg][grad]overlay=0:0[l0]`;
let last = 'l0';
let n = 1;
if (spec.inset) {
  inputs.push(...source(spec.inset));
  const [x0, y0, x1, y1] = spec.inset.crop ?? [0, 0, 1, 1];
  const iw = Math.round(470 * u);
  const b = Math.max(4, Math.round(6 * u));
  // Below the text block, never over it: the inset's height is capped to the space left.
  const textBottom = 28 * u + lines.length * fs * 1.04 + (spec.sub ? 18 * u + 30 * u * 1.5 : 0);
  const ih = Math.max(40, Math.floor((H - textBottom - 36 * u - 24 * u - 2 * b) / 2) * 2);
  graph +=
    `;[${n}:v]setpts=PTS-STARTPTS,crop=iw*${x1 - x0}:ih*${y1 - y0}:iw*${x0}:ih*${y0},` +
    `scale=${iw}:${ih}:force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2,` +
    `pad=iw+${2 * b}:ih+${2 * b}:${b}:${b}:color=${BRAND.frame}[inset]` +
    `;[${last}][inset]overlay=${m}:H-h-${Math.round(36 * u)}[l1]`;
  last = 'l1';
  n++;
}
if (spec.logo !== false) {
  inputs.push('-i', BRAND.logo);
  const s = Math.round(150 * u);
  graph += `;[${n}:v]scale=${s}:${s}[logo];[${last}][logo]overlay=W-w-${Math.round(36 * u)}:${Math.round(32 * u)}[l2]`;
  last = 'l2';
  n++;
}
// drawtext expands its text: "%" starts a sequence (a bare "%" fails with "Stray %") and "\"
// escapes the next character. Escape both so the headline and sub line print as written.
const text = (i, t) => {
  const f = join(work, `t${i}.txt`);
  writeFileSync(f, t.replace(/[\\%]/g, '\\$&'));
  return esc(f);
};
const draws = lines.map(
  (l, i) =>
    `drawtext=fontfile='${FONTS.black}':textfile='${text(i, l)}':fontsize=${fs}:fontcolor=${i === 0 ? 'white' : BRAND.yellow}:x=${m}:y=${Math.round(28 * u + i * fs * 1.04)}:shadowcolor=black@0.7:shadowx=${Math.round(4 * u)}:shadowy=${Math.round(4 * u)}`,
);
if (spec.sub)
  draws.push(
    `drawtext=fontfile='${FONTS.bold}':textfile='${text(9, spec.sub)}':fontsize=${Math.round(30 * u)}:fontcolor=white:x=${m + Math.round(4 * u)}:y=${Math.round(28 * u + lines.length * fs * 1.04 + 18 * u)}:shadowcolor=black@0.8:shadowx=2:shadowy=2`,
  );
graph += `;[${last}]${draws.length ? draws.join(',') : 'null'}[v]`;
run([...inputs, '-filter_complex', graph, '-map', '[v]', '-frames:v', '1', out]);
console.log(`card ${W}x${H} → ${out}`);
