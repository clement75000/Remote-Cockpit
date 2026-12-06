// Final cut from a composed session (compose.mjs first): an edit list of clips cut from
// <session>/segments/<step>.*.mp4, made for a viewer who wants to follow the flight.
//
//   node edit.mjs <session dir> <edl.json> [--out final.mp4] [--plan]
//
// edl.json: { "ambient": "<step whose sound fills silent steps>",
//             "intro": { "seg", "in", "out", "title": "MUNICH – LYON", "sub": "AF7755 · A320neo" },
//             "outro": { "seg", "in", "out", "title": "…", "sub": "…", "recap": true },  // both required
//               (centred titles, no inset or strip; the outro adds the phases flown: GATE › … › CLIMB)
//             "phases": ["GATE", "PLANNING", …],          // optional: the progress strip's list
//             "progress": true,                            // false: no progress strip
//             "clips": [{ "seg": "50-pushback-start", "in": 2, "out": 72,
//                         "phase": "PUSHBACK",             // carried over to the next clips
//                         "title": "…", "sub": "…", "style": "lower" | "center",
//                         "pip": "auto" | "on" | "off",    // the app inset (default auto)
//                         "notes": [{ "at": 30, "text": "Engine 2 start", "for": 4 }],
//                         "still": { "file": "assets/sid.png", "crop": "W:H:X:Y", "from": 1, "to": 14 },
//                         "speed": 1 }] }                  // > 1 only in taxi (refused elsewhere)
//
// Viewer-first rules, enforced here:
//   - Real time. Only taxi may be fast-forwarded (a "×N" badge says so); elsewhere dead time is
//     cut out, never sped up.
//   - The viewer always knows the phase: a progress strip top left (n/N, phase name, one bar per
//     phase), a lower-third title when a phase starts (the phase name unless the clip has its own
//     title; "title": "" for none), optional captions ("notes", times in segment seconds).
//     Fades through black only between phases; cuts inside a phase are hard cuts.
//   - The app inset (PiP) shows while the app is used — taps, checklist checks, screen changes from
//     logs/<seg>.log and logs/<seg>.inputs.jsonl — slides in 2.5 s before and out 4 s after; gaps
//     under 12 s stay visible, and windows near a cut join across it, so it never blinks.
//     "pip": "on" keeps it (e.g. taxi with the app following on the map), "off" hides it.
// --plan prints the cut (durations, phases, PiP windows) without encoding.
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
const planOnly = process.argv.includes('--plan');
const work = join(session, 'edit');
mkdirSync(work, { recursive: true });

const TITLE_FONT = 'C\\:/Windows/Fonts/bahnschrift.ttf';
const SUB_FONT = 'C\\:/Windows/Fonts/segoeui.ttf';
const esc = (p) => p.replaceAll('\\', '/').replace(/^([A-Za-z]):/, '$1\\:');
const f3 = (n) => n.toFixed(3);

// PiP layout (same as compose.mjs) and timing, in seconds of the final cut.
const MARGIN = 28;
const PIP = { lead: 2.5, tail: 4, merge: 12, edge: 3, slide: 0.5, min: 6 };
const FADE = 0.4; // through black, between phases
const HARD = 0.04; // audio only, at a hard cut (no click)

const segFile = (seg, kind) => join(session, 'segments', `${seg}${kind ? `.${kind}` : ''}.mp4`);

// --- When the app is used, in segment seconds ----------------------------------------------------
const marks = new Map();
if (existsSync(join(session, 'marks.jsonl')))
  for (const line of readFileSync(join(session, 'marks.jsonl'), 'utf8').split('\n').filter(Boolean))
    try {
      const m = JSON.parse(line);
      marks.set(m.step, m);
    } catch {
      /* a torn line */
    }
