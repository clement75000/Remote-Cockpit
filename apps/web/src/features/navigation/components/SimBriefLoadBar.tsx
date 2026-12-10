import {
  Body1,
  Button,
  Caption1,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { Link, useNavigate } from 'react-router';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { useFlightPlanImports } from '../hooks/use-flight-plan';

const useStyles = makeStyles({
  row: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: tokens.spacingHorizontalM,
  },
  button: { minHeight: touchTarget.standard },
  /** A link is still a touch target: its whole line, at least the 44 px floor. */
  link: { display: 'inline-flex', alignItems: 'center', minHeight: touchTarget.minimum },
  muted: { color: tokens.colorNeutralForeground3 },
  error: { color: aviationVars.avWarning },
});

/** The SimBrief pilot saved in Settings, trimmed; '' when none. */
const useSimBriefPilot = () => usePreferencesStore((state) => state.simBriefPilot).trim();

/**
 * Loads the latest SimBrief OFP of the pilot saved in Settings. Without one it is disabled (the
 * `SimBriefPilotNote` says where to set it), or with `setupLink` it opens that setting instead.
 */
export function SimBriefLoadButton({
  className,
  label = 'Load from SimBrief',
  setupLink = false,
}: {
  readonly className?: string | undefined;
  /** A shorter legend where room is tight; the accessible name stays "Load from SimBrief". */
  readonly label?: string;
  /** No pilot saved: SET SIMBRIEF, to Settings › Preferences, rather than a dead key. */
  readonly setupLink?: boolean;
}) {
  const styles = useStyles();
  const pilot = useSimBriefPilot();
  const { simBrief } = useFlightPlanImports();
  const navigate = useNavigate();
  if (!pilot && setupLink)
    return (
      <Button
        className={mergeClasses(styles.button, className)}
        aria-label="Set your SimBrief pilot in Settings"
        onClick={() => {
          void navigate('/settings/preferences');
        }}
      >
        SET SIMBRIEF
      </Button>
    );
  return (
    <Button
      appearance="primary"
      className={mergeClasses(styles.button, className)}
      aria-label="Load from SimBrief"
      disabled={!pilot || simBrief.isPending}
      onClick={() => {
        simBrief.mutate(pilot);
      }}
    >
      {simBrief.isPending ? 'Loading…' : label}
    </Button>
  );
}

/** Why the last SimBrief load failed; `null` when it did not. */
export function useSimBriefError(): string | null {
  return useFlightPlanImports().simBrief.error?.message ?? null;
}

/** Whose OFP the button loads (or where to set the pilot), and why the last load failed. */
export function SimBriefPilotNote() {
  const styles = useStyles();
  const pilot = useSimBriefPilot();
  const { simBrief } = useFlightPlanImports();
  return (
    <>
      {pilot ? (
        <Caption1 className={styles.muted}>
          SimBrief pilot <strong>{pilot}</strong> ·{' '}
          <Link className={styles.link} to="/settings/preferences">
            Change in Settings
          </Link>
        </Caption1>
      ) : (
        <Body1>
          Set your SimBrief username or pilot ID in{' '}
          <Link className={styles.link} to="/settings/preferences">
            Settings › Preferences
          </Link>{' '}
          to load your OFP.
        </Body1>
      )}
      {simBrief.error ? (
        <Body1 role="alert" className={styles.error}>
          {simBrief.error.message}
        </Body1>
      ) : null}
    </>
  );
}

/** Ops › OFP: the SimBrief load key with its pilot note on one line. */
export function SimBriefLoadBar() {
  const styles = useStyles();
  return (
    <div className={styles.row}>
      <SimBriefLoadButton />
      <SimBriefPilotNote />
    </div>
  );
}
