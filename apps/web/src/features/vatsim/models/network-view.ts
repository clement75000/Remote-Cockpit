import { isValidFrequency, kilohertz, type Kilohertz } from '@remote-cockpit/domain';
import type {
  ControllerFacilityDto,
  NetworkFlightPlanDto,
  NetworkMemberDto,
} from '@remote-cockpit/shared';
import { formatFlightLevel } from '../../../shared/format/aviation-format';

/** Spoken names of the positions, as a pilot calls them ("Paris Ground"). */
export const FACILITY_NAMES: Readonly<Record<ControllerFacilityDto, string>> = {
  DEL: 'Delivery',
  GND: 'Ground',
  TWR: 'Tower',
  APP: 'Approach',
  DEP: 'Departure',
  CTR: 'Control',
  FSS: 'Radio',
};

/**
 * A published frequency (`121.805`, 8.33 kHz channel names included) as the COM radio's kHz, or
 * `null` when the A320 radios cannot tune it.
 */
export function comFrequency(frequency: string): Kilohertz | null {
  const mhz = Number(frequency);
  if (!Number.isFinite(mhz)) return null;
  const khz = kilohertz(Math.round(mhz * 1000));
  return isValidFrequency('com1', khz) ? khz : null;
}

/** Where a station's frequency is set on COM1, if anywhere. */
export function tunedOn(
  frequency: string,
  com1: { readonly active: number; readonly standby: number } | null,
): 'active' | 'standby' | null {
  const khz = comFrequency(frequency);
  if (khz === null || !com1) return null;
  if (com1.active === khz) return 'active';
  if (com1.standby === khz) return 'standby';
  return null;
}

/** `1 h 05`, `25 min`: time since a logon. */
export function connectedFor(since: number, now: number): string {
  const minutes = Math.max(0, Math.floor((now - since) / 60_000));
  if (minutes < 60) return `${String(minutes)} min`;
  return `${String(Math.floor(minutes / 60))} h ${String(minutes % 60).padStart(2, '0')}`;
}

/** `HHMM` → `HH:MM` (UTC times and durations of a filed plan). */
export function hhmm(value: string | null): string | null {
  if (value === null || !/^\d{3,4}$/.test(value)) return value;
  const padded = value.padStart(4, '0');
  return `${padded.slice(0, 2)}:${padded.slice(2)}`;
}

export function formatDistanceNm(nm: number | null): string | null {
  if (nm === null) return null;
  return nm < 10 ? `${nm.toFixed(1)} NM` : `${String(Math.round(nm))} NM`;
}

/** Filed cruise level for display: `37000` → `FL370`, `FL350` and `A045` as filed. */
export function cruiseLevel(filed: string | null): string | null {
  if (filed === null) return null;
  const feet = /^\d{4,5}$/.test(filed) ? Number(filed) : null;
  if (feet === null) return filed;
  return feet >= 10_000 ? formatFlightLevel(feet) : `${String(feet)} ft`;
}

export type SquawkStatus = 'match' | 'mismatch' | 'unassigned';

export interface SquawkCheck {
  readonly assigned: string | null;
  /** What the transponder shows: the aircraft read-back first, else what the network sees. */
  readonly set: string | null;
  readonly status: SquawkStatus;
}

/** Assigned squawk against the transponder (a mismatch is what ATC sees on the scope). */
export function squawkCheck(
  assigned: string | null,
  aircraft: string | null,
  reported: string | null,
): SquawkCheck {
  const set = aircraft ?? reported;
  if (assigned === null) return { assigned, set, status: 'unassigned' };
  return { assigned, set, status: set === assigned ? 'match' : 'mismatch' };
}

export interface SessionSummary {
  readonly label: string;
  readonly callsign: string | null;
  /** `normal`: connected; `advisory`: plan filed only; `neutral`: not on the network. */
  readonly tone: 'normal' | 'advisory' | 'neutral';
  readonly flightPlan: NetworkFlightPlanDto | null;
}

export function sessionSummary(member: NetworkMemberDto): SessionSummary {
  switch (member.status) {
    case 'flying':
      return {
        label: 'Connected',
        callsign: member.pilot?.callsign ?? null,
        tone: 'normal',
        flightPlan: member.pilot?.flightPlan ?? null,
      };
    case 'controlling':
      return {
        label: 'Controlling',
        callsign: member.controller?.callsign ?? null,
        tone: 'normal',
        flightPlan: null,
      };
    case 'prefiled':
      return {
        label: 'Flight plan filed, not connected',
        callsign: member.prefile?.callsign ?? null,
        tone: 'advisory',
        flightPlan: member.prefile?.flightPlan ?? null,
      };
    case 'offline':
      return { label: 'Not connected', callsign: null, tone: 'neutral', flightPlan: null };
  }
}

export type AirportRole = 'DEP' | 'ARR' | 'ALTN';

export interface RelevantAirport {
  readonly icao: string;
  readonly roles: readonly AirportRole[];
}

interface PlanAirports {
  readonly departure: string | null;
  readonly arrival: string | null;
  readonly alternate: string | null;
}

/**
 * The airports of this flight: the app's active plan first, the plan filed on the network filling
 * the gaps. One entry per airport with all its roles (a return flight is DEP and ARR).
 */
export function relevantAirports(...plans: readonly (PlanAirports | null)[]): RelevantAirport[] {
  const roles = new Map<string, AirportRole[]>();
  const add = (icao: string | null, role: AirportRole) => {
    if (!icao) return;
    const list = roles.get(icao) ?? [];
    if (!list.includes(role)) list.push(role);
    roles.set(icao, list);
  };
  const first = <K extends keyof PlanAirports>(key: K) =>
    plans.map((plan) => plan?.[key] ?? null).find((value) => value !== null) ?? null;
  add(first('departure'), 'DEP');
  add(first('arrival'), 'ARR');
  add(first('alternate'), 'ALTN');
  return [...roles.entries()].map(([icao, list]) => ({ icao, roles: list }));
}