// Log times count from the step's start (startMs); the segment from the game's first frame.
const USE = /^(pressed |checklist |tap › |input › |key |page |click .* blocked|CHECK click)/;
const useCache = new Map();
function appUse(seg) {
  if (useCache.has(seg)) return useCache.get(seg);
  const m = marks.get(seg);
  const shift = m?.startMs && m?.gameStartMs ? (m.startMs - m.gameStartMs) / 1000 : 0;
  const times = [];
  const logFile = join(session, 'logs', `${seg}.log`);
  if (existsSync(logFile))
    for (const line of readFileSync(logFile, 'utf8').split('\n')) {
      const l = line.match(/^\[(\d+(?:\.\d+)?)s\] (.*)$/);
      if (l && USE.test(l[2])) times.push(Number(l[1]) + shift);
    }
  const inputs = join(session, 'logs', `${seg}.inputs.jsonl`);
  if (existsSync(inputs))
    for (const line of readFileSync(inputs, 'utf8').split('\n').filter(Boolean))
      try {
        const e = JSON.parse(line);
        if (['tap', 'input', 'key', 'page'].includes(e.kind)) times.push(e.t + shift);
      } catch {
        /* a torn line */
      }
  times.sort((a, b) => a - b);
  useCache.set(seg, times);
  return times;
}

// --- Plan: phases, speeds, fades, PiP windows ----------------------------------------------------
const isTaxi = (c, phase) => c.taxi === true || /taxi/i.test(phase ?? '');
// Every film opens on an intro and closes on an outro: centred titles, no inset, no strip.
for (const k of ['intro', 'outro'])
  if (!edl[k]?.seg || !edl[k]?.title)
    throw new Error(
      `edl.${k} missing: { "seg", "in", "out", "title", "sub" } — every cut has an intro and an outro`,
    );
const flown = edl.phases ?? [...new Set(edl.clips.map((c) => c.phase).filter(Boolean))];
const bookend = (c, recap) => ({
  pip: 'off',
  ...c,
  recap,
  style: 'center',
  phase: undefined,
  speed: 1,
});
const allClips = [
  bookend(edl.intro, ''),
  ...edl.clips,
  // The outro recaps the phases flown unless it says otherwise ("recap": false).
  bookend(edl.outro, edl.outro.recap === false ? '' : flown.join('  ›  ')),
];
let phase;
const plan = allClips.map((c, i) => {
  if (!(c.out > c.in)) throw new Error(`clip ${i} (${c.seg}): out must be after in`);
  if (!existsSync(segFile(c.seg))) throw new Error(`clip ${i}: no segments/${c.seg}.mp4 (compose)`);
  const prevPhase = phase;
  phase = c.phase ?? phase;
  const speed = c.speed ?? 1;
  if (speed > 1 && !isTaxi(c, phase))
    throw new Error(
      `clip ${i} (${c.seg} ${c.in}-${c.out}, ${phase ?? 'no phase'}): ×${speed} refused — the cut ` +
        'runs in real time except taxi. Cut the dead time out instead (split the clip).',
    );
  const center = c.style === 'center';
  const phaseStart = !center && phase !== undefined && phase !== prevPhase;
  const title = c.title !== undefined ? c.title : phaseStart ? phase : '';
  return { ...c, i, phase, speed, center, title, dur: (c.out - c.in) / speed };
});
// Fades through black at a phase change (and around the opening and closing titles) only.
for (const [k, p] of plan.entries()) {
  const prev = plan[k - 1];
  const next = plan[k + 1];
  const boundary = (a, b) => !a || !b || a.phase !== b.phase || a.center || b.center;
  p.fadeIn = boundary(prev, p);
  p.fadeOut = boundary(p, next);
}
const phases = edl.phases ?? [...new Set(plan.map((p) => p.phase).filter(Boolean))];

let warnedBaked = false;
for (const p of plan) {
  p.layered = existsSync(segFile(p.seg, 'game')) && existsSync(segFile(p.seg, 'pip'));
  if (!p.layered && !warnedBaked) {
    console.log('WARNING: no .game/.pip layers (re-run compose.mjs): the PiP stays on everywhere');
    warnedBaked = true;
  }
  const mode = p.pip ?? 'auto';
  if (!p.layered || mode === 'off') p.windows = [];
  else if (mode === 'on') p.windows = [[-1, p.dur + 1]];
  else {
    const raw = appUse(p.seg)
      .map((t) => (t - p.in) / p.speed)
      .filter((t) => t > -PIP.tail && t < p.dur + PIP.lead)
      .map((t) => [t - PIP.lead, t + PIP.tail]);
    const merged = [];
    for (const w of raw) {
      const last = merged.at(-1);
      if (last && w[0] - last[1] < PIP.merge) last[1] = Math.max(last[1], w[1]);
      else merged.push([...w]);
    }
    p.windows = merged;
  }
}
// No slide out-and-in around a cut: a window near the clip's edge runs to it, and if the inset is
// up at the end of one clip and comes back soon in the next, it stays up across the cut.
for (const p of plan)
  for (const w of p.windows) {
    if (w[0] < PIP.edge) w[0] = -1;
    if (w[1] > p.dur - PIP.edge) w[1] = p.dur + 1;
    // Never on screen for a moment only: at least PIP.min seconds once it is up.
    if (Math.min(w[1], p.dur) - Math.max(w[0], 0) < PIP.min)
      w[1] = Math.min(p.dur + 1, Math.max(w[0], 0) + PIP.min);
  }
