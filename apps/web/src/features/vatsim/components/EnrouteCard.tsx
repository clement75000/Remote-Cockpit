import { Body1, Button, makeStyles, tokens } from '@fluentui/react-components';
import type { AtcView } from '../models/station-filter';
import { formatDistanceNm } from '../models/network-view';
import { useOnlineStyles } from './online-styles';
import { StationRow, type StationRowProps } from './StationRow';
import { Card } from '../../../shared/components/Card';

const useStyles = makeStyles({
  sector: { margin: 0, color: tokens.colorNeutralForeground3 },
});

export interface EnrouteCardProps {
  readonly view: Pick<AtcView, 'enroute' | 'enrouteTotal' | 'enrouteLimit'>;
  readonly filtering: boolean;
  readonly allEnroute: boolean;
  readonly onToggleAll: () => void;
  readonly com1: StationRowProps['com1'];
  readonly onTune: StationRowProps['onTune'];
  readonly className?: string | undefined;
}

/** En-route sectors, overhead first, each with its tune key (FR-NET-02). Presentational. */
export function EnrouteCard(props: EnrouteCardProps) {
  const { view, filtering, allEnroute, com1, onTune } = props;
  const styles = useStyles();
  const online = useOnlineStyles();
  return (
    <Card
      id="enroute-title"
      label="En-route control"
      icon="atc"
      title="En route"
      titleStyle="sentence"
      className={props.className}
    >
      {view.enroute.length > 0 ? (
        <ul className={online.list}>
          {view.enroute.map((station) => (
            <li key={station.controller.callsign}>
              <Body1 as="p" className={styles.sector}>
                {station.overhead ? 'OVERHEAD · ' : ''}
                {station.sectorName ?? 'Sector unknown'}
                {station.distanceNm !== null && !station.overhead
                  ? ` · ${formatDistanceNm(station.distanceNm) ?? ''}`
                  : ''}
              </Body1>
              <ul className={online.list}>
                <StationRow controller={station.controller} com1={com1} onTune={onTune} />
              </ul>
            </li>
          ))}
        </ul>
      ) : (
        <Body1 className={online.muted}>
          {filtering ? 'No sector matches.' : 'No en-route controller online.'}
        </Body1>
      )}
      {view.enrouteTotal > view.enrouteLimit ? (
        <Button appearance="subtle" size="large" onClick={props.onToggleAll}>
          {allEnroute ? 'Show fewer' : `Show all ${String(view.enrouteTotal)}`}
        </Button>
      ) : null}
    </Card>
  );
}
