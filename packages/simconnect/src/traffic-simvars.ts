import {
  distanceBetween,
  type GeoPoint,
  type TrafficTarget,
  wrapDegrees,
} from '@remote-cockpit/domain';
import type { NearbyObject, SimVarDefinition } from './session';

/** Anti-corruption layer: SimConnect variables of other aircraft → traffic targets. */
export const TRAFFIC_SIMVARS: readonly SimVarDefinition[] = [
  { name: 'ATC ID', unit: null, type: 'string256' },
  { name: 'ATC AIRLINE', unit: null, type: 'string256' },
  { name: 'ATC FLIGHT NUMBER', unit: null, type: 'string256' },
  { name: 'ATC MODEL', unit: null, type: 'string256' },
  { name: 'PLANE LATITUDE', unit: 'degrees', type: 'float64' },
  { name: 'PLANE LONGITUDE', unit: 'degrees', type: 'float64' },
  { name: 'PLANE ALTITUDE', unit: 'feet', type: 'float64' },
  { name: 'PLANE HEADING DEGREES TRUE', unit: 'degrees', type: 'float64' },
  { name: 'GROUND VELOCITY', unit: 'knots', type: 'float64' },
  { name: 'VERTICAL SPEED', unit: 'feet per minute', type: 'float64' },
  { name: 'SIM ON GROUND', unit: 'bool', type: 'int32' },
];

const text = (value: unknown): string | null => {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed === '' ? null : trimmed;
};
const num = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/** `ATC MODEL` holds a localisation key for some models (`TT:ATCCOM.AC_MODEL_A320.0.text`). */
export function aircraftType(model: string | null): string | null {
  if (!model) return null;
  const key = /AC_MODEL[_ ]([A-Z0-9]+)/i.exec(model);
  return key?.[1] ?? model;
}

export function toTrafficTarget(object: NearbyObject): TrafficTarget | null {
  const [atcId, airline, flightNumber, model, lat, lon, altitude, heading, speed, vs, onGround] =
    object.values;
  const latitude = num(lat);
  const longitude = num(lon);
  if (latitude === null || longitude === null || (latitude === 0 && longitude === 0)) return null;
  const airlineCode = text(airline);
  const flight = text(flightNumber);
  const callsign =
    airlineCode && flight ? `${airlineCode.replace(/\s+/g, '')}${flight}` : text(atcId);
  return {
    id: `sim-${String(object.objectId)}`,
    callsign,
    aircraftType: aircraftType(text(model)),
    position: { lat: latitude, lon: longitude },
    altitudeFt: Math.round(num(altitude) ?? 0),
    headingTrue: wrapDegrees(num(heading) ?? 0),
    groundSpeedKt: Math.round(num(speed) ?? 0),
    verticalSpeedFpm: Math.round(num(vs) ?? 0),
    onGround: num(onGround) === 1,
    source: 'simulator',
  };
}

/** The user aircraft is part of the answer: it is the object exactly where the user is. */
const OWN_AIRCRAFT_TOLERANCE_M = 30;

export function trafficAround(
  objects: readonly NearbyObject[],
  own: GeoPoint | null,
): TrafficTarget[] {
  return objects.flatMap((object) => {
    const target = toTrafficTarget(object);
    if (!target) return [];
    if (own && distanceBetween(own, target.position) <= OWN_AIRCRAFT_TOLERANCE_M) return [];
    return [target];
  });
}
