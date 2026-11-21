// @ts-check
/**
 * Flight recorder: runs Remote Cockpit (or attaches to a running API) and records a play session
 * so it can be analysed afterwards (`.claude/skills/flight-debug/SKILL.md`).
 *
 *   node scripts/flight-recorder/record.mjs              # dev: API on the real simulator + web
 *   node scripts/flight-recorder/record.mjs mock         # dev with the simulated A32NX
 *   node scripts/flight-recorder/record.mjs prod         # built app on :4380 (run `pnpm build` first)
 *   node scripts/flight-recorder/record.mjs --attach http://127.0.0.1:4380 --code 123456
 *
 * While it runs, type a note and press Enter to mark a moment ("AP1 button did nothing").
 * Ctrl+C stops the session, writes the files below and the summary (analyze.mjs).
 *
 * .data/recordings/<timestamp>/
 *   session.json    mode, git commit, start/end, health at start and end
 *   api.log         raw server output (pino JSON lines, web dev-server lines)
 *   ws.jsonl        every WS channel, deduplicated; aircraft.position sampled at 1 Hz
 *   commands.jsonl  each command status transition (pending → confirmed | failed | rejected)
 *   notes.jsonl     the pilot's notes, with the aircraft context at that moment
 *   summary.md      written by analyze.mjs when the session ends
 */
import { spawn, execFileSync } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { analyzeRecording, describeCommand } from './analyze.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const recordingsDir = join(root, '.data', 'recordings');
const tokenFile = join(recordingsDir, '.recorder-token.json');

const ALL_CHANNELS = [
  'simulator.connection',
  'aircraft.identity',
  'aircraft.position',
  'aircraft.systems',
  'aircraft.autoflight',
  'commands',
  'taxi.progress',
  'flightPlan',
  'flightPlan.progress',
  'vnav',
  'vnav.status',
  'traffic',
  'checklist',
  'network',
];
/** Channels recorded at most once per interval (ms); the rest are recorded on change. */
const SAMPLE_MS = { 'aircraft.position': 1_000, traffic: 10_000, 'flightPlan.progress': 5_000 };

// ---------------------------------------------------------------------------------- arguments
const argv = process.argv.slice(2);
const flag = (name) => {
  const index = argv.indexOf(name);
  return index === -1 ? null : (argv[index + 1] ?? null);
};
const attachUrl = flag('--attach');
const pairingCodeArg = flag('--code');
const mode = attachUrl
  ? 'attach'
  : (argv.find((a) => ['dev', 'mock', 'prod'].includes(a)) ?? 'dev');
const quiet = argv.includes('--quiet');

// ---------------------------------------------------------------------------------- output files
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const dir = join(recordingsDir, stamp);
mkdirSync(dir, { recursive: true });
const apiLog = createWriteStream(join(dir, 'api.log'));
const wsLog = createWriteStream(join(dir, 'ws.jsonl'));
const commandLog = createWriteStream(join(dir, 'commands.jsonl'));
const noteLog = createWriteStream(join(dir, 'notes.jsonl'));
const writeJsonl = (stream, record) => stream.write(JSON.stringify(record) + '\n');

