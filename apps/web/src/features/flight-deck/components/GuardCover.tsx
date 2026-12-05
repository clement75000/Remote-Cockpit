import { makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';

/** A guard's translucent red, mixed from the theme's warning red (no colour literal). */
export const guardTint = `color-mix(in srgb, ${aviationVars.avWarning} 24%, transparent)`;

/** The guard's crossbars: red, but thin and see-through enough to read the lens legends. */
const barColour = `color-mix(in srgb, ${aviationVars.avWarning} 70%, transparent)`;

const useStyles = makeStyles({
  /** A thick red frame over a translucent red window, laid over the pushbutton's housing. */
  cover: {
    position: 'absolute',
    inset: 0,
    border: `4px solid ${aviationVars.avWarning}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: guardTint,
    pointerEvents: 'none',
  },
  /** The crossbars that split the guard into four windows. */
  vertical: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 'calc(50% - 1px)',
    width: '2px',
    backgroundColor: barColour,
  },
  horizontal: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 'calc(50% - 1px)',
    height: '2px',
    backgroundColor: barColour,
  },
  /** The hinge along the top edge, inside the frame so it stays clear of the printed title. */
  hinge: {
    position: 'absolute',
    top: 0,
    left: '18%',
    right: '18%',
    height: '5px',
    borderRadius: tokens.borderRadiusSmall,
    backgroundColor: tokens.colorNeutralForeground4,
    boxShadow: `inset 0 0 0 2px ${tokens.colorNeutralBackground1}`,
  },
});

/**
 * The closed red guard over a guarded overhead pushbutton (IDG 1/2, RAM AIR), as on the A320 panel: a red
 * frame hinged at the top, split into four windows through which the lens and its lights show.
 * Decorative and click-through (a press reaches the button, which asks to lift the guard): the
 * button's accessible name says it is guarded. Its parent must be positioned.
 */
export function GuardCover() {
  const styles = useStyles();
  return (
    <span className={styles.cover} data-guard="closed" aria-hidden="true">
      <span className={styles.vertical} />
      <span className={styles.horizontal} />
      <span className={styles.hinge} />
    </span>
  );
}
