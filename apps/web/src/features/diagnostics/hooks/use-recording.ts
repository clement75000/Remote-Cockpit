import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import {
  recordingStatusSchema,
  reportListSchema,
  reportSchema,
  type CreateReportRequest,
  type RecordingStatusDto,
} from '@remote-cockpit/shared';
import { deleteResource, getJson, postJson } from '../../../shared/api/http-client';
import { queryKeys } from '../../../shared/api/query-keys';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { flushCapturedEvents } from './capture-sender';

const BASE = '/api/v1/diagnostics';

/**
 * The server's problem recording. Polled (it is not a telemetry channel): every 5 s while it runs,
 * so the timer and size stay current, else every 15 s so other devices notice a start.
 */
export function useRecordingStatus() {
  const paired = usePairingStore((state) => state.token !== null);
  return useQuery({
    queryKey: queryKeys.recording(),
    queryFn: ({ signal }) => getJson(`${BASE}/recording`, recordingStatusSchema, signal),
    enabled: paired,
    refetchInterval: (query) => (query.state.data?.state === 'recording' ? 5_000 : 15_000),
    retry: false,
  });
}

export function useReports() {
  const paired = usePairingStore((state) => state.token !== null);
  return useQuery({
    queryKey: queryKeys.reports(),
    queryFn: async ({ signal }) =>
      (await getJson(`${BASE}/reports`, reportListSchema, signal)).reports,
    enabled: paired,
    retry: false,
  });
}

export function useRecordingActions() {
  const queryClient = useQueryClient();
  const setStatus = (status: RecordingStatusDto) => {
    queryClient.setQueryData(queryKeys.recording(), status);
  };
  const refresh = () => queryClient.invalidateQueries({ queryKey: queryKeys.recording() });

  const start = useMutation({
    mutationFn: () => postJson(`${BASE}/recording`, {}, recordingStatusSchema),
    onSuccess: setStatus,
  });
  const discard = useMutation({
    mutationFn: () => deleteResource(`${BASE}/recording`),
    onSettled: refresh,
  });
  const addNote = useMutation({
    mutationFn: async (text: string) => {
      // The taps just before the note go first, so the note follows them in time.
      await flushCapturedEvents();
      await postJson(`${BASE}/recording/notes`, { text }, z.null());
    },
  });
  const report = useMutation({
    mutationFn: async (request: CreateReportRequest) => {
      await flushCapturedEvents();
      return postJson(`${BASE}/reports`, request, reportSchema);
    },
    onSettled: async () => {
      await refresh();
      await queryClient.invalidateQueries({ queryKey: queryKeys.reports() });
    },
  });
  return { start, discard, addNote, report };
}
