import {
  Badge,
  Body1,
  Caption1,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import type { ReactNode } from 'react';
import { StatusLight, aviationVars } from '@remote-cockpit/ui';
import type { MetarReportDto } from '@remote-cockpit/shared';
import {
  CATEGORY_TONE,
  formatClouds,
  formatPressure,
  formatTemperature,
  formatVisibility,
  formatWind,
  metarAge,
} from '../models/metar-view';
import { IconTile } from '../../../shared/components/IconHeading';

const useStyles = makeStyles({
  card: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    padding: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusMedium,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground2,
    minWidth: 0,
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    flexWrap: 'wrap',
  },
  station: {
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
    fontSize: tokens.fontSizeBase500,
  },
  age: { marginInlineStart: 'auto', color: tokens.colorNeutralForeground3 },
  old: { color: aviationVars.avCaution },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'max-content minmax(0, 1fr)',
    columnGap: tokens.spacingHorizontalM,
    rowGap: tokens.spacingVerticalXXS,
    margin: 0,
  },
  term: { color: tokens.colorNeutralForeground3 },
  value: { margin: 0, fontFamily: tokens.fontFamilyMonospace, overflowWrap: 'anywhere' },
  raw: {
    margin: 0,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    color: tokens.colorNeutralForeground2,
    overflowWrap: 'anywhere',
  },
});

export interface MetarCardProps {
  readonly report: MetarReportDto;
  readonly now: number;
  /** Roles of the station in this flight (`DEP`, `ARR`, `ALTN`). */
  readonly roles?: readonly string[];
  /** Extra header content (remove button). */
  readonly actions?: ReactNode;
}

/** One station's METAR: flight category, decoded groups, the raw report always shown. */
export function MetarCard({ report, now, roles = [], actions }: MetarCardProps) {
  const styles = useStyles();
  const metar = report.metar;
  const age = metarAge(metar?.observedAt ?? null, now);
  const rows: [string, string | null][] = metar
    ? [
        ['Wind', formatWind(metar.wind)],
        ['Visibility', formatVisibility(metar)],
        ['Weather', metar.weather.length > 0 ? metar.weather.join(' ') : null],
        ['Clouds', formatClouds(metar)],
        ['Temp / dew', formatTemperature(metar)],
        ['QNH', formatPressure(metar)],
        ['Trend', metar.trend],
      ]
    : [];
  return (
    <article className={styles.card} aria-label={`METAR ${report.station}`}>
      <div className={styles.header}>
        <IconTile icon="weather" />
        <span className={styles.station}>{report.station}</span>
        {roles.map((role) => (
          <Badge key={role} appearance="outline" size="small">
            {role}
          </Badge>
        ))}
        {metar?.flightCategory ? (
          <StatusLight tone={CATEGORY_TONE[metar.flightCategory]} label={metar.flightCategory} />
        ) : null}
        {age ? (
          <Caption1 className={mergeClasses(styles.age, age.old && styles.old)}>
            {age.old ? `Old report: ${age.label}` : age.label}
          </Caption1>
        ) : null}
        {actions}
      </div>
      {report.raw === null ? (
        <Body1>No current METAR for this station.</Body1>
      ) : (
        <>
          {rows.length > 0 ? (
            <dl className={styles.grid}>
              {rows
                .filter((row): row is [string, string] => row[1] !== null)
                .map(([term, value]) => (
                  <div key={term} style={{ display: 'contents' }}>
                    <dt className={styles.term}>{term}</dt>
                    <dd className={styles.value}>{value}</dd>
                  </div>
                ))}
            </dl>
          ) : null}
          <p className={styles.raw}>{report.raw}</p>
        </>
      )}
    </article>
  );
}
