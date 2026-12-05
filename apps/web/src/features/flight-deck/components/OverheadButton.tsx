import type { OverheadIndicatorId, OverheadPushbuttonId } from '@remote-cockpit/domain';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { OVERHEAD_BUTTONS } from '../models/overhead-pushbuttons';
import type { GuardTone } from './GuardCover';
import { PushbuttonControl } from './PushbuttonControl';
import { PushbuttonGroup } from './PushbuttonGroup';

export interface OverheadButtonProps {
  readonly id: OverheadPushbuttonId;
  readonly overhead: NonNullable<SystemsDto>['overhead'];
  readonly commands: FlightDeckCommands;
  /**
   * Under a guard on the panel (RAM AIR, black): the cover is drawn in that colour and a press
   * asks to lift it first (the command's `commandGuard` rule) before the command is sent.
   */
  readonly guard?: GuardTone;
}

/** One framed overhead pushbutton under its printed name, lit as the aircraft lights it. */
export function OverheadButton({ id, overhead, commands, guard }: OverheadButtonProps) {
  const { title, name, spec } = OVERHEAD_BUTTONS[id];
  return (
    <PushbuttonGroup title={title}>
      <PushbuttonControl
        label={title.join(' ')}
        accessibleLabel={guard ? `${name} (guarded)` : name}
        spec={spec}
        hideLabel
        framed
        guarded={guard !== undefined}
        {...(guard ? { guardTone: guard } : {})}
        on={overhead.pushbuttons[id]}
        lights={overhead.lights.pushbuttons[id]}
        lifecycle={commands.lifecycle([`overhead.${id}`])}
        onToggle={(on) => {
          commands.send({ type: 'overhead.pushbutton', button: id, on });
        }}
      />
    </PushbuttonGroup>
  );
}

export interface OverheadIndicatorProps {
  readonly id: OverheadIndicatorId;
  readonly overhead: NonNullable<SystemsDto>['overhead'];
  readonly commands: FlightDeckCommands;
}

/**
 * A guarded pushbutton shown but never pressed from here (IDG disconnect cannot be undone in
 * flight): drawn under its closed red guard, its lens still follows the aircraft.
 */
export function OverheadIndicator({ id, overhead, commands }: OverheadIndicatorProps) {
  const { title, name, spec } = OVERHEAD_BUTTONS[id];
  return (
    <PushbuttonGroup title={title}>
      <PushbuttonControl
        label={title.join(' ')}
        accessibleLabel={`${name} (guarded, from the aircraft only)`}
        spec={spec}
        hideLabel
        framed
        readOnly
        guarded
        on={false}
        lights={overhead.lights.pushbuttons[id]}
        lifecycle={commands.lifecycle([])}
        onToggle={() => undefined}
      />
    </PushbuttonGroup>
  );
}
