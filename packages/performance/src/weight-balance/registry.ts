import type { AircraftTypeId } from '@remote-cockpit/domain';
import { A320NEO_WEIGHT_BALANCE } from './a320neo';
import type { WeightBalanceDefinition } from './definition';

const DEFINITIONS: readonly WeightBalanceDefinition[] = [A320NEO_WEIGHT_BALANCE];

/** The W&B data of an aircraft type, or `null` when the platform has none for it. */
export const weightBalanceDefinitionFor = (
  aircraftType: AircraftTypeId,
): WeightBalanceDefinition | null =>
  DEFINITIONS.find((definition) => definition.aircraftType === aircraftType) ?? null;
