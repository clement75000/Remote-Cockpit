import { WorkspaceOverview } from '../../../shared/components/WorkspaceOverview';
import { MODULES } from '../models/modules';
import { AircraftStatusPanel } from './AircraftStatusPanel';

export function FlightDeckWorkspace() {
  return (
    <WorkspaceOverview
      title="Flight Deck"
      purpose="Quick aircraft interaction without the virtual cockpit."
      modules={MODULES}
      before={<AircraftStatusPanel />}
    />
  );
}
