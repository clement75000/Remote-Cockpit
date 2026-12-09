import type { CameraShortcutSets, CameraShortcutsRepository } from '@remote-cockpit/application';
import { cameraShortcutsFileSchema, type CameraShortcutsFile } from '@remote-cockpit/shared';
import { readJsonFile, writeJsonAtomic } from './json-file';

/**
 * Card camera views of every aircraft in one JSON file (ADR-0021), validated on read. An
 * unreadable file means "nothing saved", never an error. Written atomically (temporary file,
 * then rename), so a crash never leaves half a file.
 */
export class JsonFileCameraShortcutsRepository implements CameraShortcutsRepository {
  constructor(private readonly filePath: string) {}

  async load(): Promise<CameraShortcutSets> {
    return (await readJsonFile(this.filePath, cameraShortcutsFileSchema))?.sets ?? {};
  }

  async save(sets: CameraShortcutSets): Promise<void> {
    const file: CameraShortcutsFile = {
      version: 1,
      sets: Object.fromEntries(
        Object.entries(sets).map(([set, cards]) => [
          set,
          Object.fromEntries(Object.entries(cards).map(([card, views]) => [card, [...views]])),
        ]),
      ),
    };
    await writeJsonAtomic(this.filePath, file, 2);
  }
}
