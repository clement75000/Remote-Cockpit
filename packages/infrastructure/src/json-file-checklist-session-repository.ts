import type { ChecklistSessionRepository } from '@remote-cockpit/application';
import type { ChecklistSession } from '@remote-cockpit/checklist';
import { timestamp } from '@remote-cockpit/domain';
import { checklistSessionStateSchema } from '@remote-cockpit/shared';
import { readJsonFile, writeJsonAtomic } from './json-file';

/**
 * Checklist progress of the current flight in one JSON file (FR-OPS-09), validated on read. An
 * unreadable file means "no stored session", never an error: the flight starts a fresh one.
 * Written atomically (temporary file, then rename), so a crash never leaves half a file.
 */
export class JsonFileChecklistSessionRepository implements ChecklistSessionRepository {
  constructor(private readonly filePath: string) {}

  async load(): Promise<ChecklistSession | null> {
    const stored = await readJsonFile(this.filePath, checklistSessionStateSchema);
    return stored && { ...stored, startedAt: timestamp(stored.startedAt) };
  }

  async save(session: ChecklistSession): Promise<void> {
    await writeJsonAtomic(this.filePath, session);
  }
}
