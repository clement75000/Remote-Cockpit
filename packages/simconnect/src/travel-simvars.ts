import type { TravelPose, Vec3 } from '@remote-cockpit/domain';
import type { SimVarDefinition, SimVarValue } from './session';

/**
 * The aircraft as a camera travelling plan needs it (ADR-0024), read on every simulator frame and
 * only while a plan plays. The first variable is not `PLANE LATITUDE`, so this subscription is
 * never confused with the position one. Order matters: see `toTravelPose`.
 */
export const TRAVEL_POSE_SIMVARS: readonly SimVarDefinition[] = [
  { name: 'PLANE ALT ABOVE GROUND', unit: 'meters', type: 'float64' },
  { name: 'PLANE LATITUDE', unit: 'degrees', type: 'float64' },
  { name: 'PLANE LONGITUDE', unit: 'degrees', type: 'float64' },
  { name: 'PLANE ALTITUDE', unit: 'meters', type: 'float64' },
  { name: 'PLANE HEADING DEGREES TRUE', unit: 'degrees', type: 'float64' },
  { name: 'GROUND VELOCITY', unit: 'knots', type: 'float64' },
  // The simulator's clock for this frame: plans are timed by it, not by when the data arrives.
  { name: 'SIMULATION TIME', unit: 'seconds', type: 'float64' },
  // The pilot's eye, which 6DOF positions are relative to: read, not assumed (found live: the
  // A32NX's is (-0.53, 1.33, 13.33) m, and a light aircraft's is metres away from it).
  { name: 'EYEPOINT POSITION', unit: 'feet', type: 'xyz' },
];

const FEET = 0.3048;

const num = (value: SimVarValue | undefined): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/** The simulator time of a pose sample, in seconds; `null` when missing. */
export function travelSimTime(values: readonly SimVarValue[]): number | null {
  return num(values[6]);
}

/**
 * The pilot's eye in the aircraft frame (metres from the reference point, x right, y up,
 * z forward); `null` when the simulator does not give it (then the profile's eyepoint is used).
 */
export function travelEyepoint(values: readonly SimVarValue[]): Vec3 | null {
  const value = values[7];
  if (!Array.isArray(value) || !value.every(Number.isFinite)) return null;
  const [x, y, z] = value;
  if (x === 0 && y === 0 && z === 0) return null;
  return [x * FEET, y * FEET, z * FEET];
}

/** Raw values → `TravelPose`; `null` when malformed (the frame is skipped). */
export function toTravelPose(values: readonly SimVarValue[]): TravelPose | null {
  const [agl, lat, lon, alt, heading, gs] = values.map(num);
  if (agl == null || lat == null || lon == null || alt == null || heading == null || gs == null)
    return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return {
    latitude: lat,
    longitude: lon,
    altitude: alt,
    altitudeAboveGround: agl,
    heading,
    groundSpeed: gs,
  };
}
