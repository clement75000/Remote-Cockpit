/**
 * Read-only script evaluated inside the A32NX MCDU avionics page (Coherent GT, through the MSFS
 * debugger). It reads the FlyByWire flight plan service (`a32nx-mcdu` → `fsInstrument.legacyFms`)
 * and returns a compact JSON string; it never calls anything that changes the plan.
 *
 * Verified against the FlyByWire A32NX (2026-11, MSFS 2020): `flightPlanService.active` is a
 * `FlightPlan2` whose `allLegs` holds legs and `{ isDiscontinuity: true }` markers; legs carry the
 * navdata `definition` (ARINC 424 type, waypoint, altitude/speed descriptors) and FBW's computed
 * `calculated` path; pilot entries override the published constraints. Segments are recognised
 * by identity with the plan's segment fields (class names may be minified in other builds).
 */
export const A32NX_FMS_SCRIPT = `(() => {
  const element = document.querySelector('a32nx-mcdu');
  const fms = element && element.fsInstrument && element.fsInstrument.legacyFms;
  if (!fms || !fms.flightPlanService) return JSON.stringify({ status: 'no-fms' });
  const service = fms.flightPlanService;
  if (!service.hasActive) return JSON.stringify({ status: 'no-plan' });
  const plan = service.active;
  const value = (x) => (x && typeof x.get === 'function' ? x.get() : x);
  const point = (p) => (p && typeof p.lat === 'number' && typeof p.long === 'number' ? [p.lat, p.long] : null);
  const segmentKeys = ['originSegment', 'departureRunwayTransitionSegment', 'departureSegment',
    'departureEnrouteTransitionSegment', 'enrouteSegment', 'arrivalEnrouteTransitionSegment',
    'arrivalSegment', 'arrivalRunwayTransitionSegment', 'approachViaSegment', 'approachSegment',
    'destinationSegment', 'missedApproachSegment'];
  const segmentOf = (leg) => segmentKeys.find((key) => plan[key] === leg.segment) || null;
  const legs = plan.allLegs.map((leg) => {
    if (!leg || leg.isDiscontinuity) return { disc: true };
    const def = leg.definition || {};
    const path = leg.calculated && leg.calculated.path;
    const parts = path ? Object.keys(path) : [];
    const last = parts.length ? path[parts[parts.length - 1]] : null;
    const alt = leg.pilotEnteredAltitudeConstraint;
    const spd = leg.pilotEnteredSpeedConstraint;
    return {
      ident: leg.ident,
      type: def.type || leg.type || null,
      segment: segmentOf(leg),
      annotation: leg.annotation || null,
      fix: point(def.waypoint && def.waypoint.location),
      end: point(last && last.endPoint),
      altDesc: (alt ? alt.altitudeDescriptor : def.altitudeDescriptor) || null,
      alt1: (alt ? alt.altitude1 : def.altitude1) || null,
      alt2: (alt ? alt.altitude2 : def.altitude2) || null,
      speedDesc: (spd ? spd.speedDescriptor : def.speedDescriptor) || null,
      speed: (spd ? spd.speed : def.speed) || null,
      pilot: Boolean(alt || spd),
      overfly: Boolean(def.overfly),
    };
  });
  const airport = (a) => (a ? { ident: a.ident, name: a.name || null, at: point(a.location) } : null);
  const runway = (r) => (r ? { ident: r.ident, at: point(r.thresholdLocation || r.location) } : null);
  const guidance = fms.guidanceController;
  const pseudo = (guidance && guidance.pseudoWaypoints && guidance.pseudoWaypoints.pseudoWaypoints) || [];
  const perf = plan.performanceData || {};
  return JSON.stringify({
    status: 'ok',
    version: plan.version,
    activeLegIndex: plan.activeLegIndex,
    temporary: Boolean(service.hasTemporary),
    flightNumber: value(plan.flightNumber) || null,
    cruiseLevel: value(perf.cruiseFlightLevel) || null,
    origin: airport(plan.originAirport),
    originRunway: runway(plan.originRunway),
    destination: airport(plan.destinationAirport),
    destinationRunway: runway(plan.destinationRunway),
    alternate: airport(plan.alternateDestinationAirport),
    departure: (plan.originDeparture && plan.originDeparture.ident) || null,
    arrival: (plan.arrival && plan.arrival.ident) || null,
    approachVia: (plan.approachVia && plan.approachVia.ident) || null,
    approach: (plan.approach && plan.approach.ident) || null,
    legs: legs,
    pseudo: pseudo.map((p) => ({ ident: p.ident, at: point(p.efisSymbolLla), legIndex: p.alongLegIndex })),
  });
})()`;

/**
 * Cheap change probe, evaluated on every poll instead of the full script: a key that changes
 * whenever anything the full read returns may have changed (plan version, sequencing, pending
 * revision, flight number, CRZ FL, T/C and T/D to about 100 m). The full plan is serialised only
 * when the key moves, so a steady cruise costs the avionics a few property reads per poll.
 * `unversioned` (no `plan.version` in this build) asks for a full read every time.
 */
export const A32NX_FMS_PROBE_SCRIPT = `(() => {
  const element = document.querySelector('a32nx-mcdu');
  const fms = element && element.fsInstrument && element.fsInstrument.legacyFms;
  if (!fms || !fms.flightPlanService) return 'no-fms';
  const service = fms.flightPlanService;
  if (!service.hasActive) return 'no-plan';
  const plan = service.active;
  if (typeof plan.version !== 'number') return 'unversioned';
  const value = (x) => (x && typeof x.get === 'function' ? x.get() : x);
  const perf = plan.performanceData || {};
  const guidance = fms.guidanceController;
  const pseudo = (guidance && guidance.pseudoWaypoints && guidance.pseudoWaypoints.pseudoWaypoints) || [];
  const parts = ['v', plan.version, plan.activeLegIndex, plan.allLegs.length, Boolean(service.hasTemporary),
    value(plan.flightNumber), value(perf.cruiseFlightLevel)];
  for (const p of pseudo) {
    const at = p.efisSymbolLla;
    parts.push(p.ident, p.alongLegIndex, at ? Math.round(at.lat * 1000) + ',' + Math.round(at.long * 1000) : '');
  }
  return parts.join('|');
})()`;
