import type { LandingResultDto, TakeoffResultDto } from '@remote-cockpit/shared';
import { lengthFromM } from '../../../shared/format/units';
import type { LengthUnit } from '../../../shared/state/preferences-store';
import type { Computation } from './performance-view';

/** A big number the pilot enters in the MCDU, with its name. */
export interface SummaryReadout {
  readonly label: string;
  readonly value: string;
}

/** The answer of a calculation at a glance: the verdict, and the numbers when there are any. */
export interface ResultSummary {
  /** `null` without a result (an entry out of range, no data for the aircraft). */
  readonly readouts: readonly SummaryReadout[] | null;
  readonly status: string;
  readonly ok: boolean;
}

const NO_DATA = 'NO PERFORMANCE DATA FOR THIS AIRCRAFT';

/** FLEX (or TOGA), V1, VR, V2. */
export const takeoffReadouts = (result: TakeoffResultDto): readonly SummaryReadout[] => [
  { label: result.thrust, value: result.flexC === null ? 'TOGA' : String(result.flexC) },
  { label: 'V1', value: String(result.v1Kt) },
  { label: 'VR', value: String(result.vrKt) },
  { label: 'V2', value: String(result.v2Kt) },
];

/** VLS, VAPP and the factored landing distance of the selected flaps and braking. */
export const landingReadouts = (
  result: LandingResultDto,
  unit: LengthUnit,
): readonly SummaryReadout[] => [
  { label: 'VLS', value: String(result.selected.vlsKt) },
  { label: 'VAPP', value: String(result.selected.vappKt) },
  { label: `LDR ${unit}`, value: String(lengthFromM(result.selected.requiredM, unit)) },
];

export const takeoffStatus = (result: TakeoffResultDto): string =>
  result.possible ? 'TAKEOFF POSSIBLE' : 'TAKEOFF NOT POSSIBLE';

export const landingStatus = (result: LandingResultDto): string =>
  result.possible ? 'LANDING DISTANCE OK' : 'LANDING DISTANCE EXCEEDS LDA';

function summary<T>(computation: Computation<T>, of: (result: T) => ResultSummary): ResultSummary {
  switch (computation.kind) {
    case 'result':
      return of(computation.result);
    case 'invalid':
      return { readouts: null, status: computation.message, ok: false };
    case 'noData':
      return { readouts: null, status: NO_DATA, ok: false };
  }
}

export const takeoffSummary = (computation: Computation<TakeoffResultDto>): ResultSummary =>
  summary(computation, (result) => ({
    readouts: takeoffReadouts(result),
    status: takeoffStatus(result),
    ok: result.possible,
  }));

export const landingSummary = (
  computation: Computation<LandingResultDto>,
  unit: LengthUnit,
): ResultSummary =>
  summary(computation, (result) => ({
    readouts: landingReadouts(result, unit),
    status: landingStatus(result),
    ok: result.possible,
  }));
