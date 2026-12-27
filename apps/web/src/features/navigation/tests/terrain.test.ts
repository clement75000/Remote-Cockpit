import { afterEach, describe, expect, it, vi } from 'vitest';
import { meters } from '@remote-cockpit/domain';
import type { MapTerrainSourceDto } from '@remote-cockpit/shared';
import { resolveTheme } from '@remote-cockpit/ui';
import { demLoader } from '../map/dem-protocol';
import { createPause, demTileUrl, raiseToSeaLevel } from '../models/dem-tiles';
import { highestGround, lowestVisible } from '../models/ground';
import { buildMapStyle } from '../models/map-style';

const source: MapTerrainSourceDto = {
  id: 'dem',
  name: 'DEM',
  kind: 'raster-dem',
  encoding: 'terrarium',
  tiles: ['https://dem.test/{z}/{x}/{y}.png'],
  tileSize: 256,
  minZoom: 0,
  maxZoom: 12,
  attribution: '© Heights',
};
const night = resolveTheme({ kind: 'preset', id: 'night' });

/** Pixels of heights in metres. */
const terrarium = (...heights: number[]) =>
  new Uint8ClampedArray(
    heights.flatMap((h) => {
      const v = h + 32_768;
      return [Math.floor(v / 256), Math.floor(v % 256), Math.floor((v % 1) * 256), 255];
    }),
  );
const mapbox = (...heights: number[]) =>
  new Uint8ClampedArray(
    heights.flatMap((h) => {
      const v = Math.round((h + 10_000) * 10);
      return [v >> 16, (v >> 8) & 255, v & 255, 255];
    }),
  );

describe('terrain in the map style', () => {
  it('is not there unless a page asks for it: the flat maps load no elevation', () => {
    for (const content of [{}, { terrain: null }]) {
      const style = buildMapStyle([], night, content);
      expect(style).not.toHaveProperty('terrain');
      expect(JSON.stringify(style)).not.toMatch(/raster-dem|hillshade/);
    }
  });

  it('gives the ground its shape at the scale of the moment, under the route', () => {
    const style = buildMapStyle([], night, { terrain: { source, exaggeration: () => 5 } });
    const shape = style.terrain?.source ?? '';
    expect(style.terrain?.exaggeration).toBe(5);
    expect(style.sources[shape]).toMatchObject({
      type: 'raster-dem',
      tiles: ['dem-terrarium://https://dem.test/{z}/{x}/{y}.png'],
      maxzoom: 12,
      attribution: '© Heights',
    });
    const relief = style.layers.findIndex((layer) => layer.type === 'hillshade');
    expect(style.layers[relief]).not.toMatchObject({ source: shape });
    expect(style.layers.findIndex((layer) => layer.id.startsWith('flight-plan'))).toBeGreaterThan(
      relief,
    );
  });
});

describe('elevation tiles', () => {
  it('raise the sea floor to sea level and leave the land alone, in both encodings', () => {
    for (const [encoding, encode] of [
      ['terrarium', terrarium],
      ['mapbox', mapbox],
    ] as const) {
      const pixels = encode(-4_000, -1, 0, 1, 4_808);
      expect(raiseToSeaLevel(pixels, encoding)).toBe(true);
      expect(pixels).toEqual(encode(0, 0, 0, 1, 4_808));
      expect(raiseToSeaLevel(pixels, encoding)).toBe(false);
    }
  });

  it('pause after some failures in a row, for a while', () => {
    let now = 0;
    const pause = createPause(() => now);
    const fail = (times: number) => {
      for (let i = 0; i < times; i += 1) pause.failed();
    };
    fail(3);
    pause.answered();
    fail(3);
    expect(pause.paused()).toBe(false);
    fail(1);
    expect(pause.paused()).toBe(true);
    now = 30_000;
    expect(pause.paused()).toBe(false);
  });

  describe('loading', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });
    const url = demTileUrl('https://dem.test/1/2/3.png', 'terrarium');
    const load = (loader = demLoader('terrarium'), controller = new AbortController()) =>
      loader({ url }, controller);

    it('hands MapLibre the tile with the sea at sea level', async () => {
      const bitmap = { width: 2, height: 1, close: vi.fn() };
      const fixed = { width: 2, height: 1 };
      const createImageBitmap = vi.fn().mockResolvedValueOnce(bitmap).mockResolvedValueOnce(fixed);
      const fetched = vi.fn().mockImplementation(() => Promise.resolve(new Response('png')));
      vi.stubGlobal('createImageBitmap', createImageBitmap);
      vi.stubGlobal('fetch', fetched);
      const pixels = { data: terrarium(-50, 300) };
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
        vi.fn().mockReturnValue({ drawImage: vi.fn(), getImageData: () => pixels }),
      );
      expect((await load()).data).toBe(fixed);
      expect(fetched.mock.lastCall?.[0]).toBe('https://dem.test/1/2/3.png');
      expect(pixels.data).toEqual(terrarium(0, 300));
      // All land: the tile as it came.
      createImageBitmap.mockResolvedValueOnce(bitmap);
      expect((await load()).data).toBe(bitmap);
    });

    it('stops asking when the server cannot be reached', async () => {
      const fetched = vi.fn().mockRejectedValue(new TypeError('offline'));
      vi.stubGlobal('fetch', fetched);
      const loader = demLoader('terrarium');
      for (let i = 0; i < 10; i += 1) await expect(load(loader)).rejects.toThrow();
      expect(fetched).toHaveBeenCalledTimes(4);
    });

    it('does not take a missing tile or a cancelled one for an outage', async () => {
      const fetched = vi.fn().mockResolvedValue(new Response(null, { status: 404 }));
      vi.stubGlobal('fetch', fetched);
      const loader = demLoader('terrarium');
      for (let i = 0; i < 6; i += 1) await expect(load(loader)).rejects.toThrow('404');
      fetched.mockRejectedValue(new DOMException('cancelled', 'AbortError'));
      const cancelled = new AbortController();
      cancelled.abort();
      for (let i = 0; i < 6; i += 1) await expect(load(loader, cancelled)).rejects.toThrow();
      expect(fetched).toHaveBeenCalledTimes(12);
    });
  });
});

describe('what the ground hides', () => {
  const camera = { x: 0.5, y: 0.6, altitude: meters(10_000) };
  const at = { x: 0.5, y: 0.5 };
  /** A wall across the line of sight, a tenth of the way to the camera. */
  const ridge = (height: number) => (p: { readonly y: number }) =>
    meters(p.y > 0.508 && p.y < 0.514 ? height : 200);

  it('nothing on open ground: a mark shows from the ground up', () => {
    expect(lowestVisible(camera, at, () => meters(200))).toBe(200);
  });

  it('what stands behind a ridge, up to the line of sight over it', () => {
    const lowest = lowestVisible(camera, at, ridge(3_000));
    expect(lowest).toBeGreaterThan(1_800);
    expect(lowest).toBeLessThan(2_500);
    expect(lowestVisible(camera, at, ridge(900))).toBe(200);
  });

  it('counts the highest ground around in steps, so the scale does not follow every move', () => {
    const peak = (p: { readonly x: number }) => meters(p.x > 0.505 ? 3_120 : 40);
    expect(highestGround(at, 0.01, peak)).toBe(3_500);
    expect(highestGround(at, 0.001, peak)).toBe(500);
    expect(highestGround(at, 0.01, () => meters(0))).toBe(0);
  });
});
