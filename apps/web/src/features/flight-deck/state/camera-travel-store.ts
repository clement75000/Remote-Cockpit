import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  TRAVEL_HOLD_DEFAULT_SEC,
  TRAVEL_HOLD_MAX_SEC,
  TRAVEL_HOLD_MIN_SEC,
} from '@remote-cockpit/domain';

/**
 * How this device plays camera travelling plans (client-only, ADR-0008, ADR-0024): the hold
 * time of each shot in plans of held shots (Fixed cuts, Interior), sent with the plan.
 */
interface CameraTravelState {
  readonly holdSec: number;
  setHoldSec: (seconds: number) => void;
}

const clampHold = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(TRAVEL_HOLD_MAX_SEC, Math.max(TRAVEL_HOLD_MIN_SEC, Math.round(value)))
    : TRAVEL_HOLD_DEFAULT_SEC;

export const useCameraTravelStore = create<CameraTravelState>()(
  persist(
    (set) => ({
      holdSec: TRAVEL_HOLD_DEFAULT_SEC,
      setHoldSec: (seconds) => {
        set({ holdSec: clampHold(seconds) });
      },
    }),
    {
      name: 'rc.camera-travel',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ holdSec: state.holdSec }),
      merge: (persisted, current) => {
        const stored: unknown = persisted;
        const record = typeof stored === 'object' && stored !== null ? stored : {};
        return { ...current, holdSec: clampHold('holdSec' in record ? record.holdSec : null) };
      },
    },
  ),
);
