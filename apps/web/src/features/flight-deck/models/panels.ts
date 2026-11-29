import {
  LIGHT_POSITIONS,
  type DoorId,
  type EngineModeSelector,
  type EngineRunState,
  type LightId,
  type LightPosition,
} from '@remote-cockpit/domain';
import type { SwitchOption } from '@remote-cockpit/ui';
import type { IconName } from '../../../shared/icons';

export interface LightSwitch {
  readonly light: LightId;
  readonly label: string;
  readonly accessibleLabel: string;
  readonly handle: LeverHandle;
}

/** An exterior light, shown on its own card with its own icon. */
/**
 * The handle on an overhead light switch, as fitted on the A320: a flat ridged paddle (STROBE,
 * BEACON, NAV & LOGO), a ball-tipped bat lever (WING, RWY TURN OFF, NOSE) or LAND's wide paddle
 * with three holes. Different shapes let the pilot find a switch by touch.
 */
export type LeverHandle = 'flat' | 'bat' | 'land';

export interface ExteriorLight extends LightSwitch {
  readonly icon: IconName;
}

/** Overhead panel EXT LT, left to right. */
export const EXTERIOR_LIGHTS: readonly ExteriorLight[] = [
  {
    light: 'strobe',
    label: 'STROBE',
    accessibleLabel: 'Strobe lights',
    icon: 'strobeLight',
    handle: 'flat',
  },
  {
    light: 'beacon',
    label: 'BEACON',
    accessibleLabel: 'Beacon',
    icon: 'beaconLight',
    handle: 'flat',
  },
  {
    light: 'wing',
    label: 'WING',
    accessibleLabel: 'Wing lights',
    icon: 'wingLight',
    handle: 'bat',
  },
  {
    light: 'navLogo',
    label: 'NAV & LOGO',
    accessibleLabel: 'Navigation and logo lights',
    icon: 'navLight',
    handle: 'flat',
  },
  {
    light: 'runwayTurnoff',
    label: 'RWY TURN OFF',
    accessibleLabel: 'Runway turn-off lights',
    icon: 'turnoffLight',
    handle: 'bat',
  },
  {
    light: 'landing',
    label: 'LAND',
    accessibleLabel: 'Landing lights',
    icon: 'landingLight',
    handle: 'land',
  },
  { light: 'nose', label: 'NOSE', accessibleLabel: 'Nose light', icon: 'noseLight', handle: 'bat' },
];

/** Overhead panel SIGNS and INT LT. */
export const CABIN_SIGNS: readonly LightSwitch[] = [
  { light: 'seatBelts', label: 'SEAT BELTS', accessibleLabel: 'Seat belt signs', handle: 'bat' },
  { light: 'noSmoking', label: 'NO SMOKING', accessibleLabel: 'No smoking signs', handle: 'bat' },
  {
    light: 'emerExit',
    label: 'EMER EXIT LT',
    accessibleLabel: 'Emergency exit lights',
    handle: 'bat',
  },
];

/** Overhead panel INT LT switches, left to right. */
export const INTERIOR_LIGHTS: readonly LightSwitch[] = [
  {
    light: 'iceIndStbyCompass',
    label: 'ICE IND & STBY COMPASS',
    accessibleLabel: 'Ice indicator and standby compass light',
    handle: 'bat',
  },
  { light: 'dome', label: 'DOME', accessibleLabel: 'Dome light', handle: 'flat' },
  { light: 'annunciator', label: 'ANN LT', accessibleLabel: 'Annunciator lights', handle: 'bat' },
];

const POSITION_LABELS: Readonly<Record<LightPosition, string>> = {
  off: 'OFF',
  on: 'ON',
  auto: 'AUTO',
  retract: 'RETRACT',
  taxi: 'TAXI',
  takeoff: 'T.O.',
  arm: 'ARM',
  sys1: '1',
  sys2: '2',
  dim: 'DIM',
  brt: 'BRT',
  test: 'TEST',
};

export const lightOptions = (light: LightId): readonly SwitchOption<LightPosition>[] =>
  LIGHT_POSITIONS[light].map((value) => ({ value, label: POSITION_LABELS[value] }));

export const ENGINE_MODE_OPTIONS: readonly SwitchOption<EngineModeSelector>[] = [
  { value: 'crank', label: 'CRANK' },
  { value: 'norm', label: 'NORM' },
  { value: 'ignStart', label: 'IGN/START' },
];

export const ON_OFF_OPTIONS: readonly SwitchOption<'off' | 'on'>[] = [
  { value: 'off', label: 'OFF' },
  { value: 'on', label: 'ON' },
];

export const ENGINE_STATE_LABELS: Readonly<Record<EngineRunState, string>> = {
  off: 'OFF',
  starting: 'STARTING',
  running: 'RUNNING',
  shuttingDown: 'SHUTTING DOWN',
};

export const DOORS: readonly {
  readonly door: DoorId;
  readonly label: string;
  readonly name: string;
}[] = [
  { door: 'main', label: 'MAIN · FWD L', name: 'Main door, forward left' },
  { door: 'catering', label: 'CATERING · AFT R', name: 'Catering door, aft right' },
  { door: 'cargo', label: 'CARGO · FWD', name: 'Forward cargo door' },
];

export const DOOR_OPTIONS: readonly SwitchOption<'closed' | 'open'>[] = [
  { value: 'closed', label: 'CLOSED' },
  { value: 'open', label: 'OPEN' },
];

export const onOff = (on: boolean): 'on' | 'off' => (on ? 'on' : 'off');
