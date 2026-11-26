import { makeStyles, tokens } from '@fluentui/react-components';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import {
  MULTISCAN_OPTIONS,
  OFF_AUTO_OPTIONS,
  RADAR_MODE_OPTIONS,
  RADAR_SYS_OPTIONS,
} from '../models/efis';
import { ControlPanel } from './ControlPanel';
import { LeverSwitch } from './LeverSwitch';
import { RotaryControl } from './RotaryControl';

const useStyles = makeStyles({
  /**
   * As on the pedestal: MULTISCAN and GCS across the top, the MODE knob in the middle, SYS bottom
   * left and PWS bottom right.
   */
  body: { flexBasis: '100%', minWidth: 0, containerType: 'inline-size' },
  /**
   * As on the pedestal: MULTISCAN and GCS across the top, the MODE knob in the middle, SYS bottom
   * left and PWS bottom right. Wider: MODE between the two pairs of switches; widest: one row.
   */
  layout: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gridTemplateAreas: '"multiscan gcs" "mode mode" "sys pws"',
    justifyItems: 'center',
    alignItems: 'center',
    rowGap: tokens.spacingVerticalM,
    columnGap: tokens.spacingHorizontalM,
    '@container (min-width: 26rem)': {
      gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
      gridTemplateAreas: '"multiscan mode gcs" "sys mode pws"',
    },
    '@container (min-width: 50rem)': {
      gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
      gridTemplateAreas: '"multiscan gcs mode sys pws"',
    },
  },
  multiscan: { gridArea: 'multiscan' },
  gcs: { gridArea: 'gcs' },
  mode: { gridArea: 'mode' },
  sys: { gridArea: 'sys' },
  pws: { gridArea: 'pws' },
});

export interface RadarPanelProps {
  readonly radar: NonNullable<SystemsDto>['radar'];
  readonly commands: FlightDeckCommands;
}

const offAuto = (auto: boolean) => (auto ? 'auto' : 'off');

/**
 * Weather radar panel on the pedestal: MULTISCAN, GCS, MODE knob, SYS and PWS. GAIN and TILT are
 * left out: the A32NX does not simulate them.
 */
export function RadarPanel({ radar, commands }: RadarPanelProps) {
  const styles = useStyles();
  return (
    <ControlPanel title="WX RADAR" id="radar-title">
      <div className={styles.body}>
        <div className={styles.layout}>
          <div className={styles.multiscan}>
            <LeverSwitch
              title="MULTISCAN"
              accessibleLabel="Multiscan"
              options={MULTISCAN_OPTIONS}
              value={radar.multiscan ? 'auto' : 'man'}
              lifecycle={commands.lifecycle(['radar.multiscan'])}
              onSelect={(position) => {
                commands.send({ type: 'radar.multiscan', auto: position === 'auto' });
              }}
            />
          </div>
          <div className={styles.gcs}>
            <LeverSwitch
              title="GCS"
              accessibleLabel="Ground clutter suppression"
              options={OFF_AUTO_OPTIONS}
              value={offAuto(radar.gcs)}
              lifecycle={commands.lifecycle(['radar.gcs'])}
              onSelect={(position) => {
                commands.send({ type: 'radar.gcs', auto: position === 'auto' });
              }}
            />
          </div>
          <div className={styles.mode}>
            <RotaryControl
              label="MODE"
              accessibleLabel="Weather radar mode"
              options={RADAR_MODE_OPTIONS}
              value={radar.mode}
              compact
              sweep={200}
              lifecycle={commands.lifecycle(['radar.mode'])}
              onSelect={(mode) => {
                commands.send({ type: 'radar.mode', mode });
              }}
            />
          </div>
          <div className={styles.sys}>
            <LeverSwitch
              title="SYS"
              accessibleLabel="Weather radar system"
              options={RADAR_SYS_OPTIONS}
              value={radar.sys}
              middle="above"
              lifecycle={commands.lifecycle(['radar.sys'])}
              onSelect={(sys) => {
                commands.send({ type: 'radar.sys', sys });
              }}
            />
          </div>
          <div className={styles.pws}>
            <LeverSwitch
              title="PWS"
              accessibleLabel="Predictive windshear"
              options={OFF_AUTO_OPTIONS}
              value={offAuto(radar.pws)}
              lifecycle={commands.lifecycle(['radar.pws'])}
              onSelect={(position) => {
                commands.send({ type: 'radar.pws', auto: position === 'auto' });
              }}
            />
          </div>
        </div>
      </div>
    </ControlPanel>
  );
}
