import type { TaxiAlert, TaxiAlertSeverity } from '@remote-cockpit/maps';

export interface TaxiAlertView {
  readonly key: string;
  readonly severity: TaxiAlertSeverity;
  /** Stable wording, announced to screen readers (never contains changing numbers). */
  readonly title: string;
  /** Changing detail (distances), shown but not announced. */
  readonly detail: string | null;
}

const metres = (value: number): string => `${String(Math.round(value))} m`;

/** Flight-deck style wording: upper-case titles, red for warnings, amber for cautions. */
export function describeTaxiAlert(alert: TaxiAlert): TaxiAlertView {
  switch (alert.kind) {
    case 'limitPassed':
      return {
        key: alert.kind,
        severity: alert.severity,
        title: `STOP: ${alert.limit} PASSED`,
        detail: 'Possible runway incursion',
      };
    case 'onRunway':
      return {
        key: `${alert.kind}-${alert.runway}`,
        severity: alert.severity,
        title: alert.cleared
          ? `CROSSING RWY ${alert.runway}`
          : `ON RWY ${alert.runway}: NOT CLEARED`,
        detail: null,
      };
    case 'runwayAhead':
      return {
        key: `${alert.kind}-${alert.runway}`,
        severity: alert.severity,
        title: `RWY ${alert.runway} AHEAD${alert.cleared ? '' : ': NOT CLEARED'}`,
        detail: `${metres(alert.distanceM)}${alert.cleared ? ', crossing cleared' : ''}`,
      };
    case 'offRoute':
      return {
        key: alert.kind,
        severity: alert.severity,
        title: 'OFF ROUTE',
        detail: `${metres(alert.crossTrackM)} from the cleared route`,
      };
    case 'wrongTaxiway':
      return {
        key: alert.kind,
        severity: alert.severity,
        title: `TWY ${alert.taxiway} NOT IN CLEARANCE`,
        detail: null,
      };
    case 'limitAhead':
      return {
        key: alert.kind,
        severity: alert.severity,
        title: `${alert.limit} AHEAD`,
        detail: metres(alert.distanceM),
      };
    case 'limitReached':
      return { key: alert.kind, severity: alert.severity, title: alert.limit, detail: 'Reached' };
  }
}
