import { Body1, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import type { AirportBriefing } from '@remote-cockpit/domain';
import { StatusLight } from '@remote-cockpit/ui';
import { Card } from '../../../shared/components/Card';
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
import { FigureList } from './FigureList';
import { RawWeather } from './RawWeather';

const useStyles = makeStyles({
  /** The card's own width decides its layout (docs/architecture/17 §7). */
  body: { containerType: 'inline-size', minWidth: 0 },
  /** Wide cards: the briefing on the left, the raw weather beside it instead of under it. */
  columns: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    '@container (min-width: 720px)': {
      display: 'grid',
      gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
      columnGap: tokens.spacingHorizontalXL,
      alignItems: 'start',
    },
  },
  /** Groups of figures with air between them: the eye finds the group, then the line. */
  section: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM, minWidth: 0 },
  weather: { gap: tokens.spacingVerticalS },
  meta: { display: 'flex', gap: tokens.spacingHorizontalS, flexWrap: 'wrap', alignItems: 'center' },
  /** Where the weather comes from: written, outlined, at reading size. */
  source: {
    paddingInline: tokens.spacingHorizontalS,
    borderRadius: tokens.borderRadiusCircular,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    color: tokens.colorNeutralForeground2,
    fontSize: tokens.fontSizeBase300,
  },
  /** The threats are what the briefing is for: the largest line of the card. */
  threats: {
    listStyle: 'none',
    margin: 0,
    padding: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
  },
  threat: { fontSize: tokens.fontSizeBase400, lineHeight: tokens.lineHeightBase400 },
  category: { fontSize: tokens.fontSizeBase300 },
});

/** One briefing: threats first, then the items in the order they are briefed. */
export function BriefingCard({ briefing }: { readonly briefing: AirportBriefing }) {
  const styles = useStyles();
  const departure = briefing.kind === 'departure';
  const title = `${departure ? 'Departure' : 'Arrival'} ${briefing.icao}`;
  const id = `briefing-${briefing.kind}`;
  const metar = briefing.metar;
  const massUnit = usePreferencesStore((state) => state.massUnit);
  const lengthUnit = usePreferencesStore((state) => state.lengthUnit);
  return (
    <Card
      as="article"
      id={id}
      icon={departure ? 'takeoff' : 'landing'}
      title={title}
      titleStyle="sentence"
      actions={
        <>
          <UnitSwitch kind="mass" />
          <UnitSwitch kind="length" />
        </>
      }
    >
      <div className={styles.body}>
        <div className={styles.columns}>
          <div className={styles.section}>
            <div className={styles.meta}>
              {briefing.name ? <Body1>{briefing.name}</Body1> : null}
              <span className={styles.source}>{WEATHER_SOURCE_LABEL[briefing.weatherSource]}</span>
              {metar?.flightCategory ? (
                <StatusLight
                  tone={metar.flightCategory === 'VFR' ? 'normal' : 'caution'}
                  label={metar.flightCategory}
                  labelClassName={styles.category}
                />
              ) : null}
            </div>
            {briefing.threats.length > 0 ? (
              <ul className={styles.threats} aria-label={`Threats, ${title}`}>
                {briefing.threats.map((threat) => (
                  <li key={threat.code}>
                    <StatusLight
                      tone={THREAT_TONE[threat.level]}
                      label={threat.message}
                      labelClassName={styles.threat}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <StatusLight
                tone="normal"
                label="No threat found in the weather"
                labelClassName={styles.threat}
              />
            )}
            <FigureList
              title="Runway and procedure"
              rows={[
                ['Runway', briefing.runway],
                ['Runway wind', formatRunwayWind(briefing.runwayWind)],
                [departure ? 'SID' : 'STAR', briefing.procedure],
                ['Approach', briefing.approach],
              ]}
            />
            <FigureList
              title="Levels"
              rows={[
                ['Initial cruise', formatLevel(briefing.cruiseAltitudeFt)],
                ['Transition', formatTransition(briefing.transition)],
              ]}
            />
            <FigureList
              title="Weather"
              rows={[
                ['Wind', metar ? formatWind(metar.wind) : null],
                ['Visibility', metar ? formatVisibility(metar) : null],
                ['Temp / dew', metar ? formatTemperature(metar) : null],
                ['QNH', metar ? formatPressure(metar) : null],
              ]}
            />
            <FigureList
              title="Airport and fuel"
              rows={[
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
          </div>
          <div className={mergeClasses(styles.section, styles.weather)}>
            {metar ? <RawWeather label="METAR" text={metar.raw} /> : null}
            {briefing.taf ? <RawWeather label="TAF" text={briefing.taf} /> : null}
          </div>
        </div>
      </div>
    </Card>
  );
}
