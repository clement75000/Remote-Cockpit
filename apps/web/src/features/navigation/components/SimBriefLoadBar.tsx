import { Body1, Button, Caption1, makeStyles, tokens } from '@fluentui/react-components';
import { Link } from 'react-router';
import { aviationVars } from '@remote-cockpit/ui';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { useFlightPlanImports } from '../hooks/use-flight-plan';

const useStyles = makeStyles({
  row: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: tokens.spacingHorizontalM,
  },
  muted: { color: tokens.colorNeutralForeground3 },
  error: { color: aviationVars.avWarning },
});

/**
 * Ops › OFP and Weight & Balance: loads the latest SimBrief OFP of the pilot saved in Settings. Without one, the
 * button stays disabled and a link leads to the pilot identity settings.
 */
export function SimBriefLoadBar() {
  const styles = useStyles();
  const pilot = usePreferencesStore((state) => state.simBriefPilot).trim();
  const { simBrief } = useFlightPlanImports();
  return (
    <div className={styles.row}>
      <Button
        appearance="primary"
        disabled={!pilot || simBrief.isPending}
        onClick={() => {
          simBrief.mutate(pilot);
        }}
      >
        {simBrief.isPending ? 'Loading…' : 'Load from SimBrief'}
      </Button>
      {pilot ? (
        <Caption1 className={styles.muted}>
          SimBrief pilot <strong>{pilot}</strong> ·{' '}
          <Link to="/settings/preferences">Change in Settings</Link>
        </Caption1>
      ) : (
        <Body1>
          Set your SimBrief username or pilot ID in{' '}
          <Link to="/settings/preferences">Settings › Preferences</Link> to load your OFP.
        </Body1>
      )}
      {simBrief.error ? (
        <Body1 role="alert" className={styles.error}>
          {simBrief.error.message}
        </Body1>
      ) : null}
    </div>
  );
}
