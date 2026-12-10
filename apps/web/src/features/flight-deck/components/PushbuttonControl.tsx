import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { useRef } from 'react';
import { AnnunciatorButton, aviationVars } from '@remote-cockpit/ui';
import { annunciator, type ControlLifecycle } from '../models/command-lifecycle';
import { pushbuttonLights, type LensState, type PushbuttonSpec } from '../models/pushbuttons';
import { CommandStatus } from './CommandStatus';
import { GuardCover, type GuardTone } from './GuardCover';
import { useFireHandleStyles } from './fire-handle-styles';

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', alignItems: 'center' },
  caption: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    lineHeight: tokens.lineHeightBase200,
    color: aviationVars.avPanelLegend,
  },
  /** The frame printed around a single pushbutton on the panel. */
  frame: {
    display: 'inline-flex',
    padding: tokens.spacingHorizontalXXS,
    border: `${tokens.strokeWidthThick} solid ${aviationVars.avPanelLegend}`,
    borderRadius: tokens.borderRadiusMedium,
  },
  /** Holds the guard laid over the housing. */
  guarded: { position: 'relative' },
  /** The command's fate floats under the button (CommandStatus), taking no layout space. */
  status: { width: '100%' },
});

export interface PushbuttonControlProps {
  readonly label: string;
  readonly accessibleLabel: string;
  readonly spec: PushbuttonSpec;
  /** Switch position read back from the aircraft: what a press toggles. */
  readonly on: boolean;
  /** Lens halves as lit in the aircraft. */
  readonly lights: LensState;
  readonly lifecycle: ControlLifecycle;
  /** Called with the position the press asks for (the opposite of the read-back). */
  readonly onToggle: (on: boolean) => void;
  /** The panel prints the label above (e.g. "1 BAT 2"), so the lens shows none. */
  readonly hideLabel?: boolean;
  /** Printed just above the button, e.g. its number "1". Decorative. */
  readonly caption?: string;
  /** Its own frame on the panel, as the fuel pumps have. */
  readonly framed?: boolean;
  /** Shown but not pressable from here (a guarded control kept to the aircraft). */
  readonly readOnly?: boolean;
  /** A closed guard is drawn over it, as over IDG 1/2 (red) and RAM AIR (black) on the panel. */
  readonly guarded?: boolean;
  /** The guard's colour; red unless the panel's guard is black. */
  readonly guardTone?: GuardTone;
  /** The guard is lifted (drawn swung up), with a × to close it again. */
  readonly guardOpen?: boolean;
  /** Closes the lifted guard; its × shows only while the guard is open. */
  readonly onCloseGuard?: () => void;
  /** The control's name in its command status, when the accessible name also says more. */
  readonly statusLabel?: string;
  /** The panel shows one status line for all its buttons instead. */
  readonly hideStatus?: boolean;
}

/** One overhead pushbutton whose lens changes with its state, with its command's fate below. */
export function PushbuttonControl(props: PushbuttonControlProps) {
  const { on, lifecycle, spec } = props;
  const styles = useStyles();
  const closeStyles = useFireHandleStyles();
  const housing = useRef<HTMLSpanElement>(null);
  const shown = annunciator(on, lifecycle);
  return (
    <div className={styles.root}>
      {props.caption ? (
        <span className={styles.caption} aria-hidden="true">
          {props.caption}
        </span>
      ) : null}
      <span
        className={mergeClasses(props.framed && styles.frame, props.guarded && styles.guarded)}
        data-guarded={props.guarded ? true : undefined}
        ref={housing}
      >
        <AnnunciatorButton
          label={props.label}
          accessibleName={props.accessibleLabel}
          state={shown.state}
          lit={shown.lit}
          lights={pushbuttonLights(spec, props.lights)}
          litDescription={spec.onDescription}
          hideLabel={props.hideLabel ?? false}
          disabled={props.readOnly ?? false}
          onPress={() => {
            props.onToggle(!on);
          }}
        />
        {props.guarded ? (
          <GuardCover tone={props.guardTone ?? 'red'} open={props.guardOpen ?? false} />
        ) : null}
        {props.guardOpen && props.onCloseGuard ? (
          <button
            type="button"
            className={closeStyles.close}
            aria-label={`Close the ${props.label} guard`}
            onClick={() => {
              props.onCloseGuard?.();
              // The × goes away with the guard: keep the focus on the pushbutton under it.
              housing.current?.querySelector('button')?.focus();
            }}
          >
            <span className={closeStyles.closeIcon} aria-hidden="true">
              ×
            </span>
          </button>
        ) : null}
      </span>
      {props.hideStatus ? null : (
        <div className={styles.status}>
          <CommandStatus
            lifecycle={lifecycle}
            control={props.statusLabel ?? props.accessibleLabel}
          />
        </div>
      )}
    </div>
  );
}
