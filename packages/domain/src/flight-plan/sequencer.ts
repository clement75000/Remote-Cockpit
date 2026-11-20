import { distanceBetween, trackPosition, type GeoPoint } from '../geo';
import { legStart, type FlightPlan, type FlightPlanLeg } from './flight-plan';

/**
 * Leg sequencing (FR-NAV-09): which leg of the plan is active, as an FMS would show it.
 *
 * Pure: the caller keeps the previous active index and passes it back. A waypoint is sequenced
 * when the aircraft passes abeam it, or earlier by the turn anticipation of a fly-by turn, so the
 * active leg changes where the aircraft starts turning onto the next leg. Sequencing only moves
 * forward, except that a resynchronisation picks a later leg when the aircraft is far off the
 * active one but on a later one (a "direct to", or a plan loaded in flight).
 */
export interface PlanSample {
  readonly position: GeoPoint;
  readonly groundSpeedKt: number;
  readonly onGround: boolean;
}

export interface FlightPlanProgress {
  readonly activeLegIndex: number;
  /** Great-circle distance to the active leg's waypoint. */
  readonly distanceToNextNm: number;
  /** Off the active leg, positive right of it. */
  readonly crossTrackNm: number;
  /** Time to the next waypoint at the current ground speed; `null` when nearly stopped. */
  readonly timeToNextS: number | null;
  readonly distanceToDestinationNm: number;
  /** The aircraft has reached the destination. */
  readonly complete: boolean;
}

const METERS_PER_NM = 1852;
const KT_TO_MPS = METERS_PER_NM / 3600;
const G = 9.80665;
/** Standard bank angle used by FMS turn prediction. */
const BANK_DEG = 25;
/** Turns larger than this are flown over the waypoint (no anticipation). */
const MAX_FLY_BY_TURN_DEG = 135;
const MAX_ANTICIPATION_NM = 5;
/** Beyond this distance off the active leg, look for a later leg that fits better. */
export const RESYNC_CROSS_TRACK_NM = 10;
/** A later leg "fits" when the aircraft is this close to it, abeam it. */
const RESYNC_FIT_NM = 3;
/** On the ground this close to the origin, the flight has not started: first leg. */
const AT_ORIGIN_NM = 5;
const AT_DESTINATION_NM = 2;
const MIN_GROUND_SPEED_FOR_ETE_KT = 30;

const courseChange = (a: number, b: number): number => {
  const d = Math.abs((((b - a) % 360) + 360) % 360);
  return d > 180 ? 360 - d : d;
};

/** Distance before the waypoint at which a fly-by turn onto the next leg starts. */
export function turnAnticipationNm(
  inbound: FlightPlanLeg,
  outbound: FlightPlanLeg | undefined,
  groundSpeedKt: number,
): number {
  if (!outbound) return 0;
  const change = courseChange(inbound.courseTrue, outbound.courseTrue);
  if (change > MAX_FLY_BY_TURN_DEG || groundSpeedKt <= 0) return 0;
  const speed = groundSpeedKt * KT_TO_MPS;
  const radius = (speed * speed) / (G * Math.tan((BANK_DEG * Math.PI) / 180));
  const anticipation = (radius * Math.tan(((change / 2) * Math.PI) / 180)) / METERS_PER_NM;
  return Math.min(MAX_ANTICIPATION_NM, anticipation);
}

interface LegFix {
  readonly crossTrackNm: number;
  readonly alongNm: number;
  readonly lengthNm: number;
}

function legFix(plan: FlightPlan, index: number, position: GeoPoint): LegFix | null {
  const leg = plan.legs[index];
  if (!leg) return null;
  const from = legStart(plan, index);
  const { crossTrack, alongTrack } = trackPosition(from, leg.to.position, position);
  return {
    crossTrackNm: crossTrack / METERS_PER_NM,
    alongNm: alongTrack / METERS_PER_NM,
    lengthNm: distanceBetween(from, leg.to.position) / METERS_PER_NM,
  };
}

