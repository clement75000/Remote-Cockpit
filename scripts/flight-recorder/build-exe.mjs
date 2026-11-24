// @ts-check
/**
 * Builds dist/recorder/RemoteCockpitRecorder.exe: the flight recorder (record.mjs) as one Windows
 * executable for beta testers who run the installed app and have no repository or Node.js.
 *
 *   pnpm record:exe
 *
 * esbuild bundles record.mjs + analyze.mjs into one CommonJS file, then Node's single executable
 * application support (`node --build-sea`, Node ≥ 25.5) copies the running node.exe with that
 * script inside. Build on Windows to get a Windows .exe. The .exe is not code-signed, so Windows
 * SmartScreen asks testers to confirm the first launch ("More info" → "Run anyway").
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const outDir = join(root, 'dist', 'recorder');
const bundle = join(outDir, 'recorder.cjs');
const exe = join(
  outDir,
  process.platform === 'win32' ? 'RemoteCockpitRecorder.exe' : 'RemoteCockpitRecorder',
);

const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);
if (major < 25 || (major === 25 && minor < 5)) {
  console.error(
    `Node ${process.versions.node} cannot build it: \`node --build-sea\` needs Node ≥ 25.5.`,
  );
  process.exit(1);
}

let commit = 'unknown';
try {
  commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
    cwd: root,
    encoding: 'utf8',
  }).trim();
  const dirty = execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' });
  if (dirty.trim()) commit += '-dirty';
} catch {
  /* not a git checkout */
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

await build({
  entryPoints: [join(root, 'scripts', 'flight-recorder', 'record.mjs')],
  outfile: bundle,
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: `node${major}`,
  // The recorder never needs its own path once bundled; see the guards in record.mjs/analyze.mjs.
  define: {
    'import.meta.url': 'undefined',
    'process.env.RC_RECORDER_COMMIT': JSON.stringify(commit),
  },
  logLevel: 'warning',
});

const seaConfig = join(outDir, 'sea-config.json');
writeFileSync(
  seaConfig,
  JSON.stringify({ main: bundle, output: exe, disableExperimentalSEAWarning: true }, null, 2),
);
execFileSync(process.execPath, ['--build-sea', seaConfig], { stdio: 'inherit' });
rmSync(seaConfig);

console.log(`\nBuilt ${exe} (recorder from ${commit}).`);
