#!/usr/bin/env node
/**
 * Licence compliance checks (see THIRD-PARTY-NOTICES.md and the "Licence" rules in CONTRIBUTING.md).
 *
 *   node scripts/compliance.mjs licenses [--prod]        fail on a dependency licence that is not
 *                                                        GPL-3.0-compatible, or is unknown
 *   node scripts/compliance.mjs report <file> [--prod]   write every dependency's licence text,
 *                                                        to ship next to the built app
 *   node scripts/compliance.mjs fbw                      fail on a file carrying a FlyByWire
 *                                                        copyright or GPL header that is not
 *                                                        declared in .github/fbw-derived-files.txt
 *
 * `--prod` limits the dependency checks to production dependencies (what ships). Run through a
 * package script (`pnpm licenses:check`…) so the pinned pnpm is used.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Repository root: every check runs on the whole workspace, wherever it is started from. */
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
/** Where the command was started: output paths are relative to it. */
const START = process.cwd();
process.chdir(ROOT);

/**
 * Licences whose code may be combined with and shipped in a GPL-3.0 program. OFL-1.1 is allowed
 * because it only covers fonts, which ship as separate files.
 */
const ALLOWED = new Set([
  '0BSD',
  'Apache-2.0',
  'Artistic-2.0',
  'BlueOak-1.0.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'BSL-1.0',
  'CC-BY-4.0',
  'CC0-1.0',
  'GPL-2.0-or-later',
  'GPL-3.0',
  'GPL-3.0-only',
  'GPL-3.0-or-later',
  'ISC',
  'LGPL-2.1-or-later',
  'LGPL-3.0',
  'LGPL-3.0-only',
  'LGPL-3.0-or-later',
  'MIT',
  'MIT-0',
  'MPL-2.0',
  'OFL-1.1',
  'Python-2.0',
  'Unlicense',
  'WTFPL',
  'Zlib',
]);

/** Files that may mention FlyByWire's copyright or the GPL without being FlyByWire code. */
const FBW_IGNORED = new Set([
  'LICENSE',
  'THIRD-PARTY-NOTICES.md',
  'scripts/compliance.mjs',
  '.github/fbw-derived-files.txt',
]);
const FBW_DECLARED = '.github/fbw-derived-files.txt';
const FBW_HEADER = /copyright[^\n]{0,80}flybywire|SPDX-License-Identifier:\s*(?:L?GPL|AGPL)/i;

const [command, ...rest] = process.argv.slice(2);
const prod = rest.includes('--prod');
const args = rest.filter((arg) => !arg.startsWith('--'));

function pnpm(pnpmArgs) {
  // Inside `pnpm run`, npm_execpath is the pinned pnpm; otherwise fall back to the one on PATH.
  const execPath = process.env.npm_execpath;
  const [cmd, cmdArgs] =
    execPath && /\.c?js$/.test(execPath)
      ? [process.execPath, [execPath, ...pnpmArgs]]
      : ['pnpm', pnpmArgs];
  // On Windows `pnpm` on PATH is a .cmd shim, which spawnSync can only start through a shell.
  // The arguments are fixed literals from this script, so the shell is safe here.
  const options = { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 };
  const result =
    cmd === 'pnpm' && process.platform === 'win32'
      ? spawnSync(['pnpm', ...cmdArgs].join(' '), { ...options, shell: true })
      : spawnSync(cmd, cmdArgs, options);
  if (result.status !== 0) {
    const detail = result.error?.message ?? (result.stderr || result.stdout);
    throw new Error(`pnpm ${pnpmArgs.join(' ')} failed:\n${detail}`);
  }
  return result.stdout;
}

