import type {
  AircraftCommand,
  DoorId,
  DoorPosition,
  GroundServiceId,
} from '@remote-cockpit/domain';
import { groundServiceTarget } from './ground-services';

/**
 * Airport › SERVICES › AIRCRAFT (#117): a top-down view of the aircraft, nose up, with each door,
 * vehicle and loading operation marked where it happens. Pure: the component only places what
 * this returns.
 */

/** The drawing's coordinate space (SVG viewBox units); markers point at places inside it. */
export const VIEW_WIDTH = 320;
export const VIEW_HEIGHT = 440;

/**
 * What a marker's colour says, always repeated in its text: `closed` a door shut or a service
 * connected or running (green), `open` a door open or moving (amber, as on the ECAM DOOR page),
 * `off` nothing there, or a vehicle the simulator does not report (neutral).
 */
export type GroundTone = 'closed' | 'open' | 'off';

export interface GroundMarker {
  readonly id: string;
  /** Short name printed on the chip. */
  readonly label: string;
  /** Short state printed under it. */
  readonly state: string;
  /** Accessible name: what it is, its state and what pressing does. */
  readonly name: string;
  /** What the chip's command status is announced as, e.g. "Forward cargo door: REFUSED: …". */
  readonly control: string;
  readonly tone: GroundTone;
  /** The side of the aircraft the chip sits on. */
  readonly side: 'left' | 'right';
  /** Where the chip sits, % of the drawing's height. */
  readonly row: number;
  /** The point on the aircraft the chip's leader line runs to (viewBox units). */
  readonly anchor: { readonly x: number; readonly y: number };
  /** What a press sends; `null`: a display only (fuel, boarding) or a door in motion. */
  readonly command: AircraftCommand | null;
  /** The command target whose lifecycle the chip shows, as the server names it. */
  readonly target: string | null;
}

export interface GroundViewInputs {
  readonly doors: Readonly<Record<DoorId, DoorPosition>>;
  /** EXT PWR AVAIL: the GPU is plugged in. */
  readonly externalPowerAvailable: boolean;
  /** Boarding and refuelling in progress; `null` when the aircraft does not report loading. */
  readonly loading: { readonly boardingActive: boolean; readonly refuelActive: boolean } | null;
  /** The commands this aircraft accepts. */
  readonly doorsControllable: boolean;
  readonly servicesControllable: boolean;
}

interface DoorPlace {
  readonly label: string;
  readonly name: string;
  readonly side: 'left' | 'right';
  readonly row: number;
  readonly anchor: { readonly x: number; readonly y: number };
}

/** Fuselage edges in the drawing: the left and right skin. */
const SKIN_LEFT = 146;
const SKIN_RIGHT = 174;

/** Front to back. */
const DOOR_IDS: readonly DoorId[] = ['main', 'cargo', 'catering'];

/** On the A320: passenger door forward left, forward cargo door right, catering door aft right. */
const DOORS: Readonly<Record<DoorId, DoorPlace>> = {
  main: {
    label: 'FWD L DOOR',
    name: 'Main door, forward left',
    side: 'left',
    row: 22,
    anchor: { x: SKIN_LEFT, y: 70 },
  },
  cargo: {
    label: 'FWD CARGO',
    name: 'Forward cargo door',
    side: 'right',
    row: 24,
    anchor: { x: SKIN_RIGHT, y: 125 },
  },
  catering: {
    label: 'AFT R DOOR',
    name: 'Catering door, aft right',
    side: 'right',
    row: 84,
    anchor: { x: SKIN_RIGHT, y: 340 },
  },
};

const DOOR_STATE: Readonly<Record<DoorPosition, string>> = {
  closed: 'CLOSED',
  moving: 'MOVING',
  open: 'OPEN',
};

function doorMarker(door: DoorId, position: DoorPosition, controllable: boolean): GroundMarker {
  const place = DOORS[door];
  const state = DOOR_STATE[position];
  const command: AircraftCommand | null =
    controllable && position !== 'moving'
      ? { type: 'door.set', door, open: position === 'closed' }
      : null;
  const hint =
    command === null ? '' : position === 'closed' ? ' Press to open.' : ' Press to close.';
  return {
    id: `door.${door}`,
    label: place.label,
    state,
    name: `${place.name} on the aircraft view: ${state}.${hint}`,
    control: place.name,
    tone: position === 'closed' ? 'closed' : 'open',
    side: place.side,
    row: place.row,
    anchor: place.anchor,
    command,
    target: controllable ? `door.${door}` : null,
  };
}

