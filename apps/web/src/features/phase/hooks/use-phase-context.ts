import { useAircraftState } from '../../../shared/api/use-telemetry-queries';
import { useChecklistSession } from '../../checklist';
import { useSystems } from '../../flight-deck';
import { operationalPhase, type OperationalPhase } from '../models/operational-phase';
import { PHASE_PROFILES, type PhaseProfile } from '../models/phase-profile';

export interface PhaseContext {
  readonly phase: OperationalPhase | null;
  readonly profile: PhaseProfile | null;
}

/**
 * The operational phase (docs/architecture/17 §5): the server's procedural phase (carried by the
 * checklist session) refined with the cockpit read-back. No new server state.
 */
export function usePhaseContext(): PhaseContext {
  const procedural = useChecklistSession().data?.phase ?? null;
  const systems = useSystems().data ?? null;
  const groundSpeed = useAircraftState().data?.position.groundSpeed ?? null;
  const phase = operationalPhase(procedural, { systems, groundSpeed });
  return { phase, profile: phase ? PHASE_PROFILES[phase] : null };
}
