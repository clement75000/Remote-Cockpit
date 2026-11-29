import { makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';
import type { VerticalProfileDto } from '@remote-cockpit/shared';
import {
  formatAltitudeConstraint,
  formatLevel,
  pointDistanceView,
  referenceSourceLabel,
} from '../models/vnav-view';

export interface ConstraintTableProps {
  readonly profile: VerticalProfileDto;
  /** The aircraft along the plan, or `null` without a live position. */
  readonly aircraftDistanceFromOriginNm: number | null;
}

const useStyles = makeStyles({
  table: { width: '100%', borderCollapse: 'collapse', fontFamily: tokens.fontFamilyMonospace },
  th: {
    textAlign: 'left',
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalS}`,
    color: tokens.colorNeutralForeground3,
    fontWeight: tokens.fontWeightSemibold,
  },
  td: {
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalS}`,
    borderTop: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
  },
  caution: { color: aviationVars.avCaution },
});

/** The plan source's own T/D (`FMS T/D`), beside the computed one, so both can be compared. */
function referenceTodRows(profile: VerticalProfileDto) {
  const ref = profile.reference;
  const at = ref?.todDistanceFromOriginNm ?? null;
  if (!ref || at === null) return [];
  return [
    {
      key: 'reference-tod',
      at,
      ident: `${referenceSourceLabel(ref.source)} T/D`,
      constraint: '',
      predicted: formatLevel(profile.cruiseAltitudeFt),
      met: true,
    },
  ];
}

/** TOC/TOD/BOD and every altitude constraint, with the predicted altitude (amber if missed). */
export function ConstraintTable({ profile, aircraftDistanceFromOriginNm }: ConstraintTableProps) {
  const styles = useStyles();
  const distance = pointDistanceView(aircraftDistanceFromOriginNm);
  const rows = [
    ...[profile.toc, profile.tod, profile.bod].map((m) => ({
      key: m.kind,
      at: m.distanceFromOriginNm,
      ident: m.kind === 'toc' ? 'T/C' : m.kind === 'tod' ? 'T/D' : 'BOD',
      constraint: '',
      predicted: formatLevel(m.altitudeFt),
      met: true,
    })),
    ...profile.constraints.map((c) => ({
      key: `${String(c.legIndex)}-${c.constraint.kind}`,
      at: c.distanceFromOriginNm,
      ident: c.ident,
      constraint: formatAltitudeConstraint(c.constraint),
      predicted: formatLevel(c.predictedAltitudeFt),
      met: c.met,
    })),
    ...referenceTodRows(profile),
  ].sort((a, b) => a.at - b.at);
  return (
    <table className={styles.table} aria-label="Vertical profile points and constraints">
      <thead>
        <tr>
          <th className={styles.th} scope="col">
            WPT
          </th>
          <th className={styles.th} scope="col">
            {distance.header}
          </th>
          <th className={styles.th} scope="col">
            CSTR
          </th>
          <th className={styles.th} scope="col">
            PRED
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            <td className={styles.td}>{row.ident}</td>
            <td className={styles.td}>{distance.format(row.at)}</td>
            <td className={styles.td}>{row.constraint}</td>
            <td className={row.met ? styles.td : `${styles.td} ${styles.caution}`}>
              {row.predicted}
              {row.met ? '' : ' MISSED'}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
