import {
  destinationPoint,
  meters,
  type FlightPlan,
  type FlightPlanInput,
  type GeoPoint,
} from '@remote-cockpit/domain';
import { err, ok, type Result } from '@remote-cockpit/shared';
import type {
  FlightPlanImportError,
  FlightPlanRepository,
  PlanFileParser,
  SimBriefPilot,
  SimBriefSource,
} from '../ports/flight-plan';

const NM = 1852;
const at = (from: GeoPoint, bearing: number, nm: number): GeoPoint =>
  destinationPoint(from, bearing, meters(nm * NM));

/** Origin at LFPG; 20 NM west (SID), 40 NM north (airway), destination 30 NM north-east. */
export function sampleFlightPlanInput(id = 'plan-1', importedAt = 0): FlightPlanInput {
  const origin = { lat: 49.0097, lon: 2.5479 };
  const wp1 = at(origin, 270, 20);
  const wp2 = at(wp1, 0, 40);
  const destination = at(wp2, 45, 30);
  return {
    id,
    source: 'simbrief',
    importedAt,
    callsign: 'TST1',
    origin: { icao: 'LFPG', name: null, position: origin, runway: '27L', elevationFt: 392 },
    destination: { icao: 'DEST', name: null, position: destination, runway: null, elevationFt: 0 },
    alternate: null,
    cruiseAltitudeFt: 30_000,
    route: 'SID1 WP1 UN1 WP2',
    approach: null,
    waypoints: [
      {
        ident: 'WP1',
        name: null,
        kind: 'fix',
        position: wp1,
        via: 'SID1',
        segment: 'sid',
        plannedAltitudeFt: 10_000,
      },
      {
        ident: 'WP2',
        name: null,
        kind: 'fix',
        position: wp2,
        via: 'UN1',
        segment: 'enroute',
        plannedAltitudeFt: 30_000,
      },
      {
        ident: 'DEST',
        name: null,
        kind: 'airport',
        position: destination,
        via: null,
        segment: 'destination',
        plannedAltitudeFt: 0,
      },
    ],
  };
}

export class FakeSimBriefSource implements SimBriefSource {
  next: Result<FlightPlanInput, FlightPlanImportError> = ok(sampleFlightPlanInput());
  readonly requests: SimBriefPilot[] = [];

  fetchLatest(pilot: SimBriefPilot): Promise<Result<FlightPlanInput, FlightPlanImportError>> {
    this.requests.push(pilot);
    return Promise.resolve(this.next);
  }
}

/** Accepts `PLAN:<id>` as file content; anything else is an invalid file. */
export const fakePlanFileParser: PlanFileParser = (content, now) => {
  const match = /^PLAN:(\S+)$/.exec(content.trim());
  return match?.[1]
    ? ok(sampleFlightPlanInput(match[1], now))
    : err({ kind: 'invalidPlanFile', reason: 'not a plan' });
};

export class InMemoryFlightPlanRepository implements FlightPlanRepository {
  stored: FlightPlan | null = null;
  failing = false;
  saves = 0;

  load(): Promise<FlightPlan | null> {
    return Promise.resolve(this.stored);
  }

  save(plan: FlightPlan | null): Promise<void> {
    if (this.failing) return Promise.reject(new Error('disk full'));
    this.saves += 1;
    this.stored = plan;
    return Promise.resolve();
  }
}
