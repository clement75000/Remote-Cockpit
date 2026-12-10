import { kilograms, type AircraftCommand } from '@remote-cockpit/domain';
import {
  buildLoadPlan,
  computeLoadsheet,
  describeViolation,
  type LoadCondition,
  type LoadPlan,
  type Loadsheet,
  type WeightBalanceDefinition,
} from '@remote-cockpit/performance';
import type { AircraftLoadDto, FlightPlanDto } from '@remote-cockpit/shared';

/** What the pilot entered on the loadsheet page, in kg (W-5). */
export interface LoadsheetDraft {
  readonly passengers: number;
  readonly passengerMass: number;
  readonly baggageMass: number;
  readonly freightForward: number;
  readonly freightAft: number;
  readonly blockFuel: number;
  readonly taxiFuel: number;
  readonly tripFuel: number;
}

export type DraftField = keyof LoadsheetDraft;

/** Entry fields in page order, with their label, unit and step for the ± keys. */
export const DRAFT_FIELDS: readonly {
  readonly field: DraftField;
  readonly label: string;
  readonly unit: 'pax' | 'kg';
  readonly step: number;
}[] = [
  { field: 'passengers', label: 'PAX', unit: 'pax', step: 1 },
  { field: 'freightForward', label: 'FREIGHT FWD', unit: 'kg', step: 100 },
  { field: 'freightAft', label: 'FREIGHT AFT', unit: 'kg', step: 100 },
  { field: 'blockFuel', label: 'BLOCK FUEL', unit: 'kg', step: 100 },
  { field: 'taxiFuel', label: 'TAXI FUEL', unit: 'kg', step: 10 },
  { field: 'tripFuel', label: 'TRIP FUEL', unit: 'kg', step: 100 },
  { field: 'passengerMass', label: 'PAX MASS', unit: 'kg', step: 1 },
  { field: 'baggageMass', label: 'BAG / PAX', unit: 'kg', step: 1 },
];

export const defaultDraft = (definition: WeightBalanceDefinition): LoadsheetDraft => ({
  passengers: 0,
  passengerMass: definition.standardMasses.passenger,
  baggageMass: definition.standardMasses.baggage,
  freightForward: 0,
  freightAft: 0,
  blockFuel: 0,
  taxiFuel: 0,
  tripFuel: 0,
});

/** A typed entry → a draft value: whole, non-negative; `null` when it is not a number. */
export function parseEntry(text: string): number | null {
  const trimmed = text.trim().replaceAll(/[\s,]/g, '');
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  return Math.round(Number(trimmed));
}

/**
 * The OFP's load as a draft: its freight goes forward and aft in proportion to the hold
 * capacities, as the aircraft's boarding would spread it.
 */
export function draftFromPlannedLoad(
  definition: WeightBalanceDefinition,
  load: NonNullable<FlightPlanDto['plannedLoad']>,
): LoadsheetDraft {
  const spread = definition.holds.reduce(
    (totals, hold) => ({ ...totals, [hold.compartment]: totals[hold.compartment] + hold.maxLoad }),
    { forward: 0, aft: 0 },
  );
  const capacity = spread.forward + spread.aft;
  const forward = capacity > 0 ? Math.round((load.freightKg * spread.forward) / capacity) : 0;
  return {
    passengers: load.passengers,
    passengerMass: load.passengerMassKg,
    baggageMass: load.baggageMassKg,
    freightForward: forward,
    freightAft: load.freightKg - forward,
    blockFuel: load.blockFuelKg,
    taxiFuel: load.taxiFuelKg,
    tripFuel: load.tripFuelKg,
  };
}

export interface WeightRow {
  readonly condition: LoadCondition;
  readonly label: 'ZFW' | 'TOW' | 'LW';
  readonly limitLabel: 'MZFW' | 'MTOW' | 'MLW';
  readonly weight: number;
  readonly limit: number;
  readonly cg: number;
  readonly overweight: boolean;
  readonly cgOutOfLimits: boolean;
}

export interface LoadsheetView {
  readonly plan: LoadPlan;
  readonly sheet: Loadsheet;
  readonly rows: readonly WeightRow[];
  readonly messages: readonly string[];
  /** A loadsheet is sent only when it breaks no limit. */
  readonly sendable: boolean;
}