for (const [k, p] of plan.entries()) {
  const next = plan[k + 1];
  if (!next || p.fadeOut) continue;
  const last = p.windows.at(-1);
  const first = next.windows[0];
  const upAtEnd = last && last[1] > p.dur;
  const upAtStart = first && first[0] < 0;
  if (upAtEnd && first && first[0] < PIP.merge) first[0] = -1;
  if (upAtStart && last && p.dur - last[1] < PIP.merge) last[1] = p.dur + 1;
}

const total = plan.reduce((s, p) => s + p.dur, 0);
for (const p of plan) {
  const win = p.windows.map(
    ([a, b]) => `${Math.max(0, a).toFixed(0)}-${Math.min(p.dur, b).toFixed(0)}`,
  );
  console.log(
    `clip ${String(p.i).padStart(2)} ${p.seg} ${p.in}-${p.out}${p.speed !== 1 ? ` ×${p.speed}` : ''} → ` +
      `${p.dur.toFixed(1)} s  [${p.phase ?? '—'}]${p.title ? ` "${p.title}"` : ''}` +
      `  pip ${p.layered ? win.join(',') || 'hidden' : 'baked'}${p.fadeIn ? '  fade-in' : ''}`,
  );
}
console.log(
  `total ${Math.floor(total / 60)} min ${Math.round(total % 60)} s, ${phases.length} phases`,
);
if (planOnly) process.exit(0);

// --- Encode ----------------------------------------------------------------------------------------
const ambient = join(work, 'ambient.wav');
if (edl.ambient) run(['-i', segFile(edl.ambient), '-vn', '-ac', '2', '-ar', '48000', ambient]);
const hasSound = (seg) => existsSync(join(session, 'video', seg, 'game.wav'));

const atempo = (speed) => {
  const parts = [];
  let s = speed;
  while (s > 2) {
    parts.push('atempo=2');
    s /= 2;
  }
  while (s < 0.5) {
    parts.push('atempo=0.5');
    s /= 0.5;
  }
  parts.push(`atempo=${s.toFixed(4)}`);
  return parts.join(',');
};
const textFile = (name, text) => {
  const f = join(work, name);
  writeFileSync(f, text);
  return esc(f);
};
// Opacity of a text that fades in at a, holds, and fades out at b (output seconds).
const fadeAlpha = (a, b) =>
  `if(lt(t,${f3(a)}),0,if(lt(t,${f3(a + 0.5)}),(t-${f3(a)})/0.5,if(lt(t,${f3(b - 0.6)}),1,if(lt(t,${f3(b)}),(${f3(b)}-t)/0.6,0))))`;

const SEP = '  ›  ';
/** Splits "A › B › …" into balanced lines of at most ~70 characters, upper case. */
function recapLines(recap) {
  if (!recap) return [];
  const items = recap.toUpperCase().split(SEP);
  const lines = Math.ceil(recap.length / 70);
  const per = Math.ceil(items.length / lines);
  const out = [];
  for (let i = 0; i < items.length; i += per) out.push(items.slice(i, i + per).join(SEP));
  return out;
}

