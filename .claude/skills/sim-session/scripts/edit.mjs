// Polished cut from a composed session (compose.mjs first): an edit list of clips cut from
// <session>/segments/<step>.mp4, each with a speed and an optional lower-third title.
//
//   node edit.mjs <session dir> <edl.json> [--out final.mp4]
//
// edl.json: { "ambient": "<step whose sound fills silent steps>",
//             "clips": [{ "seg": "50-pushback-start", "in": 2, "out": 72, "speed": 2,
//                         "title": "PUSHBACK", "sub": "…", "style": "lower" | "center" }] }
// Steps recorded without game sound get the ambient step's sound, looped. Each clip fades in and
// out over 0.3 s; titles fade in and hold ~4 s.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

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
  throw new Error('ffmpeg not found');
}
const FFMPEG = findFfmpeg();
const run = (args) => {
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], {
    stdio: 'inherit',
  });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${args.join(' ').slice(0, 200)}`);
};

const session = resolve(process.argv[2]);
const edl = JSON.parse(readFileSync(resolve(process.argv[3]), 'utf8'));
const outIdx = process.argv.indexOf('--out');
const out = outIdx > 0 ? resolve(process.argv[outIdx + 1]) : join(session, 'final.mp4');
const work = join(session, 'edit');
mkdirSync(work, { recursive: true });

const TITLE_FONT = 'C\\:/Windows/Fonts/bahnschrift.ttf';
const SUB_FONT = 'C\\:/Windows/Fonts/segoeui.ttf';
const esc = (p) => p.replaceAll('\\', '/').replace(/^([A-Za-z]):/, '$1\\:');

// Ambient bed for steps recorded before game sound was set up.
const ambient = join(work, 'ambient.wav');
if (edl.ambient)
  run([
    '-i',
    join(session, 'segments', `${edl.ambient}.mp4`),
    '-vn',
    '-ac',
    '2',
    '-ar',
    '48000',
    ambient,
  ]);
const hasSound = (seg) => existsSync(join(session, 'video', seg, 'game.wav'));

const atempo = (speed) => {
  const parts = [];
  let s = speed;
  while (s > 2) {
    parts.push('atempo=2');
    s /= 2;
  }
  parts.push(`atempo=${s.toFixed(4)}`);
  return parts.join(',');
};

const clips = [];
for (const [i, c] of edl.clips.entries()) {
  const speed = c.speed ?? 1;
  const dur = (c.out - c.in) / speed;
  const file = join(work, `clip-${String(i).padStart(2, '0')}.mp4`);
  const vf = [`setpts=(PTS-STARTPTS)/${speed}`, 'fps=30'];
  if (c.title) {
    const tFile = join(work, `t-${i}.txt`);
    const sFile = join(work, `s-${i}.txt`);
    writeFileSync(tFile, c.title);
    writeFileSync(sFile, c.sub ?? '');
    const hold = Math.min(4.2, dur - 0.4);
    const alpha = `if(lt(t,0.5),t/0.5,if(lt(t,${hold - 0.6}),1,if(lt(t,${hold}),(${hold}-t)/0.6,0)))`;
    if (c.style === 'center') {
      vf.push(
        `drawtext=fontfile='${TITLE_FONT}':textfile='${esc(tFile)}':fontsize=96:fontcolor=white:x=(w-tw)/2:y=h*0.38:alpha='${alpha}':shadowcolor=black@0.6:shadowx=2:shadowy=2`,
        `drawtext=fontfile='${SUB_FONT}':textfile='${esc(sFile)}':fontsize=34:fontcolor=white@0.85:x=(w-tw)/2:y=h*0.38+120:alpha='${alpha}':shadowcolor=black@0.6:shadowx=2:shadowy=2`,
      );
    } else {
      vf.push(
        `drawtext=fontfile='${TITLE_FONT}':textfile='${esc(tFile)}':fontsize=58:fontcolor=white:x=72:y=h-250:alpha='${alpha}':box=1:boxcolor=black@0.45:boxborderw=18`,
        `drawtext=fontfile='${SUB_FONT}':textfile='${esc(sFile)}':fontsize=28:fontcolor=white@0.9:x=72:y=h-160:alpha='${alpha}':box=1:boxcolor=black@0.45:boxborderw=12`,
      );
    }
  }
  vf.push(`fade=t=in:st=0:d=0.3`, `fade=t=out:st=${Math.max(0, dur - 0.3).toFixed(3)}:d=0.3`);
  const useAmbient = !hasSound(c.seg) && edl.ambient;
  const af = useAmbient
    ? `[1:a]atrim=0:${dur.toFixed(3)},asetpts=PTS-STARTPTS`
    : `[0:a]asetpts=PTS-STARTPTS,${atempo(speed)}`;
  run([
    '-ss',
    String(c.in),
    '-to',
    String(c.out),
    '-i',
    join(session, 'segments', `${c.seg}.mp4`),
    ...(useAmbient ? ['-stream_loop', '-1', '-i', ambient] : []),
    '-filter_complex',
    `[0:v]${vf.join(',')}[v];${af},afade=t=in:st=0:d=0.3,afade=t=out:st=${Math.max(0, dur - 0.3).toFixed(3)}:d=0.3,aresample=48000[a]`,
    '-map',
    '[v]',
    '-map',
    '[a]',
    '-t',
    dur.toFixed(3),
    '-c:v',
    'h264_nvenc',
    '-preset',
    'p6',
    '-cq',
    '21',
    '-pix_fmt',
    'yuv420p',
    '-r',
    '30',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-ar',
    '48000',
    '-ac',
    '2',
    file,
  ]);
  console.log(
    `clip ${i} ${c.seg} ${c.in}-${c.out} ×${speed} → ${dur.toFixed(1)} s${c.title ? ` "${c.title}"` : ''}`,
  );
  clips.push(file);
}
const list = join(work, 'list.txt');
writeFileSync(list, clips.map((f) => `file '${f.replaceAll('\\', '/')}'`).join('\n'));
run(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', out]);
console.log(`final: ${out}`);
