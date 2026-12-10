import { A320NEO_WEIGHT_BALANCE, weightBalanceDefinitionFor } from '@remote-cockpit/performance';
import { useMemo } from 'react';
import { useAircraftIdentity } from '../../../shared/api/use-telemetry-queries';
import { loadsheetView } from '../models/loadsheet-view';
import { useLoadsheetStore } from '../state/loadsheet-store';

export interface PlannedWeights {
  readonly takeoffKg: number;
  readonly landingKg: number;
  /** Takeoff CG, % MAC. */
  readonly takeoffCg: number;
}

/**
 * Takeoff and landing weights (and the takeoff CG) of the loadsheet being prepared (Operations › W&B), for the
 * performance pages. `null` until the pilot has entered a loadsheet.
 */
export function usePlannedWeights(): PlannedWeights | null {
  const identity = useAircraftIdentity().data ?? null;
  const definition = identity
    ? weightBalanceDefinitionFor(identity.typeId)
    : A320NEO_WEIGHT_BALANCE;
  const draft = useLoadsheetStore((state) => state.draft);
  return useMemo(() => {
    if (!definition || !draft) return null;
    const { sheet } = loadsheetView(definition, draft);
    return {
      takeoffKg: sheet.takeoff.weight,
      landingKg: sheet.landing.weight,
      takeoffCg: sheet.takeoff.cg,
    };
  }, [definition, draft]);
}
