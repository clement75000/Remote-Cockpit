import { Body1, Button, Spinner } from '@fluentui/react-components';
import { useState } from 'react';
import { useNow } from '../../../shared/hooks/use-now';
import { useSystems } from '../../flight-deck';
import { useOwnNetworkSession, useVatsimCid } from '../../../shared/api/use-network-queries';
import { sessionSummary } from '../models/network-view';
import { CidForm } from './CidForm';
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
  const [editing, setEditing] = useState(false);

  if (cid === null || editing)
    return (
      <div className={styles.page}>
        <Body1>
          Enter your VATSIM CID to follow your connection: callsign, the flight plan ATC sees, the
          assigned squawk and your airports on the other Online pages.
        </Body1>
        <CidForm
          onDone={() => {
            setEditing(false);
          }}
        />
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
      <div>
        <Button
          appearance="subtle"
          onClick={() => {
            setEditing(true);
          }}
        >
          Change CID ({cid})
        </Button>
      </div>
    </div>
  );
}
