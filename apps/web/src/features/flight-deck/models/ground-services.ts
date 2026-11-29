import type { DoorId, DoorPosition, GroundServiceId } from '@remote-cockpit/domain';

export interface GroundServiceSpec {
  readonly service: GroundServiceId;
  readonly label: string;
  readonly name: string;
  /** The door the vehicle docks at, which the simulator opens: its only visible trace. */
  readonly door: DoorId | null;
}

/** Airport › SERVICES › GROUND SERVICES, in the order the flyPad lists them. */
export const GROUND_SERVICES: readonly GroundServiceSpec[] = [
  { service: 'jetway', label: 'JET BRIDGE', name: 'Jet bridge', door: 'main' },
  { service: 'gpu', label: 'GPU', name: 'Ground power unit', door: null },
  { service: 'baggage', label: 'BAGGAGE', name: 'Baggage truck', door: 'cargo' },
  { service: 'catering', label: 'CATERING', name: 'Catering truck', door: 'catering' },
];

const DOOR_NAMES: Readonly<Record<DoorId, string>> = {
  main: 'MAIN DOOR',
  cargo: 'CARGO DOOR',
  catering: 'CATERING DOOR',
};

const DOOR_POSITIONS: Readonly<Record<DoorPosition, string>> = {
  closed: 'CLOSED',
  moving: 'MOVING',
  open: 'OPEN',
};

export interface GroundServiceInputs {
  readonly doors: Readonly<Record<DoorId, DoorPosition>>;
  /** EXT PWR AVAIL: the GPU is plugged in. */
  readonly externalPowerAvailable: boolean;
}

/**
 * What the pilot can see of a service. The simulator does not report the jet bridge or the trucks,
 * so they show the door they serve; the GPU shows as EXT PWR AVAIL.
 */
export function groundServiceStatus(spec: GroundServiceSpec, inputs: GroundServiceInputs): string {
  if (spec.door === null) return inputs.externalPowerAvailable ? 'CONNECTED' : 'NOT CONNECTED';
  return `${DOOR_NAMES[spec.door]} ${DOOR_POSITIONS[inputs.doors[spec.door]]}`;
}

/** The command target of a service, as the server names it. */
export const groundServiceTarget = (service: GroundServiceId): string => `groundService.${service}`;
