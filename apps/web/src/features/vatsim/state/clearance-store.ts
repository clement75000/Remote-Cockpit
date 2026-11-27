import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  applyAtcAssignment,
  CLEARANCE_FIELDS,
  EMPTY_CLEARANCE,
  NO_ASSIGNMENT,
  type AtcAssignment,
  type Clearance,
} from '../models/clearance';

/**
 * The pilot's clearance notes (a draft: client-only state, docs §16.4), and the last assignment
 * ATC entered on the network, so the same one is applied once only. Both survive a reload.
 */
interface ClearanceState {
  readonly clearance: Clearance;
  readonly lastAssignment: AtcAssignment;
  setField: (field: keyof Clearance, value: string) => void;
  /** Applies what ATC assigned on the network (see `applyAtcAssignment`). */
  noteAssignment: (assignment: AtcAssignment) => void;
  clear: () => void;
}

const MAX_FIELD_LENGTH = 200;

const storedText = (value: unknown): string | null =>
  typeof value === 'string' && value !== '' ? value.slice(0, MAX_FIELD_LENGTH) : null;

export const useClearanceStore = create<ClearanceState>()(
  persist(
    (set) => ({
      clearance: EMPTY_CLEARANCE,
      lastAssignment: NO_ASSIGNMENT,
      setField: (field, value) => {
        set((state) => ({
          clearance: { ...state.clearance, [field]: value.slice(0, MAX_FIELD_LENGTH) },
        }));
      },
      noteAssignment: (assignment) => {
        set((state) =>
          state.lastAssignment.squawk === assignment.squawk &&
          state.lastAssignment.clearedTo === assignment.clearedTo
            ? state
            : {
                clearance: applyAtcAssignment(state.clearance, state.lastAssignment, assignment),
                lastAssignment: assignment,
              },
        );
      },
      // The last assignment is kept: clearing does not bring the same one back.
      clear: () => {
        set({ clearance: EMPTY_CLEARANCE });
      },
    }),
    {
      name: 'rc.clearance',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      merge: (persisted, current) => {
        const read = (key: string): unknown =>
          typeof persisted === 'object' && persisted !== null ? Reflect.get(persisted, key) : null;
        const stored = read('clearance');
        const clearance: Record<keyof Clearance, string> = { ...EMPTY_CLEARANCE };
        if (typeof stored === 'object' && stored !== null)
          for (const key of CLEARANCE_FIELDS) {
            const value: unknown = Reflect.get(stored, key);
            if (typeof value === 'string') clearance[key] = value.slice(0, MAX_FIELD_LENGTH);
          }
        const assigned = read('lastAssignment');
        const lastAssignment: AtcAssignment =
          typeof assigned === 'object' && assigned !== null
            ? {
                squawk: storedText(Reflect.get(assigned, 'squawk')),
                clearedTo: storedText(Reflect.get(assigned, 'clearedTo')),
              }
            : NO_ASSIGNMENT;
        return { ...current, clearance, lastAssignment };
      },
    },
  ),
);
