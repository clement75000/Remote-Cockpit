import { makeStyles, tokens } from '@fluentui/react-components';
import type { SystemsDto } from '@remote-cockpit/shared';
import { aviationVars } from '@remote-cockpit/ui';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import {
  TCAS_MODE_OPTIONS,
  TCAS_TRAFFIC_OPTIONS,
  XPDR_MODE_OPTIONS,
  XPDR_SYSTEM_OPTIONS,
} from '../models/atc';
import { ON_OFF_OPTIONS, onOff } from '../models/panels';
import { RotaryControl } from './RotaryControl';

type Radios = NonNullable<SystemsDto>['radios'];

export const useAtcLegendStyles = makeStyles({
  /** A legend printed down the panel's edge, letter under letter ("A T C", "T C A S"). */
  vertical: {
    writingMode: 'vertical-rl',
    textOrientation: 'upright',
    alignSelf: 'center',
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.1em',
    color: aviationVars.avPanelLegend,
  },
  /** A legend printed under a knob (ALT RPTG). */
  under: {
    display: 'block',
    textAlign: 'center',
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.08em',
    color: aviationVars.avPanelLegend,
  },
});

const useStyles = makeStyles({
  atc: { display: 'flex', alignItems: 'stretch', gap: tokens.spacingHorizontalXS },
  stack: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  /**
   * TRAFFIC, MODE and the legend on one line where the card allows; on a phone, too narrow for
   * the 316 px row, MODE and the legend wrap under TRAFFIC instead of spilling out of the card.
   */
  tcas: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    columnGap: tokens.spacingHorizontalXS,
    rowGap: tokens.spacingVerticalS,
  },
  /** MODE and its legend wrap together, so "TCAS" never sits alone on a line. */
  tcasMode: { display: 'flex', alignItems: 'flex-end', gap: tokens.spacingHorizontalXS },
});

export interface KnobsProps {
  readonly radios: Radios;
  readonly commands: FlightDeckCommands;
}

/**
 * The three ATC knobs stacked as on the pedestal: mode (STBY AUTO ON), system (1 2) and
 * ALT RPTG (OFF ON), with "ATC" printed down their left side.
 */
export function AtcKnobs({ radios, commands }: KnobsProps) {
  const styles = useStyles();
  const legend = useAtcLegendStyles();
  const { atc } = radios;
  return (
    <div className={styles.atc} role="group" aria-label="ATC">
      <span className={legend.vertical} aria-hidden="true">
        ATC
      </span>
      <div className={styles.stack}>
        <RotaryControl
          label="MODE"
          accessibleLabel="Transponder mode"
          options={XPDR_MODE_OPTIONS}
          value={atc.mode}
          hideLabel
          compact
          lifecycle={commands.lifecycle(['transponder.mode'])}
          onSelect={(mode) => {
            commands.send({ type: 'transponder.mode', mode });
          }}
        />
        <RotaryControl
          label="XPDR"
          accessibleLabel="Transponder system"
          options={XPDR_SYSTEM_OPTIONS}
          value={atc.system === 1 ? '1' : '2'}
          hideLabel
          compact
          sweep={100}
          lifecycle={commands.lifecycle(['transponder.system'])}
          onSelect={(system) => {
            commands.send({ type: 'transponder.system', system: system === '1' ? 1 : 2 });
          }}
        />
        <div>
          <RotaryControl
            label="ALT RPTG"
            accessibleLabel="Altitude reporting"
            options={ON_OFF_OPTIONS}
            value={onOff(atc.altReporting)}
            hideLabel
            compact
            sweep={100}
            lifecycle={commands.lifecycle(['transponder.altReporting'])}
            onSelect={(position) => {
              commands.send({ type: 'transponder.altReporting', on: position === 'on' });
            }}
          />
          <span className={legend.under} aria-hidden="true">
            ALT RPTG
          </span>
        </div>
      </div>
    </div>
  );
}

/** The two TCAS knobs side by side, "TCAS" printed down their right side as on the pedestal. */
export function TcasKnobs({ radios, commands }: KnobsProps) {
  const styles = useStyles();
  const legend = useAtcLegendStyles();
  const { tcas } = radios;
  return (
    <div className={styles.tcas} role="group" aria-label="TCAS">
      <RotaryControl
        label="TRAFFIC"
        accessibleLabel="TCAS traffic display"
        options={TCAS_TRAFFIC_OPTIONS}
        value={tcas.traffic}
        hideLabel
        sweep={150}
        lifecycle={commands.lifecycle(['tcas.traffic'])}
        onSelect={(traffic) => {
          commands.send({ type: 'tcas.traffic', traffic });
        }}
      />
      <div className={styles.tcasMode}>
        <RotaryControl
          label="MODE"
          accessibleLabel="TCAS mode"
          options={TCAS_MODE_OPTIONS}
          value={tcas.mode}
          hideLabel
          compact
          lifecycle={commands.lifecycle(['tcas.mode'])}
          onSelect={(mode) => {
            commands.send({ type: 'tcas.mode', mode });
          }}
        />
        <span className={legend.vertical} aria-hidden="true">
          TCAS
        </span>
      </div>
    </div>
  );
}
