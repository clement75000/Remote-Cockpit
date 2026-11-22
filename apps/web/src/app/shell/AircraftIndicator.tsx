import { makeStyles, tokens } from '@fluentui/react-components';
import { useAircraftIdentity } from '../../shared/api/use-telemetry-queries';

const useStyles = makeStyles({
  type: {
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.04em',
    whiteSpace: 'nowrap',
    '@media (max-width: 599px), (max-height: 499px)': { display: 'none' },
  },
});

const TYPE_LABELS: Readonly<Record<string, string>> = { FBW_A32NX: 'A32NX', GENERIC: 'AIRCRAFT' };

/**
 * Status-strip aircraft type. The phase is the `PhaseChip`: one phase on screen, the server's
 * procedural phase, never a one-sample regime that could disagree with it (docs/architecture/17 A4).
 */
export function AircraftIndicator() {
  const styles = useStyles();
  const identity = useAircraftIdentity().data;
  if (!identity) return null;
  return (
    <span className={styles.type} title={identity.title}>
      {TYPE_LABELS[identity.typeId] ?? identity.typeId}
    </span>
  );
}
