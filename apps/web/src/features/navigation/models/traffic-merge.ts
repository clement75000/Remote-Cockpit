import type { TrafficTarget } from '@remote-cockpit/domain';

const normalise = (callsign: string | null) => callsign?.trim().toUpperCase() ?? '';

/**
 * Simulator traffic plus VATSIM traffic, once each: a pilot client (vPilot, xPilot…) injects
 * network aircraft into the simulator under their callsign, so a network target whose callsign
 * the simulator already shows is dropped, as is the pilot's own connection.
 */
export function mergeTraffic(
  simulator: readonly TrafficTarget[],
  network: readonly TrafficTarget[],
  ownCallsign: string | null,
): readonly TrafficTarget[] {
  if (network.length === 0) return simulator;
  const shown = new Set(simulator.map((target) => normalise(target.callsign)).filter(Boolean));
  const own = normalise(ownCallsign);
  const extra = network.filter((target) => {
    const callsign = normalise(target.callsign);
    return callsign !== own && !shown.has(callsign);
  });
  return extra.length === 0 ? simulator : [...simulator, ...extra];
}
