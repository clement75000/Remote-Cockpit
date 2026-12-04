import { makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';
import { FIRE_AGENT_IDS, type FireAgentId, type FireZone } from '@remote-cockpit/domain';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import type { PushbuttonSpec } from '../models/pushbuttons';
import { CommandStatus } from './CommandStatus';
import { FireHandle } from './FireHandle';
import { PushbuttonControl } from './PushbuttonControl';
import { PushbuttonGroup } from './PushbuttonGroup';
import { RoundKey } from './RoundKey';

/** AGENT: white SQUIB once the FIRE pushbutton is released, amber DISCH once discharged. */
const AGENT_PB: PushbuttonSpec = {
  upper: { text: 'SQUIB', tone: 'white' },
  lower: { text: 'DISCH', tone: 'amber' },
  onDescription: 'discharged',
};

/** Every command the FIRE panel sends, for its single status line. */
const FIRE_TARGETS: readonly string[] = [
  ...(['eng1', 'eng2', 'apu'] as const).flatMap((zone) => [
    `fire.${zone}`,
    `fire.${zone}.guard`,
    `fire.${zone}.test`,
  ]),
  ...FIRE_AGENT_IDS.map((agent) => `fire.${agent}`),
];

const useStyles = makeStyles({
  panel: {
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    // Size container: the dividers show only while the three zones share one row.
    containerType: 'inline-size',
  },
  /** ENG 1 | APU | ENG 2, left to right as on the overhead. */
  row: {
    width: '100%',
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    // The zones close together around their dividers, as on the panel, not spread to the edges.
    justifyContent: 'center',
    columnGap: tokens.spacingHorizontalXXL,
    rowGap: tokens.spacingVerticalS,
  },
  zone: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: tokens.spacingHorizontalS,
    // A phone can't hold AGENT, FIRE and AGENT on one line (~19rem): the FIRE pushbutton takes the
    // first line, its bottles and TEST centred under it.
    '@container (max-width: 19.5rem)': {
      flexWrap: 'wrap',
      justifyContent: 'center',
      columnGap: tokens.spacingHorizontalXL,
      rowGap: tokens.spacingVerticalS,
    },
  },
  handle: {
    display: 'flex',
    justifyContent: 'center',
    '@container (max-width: 19.5rem)': { order: -1, flexBasis: '100%' },
  },
  side: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' },
  /** The white line printed between ENG 1, APU and ENG 2: gone once the zones wrap, across once stacked. */
  divider: {
    alignSelf: 'stretch',
    width: tokens.strokeWidthThick,
    marginBlock: tokens.spacingVerticalXS,
    backgroundColor: aviationVars.avPanelLegend,
    // Separate ranges: overlapping container queries leave the order to the style engine.
    '@container (min-width: 19.51rem) and (max-width: 45.99rem)': { display: 'none' },
    // Zones stacked (a phone): a rule across between them, so each zone's bottles read as its own.
    '@container (max-width: 19.5rem)': {
      display: 'block',
      flexBasis: '100%',
      width: 'auto',
      height: tokens.strokeWidthThick,
      marginBlock: tokens.spacingVerticalXS,
    },
  },
});

export interface FirePanelProps {
  readonly systems: NonNullable<SystemsDto>;
  readonly commands: FlightDeckCommands;
  readonly can: (capability: 'engines' | 'apu') => boolean;
}

/** Overhead FIRE panel: guarded FIRE pushbuttons, AGENT bottles and TEST, lit by the aircraft. */
export function FirePanel({ systems, commands, can }: FirePanelProps) {
  const styles = useStyles();
  const { fire, firePanel } = systems;
  const agent = (id: FireAgentId, label: string) => (
    <PushbuttonGroup title={[label]}>
      <PushbuttonControl
        label={label}
        accessibleLabel={`${id.startsWith('apu') ? 'APU' : `Engine ${id.slice(3, 4)}`} ${label.toLowerCase()}`}
        spec={AGENT_PB}
        hideLabel
        framed
        on={firePanel.agentsDischarged[id]}
        lights={firePanel.lights.agents[id]}
        lifecycle={commands.lifecycle([`fire.${id}`])}
        hideStatus
        onToggle={() => {
          if (!firePanel.agentsDischarged[id]) commands.send({ type: 'fire.agent', agent: id });
        }}
      />
    </PushbuttonGroup>
  );
  const test = (zone: FireZone) => (
    <RoundKey
      legend="TEST"
      name={`${zone === 'apu' ? 'APU' : `Engine ${zone.slice(3)}`} fire test`}
      onPress={() => {
        commands.send({ type: 'fire.test', zone });
      }}
    />
  );
  const handle = (zone: FireZone, title: string, name: string) => (
    <div className={styles.handle}>
      <FireHandle
        zone={zone}
        title={title}
        name={name}
        released={fire[zone]}
        guardOpen={firePanel.guards[zone]}
        lit={firePanel.lights.handles[zone]}
        commands={commands}
      />
    </div>
  );
  return (
    <div className={styles.panel}>
      <div className={styles.row}>
        {can('engines') ? (
          <div className={styles.zone}>
            <div className={styles.side}>
              {agent('eng1Agent1', 'AGENT 1')}
              {test('eng1')}
            </div>
            {handle('eng1', 'ENG 1', 'Engine 1 fire pushbutton')}
            {agent('eng1Agent2', 'AGENT 2')}
          </div>
        ) : null}
        {can('engines') && can('apu') ? (
          <span aria-hidden="true" className={styles.divider} />
        ) : null}
        {can('apu') ? (
          <div className={styles.zone}>
            {agent('apuAgent', 'AGENT')}
            {handle('apu', 'APU', 'APU fire pushbutton')}
            <div className={styles.side}>{test('apu')}</div>
          </div>
        ) : null}
        {can('engines') && can('apu') ? (
          <span aria-hidden="true" className={styles.divider} />
        ) : null}
        {can('engines') ? (
          <div className={styles.zone}>
            {agent('eng2Agent1', 'AGENT 1')}
            {handle('eng2', 'ENG 2', 'Engine 2 fire pushbutton')}
            <div className={styles.side}>
              {agent('eng2Agent2', 'AGENT 2')}
              {test('eng2')}
            </div>
          </div>
        ) : null}
      </div>
      {/* One line for the whole panel, so a refusal never moves the buttons. */}
      <CommandStatus lifecycle={commands.lifecycle(FIRE_TARGETS)} control="Fire" />
    </div>
  );
}
