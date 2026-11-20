import { WorkspaceOverview } from '../../../shared/components/WorkspaceOverview';
import { MODULES } from '../models/modules';

export function NavigationWorkspace() {
  return (
    <WorkspaceOverview
      title="Navigation"
      purpose="Situational awareness on the ground and in the air."
      modules={MODULES}
    />
  );
}
