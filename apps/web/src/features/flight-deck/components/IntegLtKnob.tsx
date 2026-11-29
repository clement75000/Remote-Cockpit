import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { BrightnessKnob } from './BrightnessKnob';

export interface IntegLtKnobProps {
  readonly panelLights: NonNullable<SystemsDto>['panelLights'];
  readonly commands: FlightDeckCommands;
}

/** OVHD INTEG LT: a potentiometer knob, OFF to BRT, its setting read under it. */
export function IntegLtKnob({ panelLights, commands }: IntegLtKnobProps) {
  return (
    <BrightnessKnob
      title="OVHD INTEG LT"
      name="Overhead integral lighting"
      knob="skirt"
      value={panelLights.ovhdInteg}
      lifecycle={commands.lifecycle(['panelLight.ovhdInteg'])}
      onSelect={(brightness) => {
        commands.send({ type: 'panelLight.brightness', light: 'ovhdInteg', brightness });
      }}
    />
  );
}