/** The leg that best explains a position, for a plan loaded mid-flight or a direct-to. */
function bestLegFrom(
  plan: FlightPlan,
  first: number,
  position: GeoPoint,
  maxOffTrackNm: number,
): number | null {
  let best: { index: number; offTrack: number } | null = null;
  for (let i = first; i < plan.legs.length; i += 1) {
    const fix = legFix(plan, i, position);
    if (!fix || fix.alongNm < 0 || fix.alongNm > fix.lengthNm) continue;
    const offTrack = Math.abs(fix.crossTrackNm);
    if (offTrack > maxOffTrackNm) continue;
    if (!best || offTrack < best.offTrack) best = { index: i, offTrack };
  }
  return best?.index ?? null;
}

function initialLeg(plan: FlightPlan, sample: PlanSample): number {
  const fromOrigin = distanceBetween(sample.position, plan.origin.position) / METERS_PER_NM;
  if (sample.onGround && fromOrigin < AT_ORIGIN_NM) return 0;
  const best = bestLegFrom(plan, 0, sample.position, RESYNC_CROSS_TRACK_NM);
  if (best !== null) return best;
  // Not abeam any leg (e.g. still near the origin, airborne): fly to the nearest waypoint.
  let nearest = 0;
  plan.legs.forEach((leg, i) => {
    const current = plan.legs[nearest];
    if (
      current &&
      distanceBetween(sample.position, leg.to.position) <
        distanceBetween(sample.position, current.to.position)
    )
      nearest = i;
  });
  return nearest;
}

/** Last leg before the missed approach: where sequencing stops and the flight ends. */
const lastRouteLeg = (plan: FlightPlan): number => {
  for (let i = plan.legs.length - 1; i >= 0; i -= 1)
    if (plan.legs[i]?.segment !== 'missedApproach') return i;
  return plan.legs.length - 1;
};

/**
 * Distances and times for a given active leg. Used as is when the active leg comes from the
 * aircraft's FMS (ADR-0012), and after sequencing otherwise.
 */
export function progressAtLeg(
  plan: FlightPlan,
  activeLegIndex: number,
  sample: PlanSample,
): FlightPlanProgress {
  const last = lastRouteLeg(plan);
  const index = Math.max(0, Math.min(plan.legs.length - 1, activeLegIndex));
  const leg = plan.legs[index];
  const fix = legFix(plan, index, sample.position);
  const distanceToNextNm = leg
    ? distanceBetween(sample.position, leg.to.position) / METERS_PER_NM
    : 0;
  const remainingAfter = plan.legs
    .slice(index + 1, last + 1)
    .reduce((total, l) => total + l.distanceNm, 0);
  const toDestination = distanceBetween(sample.position, plan.destination.position) / METERS_PER_NM;
  const complete = index >= last && sample.onGround && toDestination <= AT_DESTINATION_NM;
  return {
    activeLegIndex: index,
    distanceToNextNm: Math.round(distanceToNextNm * 10) / 10,
    crossTrackNm: fix ? Math.round(fix.crossTrackNm * 100) / 100 : 0,
    timeToNextS:
      sample.groundSpeedKt >= MIN_GROUND_SPEED_FOR_ETE_KT
        ? Math.round((distanceToNextNm / sample.groundSpeedKt) * 3600)
        : null,
    distanceToDestinationNm: Math.round((distanceToNextNm + remainingAfter) * 10) / 10,
    complete,
  };
}

export function sequenceFlightPlan(
  plan: FlightPlan,
  previousIndex: number | null,
  sample: PlanSample,
): FlightPlanProgress {
  const last = lastRouteLeg(plan);
  let index =
    previousIndex === null ? initialLeg(plan, sample) : Math.max(0, Math.min(last, previousIndex));

  // Direct-to / resynchronisation: far off the active leg but on a later one.
  const active = legFix(plan, index, sample.position);
  if (active && Math.abs(active.crossTrackNm) > RESYNC_CROSS_TRACK_NM && !sample.onGround) {
    const later = bestLegFrom(plan, index + 1, sample.position, RESYNC_FIT_NM);
    if (later !== null && later <= last) index = later;
  }

  // Sequence every waypoint already passed (or within turn anticipation of it).
  for (;;) {
    const leg = plan.legs[index];
    const fix = legFix(plan, index, sample.position);
    if (!leg || !fix || index >= last) break;
    const anticipation = turnAnticipationNm(leg, plan.legs[index + 1], sample.groundSpeedKt);
    if (fix.lengthNm - fix.alongNm > anticipation || sample.onGround) break;
    index += 1;
  }
  return progressAtLeg(plan, index, sample);
}
