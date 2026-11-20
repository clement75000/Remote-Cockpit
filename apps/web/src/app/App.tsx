import { RouterProvider, type createBrowserRouter } from 'react-router';
import { TelemetryProvider } from '../shared/telemetry/TelemetryProvider';
import { PairingGate } from './pairing/PairingGate';

export interface AppProps {
  readonly router: ReturnType<typeof createBrowserRouter>;
  /** Tests disable the telemetry WebSocket. */
  readonly telemetry?: boolean;
}

/** Pairing first, then the live telemetry link, then the routed workspaces. */
export function App({ router, telemetry = true }: AppProps) {
  const routed = <RouterProvider router={router} />;
  return (
    <PairingGate>
      {telemetry ? <TelemetryProvider>{routed}</TelemetryProvider> : routed}
    </PairingGate>
  );
}
