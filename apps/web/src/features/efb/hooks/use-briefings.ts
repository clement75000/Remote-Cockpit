import { useMemo } from 'react';
import { buildBriefings, type BriefingMetar, type Briefings } from '@remote-cockpit/domain';
import { useNow } from '../../../shared/hooks/use-now';
import { useFlightPlan } from '../../navigation';
import { useMetars } from '../../weather';

/**
 * Departure and arrival briefings of the active plan: its OFP plus the live METARs of the
 * departure, destination and alternate (refreshed every 5 minutes; the OFP's are the fallback).
 */
export function useBriefings(): {
  readonly briefings: Briefings | null;
  readonly loading: boolean;
} {
  const plan = useFlightPlan();
  const now = useNow(60_000);
  const data = plan.data ?? null;
  const stations = data
    ? [data.origin.icao, data.destination.icao, ...(data.alternate ? [data.alternate.icao] : [])]
    : [];
  const metars = useMetars(stations);
  const reports = metars.data?.reports;
  const briefings = useMemo(() => {
    if (!data) return null;
    const live = new Map<string, BriefingMetar | null>(
      (reports ?? []).map((report) => [report.station, report.metar]),
    );
    return buildBriefings({ plan: data, live, now });
  }, [data, reports, now]);
  return { briefings, loading: plan.isPending };
}
