import type { MetarSource, WeatherSourceError } from '@remote-cockpit/application';
import { err, ok, type Result } from '@remote-cockpit/shared';
import { getText, type VatsimHttpOptions } from './http';

/**
 * VATSIM METAR service (https://metar.vatsim.net, named by the network status file): the reports
 * VATSIM controllers work with. Several stations per request (`?id=LFPG,EGLL`), one report per
 * line; an unknown station is simply missing from the answer.
 */
export const DEFAULT_VATSIM_METAR_URL = 'https://metar.vatsim.net/metar.php';
const STATION = /^[A-Z][A-Z0-9]{3}$/;

export interface VatsimMetarClientOptions extends VatsimHttpOptions {
  readonly url?: string;
}

export class VatsimMetarClient implements MetarSource {
  constructor(private readonly options: VatsimMetarClientOptions = {}) {}

  async fetchMetars(
    stations: readonly string[],
  ): Promise<Result<ReadonlyMap<string, string>, WeatherSourceError>> {
    const valid = stations.filter((station) => STATION.test(station));
    if (valid.length === 0) return ok(new Map());
    const url = new URL(this.options.url ?? DEFAULT_VATSIM_METAR_URL);
    url.searchParams.set('id', valid.join(','));
    const answer = await getText(url.toString(), this.options);
    if (!answer.ok)
      return answer.error.kind === 'notFound'
        ? ok(new Map())
        : err({ kind: 'unavailable', reason: answer.error.reason });
    const wanted = new Set(valid);
    const reports = new Map<string, string>();
    for (const line of answer.value.split(/\r?\n/)) {
      const report = line.trim();
      const station = report.split(' ')[0] ?? '';
      if (wanted.has(station) && !reports.has(station)) reports.set(station, report);
    }
    return ok(reports);
  }
}
