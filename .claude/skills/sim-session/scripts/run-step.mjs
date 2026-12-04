// Runs one sim-session step against the running app and the real simulator, then exits.
//
//   node run-step.mjs <step.mjs> [--record] [--pilot-ready] [--headed] [--name <take>]
//                     [--session <dir>] [--config <flight.json>]
//
// --record   also records the app (Playwright video, tablet viewport), the MSFS screen (ffmpeg
//            ddagrab + NVENC) and the game sound (WASAPI loopback), and appends the start times to
//            <session>/marks.jsonl so compose.mjs can line them up.
// Without --record the step just drives the app (a smooth real-sim test run).
// --headed   shows the browser window (the pilot can use the app in it). A step that exports
//            `watch = true` (steps/90-watch.mjs) always runs headed and hands-off: the pilot flies
//            and uses the app, the step only records and logs their inputs.
// --name     names the take (video/<name>/, logs/<name>.log, marks) instead of the step file:
//            several watch takes in one session (91-watch-taxi, 92-watch-climb…).
//
// The browser profile (pairing token) is shared by all steps: run ONE step at a time. To end a
// running step cleanly, create <session>/STOP (never kill it: videos are then left unindexed).
import { createRequire } from 'node:module';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync, spawn } from 'node:child_process';
import { addTouchOverlay } from './touch-overlay.mjs';
import { constants as osc, setPriority } from 'node:os';

// The sim comes first: this process and everything it starts (Chromium, ffmpeg, the audio
// recorder inherit a below-normal priority class on Windows) yield the CPU to MSFS. At normal
// priority they starved the sim's sound (audible drop-outs) and frames on a 4-core CPU.
try {
  setPriority(0, osc.priority.PRIORITY_BELOW_NORMAL);
} catch {
  /* best effort */
}

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../../..');
const require = createRequire(join(repo, 'apps/web/package.json'));
const { chromium } = require('@playwright/test');

const argv = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : fallback;
};
const stepFile = resolve(argv[0]);
const name = opt('--name', basename(stepFile, '.mjs'));
// Loaded before the browser starts: the step says whether it is a hands-off watch take.
const step = await import(pathToFileURL(stepFile).href);
const watch = step.watch === true;
// HEADED=0 forces a hidden browser even for a watch take (load tests: is the visible window what
// costs the sim its frames?). The pilot then has no window to use: inputs come from elsewhere.
const headed =
  process.env.HEADED === '0'
    ? false
    : watch || argv.includes('--headed') || process.env.HEADED === '1';
const record = argv.includes('--record');
const root = join(repo, '.data', 'sim-sessions');
// Local date (toISOString is UTC: a session after midnight landed in yesterday's folder).
const today = new Date().toLocaleDateString('sv-SE');
const session = resolve(opt('--session', join(root, today)));
const configFile = opt(
  '--config',
  existsSync(join(session, 'flight.json'))
    ? join(session, 'flight.json')
    : join(here, '..', 'flight.example.json'),
);
const config = JSON.parse(readFileSync(configFile, 'utf8'));
const BASE = config.baseUrl ?? 'http://127.0.0.1:4380';
mkdirSync(join(session, 'shots'), { recursive: true });
rmSync(join(session, 'STOP'), { force: true });

// Camera lock (<session>/PILOT, see lib.mjs): --pilot-ready releases it after the pilot's "ready"
// for MCDU work. A taxi lock is never released here: only AP1 (auto() in 70-takeoff) ends it.
const lockFile = join(session, 'PILOT');
if (existsSync(lockFile)) {
  const reason = readFileSync(lockFile, 'utf8').trim();
  if (argv.includes('--pilot-ready') && !/taxi/i.test(reason)) {
    rmSync(lockFile, { force: true });
    console.log(`camera lock released (pilot ready after: ${reason})`);
  } else console.log(`camera LOCKED, no cuts this step: pilot ${reason}`);
}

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

// The MSFS client area on its monitor, as an ffmpeg crop "W:H:X:Y", or null when the sim fills the
// monitor (full screen: nothing to crop) or is not found. A fixed crop goes stale as soon as the
// sim switches between windowed and full screen (a full-screen take lost 64 px each side).
function detectSimCrop() {
  const ps = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class RcWin {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h, ref POINT p);
}
'@
[RcWin]::SetProcessDPIAware() | Out-Null
$p = Get-Process FlightSimulator2024, FlightSimulator -ErrorAction SilentlyContinue |
  Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
