import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { newChecklistSession, withItemStatus } from '@remote-cockpit/checklist';
import { timestamp } from '@remote-cockpit/domain';
import { JsonFileChecklistSessionRepository } from './json-file-checklist-session-repository';

describe('JsonFileChecklistSessionRepository', () => {
  let directory: string | undefined;
  afterEach(async () => {
    if (directory) await rm(directory, { recursive: true, force: true });
    directory = undefined;
  });

  it('saves and reloads the session; ignores missing and unreadable files', async () => {
    directory = await mkdtemp(join(tmpdir(), 'rc-checklist-'));
    const file = join(directory, 'nested', 'checklist-session.json');
    const repository = new JsonFileChecklistSessionRepository(file);
    expect(await repository.load()).toBeNull();

    const session = withItemStatus(
      newChecklistSession('flight-1', timestamp(1_000)),
      'before-start',
      'beacon',
      'sensedComplete',
    );
    await repository.save(session);
    expect(await repository.load()).toEqual(session);
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual(session);

    await writeFile(file, '{ not json', 'utf8');
    expect(await repository.load()).toBeNull();
    await writeFile(
      file,
      JSON.stringify({ flightId: 'x', progress: { a: { b: 'done' } } }),
      'utf8',
    );
    expect(await repository.load()).toBeNull();
  });

  it('reports a file that exists but cannot be read', async () => {
    directory = await mkdtemp(join(tmpdir(), 'rc-checklist-'));
    // A directory where the file should be: reading fails with EISDIR, not ENOENT.
    await expect(new JsonFileChecklistSessionRepository(directory).load()).rejects.toThrow();
  });
});
