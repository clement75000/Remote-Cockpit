import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import {
  verticalProfileResponseSchema,
  type VerticalProfileDto,
  type VnavStatusDto,
} from '@remote-cockpit/shared';
import { useNow } from '../../../shared/hooks/use-now';
import { getJson } from '../../../shared/api/http-client';
import { queryKeys } from '../../../shared/api/query-keys';
import { usePairingStore } from '../../../shared/state/pairing-store';

/** Pushed at 1 Hz: three seconds without news means the feed stopped. */
const VNAV_STALE_AFTER_MS = 3_000;

/**
 * Computed vertical profile of the active plan (Phase 6, advisory). Bootstrapped over REST; the
 * server then pushes it on the `vnav` channel whenever the plan changes.
 */
export function useVerticalProfile() {
  const paired = usePairingStore((state) => state.token !== null);
  return useQuery({
    queryKey: queryKeys.verticalProfile(),
    queryFn: async ({ signal }): Promise<VerticalProfileDto | null> =>
      (await getJson('/api/v1/flight-plan/vertical-profile', verticalProfileResponseSchema, signal))
        .profile,
    enabled: paired,
    staleTime: Infinity,
    retry: false,
  });
}

/** Deviation and descent advice, pushed at 1 Hz on `vnav.status`. Never fetched: WS only. */
export function useVnavStatus(): { readonly status: VnavStatusDto; readonly receivedAt: number } {
  const { data, dataUpdatedAt } = useQuery({
    queryKey: queryKeys.vnavStatus(),
    queryFn: (): VnavStatusDto => null,
    staleTime: Infinity,
  });
  return { status: data ?? null, receivedAt: dataUpdatedAt };
}

/** The profile and the status that belongs to it (a status of another plan is dropped). */
export function useVnav() {
  const query = useVerticalProfile();
  const profile = query.data ?? null;
  const { status, receivedAt } = useVnavStatus();
  const now = useNow(1_000);
  return {
    profile,
    status: profile && status?.planId === profile.planId ? status : null,
    stale: status !== null && now - receivedAt > VNAV_STALE_AFTER_MS,
    loading: query.isPending && query.fetchStatus !== 'idle',
  };
}

/** Computed TOC/TOD/BOD of plan `planId` for the moving map (advisory markers). */
export function useVnavMapMarkers(planId: string | null): readonly VerticalProfileDto['toc'][] {
  const profile = useVerticalProfile().data ?? null;
  return useMemo(
    () => (profile?.planId === planId ? [profile.toc, profile.tod, profile.bod] : []),
    [profile, planId],
  );
}
