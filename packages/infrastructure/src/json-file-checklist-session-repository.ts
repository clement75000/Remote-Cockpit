import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { ChecklistSessionRepository } from '@remote-cockpit/application';
import type { ChecklistSession } from '@remote-cockpit/checklist';
import { timestamp } from '@remote-cockpit/domain';
import { checklistSessionStateSchema } from '@remote-cockpit/shared';

/**
 * Checklist progress of the current flight in one JSON file (FR-OPS-09), validated on read. An
 * unreadable file means "no stored session", never an error: the flight starts a fresh one.
 * Written atomically (temporary file, then rename), so a crash never leaves half a file.
 */
export class JsonFileChecklistSessionRepository implements ChecklistSessionRepository {
  constructor(private readonly filePath: string) {}

  async load(): Promise<ChecklistSession | null> {
    let raw: string;
    try {
      raw = await readFile(this.filePath, 'utf8');
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return null;
      throw error;
    }
    try {
      const parsed = checklistSessionStateSchema.safeParse(JSON.parse(raw));
      return parsed.success
        ? { ...parsed.data, startedAt: timestamp(parsed.data.startedAt) }
        : null;
    } catch {
      return null;
    }
  }

  async save(session: ChecklistSession): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true });
    const temporary = `${this.filePath}.tmp`;
    await writeFile(temporary, JSON.stringify(session), 'utf8');
    await rename(temporary, this.filePath);
  }
}
