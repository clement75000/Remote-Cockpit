import { makeStyles, tokens } from '@fluentui/react-components';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import {
  GROUND_SERVICES,
  groundServiceStatus,
  groundServiceTarget,
} from '../models/ground-services';
import { CommandStatus } from './CommandStatus';
import { ControlPanel } from './ControlPanel';
import { useControlStyles } from './control-styles';

const useStyles = makeStyles({
  service: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: tokens.spacingVerticalXS,
    minWidth: '9rem',
  },
});

export interface GroundServicesPanelProps {
  readonly systems: NonNullable<SystemsDto>;
  readonly commands: FlightDeckCommands;
}

/** Jet bridge, GPU, baggage and catering trucks: each press calls the vehicle or sends it away. */
export function GroundServicesPanel({ systems, commands }: GroundServicesPanelProps) {
  const control = useControlStyles();
  const styles = useStyles();
  const inputs = {
    doors: systems.ground.doors,
    externalPowerAvailable: systems.overhead.externalPower.available,
  };
  return (
    <ControlPanel title="GROUND SERVICES" id="ground-services-title">
      <div className={control.switches}>
        <p className={control.notice}>
          Press to call a service, again to send it away. Vehicles take a while to arrive.
        </p>
        {GROUND_SERVICES.map((spec) => {
          const status = groundServiceStatus(spec, inputs);
          return (
            <div key={spec.service} className={styles.service}>
              <button
                type="button"
                className={control.button}
                aria-label={`${spec.name}: call or send away. ${status}`}
                onClick={() => {
                  commands.send({ type: 'groundService.toggle', service: spec.service });
                }}
              >
                {spec.label}
              </button>
              <span className={control.caption} aria-hidden="true">
                {status}
              </span>
            </div>
          );
        })}
      </div>
      <CommandStatus
        lifecycle={commands.lifecycle(GROUND_SERVICES.map((s) => groundServiceTarget(s.service)))}
        control="Ground service"
      />
    </ControlPanel>
  );
}
