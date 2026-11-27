import {
  Body1,
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { useState } from 'react';
import { StatusLight, touchTarget } from '@remote-cockpit/ui';
import { useSimulatorConnection } from '../../../shared/api/use-telemetry-queries';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { Card } from '../../../shared/components/Card';

const useStyles = makeStyles({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalL,
    maxWidth: '960px',
  },
  facts: {
    display: 'grid',
    gridTemplateColumns: 'max-content minmax(0, 1fr)',
    columnGap: tokens.spacingHorizontalL,
    rowGap: tokens.spacingVerticalS,
    margin: 0,
  },
  term: { color: tokens.colorNeutralForeground3 },
  value: { margin: 0, fontFamily: tokens.fontFamilyMonospace, overflowWrap: 'anywhere' },
  button: { minHeight: touchTarget.standard, alignSelf: 'flex-start' },
});

/** Settings › Connections: the simulator link with its transports, and this device's pairing. */
export function ConnectionsPage() {
  const styles = useStyles();
  const connection = useSimulatorConnection();
  const deviceId = usePairingStore((state) => state.deviceId);
  const clearPairing = usePairingStore((state) => state.clearPairing);
  const confirmDestructive = usePreferencesStore((state) => state.confirmDestructive);
  const [confirming, setConfirming] = useState(false);
  const simulator = connection.data;

  return (
    <section className={styles.root} aria-labelledby="connections-title">
      <h2 id="connections-title">Connections</h2>
      <Card
        id="connections-sim-title"
        icon="connections"
        title="Simulator"
        titleStyle="sentence"
        headingLevel="h3"
        density="comfortable"
      >
        {connection.isError ? (
          <StatusLight tone="warning" label="Server offline" />
        ) : simulator ? (
          <dl className={styles.facts}>
            <dt className={styles.term}>Provider</dt>
            <dd className={styles.value}>{simulator.provider}</dd>
            <dt className={styles.term}>Link</dt>
            <dd className={styles.value}>{simulator.connection}</dd>
            <dt className={styles.term}>Simulator</dt>
            <dd className={styles.value}>{simulator.simulatorVersion ?? 'unknown'}</dd>
            {Object.entries(simulator.transports).map(([name, state]) => (
              <div key={name} style={{ display: 'contents' }}>
                <dt className={styles.term}>{name}</dt>
                <dd className={styles.value}>{String(state)}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <Body1>Contacting the Remote Cockpit server…</Body1>
        )}
      </Card>
      <Card
        id="connections-device-title"
        icon="device"
        title="This device"
        titleStyle="sentence"
        headingLevel="h3"
        density="comfortable"
      >
        <dl className={styles.facts}>
          <dt className={styles.term}>Device id</dt>
          <dd className={styles.value}>{deviceId ?? 'not paired'}</dd>
        </dl>
        <Button
          className={styles.button}
          disabled={deviceId === null}
          onClick={() => {
            if (confirmDestructive) setConfirming(true);
            else clearPairing();
          }}
        >
          Unpair this device…
        </Button>
      </Card>
      <Dialog
        open={confirming}
        onOpenChange={(_, data) => {
          setConfirming(data.open);
        }}
      >
        <DialogSurface>
          <DialogBody>
            <DialogTitle>Unpair this device?</DialogTitle>
            <DialogContent>
              The device forgets its token. You will need the pairing code shown on the simulator PC
              to connect again.
            </DialogContent>
            <DialogActions>
              <Button
                appearance="secondary"
                size="large"
                onClick={() => {
                  setConfirming(false);
                }}
              >
                Cancel
              </Button>
              <Button
                appearance="primary"
                size="large"
                onClick={() => {
                  setConfirming(false);
                  clearPairing();
                }}
              >
                Unpair
              </Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
    </section>
  );
}
