import { useQueryClient } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { usePairingStore } from '../state/pairing-store';
import { captureEvent, nowIso } from '../diagnostics/client-capture';
import { ALWAYS_ON_CHANNELS, ON_DEMAND_CHANNELS, applyServerMessage } from './bridge';
import { trackChannelDemand } from './channel-demand';
import { TelemetryClient } from './telemetry-client';

const telemetryUrl = (): string =>
  `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/ws`;

/**
 * Keeps one telemetry WebSocket open while the device is paired. Sampled channels follow what is
 * on screen (`trackChannelDemand`). Renders its children as-is.
 */
export function TelemetryProvider({ children }: { readonly children: ReactNode }) {
  const queryClient = useQueryClient();
  const token = usePairingStore((state) => state.token);
  const clearPairing = usePairingStore((state) => state.clearPairing);

  useEffect(() => {
    if (!token) return;
    const client = new TelemetryClient({
      url: telemetryUrl(),
      token,
      channels: ALWAYS_ON_CHANNELS,
      onMessage: (message) => applyServerMessage(queryClient, message),
      onUnauthorized: clearPairing,
      onStatus: (state) => {
        captureEvent({ t: nowIso(), type: 'ws', state });
      },
    });
    const stopTracking = trackChannelDemand(queryClient.getQueryCache(), client, {
      channels: ON_DEMAND_CHANNELS,
    });
    client.start();
    return () => {
      stopTracking();
      client.stop();
    };
  }, [token, queryClient, clearPairing]);

  return <>{children}</>;
}
