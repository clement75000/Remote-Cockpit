import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars, touchTarget, visuallyHidden } from '@remote-cockpit/ui';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import {
  VIEW_HEIGHT,
  VIEW_WIDTH,
  groundViewMarkers,
  type GroundMarker,
} from '../models/ground-view';
import { AircraftOutline } from './AircraftOutline';
import { useElementSize } from '../../../shared/hooks/use-element-size';
import { CommandStatus } from './CommandStatus';
import { ControlPanel } from './ControlPanel';
import { useControlStyles } from './control-styles';

const useStyles = makeStyles({
  /** The card's width, which the drawing's height follows on narrow cards. */
  frame: { containerType: 'inline-size', width: '100%' },
  /**
   * The card's full width (up to 40rem), as tall as the outline's proportions allow at that width,
   * but no taller than the screen leaves under the shell, the card's header and its notice
   * (~330 px), so the page fits a tablet. Never so short that the closest chips (12 % apart)
   * overlap. The aircraft stays centred at full height; the chips spread to the edges.
   */
  view: {
    position: 'relative',
    width: '100%',
    maxWidth: '40rem',
    marginInline: 'auto',
    height: `max(min(calc(100cqi * ${String(VIEW_HEIGHT)} / ${String(VIEW_WIDTH)}), calc(100dvh - 330px), 49.5rem), min(calc(100cqi * ${String(VIEW_HEIGHT)} / ${String(VIEW_WIDTH)}), calc(${touchTarget.minimum} * 9)))`,
  },
  /** Where a chip sits; its command status floats over the chip's lower edge. */
  place: {
    position: 'absolute',
    transform: 'translateY(-50%)',
    // Every chip one size, whatever its text: wide enough for NOT CONNECTED, under half the
    // drawing on a phone so a left and a right chip on one row never touch.
    width: 'min(46%, 9.5rem)',
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
  },
  chip: {
    minHeight: touchTarget.minimum,
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    gap: '1px',
    paddingBlock: tokens.spacingVerticalXXS,
    paddingInline: tokens.spacingHorizontalS,
    boxSizing: 'border-box',
    borderLeftWidth: '5px',
    fontSize: tokens.fontSizeBase300,
    lineHeight: tokens.lineHeightBase300,
    textAlign: 'left',
    overflowWrap: 'anywhere',
  },
  /** A display (fuel, boarding): the chip's look without the key's. */
  display: {
    border: `${tokens.strokeWidthThick} solid ${tokens.colorNeutralStroke1}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground1,
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
    color: tokens.colorNeutralForeground1,
  },
  left: { left: 0 },
  right: { right: 0 },
  closed: { borderLeftColor: aviationVars.avNormal },
  open: { borderLeftColor: aviationVars.avCaution },
  off: { borderLeftColor: tokens.colorNeutralStroke1 },
  spoken: visuallyHidden,
  state: { fontWeight: tokens.fontWeightSemibold, color: tokens.colorNeutralForeground2 },
});

interface ChipProps {
  readonly marker: GroundMarker;
  readonly commands: FlightDeckCommands;
}

function GroundChip({ marker, commands }: ChipProps) {
  const control = useControlStyles();
  const styles = useStyles();
  const lifecycle = marker.target === null ? null : commands.lifecycle([marker.target]);
  const pending = lifecycle?.status === 'pending';
  const chip = mergeClasses(styles.chip, styles[marker.tone]);
  const state = <span className={styles.state}>{pending ? 'SENDING…' : marker.state}</span>;
  const { command } = marker;
  return (
    <div
      className={mergeClasses(styles.place, styles[marker.side])}
      style={{ top: `${String(marker.row)}%` }}
    >
      {command === null && lifecycle === null ? (
        <div className={mergeClasses(styles.display, chip)}>
          <span aria-hidden="true">{marker.label}</span>
          <span aria-hidden="true" className={styles.state}>
            {marker.state}
          </span>
          <span className={styles.spoken}>{marker.name}</span>
        </div>
      ) : (
        <button
          type="button"
          className={mergeClasses(control.button, chip)}
          aria-label={marker.name}
          aria-busy={pending}
          disabled={command === null}
          onClick={() => {
            if (command !== null) commands.send(command);
          }}
        >
          <span>{marker.label}</span>
          {state}
        </button>
      )}
      {lifecycle && <CommandStatus lifecycle={lifecycle} control={marker.control} />}
    </div>
  );
}

export interface AircraftGroundViewProps {
  readonly systems: NonNullable<SystemsDto>;
  readonly commands: FlightDeckCommands;
  readonly doorsControllable: boolean;
  readonly servicesControllable: boolean;
}

/**
 * Airport › SERVICES › AIRCRAFT (#117): the aircraft from above with its doors, vehicles, fuel
 * and boarding where they happen. The page's only door and ground-service controls: each chip
 * sends its command and reports a refusal over its own lower edge, under the finger.
 */
export function AircraftGroundView({
  systems,
  commands,
  doorsControllable,
  servicesControllable,
}: AircraftGroundViewProps) {
  const control = useControlStyles();
  const styles = useStyles();
  const { ref, size } = useElementSize<HTMLDivElement>();
  const markers = groundViewMarkers({
    doors: systems.ground.doors,
    externalPowerAvailable: systems.overhead.externalPower.available,
    loading: systems.loading,
    doorsControllable,
    servicesControllable,
  });
  return (
    <ControlPanel title="AIRCRAFT" id="aircraft-ground-view-title" icon="services" top>
      <p className={control.notice}>
        Tap a door or a vehicle. Doors move only when stopped; vehicles take a while to come. Green:
        closed or running.
      </p>
      <div className={styles.frame}>
        <div ref={ref} className={styles.view}>
          <AircraftOutline markers={markers} size={size} />
          {markers.map((marker) => (
            <GroundChip key={marker.id} marker={marker} commands={commands} />
          ))}
        </div>
      </div>
    </ControlPanel>
  );
}
