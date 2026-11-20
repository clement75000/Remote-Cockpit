import { WorkspaceOverview } from '../../../shared/components/WorkspaceOverview';
import { MODULES } from '../models/modules';
import { AirportPanel } from './AirportPanel';
import { MovingMap } from './MovingMap';

export function NavigationWorkspace() {
  return (
    <WorkspaceOverview
      title="Navigation"
      purpose="Situational awareness on the ground and in the air."
      modules={MODULES}
      before={
        <>
          <MovingMap />
          <AirportPanel />
        </>
      }
    />
  );
}
