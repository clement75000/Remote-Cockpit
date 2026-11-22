import type { EfisSide } from '@remote-cockpit/domain';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import {
  BARO_MODE_OPTIONS,
  BARO_UNIT_OPTIONS,
  ND_MODE_OPTIONS,
  formatBaro,
  parseBaro,
} from '../models/efis';
import { ON_OFF_OPTIONS, onOff } from '../models/panels';
import { CommandStatus } from './CommandStatus';
import { ControlPanel } from './ControlPanel';
import { EntryField } from './EntryField';
import { NdFilterButtons } from './NdFilterButtons';
import { TerrOnNdButton } from './TerrOnNdButton';
import { SwitchControl } from './SwitchControl';
import { useControlStyles } from './control-styles';

export interface EfisPanelProps {
  readonly side: EfisSide;
  readonly title: string;
  /** "Captain" or "First officer", for spoken names. */
  readonly owner: string;
  readonly efis: NonNullable<SystemsDto>['efis'][EfisSide];
  readonly commands: FlightDeckCommands;
}

/** One EFIS control panel on the glareshield: ND overlay keys, baro reference, LS and ND mode. */
export function EfisPanel({ side, title, owner, efis, commands }: EfisPanelProps) {
  const control = useControlStyles();
  const baroShown = formatBaro(efis.baro, efis.baroUnit);
  const target = (name: string) => `efis.${side}.${name}`;
  return (
    <ControlPanel title={title} id={`efis-${side}-title`}>
      <NdFilterButtons
        side={side}
        owner={owner}
        filter={efis.ndFilter}
        arpt={efis.arpt}
        commands={commands}
      />
      <div>
        <span className={control.caption}>BARO</span>
        <output className={control.readout} aria-label={`${owner} baro ${baroShown}`}>
          {baroShown}
        </output>
      </div>
      <SwitchControl
        label="STD / QNH"
        accessibleLabel={`${owner} baro reference`}
        options={BARO_MODE_OPTIONS}
        value={efis.baroMode === 'std' ? 'std' : 'qnh'}
        lifecycle={commands.lifecycle([target('baroMode')])}
        onSelect={(mode) => {
          commands.send({ type: 'efis.baroMode', side, mode });
        }}
      />
      {efis.baroMode === 'std' ? null : (
        <div>
          <EntryField
            label={`QNH (${efis.baroUnit})`}
            placeholder={efis.baroUnit === 'hPa' ? '1013' : '29.92'}
            inputMode={efis.baroUnit === 'hPa' ? 'numeric' : 'decimal'}
            onSubmit={(text) => {
              const parsed = parseBaro(text, efis.baroUnit);
              if (!parsed.ok) return parsed;
              commands.send({ type: 'efis.setBaro', side, pressure: parsed.pressure });
              return { ok: true };
            }}
          />
          <CommandStatus
            lifecycle={commands.lifecycle([target('baro')])}
            control={`${owner} QNH`}
          />
        </div>
      )}
      <SwitchControl
        label="BARO UNIT"
        accessibleLabel={`${owner} baro unit`}
        options={BARO_UNIT_OPTIONS}
        value={efis.baroUnit}
        lifecycle={commands.lifecycle([target('baroUnit')])}
        onSelect={(unit) => {
          commands.send({ type: 'efis.baroUnit', side, unit });
        }}
      />
      <SwitchControl
        label="LS"
        accessibleLabel={`${owner} LS`}
        options={ON_OFF_OPTIONS}
        value={onOff(efis.ls)}
        lifecycle={commands.lifecycle([target('ls')])}
        onSelect={(position) => {
          commands.send({ type: 'efis.ls', side, on: position === 'on' });
        }}
      />
      <SwitchControl
        label="ND MODE"
        accessibleLabel={`${owner} ND mode`}
        options={ND_MODE_OPTIONS}
        value={efis.ndMode}
        lifecycle={commands.lifecycle([target('ndMode')])}
        onSelect={(mode) => {
          commands.send({ type: 'efis.ndMode', side, mode });
        }}
      />
      <TerrOnNdButton side={side} owner={owner} on={efis.terrOnNd} commands={commands} />
    </ControlPanel>
  );
}
