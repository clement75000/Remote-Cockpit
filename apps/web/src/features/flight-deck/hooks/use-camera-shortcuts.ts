import { useCallback, useEffect } from 'react';
import { cameraShortcutsDtoSchema, type CameraShortcutsDto } from '@remote-cockpit/shared';
import { putJson } from '../../../shared/api/http-client';
import { queryKeys } from '../../../shared/api/query-keys';
import { useLiveQuery, useOptimisticMutation } from '../../../shared/api/use-server-query';
import { useCameraShortcutsStore } from '../state/camera-shortcuts-store';

const NO_VIEWS: readonly string[] = [];

/**
 * Camera views saved on cards for the aircraft flown now (ADR-0021): the server's, shared by
 * every device; bootstrapped over REST, then pushed on the `cameraShortcuts` channel.
 */
export const useCameraShortcuts = () =>
  useLiveQuery(queryKeys.cameraShortcuts(), '/api/v1/camera/shortcuts', cameraShortcutsDtoSchema);

interface CardViews {
  readonly card: string;
  readonly views: readonly string[];
}

/** Saves a card's whole list, shown at once; the server's answer or push then replaces it. */
export function useSaveCardViews(): (card: string, views: readonly string[]) => void {
  const { mutate } = useOptimisticMutation({
    queryKey: queryKeys.cameraShortcuts(),
    mutationKey: queryKeys.saveCameraShortcuts(),
    mutationFn: ({ card, views }: CardViews) =>
      putJson(
        `/api/v1/camera/shortcuts/${encodeURIComponent(card)}`,
        { views },
        cameraShortcutsDtoSchema,
      ),
    apply: (previous: CameraShortcutsDto, { card, views }: CardViews): CameraShortcutsDto => {
      const others = Object.fromEntries(
        Object.entries(previous.byCard).filter(([key]) => key !== card),
      );
      return {
        ...previous,
        byCard: views.length > 0 ? { ...others, [card]: [...views] } : others,
      };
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
