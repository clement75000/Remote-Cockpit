import type { AircraftTypeId } from '@remote-cockpit/domain';
import { A320NEO_PERFORMANCE } from './a320neo';
import type { PerformanceDefinition } from './definition';

const DEFINITIONS: readonly PerformanceDefinition[] = [A320NEO_PERFORMANCE];

/** The takeoff and landing data of an aircraft type, or `null` when the platform has none. */
export const performanceDefinitionFor = (
  aircraftType: AircraftTypeId,
): PerformanceDefinition | null =>
  DEFINITIONS.find((definition) => definition.aircraftType === aircraftType) ?? null;
