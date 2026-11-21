import type { AircraftIdentityDto, SimulatorConnectionDto } from '@remote-cockpit/shared';

/** Why the Flight Deck controls cannot be shown yet: there is always a reason in words. */
export function controlsNotice(
  connection: SimulatorConnectionDto | undefined,
  identity: AircraftIdentityDto | undefined,
): string {
  if (connection?.provider === 'none') return 'No simulator provider is configured on the server.';
  const status = connection?.connection;
  if (status === undefined || status === 'disconnected' || status === 'connecting')
    return 'Waiting for the simulator…';
  if (!identity) return 'Connected. Waiting for an aircraft to be loaded.';
  if (identity.typeId === 'GENERIC')
    return `No Flight Deck controls for this aircraft (${identity.title}).`;
  return 'Waiting for the flight deck state of the aircraft…';
}
