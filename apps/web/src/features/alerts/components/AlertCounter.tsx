import { makeStyles, mergeClasses, shorthands, tokens } from '@fluentui/react-components';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { alertCount } from '../models/alert-log';
import { useAlertStore } from '../state/alert-store';
import { ICONS } from '../../../shared/icons';

const useStyles = makeStyles({
  button: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalXS,
    minWidth: touchTarget.minimum,
    minHeight: touchTarget.minimum,
    paddingInline: tokens.spacingHorizontalS,
    border: `${tokens.strokeWidthThick} solid currentColor`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: 'transparent',
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
    cursor: 'pointer',
    touchAction: 'manipulation',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
  warning: { color: aviationVars.avWarning },
  caution: { color: aviationVars.avCaution },
  quiet: { color: tokens.colorNeutralForeground3, ...shorthands.borderColor('transparent') },
});

/**
 * Status strip: how many conditions need attention, amber or red by the worst (docs/architecture/17
 * §8.1.1). Opens the alert list; with nothing active it stays a quiet key to the history.
 */
export function AlertCounter() {
  const styles = useStyles();
  const entries = useAlertStore((state) => state.entries);
  const listOpen = useAlertStore((state) => state.listOpen);
  const setListOpen = useAlertStore((state) => state.setListOpen);
  const { count, worst } = alertCount(entries);
  if (entries.length === 0) return null;
  const Bell = ICONS.alerts;
  const label =
    count === 0
      ? 'Alerts, none active'
      : `${String(count)} active ${count === 1 ? 'alert' : 'alerts'}, worst ${worst ?? ''}`;
  return (
    <button
      type="button"
      className={mergeClasses(
        styles.button,
        worst === 'warning' ? styles.warning : worst === 'caution' ? styles.caution : styles.quiet,
      )}
      aria-label={label}
      aria-expanded={listOpen}
      title={count === 0 ? 'Alert history' : label}
      onClick={() => {
        setListOpen(!listOpen);
      }}
    >
      {/* Nothing active: a bell, the history key. The ⚠ is kept for a caution, so it means one. */}
      {count === 0 ? (
        <Bell aria-hidden="true" />
      ) : (
        <span aria-hidden="true">{worst === 'warning' ? '✕' : '⚠'}</span>
      )}
      {count > 0 ? <span aria-hidden="true">{count}</span> : null}
    </button>
  );
}
