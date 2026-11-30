import type { TugStatus } from '@remote-cockpit/domain';
import type { SwitchOption } from '@remote-cockpit/ui';

/** Airport › SERVICES › PUSHBACK: the tug is called or sent away. */
export type TugRequest = 'call' | 'release';

export const TUG_OPTIONS: readonly SwitchOption<TugRequest>[] = [
  { value: 'release', label: 'RELEASE' },
  { value: 'call', label: 'CALL' },
];

/** Slider resolution, as on the flyPad. */
export const TUG_FACTOR_STEP = 0.01;
/** While a slider is dragged, the tug is told at most this often. */
export const TUG_SEND_INTERVAL_MS = 150;

const TUG_STATUS_TEXT: Readonly<Record<TugStatus, string>> = {
  none: 'NO TUG',
  inTransit: 'IN TRANSIT',
  attached: 'ATTACHED',
};

export interface PushbackInputs {
  /** The simulator's pushback state: the tug is called (driving up or attached). */
  readonly called: boolean;
  readonly status: TugStatus;
  readonly speedFactor: number;
  readonly parkingBrake: boolean;
}

export interface PushbackView {
  readonly tug: TugRequest;
  readonly tugNote: string;
  /** Speed and steering obey only an attached tug. */
  readonly canDrive: boolean;
  /** One line for the pilot: what to do next. */
  readonly notice: string;
}

function notice(inputs: PushbackInputs): string {
  switch (inputs.status) {
    case 'none':
      return 'Stop the aircraft, then call the tug.';
    case 'inTransit':
      return inputs.called ? 'The tug is driving up to the nose wheel.' : 'The tug is leaving.';
    case 'attached':
      return inputs.parkingBrake && inputs.speedFactor !== 0
        ? 'Release the parking brake: the tug cannot push against it.'
        : 'Tug attached: set the speed and steering. STOP holds the aircraft.';
  }
}

export function pushbackView(inputs: PushbackInputs): PushbackView {
  return {
    tug: inputs.called ? 'call' : 'release',
    tugNote: TUG_STATUS_TEXT[inputs.status],
    canDrive: inputs.status === 'attached',
    notice: notice(inputs),
  };
}

const percentOf = (factor: number): number => Math.round(Math.abs(factor) * 100);

/** "STOP", "BACK 40 %", "FWD 20 %". */
export const speedText = (factor: number): string =>
  percentOf(factor) === 0
    ? 'STOP'
    : `${factor < 0 ? 'BACK' : 'FWD'} ${String(percentOf(factor))} %`;

/** "STRAIGHT", "LEFT 30 %", "RIGHT 10 %". */
export const steerText = (factor: number): string =>
  percentOf(factor) === 0
    ? 'STRAIGHT'
    : `${factor < 0 ? 'LEFT' : 'RIGHT'} ${String(percentOf(factor))} %`;

/** Snaps a slider value to its step and clamps it to -1 … 1 (floats drift: 0.30000000000000004). */
export const tugFactor = (value: number): number =>
  Math.max(-1, Math.min(1, Math.round(value / TUG_FACTOR_STEP) * TUG_FACTOR_STEP));

/** The command targets of the pushback controls, as the server names them. */
export const PUSHBACK_TARGETS = {
  tug: 'pushback.tug',
  speed: 'pushback.speed',
  steer: 'pushback.steer',
} as const;
