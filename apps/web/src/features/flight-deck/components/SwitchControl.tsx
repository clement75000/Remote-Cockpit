import { SwitchSelector, type SwitchOption } from '@remote-cockpit/ui';
import { selectorState, type ControlLifecycle } from '../models/command-lifecycle';
import { CommandStatus } from './CommandStatus';
import { useControlStyles } from './control-styles';

export interface SwitchControlProps<V extends string> {
  readonly label: string;
  readonly accessibleLabel: string;
  readonly options: readonly SwitchOption<V>[];
  readonly value: V | null;
  readonly lifecycle: ControlLifecycle;
  readonly onSelect: (value: V) => void;
  /** Extra state text next to the switch, e.g. "RUNNING". */
  readonly note?: string;
  /** Hides the legend when the card title already names the switch. */
  readonly hideLabel?: boolean;
  /** All positions on one row, sharing the width. */
  readonly stretch?: boolean;
  /** Greys the switch out when the aircraft would ignore it. */
  readonly disabled?: boolean;
}

/** An overhead switch with the fate of its last command underneath. */
export function SwitchControl<V extends string>(props: SwitchControlProps<V>) {
  const { lifecycle, note, ...selector } = props;
  const control = useControlStyles();
  return (
    <div className={props.stretch ? control.fill : undefined}>
      <SwitchSelector {...selector} state={selectorState(lifecycle)} />
      {note ? (
        <span className={control.caption} aria-live="polite">
          {note}
        </span>
      ) : null}
      <div>
        <CommandStatus lifecycle={lifecycle} control={props.accessibleLabel} />
      </div>
    </div>
  );
}
