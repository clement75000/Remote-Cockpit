import { ValueReadout } from '@remote-cockpit/ui';
import { useCommandLog } from '../hooks/use-cockpit';
import { AircraftStatusPanel } from './AircraftStatusPanel';
import { useControlStyles } from './control-styles';
import { Card } from '../../../shared/components/Card';

const ms = (value: number | null | undefined) => (value == null ? null : String(Math.round(value)));

/** Flight Deck › Status: live flight data and the health of the command link (exit: p95 < 150 ms). */
export function StatusPage() {
  const control = useControlStyles();
  const latency = useCommandLog().data?.latency;
  return (
    <div className={control.page}>
      <AircraftStatusPanel />
      <Card
        id="command-link-title"
        icon="roundTrip"
        title="COMMAND ROUND TRIP"
        density="comfortable"
      >
        <div className={control.row}>
          <ValueReadout
            label="P50"
            accessibleLabel="Median round trip"
            value={ms(latency?.p50Ms)}
            unit="ms"
            accessibleUnit="milliseconds"
          />
          <ValueReadout
            label="P95"
            accessibleLabel="95th percentile round trip"
            value={ms(latency?.p95Ms)}
            unit="ms"
            accessibleUnit="milliseconds"
          />
          <ValueReadout
            label="MAX"
            accessibleLabel="Slowest round trip"
            value={ms(latency?.maxMs)}
            unit="ms"
            accessibleUnit="milliseconds"
          />
        </div>
        <p className={control.notice}>
          Command sent → aircraft read-back, over the last {String(latency?.samples ?? 0)} confirmed
          commands.
        </p>
      </Card>
    </div>
  );
}
