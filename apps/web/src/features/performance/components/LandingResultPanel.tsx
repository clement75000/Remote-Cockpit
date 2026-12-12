import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { LANDING_BRAKINGS, LANDING_CONFS } from '@remote-cockpit/performance';
import { aviationVars } from '@remote-cockpit/ui';
import type { LandingResultDto } from '@remote-cockpit/shared';
import type { LandingDraft } from '../models/performance-draft';
import {
  BRAKING_LABELS,
  formatMeters,
  formatSigned,
  formatWind,
  inputsLine,
  type Computation,
} from '../models/performance-view';
import { Facts, PrimaryReadouts, StatusLine, Warnings } from './Readouts';
import { usePerformanceStyles } from './styles';
import { landingReadouts, landingStatus } from '../models/result-summary';
import { Card } from '../../../shared/components/Card';
import { UnitSwitch } from '../../../shared/components/UnitSwitch';
import { usePreferencesStore } from '../../../shared/state/preferences-store';

const useStyles = makeStyles({
  table: { borderCollapse: 'collapse', width: '100%' },
  cell: {
    padding: tokens.spacingVerticalXS,
    textAlign: 'right',
    borderBottom: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
  },
  head: { textAlign: 'right', padding: tokens.spacingVerticalXS },
  selected: { outline: `2px solid ${aviationVars.avSelected}`, outlineOffset: '-2px' },
  caption: { textAlign: 'left', captionSide: 'top' },
});

export interface LandingResultPanelProps {
  readonly computation: Computation<LandingResultDto>;
  readonly draft: LandingDraft;
}

/** VLS, VAPP and the landing distance for every flap and braking (FR-OPS-05/06). */
export function LandingResultPanel({ computation, draft }: LandingResultPanelProps) {
  const perf = usePerformanceStyles();
  const lengthUnit = usePreferencesStore((state) => state.lengthUnit);
  return (
    <Card
      id="landing-result-title"
      icon="landing"
      title={
        <>
          LANDING · CONF {draft.conf} · {BRAKING_LABELS[draft.braking]}
        </>
      }
      density="regular"
      titleWraps
      actions={
        <>
          <UnitSwitch kind="mass" />
          <UnitSwitch kind="length" />
        </>
      }
    >
      <StatusLine>
        {computation.kind === 'invalid' && <p className={perf.caution}>{computation.message}</p>}
        {computation.kind === 'noData' && <p>No landing performance data for this aircraft.</p>}
        {computation.kind === 'result' && (
          <p
            role="status"
            aria-label={`Landing ${computation.result.possible ? 'within' : 'beyond'} the runway`}
            className={mergeClasses(
              perf.mono,
              computation.result.possible ? perf.ok : perf.exceeded,
            )}
          >
            {computation.result.possible ? '✓ ' : '✕ '}
            {landingStatus(computation.result)}
          </p>
        )}
      </StatusLine>
      {computation.kind === 'result' && <LandingResult result={computation.result} />}
      <p className={perf.muted}>Computed for: {inputsLine(draft, lengthUnit)}</p>
    </Card>
  );
}

function LandingResult({ result }: { readonly result: LandingResultDto }) {
  const styles = useStyles();
  const perf = usePerformanceStyles();
  const unit = usePreferencesStore((state) => state.lengthUnit);
  const { selected } = result;
  return (
    <>
      <PrimaryReadouts items={landingReadouts(result, unit)} />
      <Facts
        items={[
          { label: 'WIND', value: formatWind(result.headwindKt, result.crosswindKt) },
          {
            label: 'PRESS ALT',
            value: `${String(result.pressureAltitudeFt)} ft · ISA ${formatSigned(result.isaDeviationC, '°C')}`,
          },
        ]}
      />
      <table className={styles.table}>
        <caption className={mergeClasses(styles.caption, perf.label)}>
          LANDING DISTANCE REQUIRED (ACTUAL × 1.15)
        </caption>
        <thead>
          <tr>
            <th scope="col" className={mergeClasses(styles.head, perf.label)}>
              CONF
            </th>
            {LANDING_BRAKINGS.map((braking) => (
              <th key={braking} scope="col" className={mergeClasses(styles.head, perf.label)}>
                {BRAKING_LABELS[braking]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {LANDING_CONFS.map((conf) => (
            <tr key={conf}>
              <th scope="row" className={mergeClasses(styles.head, perf.label)}>
                {conf}
              </th>
              {LANDING_BRAKINGS.map((braking) => {
                const row = result.table.find((r) => r.conf === conf && r.braking === braking);
                const isSelected = conf === selected.conf && braking === selected.braking;
                return (
                  <td
                    key={braking}
                    className={mergeClasses(styles.cell, perf.mono, isSelected && styles.selected)}
                    aria-current={isSelected ? 'true' : undefined}
                  >
                    {row ? formatMeters(row.requiredM, unit) : '—'}{' '}
                    <span className={row?.fits ? perf.ok : perf.exceeded}>
                      {row?.fits ? 'OK' : 'LONG'}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <Warnings messages={result.warnings.map((warning) => warning.message)} />
    </>
  );
}
