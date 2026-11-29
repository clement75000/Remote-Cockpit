import { RotarySelector, type SwitchOption } from '@remote-cockpit/ui';
import { selectorState, type ControlLifecycle } from '../models/command-lifecycle';
import { CommandStatus } from './CommandStatus';

export interface RotaryControlProps<V extends string> {
  readonly label: string;
  readonly accessibleLabel: string;
  readonly options: readonly SwitchOption<V>[];
  readonly value: V | null;
  readonly lifecycle: ControlLifecycle;
  readonly onSelect: (value: V) => void;
  readonly protectFirst?: boolean;
  /** Hides the visible legend when the panel already names the knob; the spoken name stays. */
  readonly hideLabel?: boolean;
  readonly compact?: boolean;
  readonly mini?: boolean;
  readonly sweep?: number;
  readonly framedLabel?: boolean;
  readonly knob?: 'round' | 'skirt';
}

/** An overhead rotary knob with the fate of its last command underneath. */
export function RotaryControl<V extends string>(props: RotaryControlProps<V>) {
  const { lifecycle, ...selector } = props;
  return (
    <div>
      <RotarySelector {...selector} state={selectorState(lifecycle)} />
      <CommandStatus lifecycle={lifecycle} control={props.accessibleLabel} />
    </div>
  );
}
