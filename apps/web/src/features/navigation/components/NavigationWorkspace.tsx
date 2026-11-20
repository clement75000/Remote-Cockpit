import { WorkspaceOverview } from '../../../shared/components/WorkspaceOverview';
import { MODULES } from '../models/modules';
import { AirportPanel } from './AirportPanel';
import { FlightPlanPanel } from './FlightPlanPanel';
import { MovingMap } from './MovingMap';
import { TaxiPanel } from './TaxiPanel';

export function NavigationWorkspace() {
  return (
    <WorkspaceOverview
      title="Navigation"
      purpose="Situational awareness on the ground and in the air."
      modules={MODULES}
      before={
        <>
          <MovingMap />
          <TaxiPanel />
          <FlightPlanPanel />
          <AirportPanel />
        </>
      }
    />
  );
}
