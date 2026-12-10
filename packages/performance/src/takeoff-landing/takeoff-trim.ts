import {
  trimAngle,
  type AircraftTypeId,
  type PercentMac,
  type TrimAngle,
} from '@remote-cockpit/domain';
import type { PerformanceDefinition } from './definition';
import { performanceDefinitionFor } from './registry';

/**
 * The takeoff THS setting for a takeoff CG, to a tenth of a degree (positive nose up): read off
 * the aircraft's trim line, held at its end values outside the chart.
 */
export function takeoffTrim(definition: PerformanceDefinition, cg: PercentMac): TrimAngle {
  const { forward, aft } = definition.takeoffTrim;
  const along = Math.min(1, Math.max(0, (cg - forward.cg) / (aft.cg - forward.cg)));
  const trim = forward.trim + along * (aft.trim - forward.trim);
  // `+ 0` turns a rounded −0 into 0.
  return trimAngle(Math.round(trim * 10) / 10 + 0);
}

/** The takeoff THS of an aircraft type, or `null` when the platform has no data for it. */
export function takeoffTrimFor(aircraftType: AircraftTypeId, cg: PercentMac): TrimAngle | null {
  const definition = performanceDefinitionFor(aircraftType);
  return definition ? takeoffTrim(definition, cg) : null;
}