if (-not $p) { 'none'; exit }
$h = $p.MainWindowHandle
$r = New-Object RcWin+RECT; [RcWin]::GetClientRect($h, [ref]$r) | Out-Null
$o = New-Object RcWin+POINT; [RcWin]::ClientToScreen($h, [ref]$o) | Out-Null
$m = [System.Windows.Forms.Screen]::FromHandle($h).Bounds
"$($r.R) $($r.B) $($o.X - $m.X) $($o.Y - $m.Y) $($m.Width) $($m.Height)"`;
  try {
    const out = execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], {
      encoding: 'utf8',
    }).trim();
    if (out === 'none') {
      console.warn('crop auto: MSFS window not found, recording the whole monitor');
      return null;
    }
    const [w, h, x, y, mw, mh] = out.split(/\s+/).map(Number);
    // Clip to the monitor; even sizes for the encoder.
    const cx = Math.max(0, x);
    const cy = Math.max(0, y);
    const cw = Math.min(w - (cx - x), mw - cx) & ~1;
    const ch = Math.min(h - (cy - y), mh - cy) & ~1;
    if (!(cw > 0 && ch > 0)) return null;
    if (cx === 0 && cy === 0 && cw >= mw - 1 && ch >= mh - 1) {
      console.log(`crop auto: MSFS full screen (${mw}x${mh}), no crop`);
      return null;
    }
    const crop = `${cw}:${ch}:${cx}:${cy}`;
    console.log(`crop auto: MSFS windowed, client area ${crop}`);
    return crop;
  } catch (e) {
    console.warn(`crop auto: detection failed (${e?.message ?? e}), recording the whole monitor`);
    return null;
  }
}

// Browser viewport: the tablet size by default; capture.appViewport "WxH" makes it larger (watch
// takes on a desktop monitor). Larger = smaller text in the 576 px PiP.
const [vw, vh] = (config.capture?.appViewport ?? '1180x820').split('x').map(Number);
const size = { width: vw || 1180, height: vh || 820 };
// App video size; capture.appWidth (default 1080) trades sharpness for CPU.
const appWidth = config.capture?.appWidth ?? 1080;
const videoSize = {
  width: appWidth,
  height: Math.round((appWidth * size.height) / size.width / 2) * 2,
};
const videoDir = join(session, 'video', name);
// Headed (watch takes): the pilot's window must keep drawing when it is behind MSFS or on another
// screen, or the screencast freezes; capture.appWindow = "x,y" places it (e.g. on a 2nd monitor
// outside capture.crop, so the window itself does not appear in the game video).
const windowArgs = headed
  ? [
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
      ...(config.capture?.appWindow ? [`--window-position=${config.capture.appWindow}`] : []),
    ]
  : [];
const context = await chromium.launchPersistentContext(join(root, 'browser-profile'), {
  headless: !headed,
  viewport: size,
  colorScheme: 'dark',
  // The browser draws with the GPU (ANGLE D3D11): SwiftShader (software WebGL) rendering the map
  // on the CPU during camera cuts cost the sim 14 s of sound per minute. RC_BROWSER_GPU=0 falls back.
  args: [
    ...(process.env.RC_BROWSER_GPU === '0'
      ? ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']
      : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']),
    ...windowArgs,
  ],
});
const page = context.pages()[0] ?? (await context.newPage());
// Touch indicator on the tablet video (ring + control name at each tap): on for recorded takes,
// TOUCH=0 turns it off, TOUCH=1 turns it on without recording.
if ((record && process.env.TOUCH !== '0') || process.env.TOUCH === '1')
  await addTouchOverlay(context, page);
const startMs = Date.now();

// App video: DevTools screencast JPEG frames → ffmpeg on the GPU (NVENC) → video/<step>/app.mkv.
// Playwright's recordVideo encodes VP8 in software, and on a 4-core CPU that starved the sim
// (sound drop-outs, lost frames). Frames go out at a steady 25 fps against the wall clock (the
// latest frame repeats while the page is still), so app.mkv stays in sync from appStartMs.
const APP_FPS = 25;
let appRec = null;
let appStartMs = null;
if (record) {
  mkdirSync(videoDir, { recursive: true });
  const nvenc = (config.capture?.encoder ?? 'h264_nvenc') === 'h264_nvenc';
  const proc = spawn(
    findFfmpeg(),
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'image2pipe',
      '-c:v',
      'mjpeg',
      '-framerate',
      String(APP_FPS),
      '-i',
      '-',
      '-vf',
      'scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p',
      ...(nvenc
        ? ['-c:v', 'h264_nvenc', '-preset', 'p4', '-cq', '23']
        : ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23']),
      join(videoDir, 'app.mkv'),
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  proc.stdin.on('error', () => undefined);
  const cdp = await context.newCDPSession(page);
  let latest = null;
  cdp.on('Page.screencastFrame', ({ data, sessionId }) => {
    latest = Buffer.from(data, 'base64');
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined);
  });
  await cdp.send('Page.startScreencast', {
    format: 'jpeg',
    quality: 85,
    maxWidth: videoSize.width,
    maxHeight: videoSize.height,
  });
  appStartMs = Date.now();
  let sent = 0;
  const timer = setInterval(() => {
    if (!latest) return;
    const due = Math.floor(((Date.now() - appStartMs) * APP_FPS) / 1000);
    while (sent < due) {
      proc.stdin.write(latest);
      sent++;
    }
  }, 1000 / APP_FPS);
  appRec = {
    path: join(videoDir, 'app.mkv'),
    stop: async () => {
      clearInterval(timer);
      await cdp.send('Page.stopScreencast').catch(() => undefined);
      const exited = new Promise((r) => proc.once('exit', r));
      proc.stdin.end();
      await exited;
    },
  };
}

// Game picture and sound.
let game = null;
let gameStartMs = null;
let audio = null;
let audioStartMs = null;
if (record) {
  mkdirSync(videoDir, { recursive: true });
  const cap = config.capture ?? {};
  const encoder = cap.encoder ?? 'h264_nvenc';
  // capture.crop: "auto" (default) finds the MSFS client area now; "none" = whole monitor;
  // "W:H:X:Y" = a fixed area. A fixed area is only right while the window never moves or changes mode.
  const cropSetting = cap.crop ?? 'auto';
  cap.crop = cropSetting === 'auto' ? detectSimCrop() : cropSetting === 'none' ? null : cropSetting;
  // No mouse pointer in the game video (ddagrab draws it by default): the pilot's cursor crossing
  // the MSFS screen is noise in the film. capture.drawMouse = true puts it back.
  const grab = `ddagrab=output_idx=${cap.outputIdx ?? 0}:framerate=30:draw_mouse=${cap.drawMouse ? 1 : 0}`;
  // NVENC: the frames stay on the GPU (ddagrab crops with video_size/offset, NVENC takes the D3D11
  // frames as they are). The old hwdownload path copied every frame to the CPU and back, and the
  // sim dropped to ~17 fps on a 4-core CPU. Software encoders still need the CPU path.
  const [cw, ch, cx, cy] = (cap.crop ?? '').split(':');
  const region = cap.crop ? `:video_size=${cw}x${ch}:offset_x=${cx}:offset_y=${cy}` : '';
  const videoArgs =
    encoder === 'h264_nvenc'
      ? ['-i', `${grab}${region}`, '-c:v', encoder, '-preset', 'p4', '-cq', '21']
      : [
          '-i',
          `${grab},hwdownload,format=bgra${cap.crop ? `,crop=${cap.crop}` : ''}`,
          '-c:v',
          encoder,
          '-pix_fmt',
          'yuv420p',
        ];
  game = spawn(
    findFfmpeg(),
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'lavfi',
      ...videoArgs,
      join(videoDir, 'game.mkv'),
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  gameStartMs = Date.now();
  const python = join(root, 'audio-venv', 'Scripts', 'python.exe');
  if (existsSync(python)) {
    audio = spawn(
      python,
      ['-I', join(here, 'audio_rec.py'), join(videoDir, 'game.wav'), cap.audioDevice ?? 'Speakers'],
      {
        stdio: ['pipe', 'pipe', 'ignore'],
      },
    );
    audio.stdout.on('data', (d) => {
      const m = String(d).match(/audio-start (\d+)/);
      if (m) audioStartMs = Number(m[1]);
    });
  } else console.log('no audio venv: recording without game sound (see SKILL.md setup)');
}

mkdirSync(join(session, 'logs'), { recursive: true });
const logFile = join(session, 'logs', `${name}.log`);
const log = (msg) => {
  const line = `[${((Date.now() - startMs) / 1000).toFixed(1)}s] ${msg}`;
  console.log(line);
  appendFileSync(
    logFile,
    `${line}
