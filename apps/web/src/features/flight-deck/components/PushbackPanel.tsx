import { mergeClasses } from '@fluentui/react-components';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { ON_OFF_OPTIONS, onOff } from '../models/panels';
import {
  PUSHBACK_TARGETS,
  TUG_OPTIONS,
  pushbackView,
  speedText,
  steerText,
} from '../models/pushback';
import { CommandStatus } from './CommandStatus';
import { ControlPanel } from './ControlPanel';
import { SwitchControl } from './SwitchControl';
import { TugSlider } from './TugSlider';
import { useControlStyles } from './control-styles';

export interface PushbackPanelProps {
  readonly systems: NonNullable<SystemsDto>;
  readonly commands: FlightDeckCommands;
}

/** The pushback tug: call it, then set its speed and steering with sliders, and stop (FR-FD-08). */
export function PushbackPanel({ systems, commands }: PushbackPanelProps) {
  const control = useControlStyles();
  const { ground } = systems;
  const { tug } = ground;
  const view = pushbackView({
    called: ground.pushback,
    status: tug.status,
    speedFactor: tug.speedFactor,
    parkingBrake: ground.parkingBrake,
  });
  const motion = commands.lifecycle([PUSHBACK_TARGETS.speed, PUSHBACK_TARGETS.steer]);
  return (
    <ControlPanel title="PUSHBACK" id="pushback-title" top>
      <p className={control.notice} aria-live="polite">
        {view.notice}
      </p>
      <div className={control.switches}>
        <SwitchControl
          label="TUG"
          accessibleLabel="Pushback tug"
          options={TUG_OPTIONS}
          value={view.tug}
          note={view.tugNote}
          lifecycle={commands.lifecycle([PUSHBACK_TARGETS.tug])}
          onSelect={(request) => {
            commands.send({ type: 'pushback.tug', attached: request === 'call' });
          }}
        />
        <SwitchControl
          label="PARK BRK"
          accessibleLabel="Parking brake"
          options={ON_OFF_OPTIONS}
          value={onOff(ground.parkingBrake)}
          lifecycle={commands.lifecycle(['ground.parkingBrake'])}
          onSelect={(position) => {
            commands.send({ type: 'ground.parkingBrake', on: position === 'on' });
          }}
        />
      </div>
      <TugSlider
        label="SPEED"
        accessibleLabel="Tug speed"
        low="BACK"
        high="FWD"
        value={tug.speedFactor}
        format={speedText}
        disabled={!view.canDrive}
        lifecycle={commands.lifecycle([PUSHBACK_TARGETS.speed])}
        onSet={(factor) => {
          commands.send({ type: 'pushback.speed', factor });
        }}
      />
      <TugSlider
        label="STEERING"
        accessibleLabel="Tug steering"
        low="LEFT"
        high="RIGHT"
        value={tug.steerFactor}
        format={steerText}
        disabled={!view.canDrive}
        lifecycle={commands.lifecycle([PUSHBACK_TARGETS.steer])}
        onSet={(factor) => {
          commands.send({ type: 'pushback.steer', factor });
        }}
      />
      <CommandStatus lifecycle={motion} control="Tug stop" className={control.fill}>
        <button
          type="button"
          className={mergeClasses(control.button, control.fill)}
          disabled={!view.canDrive}
          aria-label="Stop the tug: speed and steering to zero"
          onClick={() => {
            commands.send({ type: 'pushback.speed', factor: 0 });
            commands.send({ type: 'pushback.steer', factor: 0 });
          }}
        >
          STOP
        </button>
      </CommandStatus>
    </ControlPanel>
  );
}
