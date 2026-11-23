import { PITCH_TRIM_RANGE, RUDDER_TRIM_LIMIT, trimAngle } from '@remote-cockpit/domain';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import {
  TRIM_STEP,
  formatPitchTrim,
  formatRudderTrim,
  parsePitchTrim,
  pitchTrimAfter,
  rudderTrimAfter,
} from '../models/flight-controls';
import { CommandStatus } from './CommandStatus';
import { ControlPanel } from './ControlPanel';
import { EntryField } from './EntryField';
import { StepControl } from './StepControl';

export interface TrimPanelProps {
  /** Degrees, positive = nose up. */
  readonly pitch: number;
  /** Degrees, negative = nose left. */
  readonly rudder: number;
  readonly commands: FlightDeckCommands;
  /** One of the two panels only, to place each on its own in a layout; both by default. */
  readonly only?: 'pitch' | 'rudder';
}

/** Pitch trim wheel and rudder trim, as two panels: steps, a typed takeoff trim, and RESET. */
export function TrimPanel({ pitch, rudder, commands, only }: TrimPanelProps) {
  const setPitch = (delta: number) => {
    commands.send({ type: 'trim.pitch', angle: pitchTrimAfter(pitch, delta) });
  };
  const setRudder = (delta: number) => {
    commands.send({ type: 'trim.rudder', angle: rudderTrimAfter(rudder, delta) });
  };
  return (
    <>
      {only === 'rudder' ? null : (
        <ControlPanel title="PITCH TRIM" id="pitch-trim-title">
          <StepControl
            label="PITCH"
            name="Pitch trim"
            value={formatPitchTrim(pitch)}
            decreaseLabel="DN"
            increaseLabel="UP"
            onDecrease={
              pitch <= PITCH_TRIM_RANGE.min
                ? null
                : () => {
                    setPitch(-TRIM_STEP);
                  }
            }
            onIncrease={
              pitch >= PITCH_TRIM_RANGE.max
                ? null
                : () => {
                    setPitch(TRIM_STEP);
                  }
            }
          />
          <CommandStatus lifecycle={commands.lifecycle(['trim.pitch'])} control="Pitch trim">
            <EntryField
              label="T.O. TRIM"
              placeholder="1.2 UP"
              inputMode="decimal"
              onSubmit={(text) => {
                const parsed = parsePitchTrim(text);
                if (!parsed.ok) return parsed;
                commands.send({ type: 'trim.pitch', angle: parsed.angle });
                return { ok: true };
              }}
            />
          </CommandStatus>
        </ControlPanel>
      )}
      {only === 'pitch' ? null : (
        <ControlPanel title="RUDDER TRIM" id="rudder-trim-title">
          <CommandStatus lifecycle={commands.lifecycle(['trim.rudder'])} control="Rudder trim">
            <StepControl
              label="RUDDER"
              name="Rudder trim"
              value={formatRudderTrim(rudder)}
              decreaseLabel="L"
              increaseLabel="R"
              onDecrease={
                rudder <= -RUDDER_TRIM_LIMIT
                  ? null
                  : () => {
                      setRudder(-TRIM_STEP);
                    }
              }
              onIncrease={
                rudder >= RUDDER_TRIM_LIMIT
                  ? null
                  : () => {
                      setRudder(TRIM_STEP);
                    }
              }
              onReset={() => {
                commands.send({ type: 'trim.rudder', angle: trimAngle(0) });
              }}
            />
          </CommandStatus>
        </ControlPanel>
      )}
    </>
  );
}