const ROWS = [
  ['zeroFuel', 'ZFW', 'MZFW', 'maxZeroFuel'],
  ['takeoff', 'TOW', 'MTOW', 'maxTakeoff'],
  ['landing', 'LW', 'MLW', 'maxLanding'],
] as const;

export function loadsheetView(
  definition: WeightBalanceDefinition,
  draft: LoadsheetDraft,
): LoadsheetView {
  const plan = buildLoadPlan(definition, {
    passengers: draft.passengers,
    passengerMass: kilograms(draft.passengerMass),
    baggageMass: kilograms(draft.baggageMass),
    freight: { forward: kilograms(draft.freightForward), aft: kilograms(draft.freightAft) },
    blockFuel: kilograms(draft.blockFuel),
    taxiFuel: kilograms(draft.taxiFuel),
    tripFuel: kilograms(draft.tripFuel),
  });
  const sheet = computeLoadsheet(definition, plan);
  const rows = ROWS.map(([condition, label, limitLabel, limitKey]): WeightRow => {
    const point = sheet[condition];
    return {
      condition,
      label,
      limitLabel,
      weight: point.weight,
      limit: definition.limits[limitKey],
      cg: point.cg,
      overweight: sheet.violations.some(
        (v) => v.kind === 'overweight' && v.condition === condition,
      ),
      cgOutOfLimits: sheet.violations.some(
        (v) => v.kind === 'cgOutOfLimits' && v.condition === condition,
      ),
    };
  });
  return {
    plan,
    sheet,
    rows,
    messages: sheet.violations.map(describeViolation),
    sendable: sheet.violations.length === 0,
  };
}

/** The command that loads the plan: boards it and refuels to the block fuel (FR-OPS-03). */
export const loadsheetCommand = (plan: LoadPlan, draft: LoadsheetDraft): AircraftCommand => ({
  type: 'loading.loadsheet',
  passengers: plan.passengers,
  passengerMass: plan.passengerMass,
  baggageMass: kilograms(draft.baggageMass),
  cargo: plan.cargo,
  fuel: plan.blockFuel,
});

/** What the aircraft carries, beside what this app computes for the same load. */
export interface AircraftLoadView {
  readonly passengers: number;
  readonly cargo: number;
  readonly fuel: number;
  readonly zeroFuelWeight: number;
  readonly grossWeight: number;
  /** The aircraft's own CGs (`null`: it publishes none) and this app's for the same load. */
  readonly zeroFuelCg: { readonly aircraft: number | null; readonly computed: number };
  readonly grossWeightCg: { readonly aircraft: number | null; readonly computed: number };
}

export function aircraftLoadView(
  definition: WeightBalanceDefinition,
  load: NonNullable<AircraftLoadDto>,
): AircraftLoadView | null {
  if (
    load.passengers.length !== definition.cabin.length ||
    load.cargo.length !== definition.holds.length
  )
    return null;
  const sheet = computeLoadsheet(definition, {
    passengers: load.passengers,
    passengerMass: kilograms(load.passengerMass),
    cargo: load.cargo.map((kg) => kilograms(Math.max(0, kg))),
    blockFuel: kilograms(Math.max(0, load.fuel)),
    taxiFuel: kilograms(0),
    tripFuel: kilograms(0),
  });
  return {
    passengers: sheet.passengers,
    cargo: sheet.cargo,
    fuel: load.fuel,
    zeroFuelWeight: load.zeroFuelWeight,
    grossWeight: load.grossWeight,
    zeroFuelCg: { aircraft: load.zeroFuelCg, computed: sheet.zeroFuel.cg },
    grossWeightCg: { aircraft: load.grossWeightCg, computed: sheet.ramp.cg },
  };
}

/** 62 120 → "62 120" (thin grouping, as on a loadsheet). */
export const formatKg = (value: number): string =>
  Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

export const formatCg = (value: number | null): string =>
  value === null ? '--.-' : value.toFixed(1);

/** Boarding and refuelling in progress, as the action bar writes them; `null` when idle. */
export function activityText(
  loading: { readonly boardingActive: boolean; readonly refuelActive: boolean } | null,
): string | null {
  const activity = [
    loading?.boardingActive ? 'BOARDING' : null,
    loading?.refuelActive ? 'REFUELLING' : null,
  ].filter((item): item is string => item !== null);
  return activity.length > 0 ? activity.join(' · ') : null;
}
