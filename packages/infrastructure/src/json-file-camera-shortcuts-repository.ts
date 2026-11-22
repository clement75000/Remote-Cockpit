import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { CameraShortcutSets, CameraShortcutsRepository } from '@remote-cockpit/application';
import { cameraShortcutsFileSchema, type CameraShortcutsFile } from '@remote-cockpit/shared';

/**
 * Card camera views of every aircraft in one JSON file (ADR-0021), validated on read. An
 * unreadable file means "nothing saved", never an error. Written atomically (temporary file,
 * then rename), so a crash never leaves half a file.
 */
export class JsonFileCameraShortcutsRepository implements CameraShortcutsRepository {
  constructor(private readonly filePath: string) {}

  async load(): Promise<CameraShortcutSets> {
    let raw: string;
    try {
      raw = await readFile(this.filePath, 'utf8');
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return {};
      throw error;
    }
    try {
      const parsed = cameraShortcutsFileSchema.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data.sets : {};
    } catch {
      return {};
    }
  }

  async save(sets: CameraShortcutSets): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true });
    const file: CameraShortcutsFile = {
      version: 1,
      sets: Object.fromEntries(
        Object.entries(sets).map(([set, cards]) => [
          set,
          Object.fromEntries(Object.entries(cards).map(([card, views]) => [card, [...views]])),
        ]),
      ),
    };
    const temporary = `${this.filePath}.tmp`;
    await writeFile(temporary, JSON.stringify(file, null, 2), 'utf8');
    await rename(temporary, this.filePath);
  }
}
