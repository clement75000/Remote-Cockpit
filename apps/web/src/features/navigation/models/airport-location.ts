import type { AirportLocation } from '@remote-cockpit/maps';

export interface LocationReadout {
  /** Short display, e.g. `TWY A3`, `RWY 26R`. */
  readonly short: string;
  /** Spoken form, e.g. "Taxiway A3". */
  readonly spoken: string;
  /** Distance from the centreline in metres, for runways and taxiways. */
  readonly offsetM: number | null;
}

/** Pilot-facing location, in chart abbreviations (FR-NAV-03/04). `null` = not on the airport. */
export function describeLocation(location: AirportLocation | null): LocationReadout | null {
  if (!location) return null;
  switch (location.kind) {
    case 'runway': {
      const runway = location.facing ?? location.runway;
      return { short: `RWY ${runway}`, spoken: `Runway ${runway}`, offsetM: location.offsetM };
    }
    case 'taxiway': {
      const kind = location.taxiwayKind === 'taxilane' ? 'Taxilane' : 'Taxiway';
      const abbreviation = location.taxiwayKind === 'taxilane' ? 'TLN' : 'TWY';
      return location.taxiway
        ? {
            short: `${abbreviation} ${location.taxiway}`,
            spoken: `${kind} ${location.taxiway}`,
            offsetM: location.offsetM,
          }
        : {
            short: abbreviation,
            spoken: `Unnamed ${kind.toLowerCase()}`,
            offsetM: location.offsetM,
          };
    }
    case 'stand':
      return location.stand
        ? { short: `STAND ${location.stand}`, spoken: `Stand ${location.stand}`, offsetM: null }
        : { short: 'STAND', spoken: 'On a stand', offsetM: null };
    case 'apron':
      return {
        short: 'APRON',
        spoken: location.apron ? `Apron ${location.apron}` : 'Apron',
        offsetM: null,
      };
    case 'none':
      return null;
  }
}
