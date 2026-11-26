import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import type { EfisSide } from '@remote-cockpit/domain';
import type { SystemsDto } from '@remote-cockpit/shared';
import { StepKey, aviationVars, touchTarget } from '@remote-cockpit/ui';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { BARO_UNIT_OPTIONS, baroAfter, formatBaro, parseBaro } from '../models/efis';
import { CommandStatus } from './CommandStatus';
import { EntryField } from './EntryField';
import { RotaryControl } from './RotaryControl';
import { lifecycleBorder } from './FcuWindow';
import { useFcuStyles } from './fcu-styles';

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS, minWidth: 0 },
  legend: { justifyContent: 'center' },
  /** −, the PULL STD knob, +: the knob turns by the keys and pulls / pushes by a tap. */
  knobRow: {
    display: 'grid',
    gridTemplateColumns: 'auto auto auto',
    justifyContent: 'center',
    alignItems: 'center',
    gap: tokens.spacingHorizontalM,
  },
  /** The baro knob with "PULL STD" on its face; pulled out (STD) it sits proud of the bezel. */
  knob: {
    width: touchTarget.flightControl,
    height: touchTarget.flightControl,
    minWidth: '64px',
    minHeight: '64px',
    padding: 0,
    borderRadius: '50%',
    border: `${tokens.strokeWidthThicker} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground3,
    color: tokens.colorNeutralForeground1,
    boxShadow: `inset 0 -3px 6px ${tokens.colorNeutralShadowAmbient}`,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    lineHeight: tokens.lineHeightBase200,
    cursor: 'pointer',
    touchAction: 'manipulation',
    '@media (prefers-reduced-motion: no-preference)': {
      transitionProperty: 'transform, box-shadow',
      transitionDuration: tokens.durationFast,
    },
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
  pulled: {
    transform: 'scale(1.06)',
    boxShadow: `0 4px 8px ${tokens.colorNeutralShadowKey}, inset 0 -3px 6px ${tokens.colorNeutralShadowAmbient}`,
  },
});

export interface EfisBaroProps {
  readonly side: EfisSide;
  /** "Captain" or "First officer", for spoken names. */
  readonly owner: string;
  readonly efis: NonNullable<SystemsDto>['efis'][EfisSide];
  readonly commands: FlightDeckCommands;
}

/**
 * Baro reference, as on the EFIS panel: the QNH window, the baro knob (turn with − / +, tap to
 * pull for STD or push back to QNH), the inHg / hPa selector and a typed QNH entry.
 */
export function EfisBaro({ side, owner, efis, commands }: EfisBaroProps) {
  const styles = useStyles();
  const fcu = useFcuStyles();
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

  return (
    <div className={styles.root}>
      <div className={mergeClasses(fcu.window, lifecycleBorder(fcu, baroLifecycle))}>
        <div className={mergeClasses(fcu.legends, styles.legend)} aria-hidden="true">
          <span className={std ? undefined : fcu.legendActive}>QNH</span>
        </div>
        <div className={fcu.well}>
          <output
            className={mergeClasses(fcu.readout, fcu.readoutCompact)}
            aria-label={`${owner} baro ${shown}`}
          >
            {shown}
          </output>
        </div>
      </div>
      <CommandStatus lifecycle={modeLifecycle} control={`${owner} baro reference`}>
        <div className={styles.knobRow}>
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
      <RotaryControl
        label="BARO UNIT"
        hideLabel
        accessibleLabel={`${owner} baro unit`}
        options={BARO_UNIT_OPTIONS}
        value={efis.baroUnit}
        compact
        sweep={70}
        lifecycle={commands.lifecycle([target('baroUnit')])}
        onSelect={(unit) => {
          commands.send({ type: 'efis.baroUnit', side, unit });
        }}
      />
      <EntryField
        label={`QNH (${efis.baroUnit})`}
        placeholder={efis.baroUnit === 'hPa' ? '1013' : '29.92'}
        disabled={std}
        inputMode={efis.baroUnit === 'hPa' ? 'numeric' : 'decimal'}
        onSubmit={(text) => {
          const parsed = parseBaro(text, efis.baroUnit);
          if (!parsed.ok) return parsed;
          commands.send({ type: 'efis.setBaro', side, pressure: parsed.pressure });
          return { ok: true };
        }}
      />{' '}
    </div>
  );
}
