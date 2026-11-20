import {
  useAircraftIdentity,
  useAircraftState,
  useSimulatorConnection,
} from '../../../shared/api/use-telemetry-queries';
import { useNow } from '../../../shared/hooks/use-now';
import { toAircraftStatusViewModel, type AircraftStatusViewModel } from '../models/aircraft-status';

/** Aircraft Status panel data; re-evaluated twice a second so staleness shows promptly. */
export function useAircraftStatus(): AircraftStatusViewModel {
  const identity = useAircraftIdentity();
  const state = useAircraftState();
  const connection = useSimulatorConnection();
  const now = useNow(500);
  return toAircraftStatusViewModel({
    identity: identity.data,
    state: state.data,
    receivedAt: state.dataUpdatedAt,
    connection: connection.data,
    now,
  });
}
