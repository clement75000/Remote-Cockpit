import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { JsonFileCameraShortcutsRepository } from './json-file-camera-shortcuts-repository';

describe('JsonFileCameraShortcutsRepository', () => {
  let directory: string | undefined;
  afterEach(async () => {
    if (directory) await rm(directory, { recursive: true, force: true });
    directory = undefined;
  });

  it('saves and reloads every set; ignores missing and unreadable files', async () => {
    directory = await mkdtemp(join(tmpdir(), 'rc-camera-'));
    const file = join(directory, 'nested', 'camera-shortcuts.json');
    const repository = new JsonFileCameraShortcutsRepository(file);
    expect(await repository.load()).toEqual({});

    const sets = {
      'FBW_A32NX@msfs2024': { 'fcu-page': ['instrument:2', 'pilot:2'] },
      'FBW_A32NX@msfs2020': { 'eng-title': ['mode:drone'] },
    };
    await repository.save(sets);
    expect(await repository.load()).toEqual(sets);
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ version: 1, sets });

    await writeFile(file, '{ not json', 'utf8');
    expect(await repository.load()).toEqual({});
    await writeFile(file, JSON.stringify({ version: 1, sets: { a: { b: ['warp:9'] } } }), 'utf8');
    expect(await repository.load()).toEqual({});
  });

  it('reports a file that exists but cannot be read', async () => {
    directory = await mkdtemp(join(tmpdir(), 'rc-camera-'));
    await expect(new JsonFileCameraShortcutsRepository(directory).load()).rejects.toThrow();
  });
});
