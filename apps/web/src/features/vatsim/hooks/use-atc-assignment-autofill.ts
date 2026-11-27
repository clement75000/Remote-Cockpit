import { useEffect } from 'react';
import { useOwnNetworkSession } from '../../../shared/api/use-network-queries';
import { atcAssignment } from '../models/clearance';
import { sessionSummary } from '../models/network-view';
import { useClearanceStore } from '../state/clearance-store';

/**
 * Copies into the clearance what ATC assigns on the network (squawk, destination) as soon as the
 * feed shows it, whichever page is open. Mounted with the status strip's VATSIM indicator.
 */
export function useAtcAssignmentAutofill(): void {
  const member = useOwnNetworkSession().data ?? null;
  const plan = member ? sessionSummary(member).flightPlan : null;
  const { squawk, clearedTo } = atcAssignment(plan);
  const noteAssignment = useClearanceStore((state) => state.noteAssignment);
  useEffect(() => {
    // Only while the network answers: a missing session is no news, not an unassignment.
    if (member !== null) noteAssignment({ squawk, clearedTo });
  }, [member, squawk, clearedTo, noteAssignment]);
}
