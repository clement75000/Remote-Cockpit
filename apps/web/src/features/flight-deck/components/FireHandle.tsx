import { mergeClasses } from '@fluentui/react-components';
import type { FireZone } from '@remote-cockpit/domain';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { useFireHandleStyles } from './fire-handle-styles';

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
 * A guarded FIRE pushbutton drawn as on the overhead: a red translucent guard hinged at the top,
 * with its locking tab, over the FIRE/PUSH pushbutton. The first press swings the guard up, the
 * next one releases the pushbutton (confirmed first). Its light is the aircraft's; the FIRE panel
 * shows the fate of its commands.
 */
export function FireHandle(props: FireHandleProps) {
  const { zone, released, guardOpen, lit, commands } = props;
  const styles = useFireHandleStyles();
  const covered = !guardOpen && !released;
  const press = () => {
    if (covered) commands.send({ type: 'fire.guard', zone, open: true });
    else commands.send({ type: 'fire.pushButton', zone, released: !released });
  };
  const state = released ? 'released' : guardOpen ? 'guard open' : 'guarded';
  return (
    <div className={styles.root}>
      <span className={styles.title} aria-hidden="true">
        {props.title}
      </span>
      <span className={styles.frame}>
        <button
          type="button"
          className={styles.housing}
          aria-label={`${props.name}, ${state}${lit ? ', FIRE light on' : ''}`}
          aria-pressed={released}
          onClick={press}
        >
          <span
            className={mergeClasses(
              styles.lens,
              lit && styles.lensLit,
              released && styles.released,
            )}
            aria-hidden="true"
          >
            <span className={styles.fire}>FIRE</span>
            <span className={styles.push}>PUSH</span>
          </span>
          <span
            className={mergeClasses(styles.guard, !covered && styles.guardUp)}
            aria-hidden="true"
          >
            <span className={styles.hinge} />
            <span className={styles.tab}>
              <span className={styles.hole} />
            </span>
          </span>
        </button>
        {guardOpen && !released ? (
          <button
            type="button"
            className={styles.close}
            aria-label={`Close the ${props.title} fire guard`}
            onClick={() => {
              commands.send({ type: 'fire.guard', zone, open: false });
            }}
          >
            <span className={styles.closeIcon} aria-hidden="true">
              ×
            </span>
          </button>
        ) : null}
      </span>
    </div>
  );
}
