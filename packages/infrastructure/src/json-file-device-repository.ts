import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { z } from 'zod';
import type { DeviceRepository, PairedDevice } from '@remote-cockpit/application';
import { timestamp } from '@remote-cockpit/domain';

const fileSchema = z.object({
  version: z.literal(1),
  devices: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      tokenHash: z.string(),
      pairedAt: z.number(),
    }),
  ),
});

/**
 * Paired devices in a small JSON file (only token hashes are stored). Writes go to a temporary
 * file and are renamed into place, so a crash never leaves a half-written file. All operations
 * are serialised through one promise chain.
 */
export class JsonFileDeviceRepository implements DeviceRepository {
  private cache: Map<string, PairedDevice> | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly filePath: string) {}

  findByTokenHash(tokenHash: string): Promise<PairedDevice | null> {
    return this.enqueue(async () => {
      const devices = await this.load();
      return [...devices.values()].find((device) => device.tokenHash === tokenHash) ?? null;
    });
  }

  save(device: PairedDevice): Promise<void> {
    return this.enqueue(async () => {
      const devices = await this.load();
      devices.set(device.id, device);
      await this.persist(devices);
    });
  }

  list(): Promise<readonly PairedDevice[]> {
    return this.enqueue(async () => [...(await this.load()).values()]);
  }

  remove(deviceId: string): Promise<void> {
    return this.enqueue(async () => {
      const devices = await this.load();
      if (devices.delete(deviceId)) await this.persist(devices);
    });
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.queue.then(operation);
    this.queue = result.catch(() => undefined);
    return result;
  }

  private async load(): Promise<Map<string, PairedDevice>> {
    if (this.cache) return this.cache;
    let raw: string | null = null;
    try {
      raw = await readFile(this.filePath, 'utf8');
    } catch (error) {
      if (!isNotFound(error)) throw error;
    }
    const parsed =
      raw === null ? { version: 1 as const, devices: [] } : fileSchema.parse(JSON.parse(raw));
    this.cache = new Map(
      parsed.devices.map((d) => [d.id, { ...d, pairedAt: timestamp(d.pairedAt) }] as const),
    );
    return this.cache;
  }

  private async persist(devices: ReadonlyMap<string, PairedDevice>): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true });
    const temporary = `${this.filePath}.tmp`;
    const body = { version: 1, devices: [...devices.values()] };
    await writeFile(temporary, JSON.stringify(body, null, 2), 'utf8');
    await rename(temporary, this.filePath);
  }
}

const isNotFound = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && error.code === 'ENOENT';
