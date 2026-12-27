import type { MapTerrainSourceDto } from '@remote-cockpit/shared';

type Encoding = MapTerrainSourceDto['encoding'];

/**
 * Elevation tiles (pure). Public ones hold the sea floor too: stretched ×20, the coast would stand
 * on a cliff and an ocean route would run far below the path. The app draws the sea at sea level,
 * so a tile passes through `demProtocol` on its way to MapLibre.
 */
export const DEM_SCHEME = { terrarium: 'dem-terrarium', mapbox: 'dem-mapbox' } as const;

/** The address that has MapLibre load a tile through the app. */
export const demTileUrl = (url: string, encoding: Encoding): string =>
  `${DEM_SCHEME[encoding]}://${url}`;

/** Red, green and blue of 0 m. In both encodings the three, read as one number, rise with height. */
const SEA_LEVEL: Readonly<Record<Encoding, number>> = { terrarium: 0x800000, mapbox: 0x0186a0 };

/** Raises everything below sea level to it, in place; whether there was anything to raise. */
export function raiseToSeaLevel(rgba: Uint8ClampedArray, encoding: Encoding): boolean {
  const sea = SEA_LEVEL[encoding];
  let raised = false;
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const value = ((rgba[i] ?? 0) << 16) | ((rgba[i + 1] ?? 0) << 8) | (rgba[i + 2] ?? 0);
    if (value >= sea) continue;
    rgba[i] = sea >> 16;
    rgba[i + 1] = (sea >> 8) & 0xff;
    rgba[i + 2] = sea & 0xff;
    raised = true;
  }
  return raised;
}

/** This many tiles in a row without an answer: the server cannot be reached (offline?). */
const GIVE_UP_AFTER = 4;
const PAUSE_MS = 30_000;

/** Stops asking a server that does not answer, for a while: the ground is flat meanwhile. */
export function createPause(now: () => number = Date.now) {
  let failures = 0;
  let until = 0;
  return {
    paused: () => now() < until,
    answered() {
      failures = 0;
    },
    failed() {
      failures += 1;
      if (failures < GIVE_UP_AFTER) return;
      failures = 0;
      until = now() + PAUSE_MS;
    },
  };
}
