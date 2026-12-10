import { mergeClasses } from '@fluentui/react-components';
import { SwitchSelector } from '@remote-cockpit/ui';
import { LANDING_BRAKINGS, type LandingConf } from '@remote-cockpit/performance';
import { useDeferredValue, useMemo } from 'react';
import { useAircraftIdentity } from '../../../shared/api/use-telemetry-queries';
import { useFlightEnd } from '../hooks/use-flight-end';
import { RUNWAY_FIELDS, WEIGHT_FIELD } from '../models/performance-draft';
import { BRAKING_LABELS, ON_OFF_OPTIONS, landingComputation } from '../models/performance-view';
import { prefillFromFlight } from '../models/prefill';
import { usePerformanceStore } from '../state/performance-store';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { EntriesPanel } from './EntriesPanel';
import { LandingResultPanel } from './LandingResultPanel';
import { RunwayMarginDiagram } from './RunwayMarginDiagram';
import { landingDiagram } from '../models/runway-diagram';
import { usePerformanceStyles } from './styles';
import { SpeedStrip } from './SpeedStrip';
import { landingSummary } from '../models/result-summary';

const CONFS: readonly { value: LandingConf; label: string }[] = [
  { value: '3', label: '3' },
  { value: 'FULL', label: 'FULL' },
];
const BRAKINGS = LANDING_BRAKINGS.map((value) => ({ value, label: BRAKING_LABELS[value] }));

/**
 * Operations › Performance › Landing (FR-OPS-05/06): VLS, VAPP and the landing distance for
 * every flap and braking, prefilled from the arrival.
 */
export function LandingPage() {
  const perf = usePerformanceStyles();
  const aircraftType = useAircraftIdentity().data?.typeId ?? 'FBW_A32NX';
  const draft = usePerformanceStore((state) => state.landing);
  const sources = usePerformanceStore((state) => state.landingSources);
  const setLanding = usePerformanceStore((state) => state.setLanding);
  const resetLanding = usePerformanceStore((state) => state.resetLanding);
  const flight = useFlightEnd('arrival');
  const unit = usePreferencesStore((state) => state.lengthUnit);
  const settled = useDeferredValue(draft);
  const computation = useMemo(
    () => landingComputation(settled, aircraftType),
    [settled, aircraftType],
  );
  const summary = landingSummary(computation, unit);
  return (
    <>
      <SpeedStrip items={summary.readouts} status={summary.status} ok={summary.ok} />
      <div className={perf.page}>
        <div className={perf.column}>
          <EntriesPanel
            title="LANDING ENTRIES"
            weight={WEIGHT_FIELD.landing}
            runwayFields={RUNWAY_FIELDS.landing}
            draft={draft}
            onChange={(patch) => {
              setLanding({ ...draft, ...patch });
            }}
            onFromFlight={
              flight
                ? () => {
                    const filled = prefillFromFlight(draft, flight);
                    setLanding(filled.draft, filled.sources);
                  }
                : null
            }
            fromFlightLabel={flight ? `FROM FLIGHT ${flight.icao}` : 'FROM FLIGHT'}
            onReset={resetLanding}
            sources={sources}
            choices={
              <>
                <SwitchSelector
                  label="CONF"
                  accessibleLabel="Landing flaps"
                  options={CONFS}
                  value={draft.conf}
                  onSelect={(conf) => {
                    setLanding({ ...draft, conf });
                  }}
                />
                <SwitchSelector
                  label="BRAKING"
                  accessibleLabel="Braking"
                  options={BRAKINGS}
                  value={draft.braking}
                  onSelect={(braking) => {
                    setLanding({ ...draft, braking });
                  }}
                />
                <SwitchSelector
                  label="REVERSERS"
                  accessibleLabel="Reversers"
                  options={ON_OFF_OPTIONS}
                  value={draft.reversers ? 'on' : 'off'}
                  onSelect={(value) => {
                    setLanding({ ...draft, reversers: value === 'on' });
                  }}
                />
              </>
            }
          />
        </div>
        <div className={mergeClasses(perf.column, perf.result)}>
          <LandingResultPanel computation={computation} draft={settled} />
          {computation.kind === 'result' && (
            <RunwayMarginDiagram
              diagram={landingDiagram(computation.result, settled.place)}
              place={settled.place}
            />
          )}
        </div>
      </div>
    </>
  );
}
