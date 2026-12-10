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
import type { FlapsThs } from '../models/flaps-ths';
import { FlapsThsLine } from './FlapsThsLine';
import { Facts, PrimaryReadouts, Warnings } from './Readouts';
import { usePerformanceStyles } from './styles';
import { Card } from '../../../shared/components/Card';
import { UnitSwitch } from '../../../shared/components/UnitSwitch';
import { formatMass, lengthFromM } from '../../../shared/format/units';
import { usePreferencesStore } from '../../../shared/state/preferences-store';

export interface TakeoffResultPanelProps {
  readonly computation: Computation<TakeoffResultDto>;
  readonly draft: TakeoffDraft;
  /** The MCDU FLAPS/THS entry for the selected flaps and the takeoff CG. */
  readonly flapsThs: FlapsThs;
}

/** FLEX, V-speeds and distances of the entries (FR-OPS-04/06). Presentational. */
export function TakeoffResultPanel({ computation, draft, flapsThs }: TakeoffResultPanelProps) {
  const perf = usePerformanceStyles();
  const lengthUnit = usePreferencesStore((state) => state.lengthUnit);
  return (
    <Card
      id="takeoff-result-title"
      icon="takeoff"
      title={<>TAKEOFF · CONF {draft.conf}</>}
      density="comfortable"
      actions={
        <>
          <UnitSwitch kind="mass" />
          <UnitSwitch kind="length" />
        </>
      }
    >
      <p className={perf.simOnly} role="note">
        SIMULATION USE ONLY · ADVISORY
      </p>
      {computation.kind === 'invalid' && <p className={perf.caution}>{computation.message}</p>}
      {computation.kind === 'noData' && <p>No takeoff performance data for this aircraft.</p>}
      {computation.kind === 'result' && <TakeoffResult result={computation.result} />}
      <FlapsThsLine flapsThs={flapsThs} />
      <p className={perf.muted}>Computed for: {inputsLine(draft, lengthUnit)}</p>
    </Card>
  );
}

function TakeoffResult({ result }: { readonly result: TakeoffResultDto }) {
  const perf = usePerformanceStyles();
  const massUnit = usePreferencesStore((state) => state.massUnit);
  const unit = usePreferencesStore((state) => state.lengthUnit);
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
            value: `${formatMeters(result.todrM, unit)} / TODA ${formatMeters(result.todaM, unit)}`,
          },
          {
            label: 'ASDR',
            value: `${formatMeters(result.asdrM, unit)} / ASDA ${formatMeters(result.asdaM, unit)}`,
          },
          {
            label: 'TORR',
            value: `${formatMeters(result.torrM, unit)} / TORA ${formatMeters(result.inputs.runway.lengthM, unit)}`,
          },
          { label: 'MARGIN', value: formatSigned(lengthFromM(result.marginM, unit), unit) },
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
                  value: `${formatMass(result.limitWeightKg, massUnit)} (TOGA)`,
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
