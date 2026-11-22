import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { STALE_AFTER_MS } from '@remote-cockpit/domain';
import { Link } from 'react-router';
import { aviationVars } from '@remote-cockpit/ui';
import { useAircraftState } from '../../../shared/api/use-telemetry-queries';
import { useNow } from '../../../shared/hooks/use-now';
import { gearIndication } from '../../../shared/format/landing-gear';
import { useAutoflight, useSystems } from '../../flight-deck';
import { aircraftReadouts, autoflightSummary } from '../models/dashboard-view';
import { useCardStyles } from './dashboard-styles';
import { IconHeading } from '../../../shared/components/IconHeading';

const useStyles = makeStyles({
  readouts: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(88px, 1fr))',
    gap: tokens.spacingHorizontalM,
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
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' },
  stale: { color: aviationVars.avCaution, fontWeight: tokens.fontWeightBold },
});

/**
 * Home › AIRCRAFT STATE: the five numbers and the landing gear, then the autoflight state (A/THR armed vs active told
 * apart) and the targets (cyan selected, magenta managed). Stale data shows amber dashes. Opens
 * the FCU.
 */
export function AircraftStateCard() {
  const card = useCardStyles();
  const styles = useStyles();
  const state = useAircraftState().data ?? null;
  const autoflight = useAutoflight().data ?? null;
  const landingGear = useSystems().data?.flightControls.landingGear ?? null;
  const now = useNow(1_000);
  const stale = state !== null && now - state.sampledAt > STALE_AFTER_MS;
  const position = state && !stale ? state.position : null;
  const gear = landingGear && !stale ? gearIndication(landingGear) : null;
  const summary = autoflight ? autoflightSummary(autoflight) : null;
  return (
    <section className={card.card} aria-labelledby="home-state-title">
      <div className={styles.header}>
        <IconHeading icon="aircraftState" id="home-state-title" className={card.title}>
          <Link className={card.link} to="/flight/fcu">
            AIRCRAFT STATE ›
          </Link>
        </IconHeading>
        {stale ? <span className={styles.stale}>⚠ STALE</span> : null}
      </div>
      <div className={styles.readouts}>
        {aircraftReadouts(position).map((readout) => (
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
              className={mergeClasses(styles.value, readout.value === null && styles.invalid)}
              aria-hidden="true"
            >
              {readout.value ?? '---'}
              {readout.trend ? ` ${readout.trend}` : ''}
            </span>
          </div>
        ))}
        <div
          className={styles.readout}
          role="group"
          aria-label={gear ? gear.accessibleLabel : 'Landing gear, not available'}
        >
          <span className={styles.label} aria-hidden="true">
            GEAR
          </span>
          <span
            className={mergeClasses(styles.value, gear ? styles[gear.severity] : styles.invalid)}
            aria-hidden="true"
          >
            {gear?.value ?? '---'}
          </span>
        </div>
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
    </section>
  );
}
