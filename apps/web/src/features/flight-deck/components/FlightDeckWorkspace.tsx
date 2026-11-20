import { WorkspaceOverview } from '../../../shared/components/WorkspaceOverview';
import { MODULES } from '../models/modules';

export function FlightDeckWorkspace() {
  return (
    <WorkspaceOverview
      title="Flight Deck"
      purpose="Quick aircraft interaction without the virtual cockpit."
      modules={MODULES}
    />
  );
}
