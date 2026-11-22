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
import { Facts, PrimaryReadouts, Warnings } from './Readouts';
import { usePerformanceStyles } from './styles';
import { IconHeading } from '../../../shared/components/IconHeading';
import { UnitSwitch } from '../../../shared/components/UnitSwitch';
import { lengthFromM } from '../../../shared/format/units';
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
    <section className={perf.panel} aria-label="Landing performance">
      <div className={perf.header}>
        <IconHeading icon="landing" className={perf.panelTitle}>
          LANDING · CONF {draft.conf} · {BRAKING_LABELS[draft.braking]}
        </IconHeading>
        <div className={perf.switches}>
          <UnitSwitch kind="mass" />
          <UnitSwitch kind="length" />
        </div>
      </div>
      <p className={perf.simOnly} role="note">
        SIMULATION USE ONLY · ADVISORY
      </p>
      {computation.kind === 'invalid' && <p className={perf.caution}>{computation.message}</p>}
      {computation.kind === 'noData' && <p>No landing performance data for this aircraft.</p>}
      {computation.kind === 'result' && <LandingResult result={computation.result} />}
      <p className={perf.muted}>Computed for: {inputsLine(draft, lengthUnit)}</p>
    </section>
  );
}

function LandingResult({ result }: { readonly result: LandingResultDto }) {
  const styles = useStyles();
  const perf = usePerformanceStyles();
  const unit = usePreferencesStore((state) => state.lengthUnit);
  const { selected } = result;
  const lda = result.inputs.runway.lengthM;
  return (
    <>
      <p
        role="status"
        aria-label={`Landing ${result.possible ? 'within' : 'beyond'} the runway`}
        className={mergeClasses(perf.mono, result.possible ? perf.ok : perf.exceeded)}
      >
        {result.possible ? 'LANDING DISTANCE OK' : 'LANDING DISTANCE EXCEEDS LDA'}
      </p>
      <PrimaryReadouts
        items={[
          { label: 'VLS', value: String(selected.vlsKt) },
          { label: 'VAPP', value: String(selected.vappKt) },
          { label: `LDR ${unit}`, value: String(lengthFromM(selected.requiredM, unit)) },
        ]}
      />
      <Facts
        items={[
          {
            label: 'LDR',
            value: `${formatMeters(selected.requiredM, unit)} / LDA ${formatMeters(lda, unit)}`,
          },
          { label: 'ACTUAL', value: `${formatMeters(selected.distanceM, unit)} (unfactored)` },
          { label: 'MARGIN', value: formatSigned(lengthFromM(result.marginM, unit), unit) },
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
