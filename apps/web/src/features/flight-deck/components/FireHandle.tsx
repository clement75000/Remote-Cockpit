import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import type { FireZone } from '@remote-cockpit/domain';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { CommandStatus } from './CommandStatus';

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' },
  title: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.08em',
    color: aviationVars.avPanelLegend,
  },
  /** The red guard over the FIRE pushbutton; it is the button itself while closed. */
  handle: {
    minWidth: `calc(${touchTarget.critical} * 1.8)`,
    minHeight: touchTarget.critical,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    border: `${tokens.strokeWidthThicker} solid ${aviationVars.avWarning}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground3,
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
    cursor: 'pointer',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
    '@media (prefers-reduced-motion: no-preference)': {
      transitionProperty: 'transform',
      transitionDuration: tokens.durationUltraFast,
    },
    ':active': { transform: 'translateY(1px) scale(0.97)' },
  },
  /** Guard closed: a solid cover, the legend seen through it. */
  closed: { boxShadow: `inset 0 0 0 4px ${aviationVars.avWarning}` },
  /** The FIRE light, red when the aircraft lights it (fire or TEST). */
  fire: { fontSize: tokens.fontSizeBase500, opacity: 0.35 },
  push: { fontSize: tokens.fontSizeBase100, opacity: 0.35 },
  lit: { color: aviationVars.avWarning, opacity: 1, textShadow: '0 0 6px currentColor' },
  /** Released: the pushbutton stands out of the panel. */
  released: { transform: 'translateY(-3px)', boxShadow: tokens.shadow8 },
  close: {
    border: 'none',
    background: 'none',
    color: tokens.colorNeutralForeground2,
    fontSize: tokens.fontSizeBase100,
    textDecoration: 'underline',
    cursor: 'pointer',
    minHeight: touchTarget.minimum,
  },
});

export interface FireHandleProps {
  readonly zone: FireZone;
  /** "ENG 1", "APU"… */
  readonly title: string;
  readonly name: string;
  /** FIRE pushbutton released (the zone is isolated). */
  readonly released: boolean;
  readonly guardOpen: boolean;
  /** The red FIRE light, as the aircraft lights it. */
  readonly lit: boolean;
  readonly commands: FlightDeckCommands;
}

/**
 * A guarded FIRE pushbutton as on the overhead: the first press lifts the red guard, the next one
 * releases the pushbutton (confirmed first). Its light is the aircraft's.
 */
export function FireHandle(props: FireHandleProps) {
  const { zone, released, guardOpen, lit, commands } = props;
  const styles = useStyles();
  const targets = [`fire.${zone}`, `fire.${zone}.guard`];
  const press = () => {
    if (!guardOpen && !released) commands.send({ type: 'fire.guard', zone, open: true });
    else commands.send({ type: 'fire.pushButton', zone, released: !released });
  };
  const state = released ? 'released' : guardOpen ? 'guard open' : 'guarded';
  return (
    <div className={styles.root}>
      <span className={styles.title} aria-hidden="true">
        {props.title}
      </span>
      <button
        type="button"
        className={mergeClasses(
          styles.handle,
          !guardOpen && !released && styles.closed,
          released && styles.released,
        )}
        aria-label={`${props.name}, ${state}${lit ? ', FIRE light on' : ''}`}
        aria-pressed={released}
        onClick={press}
      >
        <span className={mergeClasses(styles.fire, lit && styles.lit)} aria-hidden="true">
          FIRE
        </span>
        <span className={mergeClasses(styles.push, lit && styles.lit)} aria-hidden="true">
          PUSH
        </span>
      </button>
      {guardOpen && !released ? (
        <button
          type="button"
          className={styles.close}
          onClick={() => {
            commands.send({ type: 'fire.guard', zone, open: false });
          }}
        >
          Close guard
        </button>
      ) : null}
      <CommandStatus lifecycle={commands.lifecycle(targets)} control={props.name} />
    </div>
  );
}
