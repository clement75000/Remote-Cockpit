import { Badge, Body1, Caption1, Tooltip, mergeClasses } from '@fluentui/react-components';
import type { AirportStationsDto } from '@remote-cockpit/shared';
import { formatDistanceNm } from '../models/network-view';
import { useOnlineStyles } from './online-styles';
import { StationRow, type StationRowProps } from './StationRow';
import { IconTile } from '../../../shared/components/IconHeading';

export interface AirportStationsCardProps {
  readonly airport: AirportStationsDto;
  readonly roles?: readonly string[];
  readonly com1: StationRowProps['com1'];
  readonly onTune: StationRowProps['onTune'];
}

/** An airport's ATC, delivery to departure, with its ATIS letters. */
export function AirportStationsCard({
  airport,
  roles = [],
  com1,
  onTune,
}: AirportStationsCardProps) {
  const styles = useOnlineStyles();
  const distance = formatDistanceNm(airport.distanceNm);
  return (
    <article className={styles.card} aria-label={`ATC at ${airport.icao}`}>
      <div className={styles.cardHeader}>
        <IconTile icon="atc" />
        <span className={styles.code}>{airport.icao}</span>
        {roles.map((role) => (
          <Badge key={role} appearance="outline" size="small">
            {role}
          </Badge>
        ))}
        <Caption1 className={styles.muted}>{airport.name ?? 'Unknown airport'}</Caption1>
        {distance ? (
          <Caption1 className={mergeClasses(styles.muted, styles.push)}>{distance}</Caption1>
        ) : null}
      </div>
      {airport.controllers.length > 0 ? (
        <ul className={styles.list}>
          {airport.controllers.map((controller) => (
            <StationRow
              key={controller.callsign}
              controller={controller}
              com1={com1}
              onTune={onTune}
            />
          ))}
        </ul>
      ) : (
        <Body1 className={styles.muted}>No controller online.</Body1>
      )}
      {airport.atis.length > 0 ? (
        <div className={styles.cardHeader}>
          {airport.atis.map((atis) => (
            <Tooltip
              key={atis.callsign}
              content={atis.lines.join(' ') || atis.callsign}
              relationship="description"
            >
              <Badge appearance="tint" size="large" className={styles.mono}>
                {atis.kind === 'departure' ? 'DEP ' : atis.kind === 'arrival' ? 'ARR ' : ''}ATIS{' '}
                {atis.code ?? '?'} {atis.frequency}
              </Badge>
            </Tooltip>
          ))}
        </div>
      ) : null}
    </article>
  );
}
