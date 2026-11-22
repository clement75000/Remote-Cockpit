import { Badge, Body1, Caption1, makeStyles, tokens } from '@fluentui/react-components';
import type { AirportBriefing } from '@remote-cockpit/domain';
import { StatusLight } from '@remote-cockpit/ui';
import { IconHeading } from '../../../shared/components/IconHeading';
import { UnitSwitch } from '../../../shared/components/UnitSwitch';
import { formatLength, formatMass, ftToM } from '../../../shared/format/units';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { formatPressure, formatTemperature, formatVisibility, formatWind } from '../../weather';
import {
  THREAT_TONE,
  WEATHER_SOURCE_LABEL,
  formatLevel,
  formatRunwayWind,
  formatTransition,
} from '../models/briefing-view';
import { useEfbStyles } from './efb-styles';
import { FigureList } from './FigureList';

const useStyles = makeStyles({
  meta: { display: 'flex', gap: tokens.spacingHorizontalS, flexWrap: 'wrap', alignItems: 'center' },
  threats: {
    listStyle: 'none',
    margin: 0,
    padding: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
  },
  note: { color: tokens.colorNeutralForeground3 },
});

/** One briefing: threats first, then the items in the order they are briefed. */
export function BriefingCard({ briefing }: { readonly briefing: AirportBriefing }) {
  const styles = useStyles();
  const efb = useEfbStyles();
  const departure = briefing.kind === 'departure';
  const title = `${departure ? 'Departure' : 'Arrival'} ${briefing.icao}`;
  const id = `briefing-${briefing.kind}`;
  const metar = briefing.metar;
  const massUnit = usePreferencesStore((state) => state.massUnit);
  const lengthUnit = usePreferencesStore((state) => state.lengthUnit);
  return (
    <article className={efb.card} aria-labelledby={id}>
      <div className={efb.header}>
        <IconHeading icon={departure ? 'takeoff' : 'landing'} id={id} variant="subtitle">
          {title}
        </IconHeading>
        <div className={efb.switches}>
          <UnitSwitch kind="mass" />
          <UnitSwitch kind="length" />
        </div>
      </div>
      <div className={styles.meta}>
        {briefing.name ? <Body1>{briefing.name}</Body1> : null}
        <Badge appearance="outline" size="small">
          {WEATHER_SOURCE_LABEL[briefing.weatherSource]}
        </Badge>
        {metar?.flightCategory ? (
          <StatusLight
            tone={metar.flightCategory === 'VFR' ? 'normal' : 'caution'}
            label={metar.flightCategory}
          />
        ) : null}
      </div>
      {briefing.threats.length > 0 ? (
        <ul className={styles.threats} aria-label={`Threats, ${title}`}>
          {briefing.threats.map((threat) => (
            <li key={threat.code}>
              <StatusLight tone={THREAT_TONE[threat.level]} label={threat.message} />
            </li>
          ))}
        </ul>
      ) : (
        <StatusLight tone="normal" label="No threat found in the weather" />
      )}
      <FigureList
        rows={[
          ['Runway', briefing.runway],
          ['Runway wind', formatRunwayWind(briefing.runwayWind)],
          [departure ? 'SID' : 'STAR', briefing.procedure],
          ['Approach', briefing.approach],
          ['Initial cruise', formatLevel(briefing.cruiseAltitudeFt)],
          ['Transition', formatTransition(briefing.transition)],
          ['Wind', metar ? formatWind(metar.wind) : null],
          ['Visibility', metar ? formatVisibility(metar) : null],
          ['Temp / dew', metar ? formatTemperature(metar) : null],
          ['QNH', metar ? formatPressure(metar) : null],
          [
            'Elevation',
            briefing.elevationFt === null
              ? null
              : formatLength(ftToM(briefing.elevationFt), lengthUnit),
          ],
          [
            departure ? 'Takeoff fuel' : 'Landing fuel',
            briefing.fuelKg === null ? null : formatMass(briefing.fuelKg, massUnit),
          ],
          [
            'Alternate',
            briefing.alternate
              ? `${briefing.alternate.icao}${briefing.alternate.flightCategory ? ` (${briefing.alternate.flightCategory})` : ''}`
              : null,
          ],
        ]}
      />
      {metar ? <p className={efb.raw}>{metar.raw}</p> : null}
      {briefing.taf ? <p className={efb.raw}>{briefing.taf}</p> : null}
      {briefing.runwayWind ? (
        <Caption1 className={styles.note}>
          Runway wind uses the runway number as its heading: approximate.
        </Caption1>
      ) : null}
    </article>
  );
}
