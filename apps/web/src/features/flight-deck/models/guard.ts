import {
  commandGuard,
  knots,
  type AircraftCommand,
  type CommandGuard,
} from '@remote-cockpit/domain';
import type { AircraftStateDto } from '@remote-cockpit/shared';

/**
 * The guard the pilot must lift before the command is sent: the domain rule the server enforces
 * too, so the dialog appears before the server would refuse. Without a position sample the
 * aircraft is treated as airborne, the stricter case.
 */
export function guardFor(
  command: AircraftCommand,
  position: NonNullable<AircraftStateDto>['position'] | undefined,
): CommandGuard | null {
  return commandGuard(command, {
    onGround: position?.onGround ?? false,
    groundSpeed: knots(position?.groundSpeed ?? 0),
  });
}

/** Guard shown when the server asked for a confirmation the client did not expect. */
export const serverGuard = (detail: string): CommandGuard => ({
  severity: 'caution',
  title: 'CONFIRMATION REQUIRED',
  detail,
});
