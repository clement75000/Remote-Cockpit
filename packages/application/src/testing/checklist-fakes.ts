import type { ChecklistSession } from '@remote-cockpit/checklist';
import type { ChecklistSessionRepository } from '../ports';

/** Keeps the session in memory; `saves` counts writes, `failWith` makes the next ones fail. */
export class InMemoryChecklistSessionRepository implements ChecklistSessionRepository {
  saves = 0;
  failWith: Error | null = null;

  constructor(public stored: ChecklistSession | null = null) {}

  load(): Promise<ChecklistSession | null> {
    return this.failWith ? Promise.reject(this.failWith) : Promise.resolve(this.stored);
  }

  save(session: ChecklistSession): Promise<void> {
    if (this.failWith) return Promise.reject(this.failWith);
    this.saves += 1;
    this.stored = session;
    return Promise.resolve();
  }
}
