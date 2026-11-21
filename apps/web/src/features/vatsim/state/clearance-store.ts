import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { CLEARANCE_FIELDS, EMPTY_CLEARANCE, type Clearance } from '../models/clearance';

/** The pilot's clearance notes (a draft: client-only state, docs §16.4). Survives a reload. */
interface ClearanceState {
  readonly clearance: Clearance;
  setField: (field: keyof Clearance, value: string) => void;
  clear: () => void;
}

const MAX_FIELD_LENGTH = 200;

export const useClearanceStore = create<ClearanceState>()(
  persist(
    (set) => ({
      clearance: EMPTY_CLEARANCE,
      setField: (field, value) => {
        set((state) => ({
          clearance: { ...state.clearance, [field]: value.slice(0, MAX_FIELD_LENGTH) },
        }));
      },
      clear: () => {
        set({ clearance: EMPTY_CLEARANCE });
      },
    }),
    {
      name: 'rc.clearance',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      merge: (persisted, current) => {
        const stored =
          typeof persisted === 'object' && persisted !== null && 'clearance' in persisted
            ? persisted.clearance
            : null;
        const clearance: Record<keyof Clearance, string> = { ...EMPTY_CLEARANCE };
        if (typeof stored === 'object' && stored !== null)
          for (const key of CLEARANCE_FIELDS) {
            const value: unknown = Reflect.get(stored, key);
            if (typeof value === 'string') clearance[key] = value.slice(0, MAX_FIELD_LENGTH);
          }
        return { ...current, clearance };
      },
    },
  ),
);
