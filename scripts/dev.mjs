// @ts-check
/**
 * Development runner: the API (tsx watch) and the web app (Vite) side by side, each prefixed.
 *
 * Why not `turbo run dev`: on Windows Turborepo starts each task through `pnpm.CMD`, a batch
 * file. On Ctrl+C, cmd.exe then asks "Terminate batch job (Y/N)?" on an input nobody can answer,
 * and shutdown hangs ("tasks shutting down..."). Here both servers are started with `node`
 * directly, with no shell or batch file in between, so Ctrl+C stops them at once.
 *
 *   node scripts/dev.mjs           # API on the real simulator + web
 *   node scripts/dev.mjs --mock    # API with the simulated A32NX (apps/api/.env.mock) + web
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const mock = process.argv.includes('--mock');
/** Children still running after Ctrl+C are killed after this delay. */
const SHUTDOWN_GRACE_MS = 5_000;

const tasks = [
  {
    name: 'api',
    colour: 35, // magenta
    cwd: join(root, 'apps/api'),
    args: [
      'node_modules/tsx/dist/cli.mjs',
      'watch',
      ...(mock ? ['--env-file=.env.mock'] : []),
      'src/main.ts',
    ],
  },
  { name: 'web', colour: 36, cwd: join(root, 'apps/web'), args: ['node_modules/vite/bin/vite.js'] },
];

for (const task of tasks)
  if (!existsSync(join(task.cwd, task.args[0] ?? ''))) {
    console.error(`Missing ${task.args[0] ?? ''} in ${task.cwd}: run pnpm install first.`);
    process.exit(1);
  }

/**
 * Refuses to start when the API port is taken, usually by a leftover API (e.g. a background
 * `dev:mock` whose shell is gone). Otherwise `tsx watch` would keep a crashed API alive while the
 * web app silently talks to the old server.
 */
const apiPort = Number(process.env.RC_PORT ?? 4380);
const apiHost = process.env.RC_HOST ?? '127.0.0.1';
const portFree = await new Promise((resolve) => {
  const probe = createServer()
    .once('error', () => {
      resolve(false);
    })
    .once('listening', () => {
      probe.close(() => {
        resolve(true);
      });
    });
  probe.listen(apiPort, apiHost);
});
if (!portFree) {
  console.error(
    `Port ${String(apiPort)} is already in use, probably by an API left running (mock or not).
` +
      `Find it:  Get-NetTCPConnection -LocalPort ${String(apiPort)} -State Listen | % { Get-CimInstance Win32_Process -Filter "ProcessId=$($_.OwningProcess)" | Select ProcessId,CommandLine }
` +
      'Stop it, then start again.',
  );
  process.exit(1);
}

/** Prefixes every line of a stream with the task name, like turbo does. */
function pipe(stream, out, prefix) {
  let pending = '';
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => {
    const lines = (pending + chunk).split(/\r?\n/);
    pending = lines.pop() ?? '';
    for (const line of lines) out.write(`${prefix}${line}\n`);
  });
  stream.on('end', () => {
    if (pending) out.write(`${prefix}${pending}\n`);
  });
}

let stopping = false;
let exitCode = 0;
const running = new Set();

const children = tasks.map((task) => {
  const child = spawn(process.execPath, task.args, {
    cwd: task.cwd,
    env: { ...process.env, FORCE_COLOR: process.env.FORCE_COLOR ?? '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const prefix = `\x1b[${String(task.colour)}m${task.name}\x1b[0m | `;
  pipe(child.stdout, process.stdout, prefix);
  pipe(child.stderr, process.stderr, prefix);
  running.add(child);
  child.on('exit', (code, signal) => {
    running.delete(child);
    if (!stopping) {
      // One server died on its own: stop the other too rather than run half an app.
      console.error(`${prefix}exited (${signal ?? `code ${String(code)}`}), stopping.`);
      exitCode = code ?? 1;
      stop();
    }
    if (running.size === 0) process.exit(exitCode);
  });
  return child;
});

function stop() {
  if (stopping) return;
  stopping = true;
  // Ctrl+C already reached the children (same console); this covers other ways of stopping.
  for (const child of children) if (running.has(child)) child.kill('SIGINT');
  setTimeout(() => {
    for (const child of running) child.kill('SIGKILL');
  }, SHUTDOWN_GRACE_MS).unref();
}

process.on('SIGINT', stop);
process.on('SIGTERM', stop);
