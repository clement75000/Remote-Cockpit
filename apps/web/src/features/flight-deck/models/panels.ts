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
}

/** An exterior light, shown on its own card with its own icon. */
export interface ExteriorLight extends LightSwitch {
  readonly icon: IconName;
}

/** Overhead panel EXT LT, left to right. */
export const EXTERIOR_LIGHTS: readonly ExteriorLight[] = [
  { light: 'strobe', label: 'STROBE', accessibleLabel: 'Strobe lights', icon: 'strobeLight' },
  { light: 'beacon', label: 'BEACON', accessibleLabel: 'Beacon', icon: 'beaconLight' },
  { light: 'wing', label: 'WING', accessibleLabel: 'Wing lights', icon: 'wingLight' },
  {
    light: 'navLogo',
    label: 'NAV & LOGO',
    accessibleLabel: 'Navigation and logo lights',
    icon: 'navLight',
  },
  {
    light: 'runwayTurnoff',
    label: 'RWY TURN OFF',
    accessibleLabel: 'Runway turn-off lights',
    icon: 'turnoffLight',
  },
  { light: 'landing', label: 'LAND', accessibleLabel: 'Landing lights', icon: 'landingLight' },
  { light: 'nose', label: 'NOSE', accessibleLabel: 'Nose light', icon: 'noseLight' },
];

/** Overhead panel SIGNS and INT LT. */
export const CABIN_SIGNS: readonly LightSwitch[] = [
  { light: 'seatBelts', label: 'SEAT BELTS', accessibleLabel: 'Seat belt signs' },
  { light: 'noSmoking', label: 'NO SMOKING', accessibleLabel: 'No smoking signs' },
  { light: 'emerExit', label: 'EMER EXIT LT', accessibleLabel: 'Emergency exit lights' },
];

/** Overhead panel INT LT switches, left to right. */
export const INTERIOR_LIGHTS: readonly LightSwitch[] = [
  {
    light: 'iceIndStbyCompass',
    label: 'ICE IND & STBY COMPASS',
    accessibleLabel: 'Ice indicator and standby compass light',
  },
  { light: 'dome', label: 'DOME', accessibleLabel: 'Dome light' },
  { light: 'annunciator', label: 'ANN LT', accessibleLabel: 'Annunciator lights' },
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
