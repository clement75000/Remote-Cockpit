import { mergeClasses } from '@fluentui/react-components';
import { SwitchSelector } from '@remote-cockpit/ui';
import type { AntiIce, TakeoffConf } from '@remote-cockpit/performance';
import { useDeferredValue, useMemo } from 'react';
import { useAircraftIdentity } from '../../../shared/api/use-telemetry-queries';
import { useFlightEnd } from '../hooks/use-flight-end';
import { useTakeoffCg } from '../hooks/use-takeoff-cg';
import { flapsThs as flapsThsOf } from '../models/flaps-ths';
import { RUNWAY_FIELDS, WEIGHT_FIELD } from '../models/performance-draft';
import { ON_OFF_OPTIONS, takeoffComputation } from '../models/performance-view';
import { prefillFromFlight } from '../models/prefill';
import { usePerformanceStore } from '../state/performance-store';
import { EntriesPanel } from './EntriesPanel';
import { TakeoffResultPanel } from './TakeoffResultPanel';
import { RunwayMarginDiagram } from './RunwayMarginDiagram';
import { takeoffDiagram } from '../models/runway-diagram';
import { usePerformanceStyles } from './styles';
import { SpeedStrip } from './SpeedStrip';
import { SetFlapsThsButton } from './SetFlapsThsButton';
import { takeoffSummary } from '../models/result-summary';

const CONFS: readonly { value: TakeoffConf; label: string }[] = [
  { value: '1+F', label: '1+F' },
  { value: '2', label: '2' },
  { value: '3', label: '3' },
];
const ANTI_ICE: readonly { value: AntiIce; label: string }[] = [
  { value: 'off', label: 'OFF' },
  { value: 'engine', label: 'ENG' },
  { value: 'engineAndWing', label: 'ENG+WING' },
];

/**
 * Operations › Performance › Takeoff (FR-OPS-04/06): entries prefilled from the flight, FLEX,
 * V-speeds and FLAPS/THS computed locally on every change. The pilot enters them in the MCDU.
 */
export function TakeoffPage() {
  const perf = usePerformanceStyles();
  // Plan for the A32NX until an aircraft is detected.
  const aircraftType = useAircraftIdentity().data?.typeId ?? 'FBW_A32NX';
  const draft = usePerformanceStore((state) => state.takeoff);
  const sources = usePerformanceStore((state) => state.takeoffSources);
  const setTakeoff = usePerformanceStore((state) => state.setTakeoff);
  const resetTakeoff = usePerformanceStore((state) => state.resetTakeoff);
  const flight = useFlightEnd('departure');
  // The model runs in tens of milliseconds: typing stays responsive while it catches up.
  const settled = useDeferredValue(draft);
  const computation = useMemo(
    () => takeoffComputation(settled, aircraftType),
    [settled, aircraftType],
  );
  const summary = takeoffSummary(computation);
  const flapsThs = flapsThsOf(draft.conf, useTakeoffCg(), aircraftType);
  return (
    <>
      <SpeedStrip
        items={summary.readouts}
        status={summary.status}
        ok={summary.ok}
        flapsThs={flapsThs}
      />
      <div className={perf.page}>
        <div className={perf.column}>
          <EntriesPanel
            title="TAKEOFF ENTRIES"
            weight={WEIGHT_FIELD.takeoff}
            runwayFields={RUNWAY_FIELDS.takeoff}
            draft={draft}
            onChange={(patch) => {
              setTakeoff({ ...draft, ...patch });
            }}
            onFromFlight={
              flight
                ? () => {
                    const filled = prefillFromFlight(draft, flight);
                    setTakeoff(filled.draft, filled.sources);
                  }
                : null
            }
            fromFlightLabel={flight ? `FROM FLIGHT ${flight.icao}` : 'FROM FLIGHT'}
            onReset={resetTakeoff}
            sources={sources}
            choices={
              <>
                <SwitchSelector
                  label="CONF"
                  accessibleLabel="Takeoff flaps"
                  options={CONFS}
                  value={draft.conf}
                  onSelect={(conf) => {
                    setTakeoff({ ...draft, conf });
                  }}
                />
                <SwitchSelector
                  label="ANTI ICE"
                  accessibleLabel="Anti-ice"
                  options={ANTI_ICE}
                  value={draft.antiIce}
                  onSelect={(antiIce) => {
                    setTakeoff({ ...draft, antiIce });
                  }}
                />
                <SwitchSelector
                  label="PACKS"
                  accessibleLabel="Packs"
                  options={ON_OFF_OPTIONS}
                  value={draft.packs ? 'on' : 'off'}
                  onSelect={(value) => {
                    setTakeoff({ ...draft, packs: value === 'on' });
                  }}
                />
              </>
            }
          />
        </div>
        <div className={mergeClasses(perf.column, perf.result)}>
          <TakeoffResultPanel
            computation={computation}
            draft={settled}
            flapsThs={flapsThs}
            flapsThsAction={<SetFlapsThsButton flapsThs={flapsThs} />}
          />
          {computation.kind === 'result' && (
            <RunwayMarginDiagram
              diagram={takeoffDiagram(computation.result, settled.place)}
              place={settled.place}
            />
          )}
        </div>
      </div>
    </>
  );
}
