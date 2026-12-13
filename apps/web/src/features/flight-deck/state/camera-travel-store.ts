import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  TRAVEL_HOLD_DEFAULT_SEC,
  TRAVEL_HOLD_MAX_SEC,
  TRAVEL_HOLD_MIN_SEC,
} from '@remote-cockpit/domain';

/**
 * How this device plays camera travelling plans (client-only, ADR-0008, ADR-0024): the hold
 * time of each shot in plans of held shots (Fixed cuts, Seats & windows, Exterior cams), sent with the plan, and
 * whether CAM › VIEWS writes what each plan does under its key (ABOUT; off once it is learnt).
 */
interface CameraTravelState {
  readonly holdSec: number;
  readonly showAbout: boolean;
  setHoldSec: (seconds: number) => void;
  setShowAbout: (show: boolean) => void;
}

const clampHold = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(TRAVEL_HOLD_MAX_SEC, Math.max(TRAVEL_HOLD_MIN_SEC, Math.round(value)))
    : TRAVEL_HOLD_DEFAULT_SEC;

export const useCameraTravelStore = create<CameraTravelState>()(
  persist(
    (set) => ({
      holdSec: TRAVEL_HOLD_DEFAULT_SEC,
      showAbout: false,
      setHoldSec: (seconds) => {
        set({ holdSec: clampHold(seconds) });
      },
      setShowAbout: (show) => {
        set({ showAbout: show });
      },
    }),
    {
      name: 'rc.camera-travel',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ holdSec: state.holdSec, showAbout: state.showAbout }),
      merge: (persisted, current) => {
        const stored: unknown = persisted;
        const record = typeof stored === 'object' && stored !== null ? stored : {};
        return {
          ...current,
          holdSec: clampHold('holdSec' in record ? record.holdSec : null),
          showAbout: 'showAbout' in record && record.showAbout === true,
        };
      },
    },
  ),
);
