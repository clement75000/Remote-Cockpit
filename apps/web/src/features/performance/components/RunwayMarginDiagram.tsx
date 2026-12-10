import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { formatMeters, formatSigned } from '../models/performance-view';
import type { RunwayDiagram } from '../models/runway-diagram';
import { RunwayDrawing } from './RunwayDrawing';
import { usePerformanceStyles } from './styles';
import { Card } from '../../../shared/components/Card';
import { UnitSwitch } from '../../../shared/components/UnitSwitch';
import { lengthFromM } from '../../../shared/format/units';
import { usePreferencesStore } from '../../../shared/state/preferences-store';

const useStyles = makeStyles({
  list: {
    listStyle: 'none',
    margin: 0,
    padding: 0,
    display: 'grid',
    rowGap: tokens.spacingVerticalXXS,
  },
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
      <RunwayDrawing diagram={diagram} />
      <ul className={mergeClasses(styles.list, perf.mono)} aria-label={`${title} distances`}>
        {diagram.bars.map((bar) => (
          <li key={bar.label}>
            {bar.label} {bar.required === null ? '—' : formatMeters(bar.required, unit)} /{' '}
            {bar.availableLabel} {formatMeters(bar.available, unit)}{' '}
            <span className={bar.within ? perf.ok : perf.exceeded}>
              {bar.within ? 'WITHIN' : 'EXCEEDS'}
            </span>
          </li>
        ))}
        <li>
          MARGIN{' '}
          <span className={diagram.margin >= 0 ? perf.ok : perf.exceeded}>
            {formatSigned(lengthFromM(diagram.margin, unit), unit)}
          </span>
        </li>
      </ul>
      <p className={perf.muted}>{legendOf(diagram)}</p>
    </Card>
  );
}

function legendOf(diagram: RunwayDiagram): string {
  const kinds = new Set(diagram.areas.map((area) => area.kind));
  const parts = [
    diagram.mode === 'takeoff'
      ? 'Aircraft at brake release, triangle at liftoff (all engines)'
      : 'Aircraft on approach, bar at the threshold, triangle at touchdown',
    'tick: distance available',
    ...(kinds.has('stopway') ? ['dashed beside: stopway'] : []),
    ...(kinds.has('clearway') ? ['dashed around: clearway'] : []),
    ...(kinds.has('displaced') ? ['light: displaced threshold'] : []),
  ];
  return `${parts.join(' · ')}.`;
}
