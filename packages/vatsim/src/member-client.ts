import { z } from 'zod';
import type { NetworkMemberSource, NetworkSourceError } from '@remote-cockpit/application';
import { timestamp, type NetworkMember } from '@remote-cockpit/domain';
import { err, ok, type Result } from '@remote-cockpit/shared';
import { getJson, type VatsimHttpOptions } from './http';

/**
 * VATSIM public member API (https://api.vatsim.net/v2/members/{cid} and `/stats`): ratings and
 * hours of the CID the pilot entered. Only what VATSIM publishes for any member; no login.
 */
export const DEFAULT_VATSIM_API_URL = 'https://api.vatsim.net';

/** Controller ratings by id, as in the data feed's `ratings`. */
const ATC_RATINGS: ReadonlyMap<number, string> = new Map([
  [-1, 'INAC'],
  [0, 'SUS'],
  [1, 'OBS'],
  [2, 'S1'],
  [3, 'S2'],
  [4, 'S3'],
  [5, 'C1'],
  [6, 'C2'],
  [7, 'C3'],
  [8, 'I1'],
  [9, 'I2'],
  [10, 'I3'],
  [11, 'SUP'],
  [12, 'ADM'],
]);

/** Pilot ratings are cumulative bit flags; the highest one is the rating shown. */
const PILOT_RATINGS: readonly [number, string][] = [
  [63, 'FE'],
  [31, 'FI'],
  [15, 'ATPL'],
  [7, 'CMEL'],
  [3, 'IR'],
  [1, 'PPL'],
  [0, 'NEW'],
];

const memberSchema = z.object({
  id: z.number().int(),
  rating: z.number().int().nullish(),
  pilotrating: z.number().int().nullish(),
  region_id: z.string().nullish(),
  division_id: z.string().nullish(),
  reg_date: z.string().nullish(),
});
const statsSchema = z.object({ pilot: z.number().nullish(), atc: z.number().nullish() });

const pilotRating = (flags: number | null | undefined): string | null =>
  flags === null || flags === undefined
    ? null
    : (PILOT_RATINGS.find(([mask]) => (flags & mask) === mask)?.[1] ?? null);

export interface VatsimMemberClientOptions extends VatsimHttpOptions {
  readonly baseUrl?: string;
}

export class VatsimMemberClient implements NetworkMemberSource {
  constructor(private readonly options: VatsimMemberClientOptions = {}) {}

  async fetchMember(cid: number): Promise<Result<NetworkMember, NetworkSourceError>> {
    if (!Number.isInteger(cid) || cid <= 0) return err({ kind: 'notFound' });
    const base = (this.options.baseUrl ?? DEFAULT_VATSIM_API_URL).replace(/\/+$/, '');
    const [profile, stats] = await Promise.all([
      getJson(`${base}/v2/members/${String(cid)}`, this.options),
      getJson(`${base}/v2/members/${String(cid)}/stats`, this.options),
    ]);
    if (!profile.ok) return profile;
    const member = memberSchema.safeParse(profile.value);
    if (!member.success)
      return err({ kind: 'invalidData', reason: 'unexpected VATSIM member format' });
    // Hours are a bonus: a failed stats call keeps the profile.
    const hours = stats.ok ? statsSchema.safeParse(stats.value) : null;
    const registered = Date.parse(member.data.reg_date ?? '');
    return ok({
      cid: member.data.id,
      pilotRating: pilotRating(member.data.pilotrating),
      atcRating: ATC_RATINGS.get(member.data.rating ?? Number.NaN) ?? null,
      region: member.data.region_id ?? null,
      division: member.data.division_id ?? null,
      registeredAt: Number.isFinite(registered) ? timestamp(registered) : null,
      pilotHours: hours?.success ? (hours.data.pilot ?? null) : null,
      atcHours: hours?.success ? (hours.data.atc ?? null) : null,
    });
  }
}
