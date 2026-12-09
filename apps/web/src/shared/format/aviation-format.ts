import { type FlightRegime, wrapDegrees } from '@remote-cockpit/domain';

/**
 * Pure display formatters, aviation conventions: thin-space digit grouping, three-digit headings,
 * signed vertical speed, degrees + decimal minutes for coordinates.
 */
const THIN_SPACE = ' ';

const group = (value: number): string =>
  Math.abs(Math.round(value))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, THIN_SPACE);

/** Altitude rounded to 10 ft: `23 450`. Negative (below sea level) keeps its sign. */
/** A flight level from feet: `FL350`, `FL050`. */
export const formatFlightLevel = (feet: number): string =>
  `FL${String(Math.round(feet / 100)).padStart(3, '0')}`;

export const formatAltitude = (feet: number): string =>
  `${feet < -5 ? '-' : ''}${group(Math.round(feet / 10) * 10)}`;

/** Speeds as whole knots. */
export const formatSpeed = (knots: number): string => String(Math.max(0, Math.round(knots)));

/** Three digits, 360 instead of 000 as on a compass card: `005`, `270`, `360`. */
export const formatHeading = (degrees: number): string => {
  const rounded = Math.round(wrapDegrees(degrees));
  return String(rounded === 0 ? 360 : rounded).padStart(3, '0');
};

/** Rounded to 10 fpm, always signed except zero: `+1 800`, `-700`, `0`. */
export const formatVerticalSpeed = (fpm: number): string => {
  const rounded = Math.round(fpm / 10) * 10;
  if (rounded === 0) return '0';
  return `${rounded > 0 ? '+' : '-'}${group(rounded)}`;
};

const coordinate = (value: number, positive: string, negative: string, degreeDigits: number) => {
  const hemisphere = value < 0 ? negative : positive;
  const absolute = Math.abs(value);
  let degrees = Math.floor(absolute);
  let minutes = Math.round((absolute - degrees) * 60 * 100) / 100;
  if (minutes >= 60) {
    degrees += 1;
    minutes = 0;
  }
  return `${hemisphere}${String(degrees).padStart(degreeDigits, '0')}°${minutes.toFixed(2).padStart(5, '0')}'`;
};

/** `N49°00.58' E002°32.88'` */
export const formatPosition = (lat: number, lon: number): string =>
  `${coordinate(lat, 'N', 'S', 2)} ${coordinate(lon, 'E', 'W', 3)}`;

export const REGIME_LABELS: Readonly<Record<FlightRegime, string>> = {
  parked: 'PARKED',
  taxi: 'TAXI',
  groundRoll: 'ROLL',
  climb: 'CLIMB',
  level: 'LEVEL',
  descent: 'DESCENT',
};
