import { useEffect } from 'react';
import { useAlertStore } from '../../alerts';
import type { TaxiAlertView } from '../models/taxi-alerts';

/**
 * Mirrors the taxi alerts into the global alert log (strip counter, Home, history). The changing
 * distances stay on the map: the log keeps the stable wording only, so it changes only when an
 * alert starts or ends.
 */
export function useTaxiAlertSync(alerts: readonly TaxiAlertView[]): void {
  const sync = useAlertStore((state) => state.sync);
  useEffect(() => {
    sync(
      'taxi',
      alerts.map((alert) => ({
        key: alert.key,
        severity: alert.severity,
        text: alert.title,
        route: '/airport/taxi',
      })),
    );
  }, [alerts, sync]);
  useEffect(
    () => () => {
      sync('taxi', []);
    },
    [sync],
  );
}
