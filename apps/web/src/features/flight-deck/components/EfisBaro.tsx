import { mergeClasses } from '@fluentui/react-components';
import { useState } from 'react';
import type { EfisSide } from '@remote-cockpit/domain';
import type { SystemsDto } from '@remote-cockpit/shared';
import { StepKey } from '@remote-cockpit/ui';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import {
  BARO_UNIT_OPTIONS,
  baroAfter,
  baroSegmentText,
  formatBaro,
  parseBaro,
} from '../models/efis';
import { CommandStatus } from './CommandStatus';
import { EntryField } from './EntryField';
import { RotaryControl } from './RotaryControl';
import { SegmentDisplay } from './SegmentDisplay';
import { SimQnhButton } from './SimQnhButton';
import { lifecycleBorder } from './FcuWindow';
import { useFcuStyles } from './fcu-styles';
import { useBaroStyles as useStyles } from './efis-baro-styles';

export interface EfisBaroProps {
  readonly side: EfisSide;
  /** "Captain" or "First officer", for spoken names. */
  readonly owner: string;
  readonly efis: NonNullable<SystemsDto>['efis'][EfisSide];
  /** The simulator's sea-level pressure (hPa); `null` while unknown. */
  readonly simQnh: number | null;
  readonly commands: FlightDeckCommands;
}

/**
 * Baro reference, as on the EFIS panel: the QNH window with the inHg / hPa selector beside it, and
 * the baro knob (turn with − / +, tap to pull for STD or push back to QNH). Tapping the window
 * opens a typed QNH entry in its place; it closes on SET, Escape or when focus leaves it.
 */
export function EfisBaro({ side, owner, efis, simQnh, commands }: EfisBaroProps) {
  const styles = useStyles();
  const fcu = useFcuStyles();
  const [typing, setTyping] = useState(false);
  const target = (name: string) => `efis.${side}.${name}`;
  const std = efis.baroMode === 'std';
  const shown = formatBaro(efis.baro, efis.baroUnit);
  const baroLifecycle = commands.lifecycle([target('baro')]);
  const modeLifecycle = commands.lifecycle([target('baroMode')]);
  const turn = (direction: -1 | 1) => {
    const pressure = baroAfter(efis.baro, efis.baroUnit, direction);
    if (pressure !== null) commands.send({ type: 'efis.setBaro', side, pressure });
  };
  const step = (direction: -1 | 1, label: string) => (
    <StepKey
      accessibleLabel={`${owner} QNH: ${direction < 0 ? 'decrease' : 'increase'}`}
      disabled={std}
      onStep={() => {
        turn(direction);
      }}
    >
      {label}
    </StepKey>
  );

  const close = () => {
    setTyping(false);
  };
  const entry = (
    <EntryField
      label={`QNH (${efis.baroUnit})`}
      placeholder={efis.baroUnit === 'hPa' ? '1013' : '29.92'}
      inputMode={efis.baroUnit === 'hPa' ? 'numeric' : 'decimal'}
      focusOnOpen
      onDone={close}
      onCancel={close}
      onSubmit={(text) => {
        const parsed = parseBaro(text, efis.baroUnit);
        if (!parsed.ok) return parsed;
        commands.send({ type: 'efis.setBaro', side, pressure: parsed.pressure });
        return { ok: true };
      }}
    />
  );
  const qnhWindow = (
    <div className={mergeClasses(fcu.window, styles.window, lifecycleBorder(fcu, baroLifecycle))}>
      {/* The LCD: QNH lit above the setting; pulled to STD it reads "Std" and QNH goes out. */}
      <div className={mergeClasses(fcu.well, fcu.fluidWell, styles.well)}>
        <span
          className={mergeClasses(fcu.legends, styles.legend, std && fcu.legendUnlit)}
          aria-hidden="true"
        >
          QNH
        </span>
        <output
          className={mergeClasses(fcu.readout, styles.digits)}
          aria-label={`${owner} baro ${shown}`}
        >
          <SegmentDisplay variant="fcu" text={baroSegmentText(std, efis.baro, shown)} />
        </output>
      </div>
      <button
        type="button"
        className={styles.open}
        aria-label={`${owner} QNH: type a value`}
        disabled={std}
        onClick={() => {
          setTyping(true);
        }}
      />
    </div>
  );

  return (
    <div className={styles.root}>
      <div className={styles.top}>
        {typing && !std ? entry : qnhWindow}
        <RotaryControl
          label="BARO UNIT"
          hideLabel
          accessibleLabel={`${owner} baro unit`}
          options={BARO_UNIT_OPTIONS}
          value={efis.baroUnit}
          mini
          sweep={90}
          lifecycle={commands.lifecycle([target('baroUnit')])}
          onSelect={(unit) => {
            commands.send({ type: 'efis.baroUnit', side, unit });
          }}
        />
      </div>
      <CommandStatus lifecycle={modeLifecycle} control={`${owner} baro reference`}>
        <div className={styles.knobRow}>
          <SimQnhButton
            owner={owner}
            simQnh={simQnh}
            unit={efis.baroUnit}
            disabled={std}
            onSet={(pressure) => {
              commands.send({ type: 'efis.setBaro', side, pressure });
            }}
          />
          {step(-1, '−')}
          <button
            type="button"
            className={mergeClasses(styles.knob, std && styles.pulled)}
            aria-label={`${owner} baro knob: ${std ? 'push for QNH' : 'pull for STD'}`}
            aria-pressed={std}
            onClick={() => {
              commands.send({ type: 'efis.baroMode', side, mode: std ? 'qnh' : 'std' });
            }}
          >
            {std ? 'PUSH' : 'PULL'}
            <br />
            {std ? 'QNH' : 'STD'}
          </button>
          {step(1, '+')}
        </div>
      </CommandStatus>
      <CommandStatus lifecycle={baroLifecycle} control={`${owner} QNH`} />
    </div>
  );
}
