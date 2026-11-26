import { makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { DISPLAY_SIDES } from '../models/efis';
import { BrightnessKnob } from './BrightnessKnob';
import { ControlPanel } from './ControlPanel';

const useStyles = makeStyles({
  /** CAPT and F/O side by side; stacked when the card is narrow. */
  sides: {
    flexBasis: '100%',
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(13rem, 1fr))',
    gap: tokens.spacingHorizontalL,
  },
  /** One pilot's console: PFD and ND knobs, framed by a printed line as on the panel. */
  side: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    justifyItems: 'center',
    gap: tokens.spacingHorizontalS,
    margin: 0,
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalS} ${tokens.spacingVerticalS}`,
    border: `${tokens.strokeWidthThin} solid ${aviationVars.avPanelLegend}`,
    borderRadius: tokens.borderRadiusMedium,
    minWidth: 0,
  },
  sideName: {
    padding: `0 ${tokens.spacingHorizontalXS}`,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.08em',
    color: tokens.colorNeutralForeground2,
  },
});

export interface DisplayBrightnessPanelProps {
  readonly displays: NonNullable<SystemsDto>['displays'];
  readonly commands: FlightDeckCommands;
}

/** PFD and ND brightness knobs of both pilots, OFF to BRT, as on the side consoles. */
export function DisplayBrightnessPanel({ displays, commands }: DisplayBrightnessPanelProps) {
  const styles = useStyles();
  return (
    <ControlPanel title="DISPLAY BRIGHTNESS" id="brightness-title">
      <div className={styles.sides}>
        {DISPLAY_SIDES.map(({ side, knobs }) => (
          <fieldset key={side} className={styles.side}>
            <legend className={styles.sideName}>{side}</legend>
            {knobs.map(({ id, title, name }) => (
              <BrightnessKnob
                key={id}
                title={title}
                name={name}
                value={displays[id]}
                lifecycle={commands.lifecycle([`display.${id}`])}
                onSelect={(brightness) => {
                  commands.send({ type: 'display.brightness', display: id, brightness });
                }}
              />
            ))}
          </fieldset>
        ))}
      </div>
    </ControlPanel>
  );
}
