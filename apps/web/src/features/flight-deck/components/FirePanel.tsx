import { makeStyles, tokens } from '@fluentui/react-components';
import { FIRE_AGENT_IDS, type FireAgentId, type FireZone } from '@remote-cockpit/domain';
import type { SystemsDto } from '@remote-cockpit/shared';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import type { PushbuttonSpec } from '../models/pushbuttons';
import { CommandStatus } from './CommandStatus';
import { FireHandle } from './FireHandle';
import { PushbuttonControl } from './PushbuttonControl';
import { PushbuttonGroup } from './PushbuttonGroup';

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
  panel: { width: '100%', display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  /** ENG 1 | APU | ENG 2, left to right as on the overhead. */
  row: {
    width: '100%',
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalS,
  },
  zone: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: tokens.spacingHorizontalS,
  },
  side: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' },
  /** TEST printed on the panel above its round push button, as on the overhead. */
  testGroup: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' },
  testLegend: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.08em',
    color: aviationVars.avPanelLegend,
  },
  /** A small round black push button in a bezel; the whole 44 px circle is the touch target. */
  testKey: {
    width: touchTarget.minimum,
    height: touchTarget.minimum,
    padding: 0,
    borderRadius: '50%',
    border: `${tokens.strokeWidthThicker} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground1,
    boxShadow: `inset 0 0 0 5px ${tokens.colorNeutralBackground3}, inset 0 3px 6px ${tokens.colorNeutralShadowAmbient}`,
    cursor: 'pointer',
    touchAction: 'manipulation',
    '@media (prefers-reduced-motion: no-preference)': {
      transitionProperty: 'transform, box-shadow',
      transitionDuration: tokens.durationUltraFast,
    },
    ':active': {
      transform: 'scale(0.92)',
      boxShadow: `inset 0 0 0 6px ${tokens.colorNeutralBackground3}, inset 0 1px 2px ${tokens.colorNeutralShadowAmbient}`,
    },
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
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
    <span className={styles.testGroup}>
      <span className={styles.testLegend} aria-hidden="true">
        TEST
      </span>
      <button
        type="button"
        className={styles.testKey}
        aria-label={`${zone === 'apu' ? 'APU' : `Engine ${zone.slice(3)}`} fire test`}
        onClick={() => {
          commands.send({ type: 'fire.test', zone });
        }}
      />
    </span>
  );
  const handle = (zone: FireZone, title: string, name: string) => (
    <FireHandle
      zone={zone}
      title={title}
      name={name}
      released={fire[zone]}
      guardOpen={firePanel.guards[zone]}
      lit={firePanel.lights.handles[zone]}
      commands={commands}
    />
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
        {can('apu') ? (
          <div className={styles.zone}>
            {agent('apuAgent', 'AGENT')}
            {handle('apu', 'APU', 'APU fire pushbutton')}
            <div className={styles.side}>{test('apu')}</div>
          </div>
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
