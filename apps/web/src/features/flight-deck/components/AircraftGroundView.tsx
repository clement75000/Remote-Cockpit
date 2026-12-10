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
import { ControlPanel } from './ControlPanel';
import { useControlStyles } from './control-styles';

const useStyles = makeStyles({
  /**
   * The drawing keeps the outline's proportions; chips sit at a % of its height, so their leader
   * lines meet them at any size. Wide enough that the closest chips (12 % apart) never overlap,
   * whatever the density's touch target.
   */
  view: {
    position: 'relative',
    width: '100%',
    maxWidth: '22rem',
    minWidth: `min(100%, calc(${touchTarget.minimum} * 6.6))`,
    marginInline: 'auto',
    aspectRatio: `${String(VIEW_WIDTH)} / ${String(VIEW_HEIGHT)}`,
  },
  chip: {
    position: 'absolute',
    transform: 'translateY(-50%)',
    maxWidth: '40%',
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
    fontSize: tokens.fontSizeBase200,
    lineHeight: tokens.lineHeightBase200,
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
  const pending =
    marker.target !== null && commands.lifecycle([marker.target]).status === 'pending';
  const className = mergeClasses(styles.chip, styles[marker.side], styles[marker.tone]);
  const body = (
    <>
      <span>{marker.label}</span>
      <span className={styles.state}>{pending ? 'SENDING…' : marker.state}</span>
    </>
  );
  const top = { top: `${String(marker.row)}%` };
  const { command } = marker;
  if (command === null && marker.target === null) {
    return (
      <div className={mergeClasses(styles.display, className)} style={top}>
        <span aria-hidden="true">{body}</span>
        <span className={styles.spoken}>{marker.name}</span>
      </div>
    );
  }
  return (
    <button
      type="button"
      className={mergeClasses(control.button, className)}
      style={top}
      aria-label={marker.name}
      aria-busy={pending}
      disabled={command === null}
      onClick={() => {
        if (command !== null) commands.send(command);
      }}
    >
      {body}
    </button>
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
 * and boarding where they happen. Each door and vehicle chip sends the same command as its key in
 * DOORS and GROUND SERVICES, whose status lines report refusals.
 */
export function AircraftGroundView({
  systems,
  commands,
  doorsControllable,
  servicesControllable,
}: AircraftGroundViewProps) {
  const control = useControlStyles();
  const styles = useStyles();
  const markers = groundViewMarkers({
    doors: systems.ground.doors,
    externalPowerAvailable: systems.overhead.externalPower.available,
    loading: systems.loading,
    doorsControllable,
    servicesControllable,
  });
  return (
    <ControlPanel title="AIRCRAFT" id="aircraft-ground-view-title" icon="services" tall top>
      <p className={control.notice}>Tap a door or a vehicle. Green: closed or running.</p>
      <div className={styles.view}>
        <AircraftOutline markers={markers} />
        {markers.map((marker) => (
          <GroundChip key={marker.id} marker={marker} commands={commands} />
        ))}
      </div>
    </ControlPanel>
  );
}
