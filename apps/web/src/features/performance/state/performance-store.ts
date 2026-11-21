import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { z } from 'zod';
import {
  DEFAULT_LANDING_DRAFT,
  DEFAULT_TAKEOFF_DRAFT,
  type LandingDraft,
  type TakeoffDraft,
} from '../models/performance-draft';

/**
 * The takeoff and landing entries being prepared: client-only drafts (docs §16.4), kept across
 * reloads with the list of what was prefilled from where.
 */
interface PerformanceState {
  readonly takeoff: TakeoffDraft;
  readonly landing: LandingDraft;
  readonly takeoffSources: readonly string[];
  readonly landingSources: readonly string[];
  setTakeoff: (draft: TakeoffDraft, sources?: readonly string[]) => void;
  setLanding: (draft: LandingDraft, sources?: readonly string[]) => void;
  resetTakeoff: () => void;
  resetLanding: () => void;
}

const environment = {
  place: z.string().nullable(),
  lengthM: z.number(),
  headingTrue: z.number(),
  elevationFt: z.number(),
  slopePercent: z.number(),
  condition: z.union([
    z.literal(6),
    z.literal(5),
    z.literal(4),
    z.literal(3),
    z.literal(2),
    z.literal(1),
  ]),
  windDirectionTrue: z.number(),
  windSpeedKt: z.number(),
  oatC: z.number(),
  qnhHpa: z.number(),
  weightKg: z.number(),
};

const takeoffSchema = z.object({
  ...environment,
  conf: z.enum(['1+F', '2', '3']),
  antiIce: z.enum(['off', 'engine', 'engineAndWing']),
  packs: z.boolean(),
});
const landingSchema = z.object({
  ...environment,
  conf: z.enum(['3', 'FULL']),
  braking: z.enum(['LO', 'MED', 'MAX']),
  reversers: z.boolean(),
});
const sourcesSchema = z.array(z.string());

/** Stored drafts, falling back to the defaults for anything older or corrupted. */
export function parseStored(
  value: unknown,
): Pick<PerformanceState, 'takeoff' | 'landing' | 'takeoffSources' | 'landingSources'> {
  const stored = z
    .object({
      takeoff: z.unknown(),
      landing: z.unknown(),
      takeoffSources: z.unknown(),
      landingSources: z.unknown(),
    })
    .partial()
    .safeParse(value);
  const data = stored.success ? stored.data : {};
  const takeoff = takeoffSchema.safeParse(data.takeoff);
  const landing = landingSchema.safeParse(data.landing);
  const takeoffSources = sourcesSchema.safeParse(data.takeoffSources);
  const landingSources = sourcesSchema.safeParse(data.landingSources);
  return {
    takeoff: takeoff.success ? takeoff.data : DEFAULT_TAKEOFF_DRAFT,
    landing: landing.success ? landing.data : DEFAULT_LANDING_DRAFT,
    takeoffSources: takeoff.success && takeoffSources.success ? takeoffSources.data : [],
    landingSources: landing.success && landingSources.success ? landingSources.data : [],
  };
}

export const usePerformanceStore = create<PerformanceState>()(
  persist(
    (set) => ({
      takeoff: DEFAULT_TAKEOFF_DRAFT,
      landing: DEFAULT_LANDING_DRAFT,
      takeoffSources: [],
      landingSources: [],
      setTakeoff: (takeoff, sources) => {
        set((state) => ({ takeoff, takeoffSources: sources ?? state.takeoffSources }));
      },
      setLanding: (landing, sources) => {
        set((state) => ({ landing, landingSources: sources ?? state.landingSources }));
      },
      resetTakeoff: () => {
        set({ takeoff: DEFAULT_TAKEOFF_DRAFT, takeoffSources: [] });
      },
      resetLanding: () => {
        set({ landing: DEFAULT_LANDING_DRAFT, landingSources: [] });
      },
    }),
    {
      name: 'rc-performance',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        takeoff: state.takeoff,
        landing: state.landing,
        takeoffSources: state.takeoffSources,
        landingSources: state.landingSources,
      }),
      merge: (persisted, current) => ({ ...current, ...parseStored(persisted) }),
    },
  ),
);
