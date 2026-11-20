import { WorkspaceOverview } from '../../../shared/components/WorkspaceOverview';
import { MODULES } from '../models/modules';

export function OperationsWorkspace() {
  return (
    <WorkspaceOverview
      title="Operations"
      purpose="Airline-style EFB: preparation, legality and procedures."
      modules={MODULES}
    />
  );
}
