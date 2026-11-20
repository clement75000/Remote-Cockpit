import type { FlightPlanInput } from '@remote-cockpit/domain';

/** State of the live link to the aircraft's FMS (ADR-0012). */
export type FmsLinkStatus = 'disabled' | 'unreachable' | 'noAircraft' | 'empty' | 'connected';

export interface FmsSnapshot {
  readonly input: FlightPlanInput;
  /** Index in `input.waypoints` of the leg the FMS is flying. */
  readonly activeLegIndex: number;
}

export type FmsReadResult =
  | { readonly status: 'connected'; readonly snapshot: FmsSnapshot }
  | { readonly status: 'unreachable' | 'noAircraft' | 'empty'; readonly detail: string };

/** Port: reads the flight plan the aircraft's FMS is flying, as it is right now. */
export interface FmsFlightPlanReader {
  read(): Promise<FmsReadResult>;
}
