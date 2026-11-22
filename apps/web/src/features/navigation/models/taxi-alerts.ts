import { formatLength } from '../../../shared/format/units';
import type { LengthUnit } from '../../../shared/state/preferences-store';
import type { TaxiAlert, TaxiAlertSeverity } from '@remote-cockpit/maps';

export interface TaxiAlertView {
  readonly key: string;
  readonly severity: TaxiAlertSeverity;
  /** Stable wording, announced to screen readers (never contains changing numbers). */
  readonly title: string;
  /** Changing detail (distances), shown but not announced. */
  readonly detail: string | null;
}

const distance = (value: number, unit: LengthUnit): string => formatLength(value, unit);

/** Flight-deck style wording: upper-case titles, red for warnings, amber for cautions. */
export function describeTaxiAlert(alert: TaxiAlert, unit: LengthUnit = 'm'): TaxiAlertView {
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
        detail: `${distance(alert.distanceM, unit)}${alert.cleared ? ', crossing cleared' : ''}`,
      };
    case 'offRoute':
      return {
        key: alert.kind,
        severity: alert.severity,
        title: 'OFF ROUTE',
        detail: `${distance(alert.crossTrackM, unit)} from the cleared route`,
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
        detail: distance(alert.distanceM, unit),
      };
    case 'limitReached':
      return { key: alert.kind, severity: alert.severity, title: alert.limit, detail: 'Reached' };
  }
}
