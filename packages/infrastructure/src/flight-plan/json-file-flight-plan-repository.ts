import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { FlightPlanRepository } from '@remote-cockpit/application';
import type { FlightPlan } from '@remote-cockpit/domain';
import { flightPlanDtoSchema } from '@remote-cockpit/shared';

/**
 * The active flight plan in one JSON file, validated with the wire contract on read. An
 * unreadable or outdated file means "no plan", never an error: the pilot just loads it again.
 */
export class JsonFileFlightPlanRepository implements FlightPlanRepository {
  constructor(private readonly filePath: string) {}

  async load(): Promise<FlightPlan | null> {
    let raw: string;
    try {
      raw = await readFile(this.filePath, 'utf8');
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return null;
      throw error;
    }
    try {
      const parsed = flightPlanDtoSchema.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }

  async save(plan: FlightPlan | null): Promise<void> {
    if (!plan) {
      await rm(this.filePath, { force: true });
      return;
    }
    await mkdir(dirname(this.filePath), { recursive: true });
    const temporary = `${this.filePath}.tmp`;
    await writeFile(temporary, JSON.stringify(plan), 'utf8');
    await rename(temporary, this.filePath);
  }
}
