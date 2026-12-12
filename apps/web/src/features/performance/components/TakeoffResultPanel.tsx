import { mergeClasses } from '@fluentui/react-components';
import type { ReactNode } from 'react';
import type { TakeoffResultDto } from '@remote-cockpit/shared';
import type { TakeoffDraft } from '../models/performance-draft';
import { formatSigned, formatWind, inputsLine, type Computation } from '../models/performance-view';
import type { FlapsThs } from '../models/flaps-ths';
import { FlapsThsLine } from './FlapsThsLine';
import { Facts, PrimaryReadouts, StatusLine, Warnings } from './Readouts';
import { usePerformanceStyles } from './styles';
import { takeoffReadouts, takeoffStatus } from '../models/result-summary';
import { Card } from '../../../shared/components/Card';
import { UnitSwitch } from '../../../shared/components/UnitSwitch';
import { formatMass } from '../../../shared/format/units';
import { usePreferencesStore } from '../../../shared/state/preferences-store';

export interface TakeoffResultPanelProps {
  readonly computation: Computation<TakeoffResultDto>;
  readonly draft: TakeoffDraft;
  /** The MCDU FLAPS/THS entry for the selected flaps and the takeoff CG. */
  readonly flapsThs: FlapsThs;
  /** Sets the FLAPS lever and the pitch trim in the aircraft. */
  readonly flapsThsAction?: ReactNode;
}

/** FLEX, V-speeds and distances of the entries (FR-OPS-04/06). Presentational. */
export function TakeoffResultPanel({
  computation,
  draft,
  flapsThs,
  flapsThsAction,
}: TakeoffResultPanelProps) {
  const perf = usePerformanceStyles();
  const lengthUnit = usePreferencesStore((state) => state.lengthUnit);
  return (
    <Card
      id="takeoff-result-title"
      icon="takeoff"
      title={<>TAKEOFF · CONF {draft.conf}</>}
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
        {computation.kind === 'noData' && <p>No takeoff performance data for this aircraft.</p>}
        {computation.kind === 'result' && (
          <p
            role="status"
            aria-label={`Takeoff ${computation.result.possible ? 'possible' : 'not possible'}`}
            className={mergeClasses(
              perf.mono,
              computation.result.possible ? perf.ok : perf.exceeded,
            )}
          >
            {computation.result.possible ? '✓ ' : '✕ '}
            {takeoffStatus(computation.result)}
          </p>
        )}
      </StatusLine>
      {computation.kind === 'result' && <TakeoffResult result={computation.result} />}
      <FlapsThsLine flapsThs={flapsThs} action={flapsThsAction} />
      <p className={perf.muted}>Computed for: {inputsLine(draft, lengthUnit)}</p>
    </Card>
  );
}

function TakeoffResult({ result }: { readonly result: TakeoffResultDto }) {
  const massUnit = usePreferencesStore((state) => state.massUnit);
  return (
    <>
      <PrimaryReadouts items={takeoffReadouts(result)} />
      <Facts
        items={[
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