/** Every dependency as { name, version, license, path, author }. */
function dependencies() {
  const listed = JSON.parse(
    pnpm(['-r', 'licenses', 'list', '--json', ...(prod ? ['--prod'] : [])]) || '{}',
  );
  return Object.values(listed)
    .flat()
    .flatMap((pkg) =>
      pkg.versions.map((version, i) => ({
        name: pkg.name,
        version,
        license: pkg.license ?? 'UNKNOWN',
        path: pkg.paths[i] ?? pkg.paths[0],
        author: pkg.author,
      })),
    )
    .sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
}

/** Whether an SPDX expression (with OR / AND, parentheses ignored) can be met with allowed licences. */
function isAllowed(expression) {
  return expression
    .replace(/[()]/g, ' ')
    .split(/\s+OR\s+/i)
    .some((choice) =>
      choice
        .split(/\s+AND\s+/i)
        .map((part) => part.trim())
        .every((part) => ALLOWED.has(part)),
    );
}

function checkLicenses() {
  const bad = dependencies().filter((dep) => !isAllowed(dep.license));
  if (bad.length > 0) {
    console.error('Dependencies whose licence is not known to be GPL-3.0-compatible:');
    for (const dep of bad) console.error(`  ${dep.name}@${dep.version}: ${dep.license}`);
    console.error('Replace them, or add the licence to ALLOWED in scripts/compliance.mjs once');
    console.error('you have checked it is GPL-3.0-compatible.');
    process.exit(1);
  }
  console.log(`Dependency licences OK${prod ? ' (production)' : ''}.`);
}

function licenceText(path) {
  if (!path || !existsSync(path)) return undefined;
  const file = readdirSync(path).find((name) => /^(licen[cs]e|copying)(\.|-|$)/i.test(name));
  return file ? readFileSync(join(path, file), 'utf8').trim() : undefined;
}

function writeReport(out) {
  if (!out) throw new Error('usage: compliance.mjs report <file> [--prod]');
  const deps = dependencies();
  const sections = deps.map((dep) => {
    const text =
      licenceText(dep.path) ??
      `No licence file in the package. Licence: ${dep.license}${dep.author ? `, author: ${dep.author}` : ''}.`;
    return `${'-'.repeat(78)}\n${dep.name}@${dep.version} (${dep.license})\n${'-'.repeat(78)}\n\n${text}\n`;
  });
  const header =
    'Licences of the third-party packages included in this program.\n' +
    'See THIRD-PARTY-NOTICES.md for the other components and the project licence (GPL-3.0).\n\n';
  writeFileSync(out, header + sections.join('\n'));
  console.log(`Wrote ${String(deps.length)} licences to ${out}.`);
}

function checkFbw() {
  const declared = existsSync(FBW_DECLARED)
    ? readFileSync(FBW_DECLARED, 'utf8')
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith('#'))
    : [];
  const files = spawnSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).stdout.split('\0');
  const undeclared = files.filter((file) => {
    if (!file || FBW_IGNORED.has(file) || declared.includes(file) || !existsSync(file)) {
      return false;
    }
    const content = readFileSync(file);
    if (content.length > 2_000_000 || content.includes(0)) return false; // binary or generated
    return FBW_HEADER.test(content.toString('utf8'));
  });
  if (undeclared.length > 0) {
    console.error('Files with a FlyByWire copyright or GPL header that are not declared:');
    for (const file of undeclared) console.error(`  ${file}`);
    console.error(
      `Code from FlyByWire may be reused only with its header kept, the file listed in`,
    );
    console.error(`${FBW_DECLARED} and the source credited in THIRD-PARTY-NOTICES.md.`);
    process.exit(1);
  }
  console.log(`No undeclared FlyByWire code (${String(declared.length)} declared file(s)).`);
}

switch (command) {
  case 'licenses':
    checkLicenses();
    break;
  case 'report':
    writeReport(args[0] === undefined ? undefined : resolve(START, args[0]));
    break;
  case 'fbw':
    checkFbw();
    break;
  default:
    console.error('usage: compliance.mjs licenses|report <file>|fbw [--prod]');
    process.exit(2);
}
