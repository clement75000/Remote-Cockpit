import { useId } from 'react';
import { Badge, Body1, Tooltip, mergeClasses } from '@fluentui/react-components';
import type { AirportStationsDto } from '@remote-cockpit/shared';
import { formatDistanceNm } from '../models/network-view';
import { useOnlineStyles } from './online-styles';
import { StationRow, type StationRowProps } from './StationRow';
import { Card } from '../../../shared/components/Card';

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
  const titleId = useId();
  return (
    <Card
      as="article"
      id={titleId}
      label={`ATC at ${airport.icao}`}
      icon="atc"
      title={airport.icao}
      titleStyle="ident"
      tags={
        <>
          {roles.map((role) => (
            <Badge key={role} appearance="outline" size="large" className={styles.readable}>
              {role}
            </Badge>
          ))}
          <Body1 className={styles.muted}>{airport.name ?? 'Unknown airport'}</Body1>
        </>
      }
      actions={distance ? <Body1 className={styles.muted}>{distance}</Body1> : undefined}
    >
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
        <div className={styles.chips}>
          {airport.atis.map((atis) => (
            <Tooltip
              key={atis.callsign}
              content={atis.lines.join(' ') || atis.callsign}
              relationship="description"
            >
              <Badge
                appearance="tint"
                size="extra-large"
                className={mergeClasses(styles.mono, styles.readable)}
              >
                {atis.kind === 'departure' ? 'DEP ' : atis.kind === 'arrival' ? 'ARR ' : ''}ATIS{' '}
                {atis.code ?? '?'} {atis.frequency}
              </Badge>
            </Tooltip>
          ))}
        </div>
      ) : null}
    </Card>
  );
}
