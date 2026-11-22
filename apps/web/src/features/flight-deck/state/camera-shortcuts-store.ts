import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { MAX_SHORTCUTS, addShortcut, parseTargetKey, type CameraTarget } from '../models/camera';

/**
 * How this device uses card camera views (client-only, ADR-0008, ADR-0021). The views themselves
 * are the server's, one set per aircraft (`use-camera-shortcuts`).
 */
interface CameraShortcutsState {
  /** Switching a card's first view before sending a command from that card (default off). */
  readonly follow: boolean;
  /** Where the camera was before the last shortcut jump, for RETURN; not persisted. */
  readonly previous: CameraTarget | null;
  /** Views saved in this browser before they moved to the server, waiting to be uploaded. */
  readonly local: Readonly<Record<string, readonly string[]>>;
  setFollow: (on: boolean) => void;
  setPrevious: (target: CameraTarget | null) => void;
  forgetLocal: () => void;
}

/** A stored list keeps only valid, distinct keys (a hand-edited or stale value is dropped). */
function parseByCard(value: unknown): Record<string, readonly string[]> {
  const byCard: Record<string, readonly string[]> = {};
  if (typeof value !== 'object' || value === null) return byCard;
  for (const [card, keys] of Object.entries(value)) {
    if (!Array.isArray(keys)) continue;
    let list: readonly string[] = [];
    for (const key of keys) {
      const target = typeof key === 'string' ? parseTargetKey(key) : null;
      if (target) list = addShortcut(list, target);
    }
    if (list.length > 0) byCard[card] = list.slice(0, MAX_SHORTCUTS);
  }
  return byCard;
}

export const useCameraShortcutsStore = create<CameraShortcutsState>()(
  persist(
    (set) => ({
      follow: false,
      previous: null,
      local: {},
      setFollow: (follow) => {
        set({ follow });
      },
      setPrevious: (previous) => {
        set({ previous });
      },
      forgetLocal: () => {
        set({ local: {} });
      },
    }),
    {
      name: 'rc.camera-shortcuts',
      // v1 kept the views here (`byCard`); v2 keeps them only until they are uploaded.
      version: 2,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ follow: state.follow, local: state.local }),
      migrate: (persisted) => persisted,
      merge: (persisted, current) => {
        const stored: unknown = persisted;
        const record = typeof stored === 'object' && stored !== null ? stored : {};
        const local = 'local' in record ? record.local : 'byCard' in record ? record.byCard : null;
        return {
          ...current,
          local: parseByCard(local),
          follow: 'follow' in record && record.follow === true,
        };
      },
    },
  ),
);
