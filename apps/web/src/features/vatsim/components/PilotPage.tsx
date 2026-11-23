import { Body1, Spinner } from '@fluentui/react-components';
import { Link } from 'react-router';
import { useNow } from '../../../shared/hooks/use-now';
import { useSystems } from '../../flight-deck';
import { useOwnNetworkSession, useVatsimCid } from '../../../shared/api/use-network-queries';
import { sessionSummary } from '../models/network-view';
import { FiledPlanCard } from './FiledPlanCard';
import { MemberCard } from './MemberCard';
import { NetworkStatusNotice } from './NetworkStatusNotice';
import { useOnlineStyles } from './online-styles';

/** Online › Pilot: follow your own VATSIM connection by CID (status, filed plan, squawk). */
export function PilotPage() {
  const styles = useOnlineStyles();
  const cid = useVatsimCid();
  const session = useOwnNetworkSession();
  const transponder = useSystems().data?.radios.transponderCode ?? null;
  const now = useNow(15_000);

  if (cid === null)
    return (
      <div className={styles.page}>
        <Body1>
          Set your VATSIM CID to follow your connection: callsign, the flight plan ATC sees, the
          assigned squawk and your airports on the other Online pages.
        </Body1>
        <Body1>
          <Link to="/settings/preferences">Set your CID in Settings</Link> (Preferences › Pilot
          identity).
        </Body1>
      </div>
    );

  const member = session.data;
  const plan = member ? sessionSummary(member).flightPlan : null;
  return (
    <div className={styles.page}>
      <NetworkStatusNotice />
      {session.isPending ? <Spinner label="Looking for your connection…" /> : null}
      {session.isError ? <Body1>{session.error.message}</Body1> : null}
      <div className={styles.grid}>
        {member ? <MemberCard member={member} aircraftTransponder={transponder} now={now} /> : null}
        {plan ? <FiledPlanCard plan={plan} /> : null}
      </div>
      <Body1>
        CID {cid} · <Link to="/settings/preferences">Change in Settings</Link>
      </Body1>
    </div>
  );
}
