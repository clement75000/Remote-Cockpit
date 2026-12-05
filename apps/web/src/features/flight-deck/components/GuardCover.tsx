import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';

/** A guard's translucent red, mixed from the theme's warning red (no colour literal). */
export const guardTint = `color-mix(in srgb, ${aviationVars.avWarning} 24%, transparent)`;

/** The guard's crossbars: red, but thin and see-through enough to read the lens legends. */
const barColour = `color-mix(in srgb, ${aviationVars.avWarning} 70%, transparent)`;

/** A black guard (RAM AIR), from Fluent's static dark grey, the same in every theme. */
const black = tokens.colorNeutralBackgroundStatic;

/** The guard's colour on the panel: red over IDG 1/2, black over RAM AIR. */
export type GuardTone = 'red' | 'black';

const useStyles = makeStyles({
  /** A thick frame (red by default) over a translucent window, laid over the pushbutton's housing. */
  cover: {
    position: 'absolute',
    inset: 0,
    border: `4px solid ${aviationVars.avWarning}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: guardTint,
    pointerEvents: 'none',
  },
  /** Black: a dark frame, outlined so it stays visible on the dark themes' surfaces. */
  coverBlack: {
    border: `4px solid ${black}`,
    backgroundColor: `color-mix(in srgb, ${black} 30%, transparent)`,
    outline: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStrokeAccessible}`,
  },
  barBlack: { backgroundColor: `color-mix(in srgb, ${black} 70%, transparent)` },
  /** Lifted: swung up on its hinge, only its edge shows along the top, clear of the lens. */
  coverOpen: {
    bottom: 'auto',
    height: '8px',
    backgroundColor: 'transparent',
    borderBottomWidth: 0,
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

export interface GuardCoverProps {
  readonly tone?: GuardTone;
  /** Lifted (RAM AIR, once the pilot swung it up): only its hinged edge shows. */
  readonly open?: boolean;
}

/**
 * The guard over a guarded overhead pushbutton, as on the A320 panel (red over IDG 1/2, black
 * over RAM AIR): a frame hinged at the top, split into four windows through which the lens and
 * its lights show. Decorative and click-through (a press reaches the button, which lifts the guard
 * or is kept to the aircraft): the button's accessible name says whether it is guarded. Its
 * parent must be positioned.
 */
export function GuardCover({ tone = 'red', open = false }: GuardCoverProps) {
  const styles = useStyles();
  const isBlack = tone === 'black';
  return (
    <span
      className={mergeClasses(styles.cover, isBlack && styles.coverBlack, open && styles.coverOpen)}
      data-guard={open ? 'open' : 'closed'}
      data-guard-tone={tone}
      aria-hidden="true"
    >
      {open ? null : (
        <>
          <span className={mergeClasses(styles.vertical, isBlack && styles.barBlack)} />
          <span className={mergeClasses(styles.horizontal, isBlack && styles.barBlack)} />
          <span className={styles.hinge} />
        </>
      )}
    </span>
  );
}
