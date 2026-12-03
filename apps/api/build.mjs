// Bundles the API for production. Workspace packages export TypeScript source, so they are
// bundled in; third-party dependencies stay external and are resolved from node_modules.
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

/** `abc1234`, `abc1234-dirty`, `RC_BUILD_COMMIT` without git, else `unknown` (src/version.ts). */
function buildCommit() {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: 'pipe' }).trim();
  try {
    const dirty = git('status', '--porcelain', '--untracked-files=no') !== '';
    return `${git('rev-parse', '--short', 'HEAD')}${dirty ? '-dirty' : ''}`;
  } catch {
    return process.env.RC_BUILD_COMMIT ?? 'unknown';
  }
}

const pkg = JSON.parse(await readFile(new URL('./package.json', import.meta.url), 'utf8'));
const external = Object.keys(pkg.dependencies).filter(
  (name) => !name.startsWith('@remote-cockpit/'),
);

await build({
  entryPoints: ['src/main.ts'],
  outfile: 'dist/main.js',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  sourcemap: true,
  external,
  define: { __RC_BUILD_COMMIT__: JSON.stringify(buildCommit()) },
  logLevel: 'info',
});
