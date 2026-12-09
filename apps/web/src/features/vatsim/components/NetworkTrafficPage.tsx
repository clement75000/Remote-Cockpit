import { Body1, Caption1, Spinner, makeStyles, tokens } from '@fluentui/react-components';
import { METERS_PER_NAUTICAL_MILE, distanceBetween } from '@remote-cockpit/domain';
import { formatAltitude, formatSpeed } from '../../../shared/format/aviation-format';
import { useOwnPosition } from '../hooks/use-flight-airports';
import { useNetworkTraffic, useOwnNetworkSession } from '../../../shared/api/use-network-queries';
import { formatDistanceNm } from '../models/network-view';
import { NetworkStatusNotice } from './NetworkStatusNotice';
import { useOnlineStyles } from './online-styles';

const RADIUS_NM = 80;

const useStyles = makeStyles({
  table: { width: '100%', borderCollapse: 'collapse', fontFamily: tokens.fontFamilyMonospace },
  cell: {
    textAlign: 'start',
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalS}`,
    borderBottom: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
  },
});

/** Online › Traffic (FR-NET-05): network pilots within 80 NM, nearest first. Also on the map. */
export function NetworkTrafficPage() {
  const styles = useOnlineStyles();
  const local = useStyles();
  const position = useOwnPosition();
  const traffic = useNetworkTraffic(position, RADIUS_NM);
  const own = useOwnNetworkSession().data?.pilot?.callsign ?? null;

  if (!position)
    return (
      <Body1>
        Waiting for a position: connect the simulator, or enter your VATSIM CID while online.
      </Body1>
    );
  if (traffic.isPending) return <Spinner label="Loading network traffic…" />;
  const targets = (traffic.data?.targets ?? [])
    .filter((target) => target.callsign !== own)
    .map((target) => ({
      target,
      nm: distanceBetween(position, target.position) / METERS_PER_NAUTICAL_MILE,
    }))
    .sort((a, b) => a.nm - b.nm);

  return (
    <div className={styles.page}>
      <NetworkStatusNotice />
      <Caption1 className={styles.muted}>
        {targets.length} VATSIM pilot{targets.length === 1 ? '' : 's'} within {RADIUS_NM} NM. Shown
        on the map too (layer “VATSIM traffic”).
      </Caption1>
      {targets.length > 0 ? (
        <table className={local.table}>
          <thead>
            <tr>
              {['Callsign', 'Type', 'Distance', 'Altitude', 'GS'].map((head) => (
                <th key={head} scope="col" className={local.cell}>
                  {head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {targets.map(({ target, nm }) => (
              <tr key={target.id}>
                <td className={local.cell}>{target.callsign}</td>
                <td className={local.cell}>{target.aircraftType ?? '—'}</td>
                <td className={local.cell}>{formatDistanceNm(nm)}</td>
                <td className={local.cell}>
                  {target.onGround ? 'GND' : `${formatAltitude(target.altitudeFt)} ft`}
                </td>
                <td className={local.cell}>{formatSpeed(target.groundSpeedKt)} kt</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}
