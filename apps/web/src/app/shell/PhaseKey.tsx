import {
  Popover,
  PopoverSurface,
  PopoverTrigger,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { useState } from 'react';
import { Link } from 'react-router';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { useAutoflight, useSystems } from '../../features/flight-deck';
import { useFlightPlan } from '../../features/navigation';
import {
  OPERATIONAL_PHASE_LABELS,
  PhaseTimeline,
  SHORTCUT_TARGETS,
  pendingSuggestions,
  usePhaseContext,
} from '../../features/phase';

const useStyles = makeStyles({
  chip: {
    display: 'inline-grid',
    placeItems: 'center',
    minHeight: touchTarget.minimum,
    paddingInline: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusMedium,
    border: `${tokens.strokeWidthThick} solid ${aviationVars.avSelected}`,
    backgroundColor: 'transparent',
    color: tokens.colorNeutralForeground1,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.06em',
    whiteSpace: 'nowrap',
    cursor: 'pointer',
    touchAction: 'manipulation',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
  surface: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    width: 'min(380px, calc(100vw - 24px))',
    padding: tokens.spacingHorizontalL,
  },
  heading: {
    margin: 0,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase300,
    letterSpacing: '0.08em',
    color: tokens.colorNeutralForeground3,
  },
  list: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    margin: 0,
    padding: 0,
    listStyle: 'none',
  },
  link: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalS,
    minHeight: touchTarget.standard,
    paddingInline: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusMedium,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground3,
    color: tokens.colorNeutralForeground1,
    fontWeight: tokens.fontWeightSemibold,
    textDecorationLine: 'none',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
  page: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    color: aviationVars.avSelected,
  },
  note: { margin: 0, color: tokens.colorNeutralForeground3 },
});

/**
 * Status strip › the one phase on screen (docs/architecture/17 §8.1.1). A touch opens where the
 * flight stands (the phase timeline) and what the phase still suggests, one more touch from each
 * page, without leaving the page in hand. The phase comes from the aircraft: nothing to set here.
 */
export function PhaseKey() {
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const { phase, profile } = usePhaseContext();
  const systems = useSystems().data ?? null;
  const autoflight = useAutoflight().data ?? null;
  const hasFlightPlan = (useFlightPlan().data ?? null) !== null;
  if (!phase) return null;
  const label = OPERATIONAL_PHASE_LABELS[phase];
  const suggestions = profile
    ? pendingSuggestions(profile, { systems, autoflight, hasFlightPlan })
    : [];
  const close = () => {
    setOpen(false);
  };
  return (
    <Popover
      open={open}
      onOpenChange={(_, data) => {
        setOpen(data.open);
      }}
      positioning="below-start"
      trapFocus
      withArrow
    >
      <PopoverTrigger disableButtonEnhancement>
        <button
          type="button"
          className={styles.chip}
          aria-label={`Flight phase ${label}, show the phase and what comes next`}
        >
          {label}
        </button>
      </PopoverTrigger>
      <PopoverSurface className={styles.surface} aria-label={`Flight phase ${label}`}>
        <h2 className={styles.heading}>PHASE · {label}</h2>
        <PhaseTimeline phase={phase} />
        <h2 className={styles.heading}>NEXT</h2>
        {suggestions.length === 0 ? (
          <p className={styles.note}>
            {profile?.sterile ? 'Sterile phase: nothing suggested.' : 'Nothing suggested.'}
          </p>
        ) : (
          <ul className={styles.list}>
            {suggestions.map((suggestion) => (
              <li key={suggestion.id}>
                <Link
                  className={styles.link}
                  to={SHORTCUT_TARGETS[suggestion.target].to}
                  onClick={close}
                >
                  {suggestion.text}
                  <span className={styles.page}>{SHORTCUT_TARGETS[suggestion.target].label} ›</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Link className={styles.link} to="/" onClick={close}>
          Home
          <span className={styles.page}>HOME ›</span>
        </Link>
      </PopoverSurface>
    </Popover>
  );
}