interface ServicePlace {
  readonly service: GroundServiceId;
  readonly label: string;
  readonly name: string;
  readonly side: 'left' | 'right';
  readonly row: number;
  readonly anchor: { readonly x: number; readonly y: number };
}

/** Where each vehicle docks: jet bridge at the forward left door, GPU under the nose, … */
const SERVICES: readonly ServicePlace[] = [
  {
    service: 'jetway',
    label: 'JET BRIDGE',
    name: 'Jet bridge',
    side: 'left',
    row: 8,
    anchor: { x: SKIN_LEFT, y: 62 },
  },
  {
    service: 'gpu',
    label: 'GPU',
    name: 'Ground power unit',
    side: 'right',
    row: 6,
    anchor: { x: 166, y: 40 },
  },
  {
    service: 'baggage',
    label: 'BAGGAGE',
    name: 'Baggage truck',
    side: 'right',
    row: 37,
    anchor: { x: SKIN_RIGHT, y: 135 },
  },
  {
    service: 'catering',
    label: 'CATERING',
    name: 'Catering truck',
    side: 'right',
    row: 71,
    anchor: { x: SKIN_RIGHT, y: 332 },
  },
];

function serviceMarker(place: ServicePlace, inputs: GroundViewInputs): GroundMarker {
  // The simulator reports the GPU (EXT PWR AVAIL), not the jet bridge or the trucks.
  const gpu = place.service === 'gpu';
  const state = gpu
    ? inputs.externalPowerAvailable
      ? 'CONNECTED'
      : 'NOT CONNECTED'
    : 'CALL / AWAY';
  const controllable = inputs.servicesControllable;
  const hint = controllable ? ' Press to call it or send it away.' : '';
  const said = gpu ? state : 'not reported by the simulator';
  return {
    id: `groundService.${place.service}`,
    label: place.label,
    state,
    name: `${place.name} on the aircraft view: ${said}.${hint}`,
    control: place.name,
    tone: gpu && inputs.externalPowerAvailable ? 'closed' : 'off',
    side: place.side,
    row: place.row,
    anchor: place.anchor,
    command: controllable ? { type: 'groundService.toggle', service: place.service } : null,
    target: controllable ? groundServiceTarget(place.service) : null,
  };
}

function loadingMarkers(loading: NonNullable<GroundViewInputs['loading']>): GroundMarker[] {
  const fuel = loading.refuelActive ? 'REFUELLING' : 'IDLE';
  const boarding = loading.boardingActive ? 'IN PROGRESS' : 'IDLE';
  return [
    {
      id: 'loading.fuel',
      label: 'FUEL',
      state: fuel,
      name: `Refuelling: ${fuel}. Set the fuel on Weight & Balance.`,
      control: 'Refuelling',
      tone: loading.refuelActive ? 'closed' : 'off',
      side: 'right',
      row: 50,
      anchor: { x: 186, y: 200 },
      command: null,
      target: null,
    },
    {
      id: 'loading.boarding',
      label: 'BOARDING',
      state: boarding,
      name: `Boarding: ${boarding}. Start it on Weight & Balance.`,
      control: 'Boarding',
      tone: loading.boardingActive ? 'closed' : 'off',
      side: 'left',
      row: 62,
      anchor: { x: 160, y: 280 },
      command: null,
      target: null,
    },
  ];
}

/** Every marker of the view, front to back on each side. */
export function groundViewMarkers(inputs: GroundViewInputs): readonly GroundMarker[] {
  const doors = DOOR_IDS.map((door) =>
    doorMarker(door, inputs.doors[door], inputs.doorsControllable),
  );
  const services = SERVICES.map((place) => serviceMarker(place, inputs));
  const loading = inputs.loading === null ? [] : loadingMarkers(inputs.loading);
  return [...doors, ...services, ...loading].sort((a, b) => a.row - b.row);
}
