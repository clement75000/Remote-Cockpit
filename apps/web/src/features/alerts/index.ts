/** Global alerts (docs/architecture/17-pilot-ux-redesign.md §10.4). */
export { AlertCounter } from './components/AlertCounter';
export { AlertRow } from './components/AlertRow';
export { AlertStack } from './components/AlertStack';
export { useAlertSources } from './hooks/use-alert-sources';
export { useAlertStore } from './state/alert-store';
export { recentAlerts, type AlertEntry, type AlertInput } from './models/alert-log';
