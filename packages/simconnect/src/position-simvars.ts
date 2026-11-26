import {
  degreesTrue,
  feet,
  feetPerMinute,
  knots,
  type PositionState,
} from '@remote-cockpit/domain';
import type { SimVarDefinition, SimVarValue } from './session';

/** Aircraft-agnostic flight data, read for every aircraft. Order matters: see `toPositionState`. */
export const POSITION_SIMVARS: readonly SimVarDefinition[] = [
  { name: 'PLANE LATITUDE', unit: 'degrees', type: 'float64' },
  { name: 'PLANE LONGITUDE', unit: 'degrees', type: 'float64' },
  { name: 'PLANE ALTITUDE', unit: 'feet', type: 'float64' },
  { name: 'PLANE HEADING DEGREES TRUE', unit: 'degrees', type: 'float64' },
  { name: 'GPS GROUND TRUE TRACK', unit: 'degrees', type: 'float64' },
  { name: 'GROUND VELOCITY', unit: 'knots', type: 'float64' },
  { name: 'AIRSPEED INDICATED', unit: 'knots', type: 'float64' },
  { name: 'VERTICAL SPEED', unit: 'feet per minute', type: 'float64' },
  { name: 'SIM ON GROUND', unit: 'bool', type: 'int32' },
  // Barometric, with the captain's baro setting (QNH or STD): what the PFD altimeter shows.
  { name: 'INDICATED ALTITUDE', unit: 'feet', type: 'float64' },
];

export const TITLE_SIMVAR: readonly SimVarDefinition[] = [
  { name: 'TITLE', unit: null, type: 'string256' },
];

const num = (value: SimVarValue | undefined): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/**
 * Anti-corruption layer: raw SimConnect values → domain `PositionState`. Returns `null` for
 * samples that are malformed or outside WGS84, which the simulator can produce while loading.
 */
export function toPositionState(values: readonly SimVarValue[]): PositionState | null {
  const [lat, lon, alt, heading, track, gs, ias, vs, onGround, indicatedAlt] = values.map(num);
  if (
    lat == null ||
    lon == null ||
    alt == null ||
    heading == null ||
    track == null ||
    gs == null ||
    ias == null ||
    vs == null ||
    onGround == null ||
    indicatedAlt == null
  ) {
    return null;
  }
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return {
    position: { lat, lon },
    altitudeMsl: feet(alt),
    indicatedAltitude: feet(indicatedAlt),
    heading: degreesTrue(heading),
    track: degreesTrue(track),
    groundSpeed: knots(gs),
    indicatedAirspeed: knots(ias),
    verticalSpeed: feetPerMinute(vs),
    onGround: onGround !== 0,
  };
}
