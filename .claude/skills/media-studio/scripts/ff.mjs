// Shared by the media-studio scripts: ffmpeg/ffprobe discovery, a strict runner, and brand paths.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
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

/** Command-line option value, or the fallback. */
export const opt = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