const git = (...args) => {
  try {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
};
const session = {
  mode,
  startedAt: new Date().toISOString(),
  endedAt: /** @type {string | null} */ (null),
  gitCommit: git('rev-parse', '--short', 'HEAD'),
  gitBranch: git('rev-parse', '--abbrev-ref', 'HEAD'),
  gitDirty: (git('status', '--porcelain') ?? '') !== '',
  apiUrl: '',
  healthAtStart: /** @type {unknown} */ (null),
  healthAtEnd: /** @type {unknown} */ (null),
};

// ---------------------------------------------------------------------------------- terminal
const C = { dim: 2, red: 31, green: 32, yellow: 33, cyan: 36, magenta: 35 };
const paint = (colour, text) => (process.stdout.isTTY ? `\x1b[${colour}m${text}\x1b[0m` : text);
const time = () => new Date().toLocaleTimeString();
const say = (colour, text) => console.log(`${paint(C.dim, time())} ${paint(colour, text)}`);

// ---------------------------------------------------------------------------------- server
let apiBase = attachUrl ? attachUrl.replace(/\/+$/, '') : 'http://127.0.0.1:4380';
/** Latest pairing code seen in the server log. */
let latestPairingCode = pairingCodeArg;
let apiReady = Boolean(attachUrl);
/** @type {import('node:child_process').ChildProcess | null} */
let child = null;

function loadEnvFile(path) {
  if (!existsSync(path)) return {};
  /** @type {Record<string, string>} */
  const env = {};
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const match = /^\s*([A-Z_][A-Z0-9_]*)=(.*)$/.exec(line);
    if (match?.[1] && match[2] !== undefined)
      env[match[1]] = match[2].replace(/\s+#.*$/, '').trim();
  }
  return env;
}

function startServer() {
  const env = { ...process.env, FORCE_COLOR: '0' };
  env.RC_LOG_LEVEL ??= 'debug';
  /** @type {string[]} */
  let args;
  let cwd = root;
  if (mode === 'prod') {
    if (!existsSync(join(root, 'apps/api/dist/main.js'))) {
      console.error('apps/api/dist/main.js is missing: run `pnpm build` first.');
      process.exit(1);
    }
    env.RC_HOST ??= '0.0.0.0';
    cwd = join(root, 'apps/api');
    // Same as start.ps1: optional overrides in .env, below the variables already set.
    args = ['--enable-source-maps', `--env-file-if-exists=${join(root, '.env')}`, 'dist/main.js'];
  } else {
    // Same as start.ps1: the real simulator never runs on mock-only settings.
    if (mode === 'dev') {
      if (env.RC_SIM_PROVIDER === 'mock') delete env.RC_SIM_PROVIDER;
      if (env.RC_AIRPORT_DATA === 'mock') delete env.RC_AIRPORT_DATA;
      delete env.RC_MOCK_SCENARIO;
    }
    args = [join(root, 'scripts/dev.mjs'), ...(mode === 'mock' ? ['--mock'] : [])];
  }
  const envFile = mode === 'prod' ? join(root, '.env') : join(root, 'apps/api/.env.mock');
  const port = env.RC_PORT ?? (mode === 'dev' ? undefined : loadEnvFile(envFile).RC_PORT);
  apiBase = `http://127.0.0.1:${port ?? '4380'}`;

  // Not detached: Ctrl+C reaches the server(s) directly, as with `pnpm dev`.
  child = spawn(process.execPath, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
  for (const stream of [child.stdout, child.stderr]) {
    let pending = '';
    stream?.setEncoding('utf8');
    stream?.on('data', (chunk) => {
      const lines = (pending + chunk).split(/\r?\n/);
      pending = lines.pop() ?? '';
      for (const line of lines) onServerLine(line);
    });
  }
  child.on('exit', (code, signal) => {
    child = null;
    if (!stopping) {
      say(C.red, `Server exited (${signal ?? `code ${String(code)}`}). Stopping the recording.`);
      void stop();
    }
  });
}

// eslint-disable-next-line no-control-regex -- strips the ANSI colours dev.mjs adds
const ANSI = /\x1b\[[0-9;]*m/g;
const PREFIX = /^(api|web) \| /;

function onServerLine(rawLine) {
  const line = rawLine.replace(ANSI, '');
  apiLog.write(`${new Date().toISOString()} ${line}\n`);
  const source = PREFIX.exec(line)?.[1] ?? 'api';
  const body = line.replace(PREFIX, '');
  /** @type {any} */
  let entry = null;
  try {
    entry = body.startsWith('{') ? JSON.parse(body) : null;
  } catch {
    entry = null;
  }
  if (!entry) {
    if (source === 'web' && /error|failed/i.test(body) && !quiet) say(C.yellow, `web: ${body}`);
    if (source === 'web' && /Local:\s+(http\S+)/.test(body)) say(C.cyan, body.trim());
    return;
  }
  const msg = String(entry.msg ?? '');
  const code = /^Pairing code: (\d{3}) (\d{3})/.exec(msg);
  if (code && `${code[1]}${code[2]}` !== latestPairingCode) {
    latestPairingCode = `${code[1]}${code[2]}`;
    say(C.cyan, `${msg}  ← enter this on your tablet if it is not paired yet`);
  }
  if (msg === 'Remote Cockpit API ready') {
    apiReady = true;
    say(C.green, `API ready (${String(entry.simProvider)}); web app: ${String(entry.webApp)}`);
  }
  if (typeof entry.level === 'number' && entry.level >= 40 && !quiet) {
    const err = entry.err?.message ? ` — ${String(entry.err.message)}` : '';
    say(
      entry.level >= 50 ? C.red : C.yellow,
      `${entry.level >= 50 ? 'ERROR' : 'warn'}: ${msg}${err}`,
    );
  }
  const status = entry.res?.statusCode;
  if (msg === 'request completed' && typeof status === 'number' && status >= 400 && !quiet) {
    say(
      status >= 500 ? C.red : C.yellow,
      `HTTP ${status} (${String(entry.reqId)}) after ${Math.round(entry.responseTime ?? 0)} ms`,
    );
  }
}

// ---------------------------------------------------------------------------------- pairing
function readToken() {
  try {
    const saved = JSON.parse(readFileSync(tokenFile, 'utf8'));
    return typeof saved.token === 'string' ? saved.token : null;
  } catch {
    return null;
  }
}

async function tokenWorks(token) {
  try {
    const response = await fetch(`${apiBase}/api/v1/commands`, {
      headers: { authorization: `Bearer ${token}` },
    });
    return response.ok;
  } catch {
    return false;
  }
}

async function obtainToken() {
  const saved = readToken();
  if (saved && (await tokenWorks(saved))) return saved;
  for (let attempt = 0; attempt < 60 && !stopping; attempt += 1) {
    if (latestPairingCode) {
      const response = await fetch(`${apiBase}/api/v1/pairing`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: latestPairingCode, deviceName: 'Flight recorder' }),
      }).catch(() => null);
      if (response?.ok) {
        const { token } = /** @type {{ token: string }} */ (await response.json());
        writeFileSync(tokenFile, JSON.stringify({ token, pairedAt: new Date().toISOString() }));
        say(C.green, 'Recorder paired with the API.');
        return token;
      }
      if (attachUrl) {
        console.error(
          'Pairing failed: pass the code shown on the simulator PC with --code 123456.',
        );
        return null;
      }
    }
    await delay(1_000);
  }
  return null;
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------------------------------------------------------------------------------- telemetry
/** @type {Map<string, string>} */
const lastPayload = new Map();
/** @type {Map<string, number>} */
const lastRecordedAt = new Map();
/** @type {Map<string, string>} command id → last status seen */
const commandStatus = new Map();
/** @type {Record<string, any>} latest payload per channel, for note context */
const latest = {};
/** @type {WebSocket | null} */
let socket = null;
let wsConnections = 0;

function stripSampledAt(payload) {
  if (!payload || typeof payload !== 'object' || !('sampledAt' in payload)) return payload;
  const rest = { ...payload };
  delete rest.sampledAt;
  return rest;
}

function onChannelMessage(message) {
  const { channel, payload } = message;
  latest[channel] = payload;
  const now = Date.now();
  const sample = SAMPLE_MS[channel];
  const key = JSON.stringify(stripSampledAt(payload));
  const changed = lastPayload.get(channel) !== key;
  const due = sample === undefined ? changed : now - (lastRecordedAt.get(channel) ?? 0) >= sample;
  if (message.kind === 'snapshot' || due) {
    lastPayload.set(channel, key);
    lastRecordedAt.set(channel, now);
    writeJsonl(wsLog, {
      t: new Date(now).toISOString(),
      kind: message.kind,
      channel,
      seq: message.seq,
      payload,
    });
  }
  if (channel === 'commands') onCommands(payload);
  if (channel === 'simulator.connection' && changed) {
    say(C.magenta, `Simulator: ${JSON.stringify(payload)}`);
  }
  if (channel === 'aircraft.identity' && changed && payload) {
    say(C.magenta, `Aircraft: ${JSON.stringify(payload)}`);
  }
}

function onCommands(log) {
  for (const execution of log?.recent ?? []) {
    if (commandStatus.get(execution.id) === execution.status) continue;
    commandStatus.set(execution.id, execution.status);
    writeJsonl(commandLog, { t: new Date().toISOString(), ...execution });
    const label = describeCommand(execution.command);
    const rtt = execution.roundTripMs == null ? '' : ` in ${Math.round(execution.roundTripMs)} ms`;
    const why = execution.outcome
      ? ` — ${execution.outcome.code ?? ''} ${execution.outcome.detail ?? ''}`
      : '';
    if (execution.status === 'confirmed') say(C.green, `✓ ${label}${rtt}`);
    else if (execution.status === 'pending') say(C.dim, `… ${label}`);
    else say(C.red, `✗ ${label} ${execution.status}${why}`);
  }
}

function connectWebSocket(token) {
  if (stopping) return;
  const ws = new WebSocket(`${apiBase.replace(/^http/, 'ws')}/ws`);
  socket = ws;
  ws.addEventListener('open', () => ws.send(JSON.stringify({ v: 1, kind: 'auth', token })));
  ws.addEventListener('message', (event) => {
    /** @type {any} */
    let message;
    try {
      message = JSON.parse(String(event.data));
    } catch {
      return;
    }
    if (message.kind === 'ready') {
      wsConnections += 1;
      say(
        C.green,
        wsConnections === 1 ? 'Recording telemetry on every channel.' : 'WebSocket reconnected.',
      );
      writeJsonl(wsLog, { t: new Date().toISOString(), kind: 'recorder', event: 'connected' });
      ws.send(JSON.stringify({ v: 1, kind: 'subscribe', channels: ALL_CHANNELS }));
    } else if (message.kind === 'event' || message.kind === 'snapshot') {
      onChannelMessage(message);
    } else if (message.kind === 'error') {
      writeJsonl(wsLog, {
        t: new Date().toISOString(),
        kind: 'error',
        code: message.code,
        message: message.message,
      });
    }
  });
  ws.addEventListener('close', (event) => {
    if (stopping) return;
    writeJsonl(wsLog, {
      t: new Date().toISOString(),
      kind: 'recorder',
      event: 'disconnected',
      code: event.code,
    });
    if (event.code === 4401) {
      say(C.yellow, 'WebSocket refused the recorder token; pairing again.');
      void begin();
      return;
    }
    setTimeout(() => connectWebSocket(token), 2_000);
  });
  ws.addEventListener('error', () => undefined); // `close` follows and reconnects
}

async function fetchHealth() {
  try {
    const response = await fetch(`${apiBase}/api/v1/health`);
    return response.ok ? await response.json() : { status: response.status };
  } catch (error) {
    return { unreachable: String(error) };
  }
}

// ---------------------------------------------------------------------------------- notes
function noteContext() {
  const position = latest['aircraft.position'];
  const autoflight = latest['aircraft.autoflight'];
  const recentCommands = (latest.commands?.recent ?? []).slice(-3).map((c) => ({
    command: describeCommand(c.command),
    status: c.status,
    outcome: c.outcome ?? null,
  }));
  return { position: position ?? null, autoflight: autoflight ?? null, recentCommands };
}

function startNotes() {
  // terminal: false keeps the console in cooked mode, so Ctrl+C still reaches the servers.
  const rl = createInterface({ input: process.stdin, terminal: false });
  rl.on('line', (line) => {
    const text = line.trim();
    if (!text) return;
    writeJsonl(noteLog, { t: new Date().toISOString(), text, context: noteContext() });
    say(C.cyan, `📝 noted: ${text}`);
  });
  // Piped input (scripts, tests) ends the session when it ends; a console never closes stdin.
  if (!process.stdin.isTTY) rl.on('close', () => void stop());
}

/** Stops the server and everything it started (dev.mjs → API + Vite, tsx watch → node). */
function killServerTree() {
  if (!child?.pid) return;
  if (process.platform === 'win32') {
    try {
      execFileSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } catch {
      /* already gone */
    }
  } else child.kill('SIGINT');
}

// ---------------------------------------------------------------------------------- lifecycle
let stopping = false;

async function begin() {
  while (!apiReady && !stopping) await delay(500);
  if (stopping) return;
  session.apiUrl = apiBase;
  session.healthAtStart ??= await fetchHealth();
  const token = await obtainToken();
  if (!token) {
    say(C.red, 'Could not pair the recorder: only the server log is being recorded.');
    return;
  }
  connectWebSocket(token);
}

async function stop() {
  if (stopping) return;
  stopping = true;
  say(C.cyan, 'Stopping: saving the recording…');
  session.healthAtEnd = await Promise.race([fetchHealth(), delay(1_500).then(() => null)]);
  session.endedAt = new Date().toISOString();
  socket?.close();
  writeFileSync(join(dir, 'session.json'), JSON.stringify(session, null, 2));
  // After Ctrl+C in a console the servers got it too: give them a moment, then make sure.
  const deadline = Date.now() + (process.stdin.isTTY ? 6_000 : 0);
  while (child && Date.now() < deadline) await delay(200);
  killServerTree();
  await Promise.all(
    [apiLog, wsLog, commandLog, noteLog].map(
      (stream) => new Promise((resolve) => stream.end(resolve)),
    ),
  );
  try {
    const summaryPath = analyzeRecording(dir);
    console.log(`\nRecording saved: ${dir}\nSummary:         ${summaryPath}`);
    console.log('Ask Claude: "/flight-debug" (it analyses the latest recording).');
  } catch (error) {
    console.error(`Recording saved in ${dir}, but the summary failed:`, error);
  }
  process.exit(0);
}

process.on('SIGINT', () => void stop());
process.on('SIGTERM', () => void stop());

console.log(paint(C.cyan, `Flight recorder — mode: ${mode} — saving to ${dir}`));
console.log(
  paint(
    C.dim,
    'Type a note + Enter to mark a moment (e.g. "AP1 button did nothing"). Ctrl+C to stop.\n',
  ),
);
if (!attachUrl) startServer();
startNotes();
void begin();
