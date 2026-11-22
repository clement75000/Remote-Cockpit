import type { CameraShortcutSets, CameraShortcutsRepository } from '../ports';

/** Keeps the sets in memory; `saves` counts writes, `failWith` makes the next ones fail. */
export class InMemoryCameraShortcutsRepository implements CameraShortcutsRepository {
  saves = 0;
  failWith: Error | null = null;

  constructor(public stored: CameraShortcutSets = {}) {}

  load(): Promise<CameraShortcutSets> {
    return this.failWith ? Promise.reject(this.failWith) : Promise.resolve(this.stored);
  }

  save(sets: CameraShortcutSets): Promise<void> {
    if (this.failWith) return Promise.reject(this.failWith);
    this.saves += 1;
    this.stored = sets;
    return Promise.resolve();
  }
}
