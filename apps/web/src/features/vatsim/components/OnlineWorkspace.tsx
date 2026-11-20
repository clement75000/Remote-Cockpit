import { WorkspaceOverview } from '../../../shared/components/WorkspaceOverview';
import { MODULES } from '../models/modules';

export function OnlineWorkspace() {
  return (
    <WorkspaceOverview
      title="Online Flying"
      purpose="VATSIM companion. Visual awareness only: never automates ATC communication."
      modules={MODULES}
    />
  );
}
