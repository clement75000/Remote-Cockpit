import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import {
  checklistSessionDtoSchema,
  checklistSetDtoSchema,
  type ChecklistSessionDto,
  type SetChecklistItemRequest,
} from '@remote-cockpit/shared';
import { deleteJson, getJson, putJson } from '../../../shared/api/http-client';
import { queryKeys } from '../../../shared/api/query-keys';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { withChecklistReset, withItemStatus } from '../models/checklist-view';

/** The aircraft's normal checklists. Static data: fetched once. */
export function useChecklistDefinitions() {
  const paired = usePairingStore((state) => state.token !== null);
  return useQuery({
    queryKey: queryKeys.checklists(),
    queryFn: ({ signal }) => getJson('/api/v1/checklists', checklistSetDtoSchema, signal),
    enabled: paired,
    staleTime: Infinity,
    retry: false,
  });
}

/**
 * Progress of the current flight: bootstrapped over REST, then pushed by the server on the
 * `checklist` channel (sensed items, other devices, the due checklist).
 */
export function useChecklistSession() {
  const paired = usePairingStore((state) => state.token !== null);
  return useQuery({
    queryKey: queryKeys.checklistSession(),
    queryFn: ({ signal }) =>
      getJson('/api/v1/checklists/session', checklistSessionDtoSchema, signal),
    enabled: paired,
    staleTime: Infinity,
    retry: false,
  });
}

type ChecklistUpdate =
  | {
      readonly kind: 'item';
      readonly checklistId: string;
      readonly itemId: string;
      readonly status: SetChecklistItemRequest['status'];
    }
  | { readonly kind: 'reset'; readonly checklistId: string }
  | { readonly kind: 'newFlight' };

const path = (...segments: readonly string[]) =>
  ['/api/v1/checklists/session', ...segments.map(encodeURIComponent)].join('/');

function send(update: ChecklistUpdate): Promise<ChecklistSessionDto> {
  switch (update.kind) {
    case 'item':
      return putJson(
        path(update.checklistId, 'items', update.itemId),
        { status: update.status },
        checklistSessionDtoSchema,
      );
    case 'reset':
      return deleteJson(path(update.checklistId), checklistSessionDtoSchema);
    case 'newFlight':
      return deleteJson(path(), checklistSessionDtoSchema);
  }
}

/** The session as it will be once the server applies the update (a new flight: unknown yet). */
function optimistic(session: ChecklistSessionDto, update: ChecklistUpdate): ChecklistSessionDto {
  switch (update.kind) {
    case 'item':
      return withItemStatus(session, update.checklistId, update.itemId, update.status);
    case 'reset':
      return withChecklistReset(session, update.checklistId);
    case 'newFlight':
      return session;
  }
}

/**
 * Checklist updates with optimistic display (docs/architecture/12-state-management.md §16.3): a
 * tap shows at once; the server's answer (or its push) then replaces it, and a failure rolls back.
 */
export function useChecklistActions() {
  const queryClient = useQueryClient();
  const key = queryKeys.checklistSession();
  const mutation = useMutation({
    mutationKey: queryKeys.updateChecklist(),
    mutationFn: send,
    onMutate: async (update) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<ChecklistSessionDto>(key);
      if (previous) queryClient.setQueryData(key, optimistic(previous, update));
      return { previous };
    },
    onError: (_error, _update, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSuccess: (session) => {
      // A later tap still in flight keeps its optimistic value; its own answer follows.
      if (queryClient.isMutating({ mutationKey: queryKeys.updateChecklist() }) <= 1) {
        queryClient.setQueryData(key, session);
      }
    },
  });
  const { mutate } = mutation;
  return {
    setItem: useCallback(
      (checklistId: string, itemId: string, status: SetChecklistItemRequest['status']) => {
        mutate({ kind: 'item', checklistId, itemId, status });
      },
      [mutate],
    ),
    reset: useCallback(
      (checklistId: string) => {
        mutate({ kind: 'reset', checklistId });
      },
      [mutate],
    ),
    newFlight: useCallback(() => {
      mutate({ kind: 'newFlight' });
    }, [mutate]),
    error: mutation.error,
  };
}
