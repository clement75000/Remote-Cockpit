import { makeStyles, tokens } from '@fluentui/react-components';
import type { EfisSide, NavaidIndex } from '@remote-cockpit/domain';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { NAVAID_POSITIONS, ND_MODE_OPTIONS, ND_RANGE_OPTIONS, ndRangeOf } from '../models/efis';
import { LeverSwitch } from './LeverSwitch';
import { RotaryControl } from './RotaryControl';
import { TerrOnNdButton } from './TerrOnNdButton';

const useStyles = makeStyles({
  /** ND mode and range knobs side by side, an ADF / VOR switch under each, as on the panel. */
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    justifyItems: 'center',
    rowGap: tokens.spacingVerticalS,
    columnGap: tokens.spacingHorizontalS,
  },
  terr: { gridColumn: '1 / -1' },
});

const NAVAIDS: readonly NavaidIndex[] = [1, 2];

export interface NdControlsProps {
  readonly side: EfisSide;
  /** "Captain" or "First officer", for spoken names. */
  readonly owner: string;
  readonly efis: NonNullable<SystemsDto>['efis'][EfisSide];
  readonly commands: FlightDeckCommands;
}

/** Right half of an EFIS panel: ND mode and range knobs, ADF / VOR switches 1 and 2, TERR ON ND. */
export function NdControls({ side, owner, efis, commands }: NdControlsProps) {
  const styles = useStyles();
  const target = (name: string) => `efis.${side}.${name}`;
  return (
    <div className={styles.grid}>
      <RotaryControl
        label="ND MODE"
        hideLabel
        accessibleLabel={`${owner} ND mode`}
        options={ND_MODE_OPTIONS}
        value={efis.ndMode}
        compact
        sweep={190}
        lifecycle={commands.lifecycle([target('ndMode')])}
        onSelect={(mode) => {
          commands.send({ type: 'efis.ndMode', side, mode });
        }}
      />
      <RotaryControl
        label="ND RANGE"
        hideLabel
        accessibleLabel={`${owner} ND range`}
        options={ND_RANGE_OPTIONS}
        value={String(efis.ndRange)}
        compact
        sweep={220}
        lifecycle={commands.lifecycle([target('ndRange')])}
        onSelect={(value) => {
          const range = ndRangeOf(value);
          if (range !== null) commands.send({ type: 'efis.ndRange', side, range });
        }}
      />
      {NAVAIDS.map((navaid) => (
        <LeverSwitch
          key={navaid}
          title={String(navaid)}
          options={NAVAID_POSITIONS}
          accessibleLabel={`${owner} ADF/VOR ${String(navaid)}`}
          value={efis.navaids[navaid - 1] ?? 'off'}
          lifecycle={commands.lifecycle([target(`navaid${String(navaid)}`)])}
          onSelect={(mode) => {
            commands.send({ type: 'efis.navaid', side, navaid, mode });
          }}
        />
      ))}
      <div className={styles.terr}>
        <TerrOnNdButton side={side} owner={owner} on={efis.terrOnNd} commands={commands} />
      </div>
    </div>
  );
}
