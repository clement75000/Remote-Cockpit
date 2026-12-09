import { rm } from 'node:fs/promises';
import type { FlightPlanRepository } from '@remote-cockpit/application';
import type { FlightPlan } from '@remote-cockpit/domain';
import { flightPlanDtoSchema } from '@remote-cockpit/shared';
import { readJsonFile, writeJsonAtomic } from '../json-file';

/**
 * The active flight plan in one JSON file, validated with the wire contract on read. An
 * unreadable or outdated file means "no plan", never an error: the pilot just loads it again.
 */
export class JsonFileFlightPlanRepository implements FlightPlanRepository {
  constructor(private readonly filePath: string) {}

  async load(): Promise<FlightPlan | null> {
    return readJsonFile(this.filePath, flightPlanDtoSchema);
  }

  async save(plan: FlightPlan | null): Promise<void> {
    if (!plan) {
      await rm(this.filePath, { force: true });
      return;
    }
    await writeJsonAtomic(this.filePath, plan);
  }
}
