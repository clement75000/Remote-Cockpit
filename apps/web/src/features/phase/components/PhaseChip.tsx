import { makeStyles, tokens } from '@fluentui/react-components';
import { Link } from 'react-router';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { usePhaseContext } from '../hooks/use-phase-context';
import { OPERATIONAL_PHASE_LABELS } from '../models/operational-phase';

const useStyles = makeStyles({
  chip: {
    display: 'inline-grid',
    placeItems: 'center',
    minHeight: touchTarget.minimum,
    paddingInline: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusMedium,
    border: `${tokens.strokeWidthThick} solid ${aviationVars.avSelected}`,
    color: tokens.colorNeutralForeground1,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.06em',
    whiteSpace: 'nowrap',
    textDecorationLine: 'none',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
});

/** Status strip: the one phase on screen (docs/architecture/17 §8.1.1). Opens Home. */
export function PhaseChip() {
  const styles = useStyles();
  const { phase } = usePhaseContext();
  if (!phase) return null;
  const label = OPERATIONAL_PHASE_LABELS[phase];
  return (
    <Link className={styles.chip} to="/" aria-label={`Flight phase ${label}, open Home`}>
      {label}
    </Link>
  );
}
