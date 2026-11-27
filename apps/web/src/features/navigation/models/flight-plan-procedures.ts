import type { LegSegment } from '@remote-cockpit/domain';

/** Terminal procedures the F-PLN table brackets in colour (SID out of the origin, STAR in). */
export type ProcedureKind = 'sid' | 'star';

export interface ProcedureMark {
  readonly kind: ProcedureKind;
  /** First leg of the block: a header row (procedure name) goes above it. */
  readonly first: boolean;
}

interface Leg {
  readonly segment: LegSegment;
}

const isProcedure = (segment: LegSegment | undefined): segment is ProcedureKind =>
  segment === 'sid' || segment === 'star';

/**
 * Per leg, whether it belongs to a SID or STAR block and whether it starts a block, so the
 * table can colour it and put a header above it. A block is a run of consecutive legs in one segment.
 */
export function procedureMarks(legs: readonly Leg[]): readonly (ProcedureMark | null)[] {
  return legs.map((leg, index) => {
    if (!isProcedure(leg.segment)) return null;
    return {
      kind: leg.segment,
      first: legs[index - 1]?.segment !== leg.segment,
    };
  });
}

interface Airport {
  readonly icao: string;
  readonly runway: string | null;
}
interface PlanProcedures {
  readonly sid: string | null;
  readonly star: string | null;
  readonly origin: Airport;
  readonly destination: Airport;
}

const airportLabel = (airport: Airport): string =>
  airport.runway ? `${airport.icao}/${airport.runway}` : airport.icao;

/**
 * Header of a procedure block, e.g. `SID OPAL5A · LFPG/27L` or `STAR LOGA2H · EGLL`. The name is
 * the plan's procedure name, else the block's `via` (an FMS plan names it per leg).
 */
export function procedureHeader(
  kind: ProcedureKind,
  plan: PlanProcedures,
  via: string | null,
): string {
  switch (kind) {
    case 'sid':
      return `SID ${plan.sid ?? via ?? '—'} · ${airportLabel(plan.origin)}`;
    case 'star':
      return `STAR ${plan.star ?? via ?? '—'} · ${plan.destination.icao}`;
  }
}
