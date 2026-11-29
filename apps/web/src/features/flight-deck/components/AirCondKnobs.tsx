import { celsius } from '@remote-cockpit/domain';
import { makeStyles, tokens } from '@fluentui/react-components';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import {
  AIR_COND_ZONES,
  PACK_FLOW_OPTIONS,
  X_BLEED_OPTIONS,
  ZONE_TEMP_OPTIONS,
  formatZoneTemp,
  zoneTempDetent,
} from '../models/aircond';
import { RotaryControl } from './RotaryControl';

type AirCond = NonNullable<SystemsDto>['overhead']['airCond'];

const useStyles = makeStyles({
  /** The zone knob, its selected temperature read under it. */
  zone: { display: 'flex', flexDirection: 'column', alignItems: 'center' },
  temp: {
    minWidth: '4.5em',
    textAlign: 'center',
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightSemibold,
    fontVariantNumeric: 'tabular-nums',
    color: tokens.colorNeutralForeground1,
  },
});

export interface AirCondKnobProps {
  readonly airCond: AirCond;
  readonly commands: FlightDeckCommands;
}

/** PACK FLOW rotary selector: LO / NORM / HI, as on the overhead. */
export function PackFlowKnob({ airCond, commands }: AirCondKnobProps) {
  return (
    <RotaryControl
      label="PACK FLOW"
      accessibleLabel="Pack flow"
      options={PACK_FLOW_OPTIONS}
      value={airCond.packFlow}
      knob="skirt"
      compact
      lifecycle={commands.lifecycle(['aircond.packFlow'])}
      onSelect={(flow) => {
        commands.send({ type: 'aircond.packFlow', flow });
      }}
    />
  );
}

/** X BLEED rotary selector: SHUT / AUTO / OPEN, as on the overhead. */
export function XBleedKnob({ airCond, commands }: AirCondKnobProps) {
  return (
    <RotaryControl
      label="X BLEED"
      accessibleLabel="Crossbleed"
      knob="skirt"
      options={X_BLEED_OPTIONS}
      value={airCond.xBleed}
      compact
      lifecycle={commands.lifecycle(['aircond.xBleed'])}
      onSelect={(position) => {
        commands.send({ type: 'aircond.xBleed', position });
      }}
    />
  );
}

type ZoneId = (typeof AIR_COND_ZONES)[number]['id'];

/** One zone temperature knob, COLD to HOT, its selected temperature read under it. */
export function ZoneTempKnob({
  airCond,
  commands,
  zone,
}: AirCondKnobProps & { readonly zone: ZoneId }) {
  const styles = useStyles();
  const info = AIR_COND_ZONES.find((candidate) => candidate.id === zone);
  if (!info) return null;
  const { id, label, name } = info;
  const current = airCond.zoneTemps[id];
  return (
    <div className={styles.zone}>
      <RotaryControl
        label={label}
        accessibleLabel={name}
        knob="skirt"
        options={ZONE_TEMP_OPTIONS}
        value={zoneTempDetent(current)}
        compact
        sweep={240}
        framedLabel
        lifecycle={commands.lifecycle([`aircond.${id}`])}
        onSelect={(value) => {
          commands.send({
            type: 'aircond.zoneTemp',
            zone: id,
            temperature: celsius(Number(value)),
          });
        }}
      />
      <output className={styles.temp} aria-label={`${name} ${formatZoneTemp(current)}`}>
        {formatZoneTemp(current)}
      </output>
    </div>
  );
}
