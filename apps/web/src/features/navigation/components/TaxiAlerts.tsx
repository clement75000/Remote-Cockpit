import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';
import type { TaxiAlertView } from '../models/taxi-alerts';

const useStyles = makeStyles({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
  },
  alert: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: tokens.spacingHorizontalS,
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalM}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground1,
    boxShadow: tokens.shadow8,
    borderLeftWidth: '6px',
    borderLeftStyle: 'solid',
  },
  title: {
    fontWeight: tokens.fontWeightBold,
    fontSize: tokens.fontSizeBase400,
    letterSpacing: '0.03em',
  },
  detail: { color: tokens.colorNeutralForeground2, fontFamily: tokens.fontFamilyMonospace },
  warning: { borderLeftColor: aviationVars.avWarning, color: aviationVars.avWarning },
  caution: { borderLeftColor: aviationVars.avCaution, color: aviationVars.avCaution },
  advisory: { borderLeftColor: aviationVars.avAdvisory, color: aviationVars.avAdvisory },
});

/**
 * Taxi alerts over the map (FR-NAV-07/08). Colour is never the only signal: every alert has a
 * worded title. Warnings use an assertive live region and cautions a polite one; the changing
 * distances sit outside the live regions so they are not re-announced several times a second.
 */
export function TaxiAlerts({ alerts }: { readonly alerts: readonly TaxiAlertView[] }) {
  const styles = useStyles();
  if (alerts.length === 0) return null;
  return (
    <div className={styles.root}>
      {alerts.slice(0, 3).map((alert) => (
        <div key={alert.key} className={mergeClasses(styles.alert, styles[alert.severity])}>
          <span className={styles.title} role={alert.severity === 'warning' ? 'alert' : 'status'}>
            {alert.title}
          </span>
          {alert.detail ? <span className={styles.detail}>{alert.detail}</span> : null}
        </div>
      ))}
    </div>
  );
}
