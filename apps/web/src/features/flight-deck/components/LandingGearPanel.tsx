import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { GEAR_LEG_IDS } from '@remote-cockpit/domain';
import type { SystemsDto } from '@remote-cockpit/shared';
import { aviationVars } from '@remote-cockpit/ui';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { GEAR_LEG_LABELS, GEAR_OPTIONS, gearLegLight } from '../models/flight-controls';
import { ControlPanel } from './ControlPanel';
import { GearLegIndicator } from './GearLegIndicator';
import { SwitchControl } from './SwitchControl';
import { TransitBadge } from './TransitBadge';
import { useControlStyles } from './control-styles';

const useStyles = makeStyles({
  // The three legs, nose first, as on the LDG GEAR indicator.
  legs: {
    display: 'grid',
    gridTemplateColumns: 'auto auto auto',
    alignItems: 'center',
    columnGap: tokens.spacingHorizontalS,
    rowGap: 0,
  },
  state: {
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.04em',
  },
  // Status colours (green locked down, amber unlocked); the word says it too.
  normal: { color: aviationVars.avNormal },
  caution: {
    color: aviationVars.avCaution,
    '@media (prefers-reduced-motion: no-preference)': {
      animationName: { '0%': { opacity: 1 }, '50%': { opacity: 0.35 }, '100%': { opacity: 1 } },
      animationDuration: '0.9s',
      animationIterationCount: 'infinite',
    },
  },
  neutral: { color: tokens.colorNeutralForeground2 },
});

export interface LandingGearPanelProps {
  readonly gear: NonNullable<SystemsDto>['flightControls']['landingGear'];
  readonly commands: FlightDeckCommands;
}

/** The gear lever, and each leg as the LDG GEAR indicator shows it. */
export function LandingGearPanel({ gear, commands }: LandingGearPanelProps) {
  const control = useControlStyles();
  const styles = useStyles();
  return (
    <ControlPanel title="LDG GEAR" id="landing-gear-title">
      <SwitchControl
        label="LDG GEAR"
        accessibleLabel="Landing gear lever"
        hideLabel
        options={GEAR_OPTIONS}
        value={gear.leverDown ? 'down' : 'up'}
        lifecycle={commands.lifecycle(['gear.lever'])}
        onSelect={(position) => {
          commands.send({ type: 'gear.lever', down: position === 'down' });
        }}
      />
      <div className={styles.legs} role="group" aria-label="Landing gear legs">
        {GEAR_LEG_IDS.map((leg) => {
          const light = gearLegLight(gear.legs[leg]);
          return [
            <span key={`${leg}-name`} className={control.caption}>
              {GEAR_LEG_LABELS[leg]}
            </span>,
            <GearLegIndicator
              key={`${leg}-leg`}
              extension={gear.extension[leg]}
              position={gear.legs[leg]}
            />,
            <span
              key={leg}
              className={mergeClasses(styles.state, styles[light.tone])}
              aria-label={`${GEAR_LEG_LABELS[leg]} gear ${light.label}`}
            >
              {light.label}
            </span>,
          ];
        })}
      </div>
      {GEAR_LEG_IDS.some((leg) => gear.legs[leg] === 'transit') ? (
        <TransitBadge what="Landing gear" />
      ) : null}
    </ControlPanel>
  );
}
