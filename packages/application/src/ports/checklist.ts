import type { ChecklistSession } from '@remote-cockpit/checklist';

/** Port: the checklist progress of the current flight survives restarts (FR-OPS-09). */
export interface ChecklistSessionRepository {
  /** `null` when nothing is stored, or what is stored cannot be read. */
  load(): Promise<ChecklistSession | null>;
  save(session: ChecklistSession): Promise<void>;
}