/** The progress strip: one bar per phase (done, current, to come) over "n/N  PHASE". */
function progressStrip(p, k) {
  const idx = phases.indexOf(p.phase);
  if (edl.progress === false || p.center || idx < 0) return [];
  const x0 = 48;
  const y0 = 40;
  const n = phases.length;
  const bar = Math.max(14, Math.min(44, Math.floor(560 / n) - 6));
  const width = n * (bar + 6) - 6;
  const f = [`drawbox=x=${x0 - 12}:y=${y0 - 10}:w=${width + 24}:h=26:color=black@0.4:t=fill`];
  for (let j = 0; j < n; j++) {
    const x = x0 + j * (bar + 6);
    if (j === idx) f.push(`drawbox=x=${x}:y=${y0 - 2}:w=${bar}:h=10:color=white@1:t=fill`);
    else f.push(`drawbox=x=${x}:y=${y0}:w=${bar}:h=6:color=white@${j < idx ? 0.8 : 0.25}:t=fill`);
  }
  const ff = p.speed > 1 ? `    »  ×${p.speed}` : '';
  const label = textFile(`p-${k}.txt`, `${idx + 1}/${n}   ${p.phase.toUpperCase()}${ff}`);
  f.push(
    `drawtext=fontfile='${TITLE_FONT}':textfile='${label}':fontsize=30:fontcolor=white:x=${x0}:y=${y0 + 28}:box=1:boxcolor=black@0.4:boxborderw=12`,
  );
  return f;
}

