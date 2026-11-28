import { makeStyles, tokens } from '@fluentui/react-components';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { MAIN_PANEL_LIGHTS } from '../models/efis';
import { BrightnessKnob } from './BrightnessKnob';
import { ControlPanel } from './ControlPanel';

const useStyles = makeStyles({
  /** The knobs side by side, as on the panel, wrapping when the card is narrow. */
  row: {
    flexBasis: '100%',
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(6.5rem, 1fr))',
    justifyItems: 'center',
    gap: tokens.spacingHorizontalM,
  },
});

export interface PanelLightingPanelProps {
  readonly values: NonNullable<SystemsDto>['panelLights'];
  readonly commands: FlightDeckCommands;
}

/** PANEL LIGHTING: FLOOD LT and INTEG LT potentiometers, OFF to BRT, each with its read-back. */
export function PanelLightingPanel({ values, commands }: PanelLightingPanelProps) {
  const styles = useStyles();
  return (
    <ControlPanel title="PANEL LIGHTING" id="panel-lighting-title">
      <div className={styles.row}>
        {MAIN_PANEL_LIGHTS.map(({ id, title, subtitle, name }) => (
          <BrightnessKnob
            key={id}
            title={title}
            subtitle={subtitle}
            name={name}
            value={values[id]}
            lifecycle={commands.lifecycle([`panelLight.${id}`])}
            onSelect={(brightness) => {
              commands.send({ type: 'panelLight.brightness', light: id, brightness });
            }}
          />
        ))}
      </div>
    </ControlPanel>
  );
}
