// Shared by the media-studio scripts: ffmpeg/ffprobe discovery, a strict runner, and brand paths.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function findFfmpeg() {
  if (process.env.FFMPEG) return process.env.FFMPEG;
  try {
    return execFileSync('where', ['ffmpeg'], { encoding: 'utf8' }).split(/\r?\n/)[0].trim();
  } catch {
    /* best effort */
  }
  const pkgs = join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'WinGet', 'Packages');
  for (const d of existsSync(pkgs) ? readdirSync(pkgs) : [])
    if (d.startsWith('Gyan.FFmpeg'))
      for (const b of readdirSync(join(pkgs, d))) {
        const exe = join(pkgs, d, b, 'bin', 'ffmpeg.exe');
        if (existsSync(exe)) return exe;
      }
  throw new Error('ffmpeg not found: winget install --id Gyan.FFmpeg -e');
}

export const FFMPEG = findFfmpeg();
export const FFPROBE = FFMPEG.replace(/ffmpeg(\.exe)?$/, (_, ext) => `ffprobe${ext ?? ''}`);

/** Runs ffmpeg quietly; throws on failure. */
export function run(args) {
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], {
    stdio: 'inherit',
  });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${args.join(' ').slice(0, 240)}`);
}

/** Duration of a media file, in seconds. */
export function duration(file) {
  return Number(
    execFileSync(FFPROBE, [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'csv=p=0',
      file,
    ])
      .toString()
      .trim(),
  );
}

/** A path as drawtext/textfile wants it on Windows (C\:/…). */
export const esc = (p) => p.replaceAll('\\', '/').replace(/^([A-Za-z]):/, '$1\\:');

const here = dirname(fileURLToPath(import.meta.url));
export const BRAND = {
  logo: resolve(here, '..', 'brand', 'logo-1024.png'),
  yellow: '0xFFC21A',
  frame: '0xE2E7EB',
};
export const FONTS = {
  black: 'C\\:/Windows/Fonts/seguibl.ttf',
  bold: 'C\\:/Windows/Fonts/segoeuib.ttf',
  title: 'C\\:/Windows/Fonts/bahnschrift.ttf',
  text: 'C\\:/Windows/Fonts/segoeui.ttf',
};

/**
 * Camera cuts in a video (seconds): frames whose scene score jumps, i.e. the simulator switching
 * view. Computed once per file (a 192×108 pass) and cached next to it as <file>.cuts.json.
 */
export function sceneCuts(file, threshold = 0.45) {
  const cache = `${file}.cuts.json`;
  if (existsSync(cache)) {
    const c = JSON.parse(readFileSync(cache, 'utf8'));
    if (c.threshold === threshold && c.size === statSync(file).size) return c.cuts;
  }
  console.log(`camera cuts: scanning ${file} (once, cached)…`);
  const r = spawnSync(
    FFMPEG,
    [
      '-hide_banner',
      '-nostats',
      '-i',
      file,
      '-an',
      '-vf',
      `scale=192:108,select='gt(scene,${threshold})',showinfo`,
      '-f',
      'null',
      '-',
    ],
    { encoding: 'utf8', maxBuffer: 1 << 28 },
  );
  if (r.status !== 0) throw new Error(`scene scan failed: ${file}`);
  const cuts = [...r.stderr.matchAll(/pts_time:([\d.]+)/g)].map((m) => Number(m[1]));
  writeFileSync(cache, JSON.stringify({ threshold, size: statSync(file).size, cuts }));
  return cuts;
}

/**
 * The parts of [a, b] (source seconds) to keep so that no shot lasts under `min` seconds on screen
 * (at `speed`): the range is split at camera cuts and shots shorter than `min` are dropped. An edge
 * that continues straight into the neighbouring clip (openStart / openEnd) is not a cut: a shot
 * touching it goes on in the next clip and is measured as long enough.
 * Returns [{ in, out }] in source seconds, adjacent kept shots merged, and the dropped pieces.
 */
export function keepShots(
  cuts,
  a,
  b,
  { speed = 1, min = 1, openStart = false, openEnd = false } = {},
) {
  const inside = cuts.filter((t) => t > a + 0.02 && t < b - 0.02);
  const edges = [a, ...inside, b];
  const keep = [];
  const dropped = [];
  for (let j = 0; j < edges.length - 1; j++) {
    const s = edges[j];
    const e = edges[j + 1];
    const open = (j === 0 && openStart) || (j === edges.length - 2 && openEnd);
    if ((e - s) / speed < min && !open) dropped.push([s, e]);
    else if (keep.length && Math.abs(keep.at(-1).out - s) < 1e-6) keep.at(-1).out = e;
    else keep.push({ in: s, out: e });
  }
  return { keep, dropped };
}

/** Command-line option value, or the fallback. */
export const opt = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
