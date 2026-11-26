import { STALE_AFTER_MS, classifyFlightRegime, feetPerMinute, knots } from '@remote-cockpit/domain';
import type {
  AircraftIdentityDto,
  AircraftStateDto,
  SimulatorConnectionDto,
} from '@remote-cockpit/shared';
import {
  REGIME_LABELS,
  formatAltitude,
  formatHeading,
  formatPosition,
  formatSpeed,
  formatVerticalSpeed,
} from '../../../shared/format/aviation-format';

export interface Readout {
  readonly id: string;
  readonly label: string;
  readonly accessibleLabel: string;
  readonly value: string | null;
  readonly unit: string;
  readonly accessibleUnit: string;
}

export interface AircraftStatusViewModel {
  readonly title: string | null;
  readonly regime: string | null;
  readonly position: string | null;
  /** True when values must be shown as invalid (amber dashes), NFR-04. */
  readonly stale: boolean;
  readonly readouts: readonly Readout[];
  /** Why there is no live data, when there isn't. */
  readonly notice: string | null;
}

export interface AircraftStatusInput {
  readonly identity: AircraftIdentityDto | undefined;
  readonly state: AircraftStateDto | undefined;
  /** Client time (ms) at which the last sample arrived: immune to client/server clock skew. */
  readonly receivedAt: number;
  readonly connection: SimulatorConnectionDto | undefined;
  readonly now: number;
}

function noticeFor(input: AircraftStatusInput): string | null {
  const connection = input.connection?.connection;
  if (input.connection?.provider === 'none')
    return 'No simulator provider is configured on the server.';
  if (connection === undefined || connection === 'disconnected' || connection === 'connecting') {
    return 'Waiting for the simulator…';
  }
  if (!input.identity) return 'Connected. Waiting for an aircraft to be loaded.';
  return null;
}

/** Pure mapping from server state to what the Aircraft Status panel shows. */
export function toAircraftStatusViewModel(input: AircraftStatusInput): AircraftStatusViewModel {
  const p = input.state?.position;
  const stale = !p || input.now - input.receivedAt > STALE_AFTER_MS;
  const regime = p
    ? REGIME_LABELS[
        classifyFlightRegime({
          onGround: p.onGround,
          groundSpeed: knots(p.groundSpeed),
          verticalSpeed: feetPerMinute(p.verticalSpeed),
        })
      ]
    : null;
  const value = (format: (n: number) => string, n: number | undefined) =>
    n === undefined ? null : format(n);

  return {
    title: input.identity?.title ?? null,
    regime: stale ? null : regime,
    position: p && !stale ? formatPosition(p.lat, p.lon) : null,
    stale,
    notice: noticeFor(input),
    readouts: [
      {
        id: 'alt',
        label: 'ALT',
        accessibleLabel: 'Altitude',
        value: value(formatAltitude, p?.indicatedAltitude),
        unit: 'ft',
        accessibleUnit: 'feet',
      },
      {
        id: 'ias',
        label: 'IAS',
        accessibleLabel: 'Indicated airspeed',
        value: value(formatSpeed, p?.indicatedAirspeed),
        unit: 'kt',
        accessibleUnit: 'knots',
      },
      {
        id: 'gs',
        label: 'GS',
        accessibleLabel: 'Ground speed',
        value: value(formatSpeed, p?.groundSpeed),
        unit: 'kt',
        accessibleUnit: 'knots',
      },
      {
        id: 'vs',
        label: 'V/S',
        accessibleLabel: 'Vertical speed',
        value: value(formatVerticalSpeed, p?.verticalSpeed),
        unit: 'fpm',
        accessibleUnit: 'feet per minute',
      },
      {
        id: 'hdg',
        label: 'HDG',
        accessibleLabel: 'Heading true',
        value: value(formatHeading, p?.heading),
        unit: '°T',
        accessibleUnit: 'degrees true',
      },
      {
        id: 'trk',
        label: 'TRK',
        accessibleLabel: 'Track true',
        value: value(formatHeading, p?.track),
        unit: '°T',
        accessibleUnit: 'degrees true',
      },
    ],
  };
}
