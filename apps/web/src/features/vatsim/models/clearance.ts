import { comFrequency } from './network-view';

/**
 * ATC assistant (FR-NET-06): what the pilot was cleared for, typed by the pilot, compared with
 * what the aircraft is set to. Visual awareness only: nothing is sent to ATC (FR-NET-07).
 */
export interface Clearance {
  readonly clearedTo: string;
  readonly runway: string;
  readonly sid: string;
  /** `5000`, `FL70`, `A050`. */
  readonly initialAltitude: string;
  readonly squawk: string;
  readonly departureFrequency: string;
  readonly taxi: string;
}

export const CLEARANCE_FIELDS: readonly (keyof Clearance)[] = [
  'clearedTo',
  'runway',
  'sid',
  'initialAltitude',
  'squawk',
  'departureFrequency',
  'taxi',
];

export const EMPTY_CLEARANCE: Clearance = {
  clearedTo: '',
  runway: '',
  sid: '',
  initialAltitude: '',
  squawk: '',
  departureFrequency: '',
  taxi: '',
};

/** What the aircraft is set to, read back from it (`null` when unknown). */
export interface AircraftSettings {
  readonly transponder: string | null;
  readonly fcuAltitudeFt: number | null;
  readonly com1: { readonly active: number; readonly standby: number } | null;
}

export type CheckStatus = 'ok' | 'mismatch' | 'unknown';

export interface ClearanceCheck {
  readonly id: 'squawk' | 'altitude' | 'frequency';
  readonly label: string;
  readonly expected: string;
  readonly actual: string | null;
  readonly status: CheckStatus;
}

/** A cleared altitude in feet: `5000`, `5 000`, `FL70`, `A050` (hundreds of feet). */
export function clearedAltitudeFt(text: string): number | null {
  const value = text.replace(/\s+/g, '').toUpperCase();
  const level = /^(?:FL|F)(\d{2,3})$/.exec(value);
  if (level) return Number(level[1]) * 100;
  const altitude = /^A(\d{2,3})$/.exec(value);
  if (altitude) return Number(altitude[1]) * 100;
  const feet = /^(\d{3,5})(?:FT)?$/.exec(value);
  return feet ? Number(feet[1]) : null;
}

const status = (actual: unknown, matches: boolean): CheckStatus =>
  actual === null ? 'unknown' : matches ? 'ok' : 'mismatch';

/** One check per cleared item the aircraft can be compared with. */
export function clearanceChecks(
  clearance: Clearance,
  aircraft: AircraftSettings,
): ClearanceCheck[] {
  const checks: ClearanceCheck[] = [];
  const squawk = clearance.squawk.trim();
  if (/^[0-7]{4}$/.test(squawk))
    checks.push({
      id: 'squawk',
      label: 'Transponder',
      expected: squawk,
      actual: aircraft.transponder,
      status: status(aircraft.transponder, aircraft.transponder === squawk),
    });
  const altitude = clearedAltitudeFt(clearance.initialAltitude);
  if (altitude !== null)
    checks.push({
      id: 'altitude',
      label: 'FCU altitude',
      expected: `${String(altitude)} ft`,
      actual: aircraft.fcuAltitudeFt === null ? null : `${String(aircraft.fcuAltitudeFt)} ft`,
      status: status(aircraft.fcuAltitudeFt, aircraft.fcuAltitudeFt === altitude),
    });
  const frequency = comFrequency(clearance.departureFrequency.trim());
  if (frequency !== null) {
    const com1 = aircraft.com1;
    const where = com1
      ? com1.active === frequency
        ? 'active'
        : com1.standby === frequency
          ? 'standby'
          : null
      : null;
    checks.push({
      id: 'frequency',
      label: 'Departure frequency on COM1',
      expected: (frequency / 1000).toFixed(3),
      actual: com1
        ? (where ?? `${(com1.active / 1000).toFixed(3)} / ${(com1.standby / 1000).toFixed(3)}`)
        : null,
      status: status(com1, where !== null),
    });
  }
  return checks;
}
