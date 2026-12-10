import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { STALE_AFTER_MS } from '@remote-cockpit/domain';
import { aviationVars } from '@remote-cockpit/ui';
import { useAircraftState } from '../../../shared/api/use-telemetry-queries';
import { useNow } from '../../../shared/hooks/use-now';
import { useAutoflight, useSystems } from '../../flight-deck';
import { usePhaseContext } from '../../phase';
import { autoflightSummary, stateReadouts } from '../models/dashboard-view';
import { Card, CardLink } from '../../../shared/components/Card';

const useStyles = makeStyles({
  // A column is never narrower than the widest value, an altitude with its trend arrow
  // ("39,000 ▲", 8 monospace characters at the value size), so a narrow card moves readouts to a
  // new row instead of letting them overlap (issue #99). `min(100%, …)` keeps one column inside
  // the card on the narrowest phones.
  readouts: {
    display: 'grid',
    gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, calc(${tokens.fontSizeHero700} * 5.4)), 1fr))`,
    gap: tokens.spacingHorizontalM,
    // Phone: three rows of two, not six rows of one that filled the screen with two numbers.
    // The values step down one size so "39,000 ▲" still fits half a phone.
    '@media (max-width: 599px)': {
      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
      rowGap: tokens.spacingVerticalS,
    },
  },
  readout: { display: 'flex', flexDirection: 'column', minWidth: 0 },
  label: {
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.06em',
    color: tokens.colorNeutralForeground3,
  },
  value: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeHero700,
    lineHeight: tokens.lineHeightHero700,
    fontWeight: tokens.fontWeightBold,
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
    '@media (max-width: 599px)': {
      fontSize: tokens.fontSizeBase600,
      lineHeight: tokens.lineHeightBase600,
    },
  },
  invalid: { color: aviationVars.avCaution },
  // Landing gear: green when down and locked, amber while unlocked (status, not decoration).
  normal: { color: aviationVars.avNormal },
  caution: { color: aviationVars.avCaution },
  neutral: {},
  divider: { borderTop: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}` },
  row: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: tokens.spacingHorizontalL,
    rowGap: tokens.spacingVerticalXS,
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
  },
  list: { margin: 0, padding: 0, listStyle: 'none' },
  ann: { display: 'inline-flex', alignItems: 'center', gap: tokens.spacingHorizontalXS },
  bar: { width: '16px', height: '5px', borderRadius: '2px' },
  engaged: { backgroundColor: aviationVars.avNormal },
  armed: { outline: `2px solid ${aviationVars.avSelected}`, outlineOffset: '-2px' },
  off: { backgroundColor: tokens.colorNeutralBackground4 },
  word: { fontSize: tokens.fontSizeBase200, color: tokens.colorNeutralForeground2 },
  selected: { color: aviationVars.avSelected },
  managed: { color: aviationVars.avManaged },
});

/**
 * Home › AIRCRAFT STATE: six readouts chosen by the phase (`stateReadouts`: the flight numbers
 * and the gear in the air, the taxi readouts on the ground), then the autoflight state (A/THR armed vs active told
 * apart) and the targets (cyan selected, magenta managed). Stale data shows amber dashes. Opens
 * the FCU from its header.
 */
export function AircraftStateCard() {
  const styles = useStyles();
  const stateQuery = useAircraftState();
  const state = stateQuery.data ?? null;
  const autoflight = useAutoflight().data ?? null;
  const systems = useSystems().data ?? null;
  const { phase } = usePhaseContext();
  const now = useNow(1_000);
  // Client receive time: the server's sampledAt is on the sim PC's clock, which may differ.
  const stale = state !== null && now - stateQuery.dataUpdatedAt > STALE_AFTER_MS;
  const position = state && !stale ? state.position : null;
  const readouts = stateReadouts(phase, position, stale ? null : systems);
  const summary = autoflight ? autoflightSummary(autoflight) : null;
  return (
    <Card
      id="home-state-title"
      icon="aircraftState"
      title="AIRCRAFT STATE"
      status={stale ? 'stale' : null}
      actions={
        <CardLink to="/flight/fcu" label="Open the FCU">
          FCU ›
        </CardLink>
      }
    >
      <div className={styles.readouts}>
        {readouts.map((readout) => (
          <div
            key={readout.label}
            className={styles.readout}
            role="group"
            aria-label={`${readout.accessibleLabel}, ${readout.value ?? 'not available'}`}
          >
            <span className={styles.label} aria-hidden="true">
              {readout.label}
            </span>
            <span
              className={mergeClasses(
                styles.value,
                readout.value === null ? styles.invalid : styles[readout.tone],
              )}
              aria-hidden="true"
            >
              {readout.value ?? '---'}
              {readout.trend ? ` ${readout.trend}` : ''}
            </span>
          </div>
        ))}
      </div>
      {summary ? (
        <>
          <div className={styles.divider} />
          <ul className={mergeClasses(styles.row, styles.list)} aria-label="Autoflight">
            {summary.buttons.map((button) => (
              <li
                key={button.label}
                className={styles.ann}
                aria-label={`${button.name}, ${button.state}`}
              >
                <span
                  className={mergeClasses(styles.bar, styles[button.state])}
                  aria-hidden="true"
                />
                <span aria-hidden="true">{button.label}</span>
                {button.label === 'A/THR' && button.state !== 'off' ? (
                  <span
                    className={mergeClasses(
                      styles.word,
                      button.state === 'armed' && styles.selected,
                    )}
                    aria-hidden="true"
                  >
                    {button.state === 'armed' ? 'ARMED' : 'ACTIVE'}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
          <ul className={mergeClasses(styles.row, styles.list)} aria-label="Targets">
            {summary.targets.map((target) => (
              <li
                key={target.label}
                aria-label={`${target.label} ${target.managed ? 'managed' : 'selected'} ${target.value ?? ''}`}
              >
                <span className={styles.word} aria-hidden="true">
                  {target.label}{' '}
                </span>
                <span
                  className={target.managed ? styles.managed : styles.selected}
                  aria-hidden="true"
                >
                  {target.managed ? `● ${target.value ?? 'managed'}` : (target.value ?? '---')}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </Card>
  );
}
