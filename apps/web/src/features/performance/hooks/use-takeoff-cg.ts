import { useAircraftLoad, usePlannedWeights } from '../../weight-balance';
import type { TakeoffCg } from '../models/flaps-ths';

/**
 * The takeoff CG for the THS: the W&B loadsheet's TOCG when the pilot has prepared one, else the
 * CG the aircraft computes for what it carries. `null` with neither.
 */
export function useTakeoffCg(): TakeoffCg | null {
  const planned = usePlannedWeights();
  const load = useAircraftLoad().data ?? null;
  if (planned) return { cg: planned.takeoffCg, source: 'W&B loadsheet TOCG' };
  if (load && load.grossWeightCg !== null) return { cg: load.grossWeightCg, source: 'aircraft CG' };
  return null;
}
