import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { visuallyHidden } from '@remote-cockpit/ui';
import { formatMeters, formatSigned } from '../models/performance-view';
import type { RunwayDiagram } from '../models/runway-diagram';
import { RunwayDrawing } from './RunwayDrawing';
import { usePerformanceStyles } from './styles';
import { Card } from '../../../shared/components/Card';
import { UnitSwitch } from '../../../shared/components/UnitSwitch';
import { lengthFromM } from '../../../shared/format/units';
import { usePreferencesStore } from '../../../shared/state/preferences-store';

const useStyles = makeStyles({
  /** The answer first: how much runway is left, and what limits it. */
  headline: {
    display: 'flex',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    columnGap: tokens.spacingHorizontalM,
  },
  margin: {
    fontSize: tokens.fontSizeHero700,
    lineHeight: tokens.lineHeightHero700,
    fontWeight: tokens.fontWeightBold,
  },
  table: { borderCollapse: 'collapse', width: '100%' },
  cell: {
    padding: `${tokens.spacingVerticalXXS} ${tokens.spacingHorizontalXS}`,
    textAlign: 'right',
    whiteSpace: 'nowrap',
    borderBottom: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
  },
  head: { textAlign: 'left', paddingInlineStart: 0 },
  hidden: visuallyHidden,
});

export interface RunwayMarginDiagramProps {
  readonly diagram: RunwayDiagram;
  /** What the entries describe, e.g. "LFPG 27L". */
  readonly place: string | null;
}

/**
 * A top-down runway with the distances required against those declared (issue #115): the
 * aircraft, liftoff or touchdown, thresholds, stopway and clearway, and the margin. Presentational.
 */
export function RunwayMarginDiagram({ diagram, place }: RunwayMarginDiagramProps) {
  const styles = useStyles();
  const perf = usePerformanceStyles();
  const unit = usePreferencesStore((state) => state.lengthUnit);
  const title = diagram.mode === 'takeoff' ? 'TAKEOFF RUNWAY' : 'LANDING RUNWAY';
  const limiting = diagram.limiting === null ? undefined : diagram.bars[diagram.limiting];
  const marginOk = diagram.margin >= 0;
  return (
    <Card
      id={`runway-diagram-${diagram.mode}-title`}
      icon="airport"
      title={
        <>
          {title}
          {place ? ` · ${place}` : ''}
        </>
      }
      density="comfortable"
      actions={<UnitSwitch kind="length" />}
    >
      <div className={styles.headline}>
        <span className={perf.label}>MARGIN</span>
        <span
          className={mergeClasses(styles.margin, perf.mono, marginOk ? perf.ok : perf.exceeded)}
        >
          {formatSigned(lengthFromM(diagram.margin, unit), unit)}
        </span>
        {limiting && (
          <span className={perf.muted}>
            {marginOk ? 'least left' : 'short'} on {limiting.label} / {limiting.availableLabel}
          </span>
        )}
      </div>
      <RunwayDrawing diagram={diagram} unit={unit} />
      <table className={mergeClasses(styles.table, perf.mono)} aria-label={`${title} distances`}>
        <thead>
          <tr>
            <th scope="col" className={mergeClasses(styles.cell, styles.head, perf.label)}>
              <span className={styles.hidden}>DISTANCE</span>
            </th>
            <th scope="col" className={mergeClasses(styles.cell, perf.label)}>
              REQUIRED
            </th>
            <th scope="col" className={mergeClasses(styles.cell, perf.label)}>
              AVAILABLE
            </th>
            <th scope="col" className={mergeClasses(styles.cell, perf.label)}>
              <span className={styles.hidden}>STATUS</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {diagram.bars.map((bar) => (
            <tr key={bar.label}>
              <th scope="row" className={mergeClasses(styles.cell, styles.head, perf.label)}>
                {bar.label}
              </th>
              <td className={styles.cell}>
                {bar.required === null ? '—' : formatMeters(bar.required, unit)}
              </td>
              <td className={styles.cell}>
                {bar.availableLabel} {formatMeters(bar.available, unit)}
              </td>
              <td className={mergeClasses(styles.cell, bar.within ? perf.ok : perf.exceeded)}>
                {bar.within ? 'OK' : 'LONG'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={perf.muted}>{legendOf(diagram)}</p>
    </Card>
  );
}

function legendOf(diagram: RunwayDiagram): string {
  const start =
    diagram.mode === 'takeoff' ? 'Brake release at the bottom' : 'Approach from the bottom';
  return `${start} · column: required · tick: available · bracket: margin.`;
}
