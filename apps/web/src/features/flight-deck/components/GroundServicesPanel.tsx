import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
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
  /** The four services 2 × 2, each button as wide as its half of the card. */
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gap: tokens.spacingHorizontalM,
    width: '100%',
  },
  service: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: tokens.spacingVerticalXS,
    minWidth: 0,
  },
  button: { width: '100%' },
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
    <ControlPanel title="GROUND SERVICES" id="ground-services-title" top>
      <p className={control.notice}>
        Press to call a service, again to send it away. Vehicles take a while to arrive.
      </p>
      <div className={styles.grid}>
        {GROUND_SERVICES.map((spec) => {
          const status = groundServiceStatus(spec, inputs);
          return (
            <div key={spec.service} className={styles.service}>
              <button
                type="button"
                className={mergeClasses(control.button, styles.button)}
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