`,
  );
};
const shot = async (label) => {
  const path = join(session, 'shots', `${name}-${label}.png`);
  await page.screenshot({ path }).catch(() => undefined);
  log(`shot ${path}`);
};
const wait = (s) => page.waitForTimeout(s * 1000);

let failed = false;
try {
  await step.default({
    page,
    context,
    BASE,
    log,
    shot,
    wait,
    session,
    config,
    record,
    name,
    startMs,
  });
} catch (e) {
  failed = true;
  console.error(`STEP FAILED: ${e?.message ?? e}`);
  await shot('error');
  // Never leave a tug pushing on a failure: unless it is a watch take, where the tug is the pilot's.
  if (!watch)
    await page
      .evaluate(async () => {
        const token = JSON.parse(localStorage.getItem('rc.pairing') ?? '{}')?.state?.token;
        for (const command of [
          { type: 'pushback.speed', factor: 0 },
          { type: 'pushback.steer', factor: 0 },
        ])
          await fetch('/api/v1/commands', {
            method: 'POST',
            headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
            body: JSON.stringify({ command }),
          });
      })
      .catch(() => undefined);
} finally {
  const videoPath = appRec?.path ?? null;
  const endMs = Date.now();
  await appRec?.stop();
  for (const p of [game, audio].filter(Boolean)) {
    const exited = new Promise((r) => p.once('exit', r));
    p.stdin.write('q');
    await exited;
  }
  await context.close();
  if (record)
    appendFileSync(
      join(session, 'marks.jsonl'),
      JSON.stringify({
        step: name,
        startMs,
        endMs,
        gameStartMs,
        audioStartMs,
        appStartMs,
        video: videoPath,
        failed,
      }) + '\n',
    );
  rmSync(join(session, 'STOP'), { force: true });
  log(`done${videoPath ? `, video ${videoPath}` : ''}`);
}
process.exit(failed ? 1 : 0);
