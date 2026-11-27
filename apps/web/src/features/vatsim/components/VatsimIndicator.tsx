import { makeStyles, tokens } from '@fluentui/react-components';
import { Link } from 'react-router';
import { StatusLight, aviationVars } from '@remote-cockpit/ui';
import { useOwnNetworkSession, useVatsimCid } from '../../../shared/api/use-network-queries';
import { sessionSummary } from '../models/network-view';
import { useAtcAssignmentAutofill } from '../hooks/use-atc-assignment-autofill';

const useStyles = makeStyles({
  link: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalXS,
    color: 'inherit',
    textDecorationLine: 'none',
    whiteSpace: 'nowrap',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
});

/**
 * Status strip: the pilot's VATSIM connection, once a CID is entered. Being on every page, it also
 * copies ATC's assignments into the clearance.
 */
export function VatsimIndicator() {
  const styles = useStyles();
  const cid = useVatsimCid();
  const member = useOwnNetworkSession().data;
  useAtcAssignmentAutofill();
  if (cid === null) return null;
  const summary = member ? sessionSummary(member) : null;
  const label = summary?.callsign
    ? `VATSIM ${summary.callsign}`
    : summary?.tone === 'neutral'
      ? 'VATSIM OFF'
      : 'VATSIM …';
  const tone = !summary
    ? 'neutral'
    : summary.tone === 'normal'
      ? 'normal'
      : summary.tone === 'advisory'
        ? 'caution'
        : 'neutral';
  return (
    <Link to="/online/pilot" className={styles.link} aria-label={`${label}: open Online Flying`}>
      <StatusLight tone={tone} label={label} />
    </Link>
  );
}
