import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import {
  TCAS_MODE_OPTIONS,
  TCAS_TRAFFIC_OPTIONS,
  XPDR_MODE_OPTIONS,
  XPDR_SYSTEM_OPTIONS,
} from '../models/atc';
import { ON_OFF_OPTIONS, onOff } from '../models/panels';
import { parseSquawk } from '../models/radio';
import { CommandStatus } from './CommandStatus';
import { ControlGroup } from './ControlGroup';
import { ControlPanel } from './ControlPanel';
import { EntryField } from './EntryField';
import { SegmentDisplay } from './SegmentDisplay';
import { SwitchControl } from './SwitchControl';
import { useControlStyles } from './control-styles';

export interface AtcPanelProps {
  readonly radios: NonNullable<SystemsDto>['radios'];
  readonly commands: FlightDeckCommands;
}

/** Pedestal ATC/TCAS panel: squawk and IDENT, transponder selectors, TCAS selectors. */
export function AtcPanel({ radios, commands }: AtcPanelProps) {
  const control = useControlStyles();
  const { atc, tcas } = radios;
  return (
    <ControlPanel title="ATC · TCAS" id="xpdr-title" icon="transponder" wide>
      <ControlGroup title="CODE" inline>
        <div className={control.column}>
          <CommandStatus lifecycle={commands.lifecycle(['transponder.code'])} control="Transponder">
            <output aria-label={`Squawk ${radios.transponderCode}`}>
              <SegmentDisplay className={control.segmentWindow} text={radios.transponderCode} />
            </output>
          </CommandStatus>
        </div>
        <div className={control.column}>
          <span className={control.legend} aria-hidden="true">
            IDENT
          </span>
          <CommandStatus lifecycle={commands.lifecycle(['transponder.ident'])} control="IDENT">
            <button
              type="button"
              className={control.button}
              aria-pressed={atc.ident}
              onClick={() => {
                commands.send({ type: 'transponder.ident' });
              }}
            >
              IDENT
            </button>
          </CommandStatus>
        </div>
        <EntryField
          label="SQUAWK"
          placeholder="2000"
          inputMode="numeric"
          onSubmit={(text) => {
            const parsed = parseSquawk(text);
            if (!parsed.ok) return parsed;
            commands.send({ type: 'transponder.setCode', code: parsed.code });
            return { ok: true };
          }}
        />
      </ControlGroup>
      <ControlGroup title="TRANSPONDER" inline>
        <SwitchControl
          label="XPDR"
          accessibleLabel="Transponder system"
          options={XPDR_SYSTEM_OPTIONS}
          value={atc.system === 1 ? '1' : '2'}
          lifecycle={commands.lifecycle(['transponder.system'])}
          onSelect={(system) => {
            commands.send({ type: 'transponder.system', system: system === '1' ? 1 : 2 });
          }}
        />
        <SwitchControl
          label="MODE"
          accessibleLabel="Transponder mode"
          options={XPDR_MODE_OPTIONS}
          value={atc.mode}
          lifecycle={commands.lifecycle(['transponder.mode'])}
          onSelect={(mode) => {
            commands.send({ type: 'transponder.mode', mode });
          }}
        />
        <SwitchControl
          label="ALT RPTG"
          accessibleLabel="Altitude reporting"
          options={ON_OFF_OPTIONS}
          value={onOff(atc.altReporting)}
          lifecycle={commands.lifecycle(['transponder.altReporting'])}
          onSelect={(position) => {
            commands.send({ type: 'transponder.altReporting', on: position === 'on' });
          }}
        />
      </ControlGroup>
      <ControlGroup title="TCAS" inline>
        <SwitchControl
          label="TRAFFIC"
          accessibleLabel="TCAS traffic display"
          options={TCAS_TRAFFIC_OPTIONS}
          value={tcas.traffic}
          lifecycle={commands.lifecycle(['tcas.traffic'])}
          onSelect={(traffic) => {
            commands.send({ type: 'tcas.traffic', traffic });
          }}
        />
        <SwitchControl
          label="MODE"
          accessibleLabel="TCAS mode"
          options={TCAS_MODE_OPTIONS}
          value={tcas.mode}
          lifecycle={commands.lifecycle(['tcas.mode'])}
          onSelect={(mode) => {
            commands.send({ type: 'tcas.mode', mode });
          }}
        />
      </ControlGroup>
    </ControlPanel>
  );
}
