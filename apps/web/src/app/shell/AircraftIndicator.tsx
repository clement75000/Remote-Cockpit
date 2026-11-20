import { makeStyles, tokens } from '@fluentui/react-components';
import { classifyFlightRegime, feetPerMinute, knots } from '@remote-cockpit/domain';
import { useAircraftIdentity, useAircraftState } from '../../shared/api/use-telemetry-queries';
import { REGIME_LABELS } from '../../shared/format/aviation-format';

const useStyles = makeStyles({
  root: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    minWidth: 0,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.04em',
  },
  type: { whiteSpace: 'nowrap' },
  regime: {
    paddingInline: tokens.spacingHorizontalS,
    borderRadius: tokens.borderRadiusSmall,
    backgroundColor: tokens.colorNeutralBackground4,
  },
});

const TYPE_LABELS: Readonly<Record<string, string>> = { FBW_A32NX: 'A32NX', GENERIC: 'AIRCRAFT' };

/** Status-strip aircraft summary: type and current flight regime. */
export function AircraftIndicator() {
  const styles = useStyles();
  const identity = useAircraftIdentity().data;
  const state = useAircraftState().data;
  if (!identity) return null;
  const regime = state
    ? classifyFlightRegime({
        onGround: state.position.onGround,
        groundSpeed: knots(state.position.groundSpeed),
        verticalSpeed: feetPerMinute(state.position.verticalSpeed),
      })
    : null;
  return (
    <span className={styles.root} title={identity.title}>
      <span className={styles.type}>{TYPE_LABELS[identity.typeId] ?? identity.typeId}</span>
      {regime ? (
        <span className={styles.regime} aria-label={`Flight regime ${REGIME_LABELS[regime]}`}>
          {REGIME_LABELS[regime]}
        </span>
      ) : null}
    </span>
  );
}
