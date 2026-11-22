import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { OFF_AUTO_OPTIONS, RADAR_MODE_OPTIONS, RADAR_SYS_OPTIONS } from '../models/efis';
import { ControlPanel } from './ControlPanel';
import { SwitchControl } from './SwitchControl';

export interface RadarPanelProps {
  readonly radar: NonNullable<SystemsDto>['radar'];
  readonly commands: FlightDeckCommands;
}

const offAuto = (auto: boolean) => (auto ? 'auto' : 'off');

/** Weather radar panel on the pedestal: SYS, MODE, GCS and PWS. */
export function RadarPanel({ radar, commands }: RadarPanelProps) {
  return (
    <ControlPanel title="WX RADAR" id="radar-title">
      <SwitchControl
        label="SYS"
        accessibleLabel="Weather radar system"
        options={RADAR_SYS_OPTIONS}
        value={radar.sys}
        lifecycle={commands.lifecycle(['radar.sys'])}
        onSelect={(sys) => {
          commands.send({ type: 'radar.sys', sys });
        }}
      />
      <SwitchControl
        label="MODE"
        accessibleLabel="Weather radar mode"
        options={RADAR_MODE_OPTIONS}
        value={radar.mode}
        lifecycle={commands.lifecycle(['radar.mode'])}
        onSelect={(mode) => {
          commands.send({ type: 'radar.mode', mode });
        }}
      />
      <SwitchControl
        label="GCS"
        accessibleLabel="Ground clutter suppression"
        options={OFF_AUTO_OPTIONS}
        value={offAuto(radar.gcs)}
        lifecycle={commands.lifecycle(['radar.gcs'])}
        onSelect={(position) => {
          commands.send({ type: 'radar.gcs', auto: position === 'auto' });
        }}
      />
      <SwitchControl
        label="PWS"
        accessibleLabel="Predictive windshear"
        options={OFF_AUTO_OPTIONS}
        value={offAuto(radar.pws)}
        lifecycle={commands.lifecycle(['radar.pws'])}
        onSelect={(position) => {
          commands.send({ type: 'radar.pws', auto: position === 'auto' });
        }}
      />
    </ControlPanel>
  );
}
