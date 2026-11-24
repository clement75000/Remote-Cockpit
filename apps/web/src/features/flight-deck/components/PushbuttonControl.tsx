import { AnnunciatorButton } from '@remote-cockpit/ui';
import { annunciator, type ControlLifecycle } from '../models/command-lifecycle';
import { pushbuttonLights, type PushbuttonSpec } from '../models/pushbuttons';
import { CommandStatus } from './CommandStatus';

export interface PushbuttonControlProps {
  readonly label: string;
  readonly accessibleLabel: string;
  readonly spec: PushbuttonSpec;
  /** Read-back of the system. */
  readonly on: boolean;
  readonly fault?: boolean;
  readonly lifecycle: ControlLifecycle;
  /** Called with the position the press asks for (the opposite of the read-back). */
  readonly onToggle: (on: boolean) => void;
  /** The panel prints the label above (e.g. "1 BAT 2"), so the lens shows none. */
  readonly hideLabel?: boolean;
}

/** One overhead pushbutton whose lens changes with its state, with its command's fate below. */
export function PushbuttonControl(props: PushbuttonControlProps) {
  const { on, lifecycle, spec } = props;
  const shown = annunciator(on, lifecycle);
  return (
    <div>
      <AnnunciatorButton
        label={props.label}
        accessibleName={props.accessibleLabel}
        state={props.fault ? 'fault' : shown.state}
        lit={shown.lit}
        lights={pushbuttonLights(spec, on, props.fault)}
        litDescription={spec.onDescription}
        hideLabel={props.hideLabel ?? false}
        onPress={() => {
          props.onToggle(!on);
        }}
      />
      <div>
        <CommandStatus lifecycle={lifecycle} control={props.accessibleLabel} />
      </div>
    </div>
  );
}
