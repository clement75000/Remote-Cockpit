import { useAutoflight } from '../../flight-deck';
import { useFlightPlan } from '../../navigation';
import { useNetworkStations, useOwnNetworkSession } from '../../../shared/api/use-network-queries';
import { atisDepartureRunways } from '../models/atis-runways';
import { clearanceChecks, type Clearance, type ClearanceCheck } from '../models/clearance';
import { sessionSummary } from '../models/network-view';
import { useCom1Tuning } from './use-com1-tuning';
import { useOwnPosition } from './use-flight-airports';

/**
 * The copied clearance against the aircraft (XPDR, FCU altitude, COM1, the departure loaded in
 * the FMS) and against the ATIS of the departure airport (FR-NET-06).
 */
export function useClearanceChecks(clearance: Clearance): ClearanceCheck[] {
  const tuning = useCom1Tuning();
  const fcuAltitude = useAutoflight().data?.selectedAltitude ?? null;
  const plan = useFlightPlan().data ?? null;
  const member = useOwnNetworkSession().data ?? null;
  const filed = member ? sessionSummary(member).flightPlan : null;
  const stations = useNetworkStations(useOwnPosition()).data ?? null;
  // Only a plan read from the FMS says what is loaded: an imported one is what was planned.
  const fms = plan?.source === 'fms' ? { runway: plan.origin.runway, sid: plan.sid } : null;
  const departure = filed?.departure ?? plan?.origin.icao ?? null;
  const atis = stations?.airports.find((airport) => airport.icao === departure)?.atis ?? [];
  return clearanceChecks(
    clearance,
    { transponder: tuning.transponder, fcuAltitudeFt: fcuAltitude, com1: tuning.com1, fms },
    atisDepartureRunways(atis),
  );
}
