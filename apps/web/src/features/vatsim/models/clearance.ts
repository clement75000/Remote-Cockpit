import type { AtisRunways } from './atis-runways';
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
  /** The departure loaded in the FMS; `null` (or absent) while the FMS is not read. */
  readonly fms?: FiledDeparture | null;
}

export type CheckStatus = 'ok' | 'mismatch' | 'unknown';

export interface ClearanceCheck {
  readonly id: 'squawk' | 'altitude' | 'frequency' | 'runway' | 'sid' | 'atisRunway';
  /** What `actual` comes from: the aircraft's read-back, or the departure airport's ATIS. */
  readonly source: 'aircraft' | 'atis';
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

/** `RWY26L`, `rw 26l`, `EDDM26L` → `26L`; `null` when it is no runway. */
export function runwayIdent(text: string | null): string | null {
  const match = /^(?:[A-Z]{4})?(?:RWY?)?\s*(\d{2}[LRC]?)$/.exec((text ?? '').trim().toUpperCase());
  return match?.[1] ?? null;
}

/**
 * Same SID: equal, or one is the six-character navigation-database form of the other
 * (`MERSI5S` and `MERS5S`, same version digit and letter).
 */
export function sameSid(a: string, b: string): boolean {
  const x = a.trim().toUpperCase();
  const y = b.trim().toUpperCase();
  if (x === y) return true;
  if (x.length < 5 || y.length < 5 || x.slice(-2) !== y.slice(-2)) return false;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return long.startsWith(short.slice(0, -2));
}

/** The runway and SID checks against the FMS and the ATIS (FR-NET-06). */
function departureChecks(
  clearance: Clearance,
  fms: FiledDeparture | null,
  atis: AtisRunways | null,
): ClearanceCheck[] {
  const checks: ClearanceCheck[] = [];
  const runway = runwayIdent(clearance.runway);
  if (runway !== null) {
    const loaded = fms ? runwayIdent(fms.runway) : null;
    checks.push({
      id: 'runway',
      source: 'aircraft',
      label: 'FMS departure runway',
      expected: runway,
      actual: fms ? (loaded ?? 'none') : null,
      status: status(fms, loaded === runway),
    });
    if (atis !== null)
      checks.push({
        id: 'atisRunway',
        source: 'atis',
        label: atis.code === null ? 'ATIS departure runway' : `ATIS ${atis.code} departure runway`,
        expected: runway,
        actual: atis.runways.join(' '),
        status: atis.runways.includes(runway) ? 'ok' : 'mismatch',
      });
  }
  const sid = clearance.sid.trim().toUpperCase();
  const loadedSid = fms ? fms.sid : null;
  if (sid !== '')
    checks.push({
      id: 'sid',
      source: 'aircraft',
      label: 'FMS SID',
      expected: sid,
      actual: fms ? (loadedSid ?? 'none') : null,
      status: status(fms, loadedSid !== null && sameSid(loadedSid, sid)),
    });
  return checks;
}

/** One check per cleared item the aircraft, or the departure ATIS, can be compared with. */
export function clearanceChecks(
  clearance: Clearance,
  aircraft: AircraftSettings,
  atis: AtisRunways | null = null,
): ClearanceCheck[] {
  const checks: ClearanceCheck[] = departureChecks(clearance, aircraft.fms ?? null, atis);
  const squawk = clearance.squawk.trim();
  if (/^[0-7]{4}$/.test(squawk))
    checks.push({
      id: 'squawk',
      source: 'aircraft',
      label: 'Transponder',
      expected: squawk,
      actual: aircraft.transponder,
      status: status(aircraft.transponder, aircraft.transponder === squawk),
    });
  const altitude = clearedAltitudeFt(clearance.initialAltitude);
  if (altitude !== null)
    checks.push({
      id: 'altitude',
      source: 'aircraft',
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
      source: 'aircraft',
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

/**
 * What ATC has entered in the pilot's network flight plan (FR-NET-06). A squawk assignment is how
 * a clearance shows on the network; the feed carries nothing else of it (no runway, SID, initial
 * climb or departure frequency), so those stay for the pilot to copy.
 */
export interface AtcAssignment {
  readonly squawk: string | null;
  readonly clearedTo: string | null;
}

export const NO_ASSIGNMENT: AtcAssignment = { squawk: null, clearedTo: null };

/** The assignment a filed plan shows: none until ATC assigns a squawk. */
export function atcAssignment(
  plan: { readonly assignedSquawk: string | null; readonly arrival: string | null } | null,
): AtcAssignment {
  if (!plan?.assignedSquawk) return NO_ASSIGNMENT;
  return { squawk: plan.assignedSquawk, clearedTo: plan.arrival };
}

/** What the start of a filed route says of the departure: `MERSI5S/26L`, `OPALE1A`, `LFPG/27L`. */
export interface FiledDeparture {
  readonly sid: string | null;
  readonly runway: string | null;
}

// A SID name: a fix (3 to 6 letters), a version digit and a letter. Airways (`UL610`, `Y100`,
// `UN8`) and fixes never take that shape.
const SID = /^[A-Z]{3,6}\d[A-Z]$/;
const RUNWAY = /^(?:RWY)?(\d{2}[LRC]?)$/;

/**
 * The SID and runway a pilot wrote at the start of the route (FR-NET-06): `SID/RWY` as SimBrief
 * and the VATSIM prefile write it, a bare SID, or `ICAO/RWY`. Nothing when the route starts
 * with a fix, an airway, `DCT` or a speed/level group.
 */
export function filedDeparture(route: string): FiledDeparture {
  const first = route.trim().toUpperCase().split(/\s+/)[0] ?? '';
  const [name = '', rwy] = first.split('/');
  const runway = rwy === undefined ? null : (RUNWAY.exec(rwy)?.[1] ?? null);
  return { sid: SID.test(name) ? name : null, runway };
}

export const NO_FILED_DEPARTURE: FiledDeparture = { sid: null, runway: null };

/**
 * A field takes a new network value when the pilot left it empty or it still holds the previous
 * one. What the pilot typed is never overwritten, and a field the pilot cleared is not refilled
 * with the same value.
 */
function applyNetworkValues<K extends keyof Clearance>(
  fields: readonly K[],
  clearance: Clearance,
  previous: Readonly<Record<K, string | null>>,
  next: Readonly<Record<K, string | null>>,
): Clearance {
  let result = clearance;
  for (const field of fields) {
    const value = next[field];
    if (value === null || value === previous[field]) continue;
    const current = clearance[field];
    if (current === '' || current === previous[field]) result = { ...result, [field]: value };
  }
  return result;
}

/** The clearance once ATC's latest assignment (squawk, destination) is applied. */
export const applyAtcAssignment = (
  clearance: Clearance,
  previous: AtcAssignment,
  next: AtcAssignment,
): Clearance => applyNetworkValues(['squawk', 'clearedTo'], clearance, previous, next);

/**
 * The clearance once the filed plan's SID and runway are applied: on first sight, and again
 * when ATC amends the route (a new revision), with the same rule as an ATC assignment.
 */
export const applyFiledDeparture = (
  clearance: Clearance,
  previous: FiledDeparture,
  next: FiledDeparture,
): Clearance => applyNetworkValues(['sid', 'runway'], clearance, previous, next);
