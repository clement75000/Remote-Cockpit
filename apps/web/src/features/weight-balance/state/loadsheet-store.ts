import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { DraftField, LoadsheetDraft } from '../models/loadsheet-view';

/**
 * The loadsheet being prepared: a client-only draft (docs §16.4), kept across reloads. `null`
 * until the pilot enters something, so the aircraft's standard masses apply.
 */
interface LoadsheetDraftState {
  readonly draft: LoadsheetDraft | null;
  setDraft: (draft: LoadsheetDraft) => void;
  setField: (base: LoadsheetDraft, field: DraftField, value: number) => void;
  clear: () => void;
}

const FIELDS: readonly DraftField[] = [
  'passengers',
  'passengerMass',
  'baggageMass',
  'freightForward',
  'freightAft',
  'blockFuel',
  'taxiFuel',
  'tripFuel',
];

/** A stored draft, or `null` when it is not one (older or corrupted storage). */
export function parseDraft(value: unknown): LoadsheetDraft | null {
  if (typeof value !== 'object' || value === null) return null;
  const entries = new Map<string, unknown>(Object.entries(value));
  const numbers = FIELDS.map((field) => entries.get(field));
  if (!numbers.every((n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0))
    return null;
  const [
    passengers,
    passengerMass,
    baggageMass,
    freightForward,
    freightAft,
    blockFuel,
    taxiFuel,
    tripFuel,
  ] = numbers;
  return {
    passengers: passengers ?? 0,
    passengerMass: passengerMass ?? 0,
    baggageMass: baggageMass ?? 0,
    freightForward: freightForward ?? 0,
    freightAft: freightAft ?? 0,
    blockFuel: blockFuel ?? 0,
    taxiFuel: taxiFuel ?? 0,
    tripFuel: tripFuel ?? 0,
  };
}

export const useLoadsheetStore = create<LoadsheetDraftState>()(
  persist(
    (set) => ({
      draft: null,
      setDraft: (draft) => {
        set({ draft });
      },
      setField: (base, field, value) => {
        set({ draft: { ...base, [field]: Math.max(0, Math.round(value)) } });
      },
      clear: () => {
        set({ draft: null });
      },
    }),
    {
      name: 'rc-loadsheet',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ draft: state.draft }),
      merge: (persisted, current) => ({
        ...current,
        draft:
          typeof persisted === 'object' && persisted !== null && 'draft' in persisted
            ? parseDraft(persisted.draft)
            : null,
      }),
    },
  ),
);
