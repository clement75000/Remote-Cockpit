import type { AddProtocolAction } from 'maplibre-gl';
import type { MapTerrainSourceDto } from '@remote-cockpit/shared';
import { createPause, raiseToSeaLevel } from '../models/dem-tiles';

type Encoding = MapTerrainSourceDto['encoding'];

/** The pixels hold numbers: no colour management may change them. */
const EXACT: ImageBitmapOptions = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };

/** One canvas for every tile: it is filled and read without a pause in between. */
let canvas: HTMLCanvasElement | null = null;

function readPixels(image: ImageBitmap): ImageData | null {
  canvas ??= document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0);
  return ctx.getImageData(0, 0, image.width, image.height);
}

/** Loads one elevation tile, with the sea at sea level (`raiseToSeaLevel`). */
export function demLoader(encoding: Encoding, pause = createPause()): AddProtocolAction {
  return async ({ url }, { signal }) => {
    if (pause.paused()) throw new Error('elevation tiles paused');
    let response: Response;
    try {
      response = await fetch(url.slice(url.indexOf('://') + 3), { signal });
    } catch (error) {
      if (!signal.aborted) pause.failed();
      throw error;
    }
    pause.answered();
    if (!response.ok) throw new Error(`elevation tile: HTTP ${String(response.status)}`);
    const image = await createImageBitmap(await response.blob(), EXACT);
    const pixels = readPixels(image);
    if (!pixels || !raiseToSeaLevel(pixels.data, encoding)) return { data: image };
    image.close();
    return { data: await createImageBitmap(pixels, EXACT) };
  };
}