const clips = [];
for (const [k, p] of plan.entries()) {
  const file = join(work, `clip-${String(k).padStart(2, '0')}.mp4`);
  const timed = `setpts=(PTS-STARTPTS)/${p.speed},fps=30`;
  const vf = [];
  vf.push(...progressStrip(p, k));
  for (const [j, note] of (p.notes ?? []).entries()) {
    const a = (note.at - p.in) / p.speed;
    const b = Math.min(p.dur, a + (note.for ?? 4));
    if (b <= a + 1) continue;
    vf.push(
      `drawtext=fontfile='${SUB_FONT}':textfile='${textFile(`n-${k}-${j}.txt`, note.text)}':fontsize=28:fontcolor=white:x=48:y=${p.center ? 48 : 128}:alpha='${fadeAlpha(a, b)}':box=1:boxcolor=black@0.5:boxborderw=12`,
    );
  }
  if (p.title) {
    const tFile = textFile(`t-${k}.txt`, p.title);
    const sFile = textFile(`s-${k}.txt`, p.sub ?? '');
    // Centred titles (intro, outro) stay up for the whole shot; lower thirds hold ~4 s.
    const alpha = fadeAlpha(0, p.center ? p.dur - 0.2 : Math.min(4.2, p.dur - 0.4));
    if (p.center)
      vf.push(
        `drawtext=fontfile='${TITLE_FONT}':textfile='${tFile}':fontsize=96:fontcolor=white:x=(w-tw)/2:y=h*0.38:alpha='${alpha}':shadowcolor=black@0.6:shadowx=2:shadowy=2`,
        `drawtext=fontfile='${SUB_FONT}':textfile='${sFile}':fontsize=34:fontcolor=white@0.85:x=(w-tw)/2:y=h*0.38+120:alpha='${alpha}':shadowcolor=black@0.6:shadowx=2:shadowy=2`,
        // The recap, in lines of at most ~70 characters (each centred), so it never runs off.
        ...recapLines(p.recap).map(
          (line, j) =>
            `drawtext=fontfile='${TITLE_FONT}':textfile='${textFile(`r-${k}-${j}.txt`, line)}':fontsize=28:fontcolor=white@0.75:x=(w-tw)/2:y=h*0.38+${184 + j * 44}:alpha='${alpha}':shadowcolor=black@0.6:shadowx=2:shadowy=2`,
        ),
      );
    else
      vf.push(
        `drawtext=fontfile='${TITLE_FONT}':textfile='${tFile}':fontsize=58:fontcolor=white:x=72:y=h-250:alpha='${alpha}':box=1:boxcolor=black@0.45:boxborderw=18`,
        ...(p.sub
          ? [
              `drawtext=fontfile='${SUB_FONT}':textfile='${sFile}':fontsize=28:fontcolor=white@0.9:x=72:y=h-160:alpha='${alpha}':box=1:boxcolor=black@0.45:boxborderw=12`,
            ]
          : []),
      );
  }
  if (p.fadeIn) vf.push(`fade=t=in:st=0:d=${FADE}`);
  if (p.fadeOut) vf.push(`fade=t=out:st=${f3(Math.max(0, p.dur - FADE))}:d=${FADE}`);

  // Inputs: 0 = picture (game layer, or the baked preview segment), 1 = PiP layer, then ambient.
  const inputs = [
    '-ss',
    String(p.in),
    '-to',
    String(p.out),
    '-i',
    segFile(p.seg, p.layered ? 'game' : ''),
  ];
  let nextInput = 1;
  let graph;
  if (p.layered && p.windows.length) {
    inputs.push('-ss', String(p.in), '-to', String(p.out), '-i', segFile(p.seg, 'pip'));
    nextInput++;
    // Shown fraction v(t) in [0,1], eased; the inset slides in from the right edge.
    const v = p.windows
      .map(([a, b]) => `clip((t-${f3(a)})/${PIP.slide},0,1)*clip((${f3(b)}-t)/${PIP.slide},0,1)`)
      .join('+');
    const shown = `st(0,clip(${v},0,1));ld(0)*ld(0)*(3-2*ld(0))`;
    graph =
      `[0:v]${timed}[bg];[1:v]${timed}[pip];` +
      `[bg][pip]overlay=x='W-w-${MARGIN}+(w+${MARGIN}+8)*(1-(${shown}))':y=H-h-${MARGIN}` +
      `:eval=frame:eof_action=pass:enable='gt(${v},0)'[base]`;
  } else graph = `[0:v]${timed}[base]`;
  // A still (chart, flight plan…) over the dimmed picture, the sound going on: "still": { "file"
  // (absolute, or relative to the session), "crop": "W:H:X:Y", "from"/"to" (clip seconds) }.
  if (p.still) {
    const img = resolve(session, p.still.file);
    if (!existsSync(img)) throw new Error(`clip ${k}: no still ${img}`);
    const a = p.still.from ?? 0.8;
    const b = Math.min(p.dur, p.still.to ?? p.dur - 0.8);
    const fades = `fade=t=in:st=${f3(a)}:d=0.6:alpha=1,fade=t=out:st=${f3(b - 0.6)}:d=0.6:alpha=1`;
    inputs.push('-loop', '1', '-framerate', '30', '-t', f3(p.dur), '-i', img);
    graph +=
      `;[${nextInput}:v]format=rgba${p.still.crop ? `,crop=${p.still.crop}` : ''},` +
      `scale=1720:1000:force_original_aspect_ratio=decrease,${fades}[img]` +
      `;color=c=black:s=1920x1080:r=30:d=${f3(p.dur)},format=rgba,colorchannelmixer=aa=0.65,${fades}[dim]` +
      `;[base][dim]overlay=0:0[dimmed];[dimmed][img]overlay=(W-w)/2:(H-h)/2:eof_action=pass[top]`;
    nextInput++;
  } else graph += `;[base]null[top]`;
  graph += `;[top]${vf.length ? vf.join(',') : 'null'}[v]`;
  const useAmbient = !hasSound(p.seg) && edl.ambient;
  const ambientIdx = nextInput;
  if (useAmbient) inputs.push('-stream_loop', '-1', '-i', ambient);
  const aIn = useAmbient
    ? `[${ambientIdx}:a]atrim=0:${f3(p.dur)},asetpts=PTS-STARTPTS`
    : `[0:a]asetpts=PTS-STARTPTS${p.speed !== 1 ? `,${atempo(p.speed)}` : ''}`;
  const aFadeIn = p.fadeIn ? FADE : HARD;
  const aFadeOut = p.fadeOut ? FADE : HARD;
  graph += `;${aIn},afade=t=in:st=0:d=${aFadeIn},afade=t=out:st=${f3(Math.max(0, p.dur - aFadeOut))}:d=${aFadeOut},aresample=48000[a]`;
  run([
    ...inputs,
    '-filter_complex',
    graph,
    ...['-map', '[v]', '-map', '[a]', '-t', f3(p.dur)],
    ...['-c:v', 'h264_nvenc', '-preset', 'p6', '-cq', '21', '-pix_fmt', 'yuv420p', '-r', '30'],
    ...['-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2'],
    file,
  ]);
  console.log(`encoded clip ${k}`);
  clips.push(file);
}
const list = join(work, 'list.txt');
writeFileSync(list, clips.map((f) => `file '${f.replaceAll('\\', '/')}'`).join('\n'));
run(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', out]);
console.log(`final: ${out}`);
