import { mergeClasses } from '@fluentui/react-components';
import type { TakeoffResultDto } from '@remote-cockpit/shared';
import type { TakeoffDraft } from '../models/performance-draft';
import {
  formatMeters,
  formatSigned,
  formatWind,
  inputsLine,
  type Computation,
} from '../models/performance-view';
import { Facts, PrimaryReadouts, Warnings } from './Readouts';
import { usePerformanceStyles } from './styles';
import { IconHeading } from '../../../shared/components/IconHeading';

export interface TakeoffResultPanelProps {
  readonly computation: Computation<TakeoffResultDto>;
  readonly draft: TakeoffDraft;
}

/** FLEX, V-speeds and distances of the entries (FR-OPS-04/06). Presentational. */
export function TakeoffResultPanel({ computation, draft }: TakeoffResultPanelProps) {
  const perf = usePerformanceStyles();
  return (
    <section className={perf.panel} aria-label="Takeoff performance">
      <IconHeading icon="takeoff" className={perf.panelTitle}>
        TAKEOFF · CONF {draft.conf}
      </IconHeading>
      <p className={perf.simOnly} role="note">
        SIMULATION USE ONLY · ADVISORY
      </p>
      {computation.kind === 'invalid' && <p className={perf.caution}>{computation.message}</p>}
      {computation.kind === 'noData' && <p>No takeoff performance data for this aircraft.</p>}
      {computation.kind === 'result' && <TakeoffResult result={computation.result} />}
      <p className={perf.muted}>Computed for: {inputsLine(draft)}</p>
    </section>
  );
}

function TakeoffResult({ result }: { readonly result: TakeoffResultDto }) {
  const perf = usePerformanceStyles();
  return (
    <>
      <p
        role="status"
        aria-label={`Takeoff ${result.possible ? 'possible' : 'not possible'}`}
        className={mergeClasses(perf.mono, result.possible ? perf.ok : perf.exceeded)}
      >
        {result.possible ? 'TAKEOFF POSSIBLE' : 'TAKEOFF NOT POSSIBLE'}
      </p>
      <PrimaryReadouts
        items={[
          { label: result.thrust, value: result.flexC === null ? 'TOGA' : String(result.flexC) },
          { label: 'V1', value: String(result.v1Kt) },
          { label: 'VR', value: String(result.vrKt) },
          { label: 'V2', value: String(result.v2Kt) },
        ]}
      />
      <Facts
        items={[
          {
            label: 'TODR',
            value: `${formatMeters(result.todrM)} / TORA ${String(result.inputs.runway.lengthM)} m`,
          },
          { label: 'ASDR', value: formatMeters(result.asdrM) },
          { label: 'MARGIN', value: formatSigned(result.marginM, 'm') },
          {
            label: 'THRUST',
            value:
              result.thrust === 'FLEX'
                ? `−${(result.thrustReduction * 100).toFixed(0)} % from TOGA`
                : 'TOGA',
          },
          {
            label: '2ND SEG',
            value: `${(result.secondSegmentGradient * 100).toFixed(1)} % (min 2.4 %)`,
          },
          ...(result.limitWeightKg !== null
            ? [
                {
                  label: 'LIMIT TOW',
                  value: `${(result.limitWeightKg / 1000).toFixed(1)} t (TOGA)`,
                },
              ]
            : []),
          { label: 'WIND', value: formatWind(result.headwindKt, result.crosswindKt) },
          {
            label: 'PRESS ALT',
            value: `${String(result.pressureAltitudeFt)} ft · ISA ${formatSigned(result.isaDeviationC, '°C')}`,
          },
        ]}
      />
      <Warnings messages={result.warnings.map((warning) => warning.message)} />
    </>
  );
}
