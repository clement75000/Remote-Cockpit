import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import { cameraShortcutsDtoSchema, type CameraShortcutsDto } from '@remote-cockpit/shared';
import { getJson, putJson } from '../../../shared/api/http-client';
import { queryKeys } from '../../../shared/api/query-keys';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { useCameraShortcutsStore } from '../state/camera-shortcuts-store';

const NO_VIEWS: readonly string[] = [];

/**
 * Camera views saved on cards for the aircraft flown now (ADR-0021): the server's, shared by
 * every device; bootstrapped over REST, then pushed on the `cameraShortcuts` channel.
 */
export function useCameraShortcuts() {
  const paired = usePairingStore((state) => state.token !== null);
  return useQuery({
    queryKey: queryKeys.cameraShortcuts(),
    queryFn: ({ signal }) => getJson('/api/v1/camera/shortcuts', cameraShortcutsDtoSchema, signal),
    enabled: paired,
    staleTime: Infinity,
    retry: false,
  });
}

interface CardViews {
  readonly card: string;
  readonly views: readonly string[];
}

/** Saves a card's whole list, shown at once; the server's answer or push then replaces it. */
export function useSaveCardViews(): (card: string, views: readonly string[]) => void {
  const queryClient = useQueryClient();
  const key = queryKeys.cameraShortcuts();
  const { mutate } = useMutation({
    mutationKey: queryKeys.saveCameraShortcuts(),
    mutationFn: ({ card, views }: CardViews) =>
      putJson(
        `/api/v1/camera/shortcuts/${encodeURIComponent(card)}`,
        { views },
        cameraShortcutsDtoSchema,
      ),
    onMutate: async ({ card, views }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<CameraShortcutsDto>(key);
      if (previous) {
        const others = Object.fromEntries(
          Object.entries(previous.byCard).filter(([key]) => key !== card),
        );
        queryClient.setQueryData<CameraShortcutsDto>(key, {
          ...previous,
          byCard: views.length > 0 ? { ...others, [card]: [...views] } : others,
        });
      }
      return { previous };
    },
    onError: (_error, _update, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSuccess: (shortcuts) => {
      if (queryClient.isMutating({ mutationKey: queryKeys.saveCameraShortcuts() }) <= 1)
        queryClient.setQueryData(key, shortcuts);
    },
  });
  return useCallback(
    (card: string, views: readonly string[]) => {
      mutate({ card, views });
    },
    [mutate],
  );
}

/** The views saved on one card; none until the server answered. */
export function useCardViews(card: string): readonly string[] {
  return useCameraShortcuts().data?.byCard[card] ?? NO_VIEWS;
}

/**
 * Views saved in this browser before they moved to the server: uploaded once, for cards the
 * aircraft flown now has no views on, then forgotten.
 */
export function useUploadLocalCameraShortcuts(): void {
  const shortcuts = useCameraShortcuts().data;
  const pending = useCameraShortcutsStore((state) => Object.keys(state.local).length > 0);
  const save = useSaveCardViews();
  useEffect(() => {
    if (!pending || (shortcuts?.aircraft ?? null) === null) return;
    // Every card's button runs this: the first one takes the views, the others find none.
    const { local, forgetLocal } = useCameraShortcutsStore.getState();
    forgetLocal();
    for (const [card, views] of Object.entries(local))
      if (shortcuts?.byCard[card] === undefined) save(card, views);
  }, [pending, shortcuts, save]);
}
