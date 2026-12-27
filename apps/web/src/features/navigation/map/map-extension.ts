import type { CustomLayerInterface, JumpToOptions, Map as MapLibreMap } from 'maplibre-gl';
import type { BuiltTheme } from '@remote-cockpit/ui';
import type { MapLayerVisibility } from '../models/map-layers';
import type { OwnshipFrame } from '../models/map-redraw';
import type { MapSample } from '../models/ownship-frame';

/** What an overlay draws: the own-ship as last drawn, in the pilot's theme and layer choice. */
export interface OverlayScene {
  /** `null` while there is no aircraft position. */
  readonly aircraft: (OwnshipFrame & { readonly track: number }) | null;
  readonly built: BuiltTheme;
  readonly visibility: MapLayerVisibility;
}

/**
 * Drawing above the map's WebGL canvas, in screen space. `draw` runs in the same frame as every
 * map repaint, and when only the own-ship moved.
 */
export interface MapOverlay {
  draw(scene: OverlayScene): void;
  /** Something the overlay shows besides the own-ship changed: draw it with the next tick. */
  outdated?(): boolean;
  remove(): void;
}

/** How follow mode moves a map that is not simply seen from above. */
export interface FollowCamera {
  /** Map bearing for a sample, instead of the pilot's north-up or track-up choice. */
  bearing(sample: MapSample): number;
  /** One camera step; `first` until the map has centred on the aircraft once. */
  step(frame: OwnshipFrame, first: boolean): JumpToOptions;
  /** How far a foot of altitude moves the own-ship on screen, in pixels. */
  pixelsPerFoot(): number;
}

export interface MapAdditions {
  /** Drawn above every layer of the style, in this order. */
  readonly layers: readonly CustomLayerInterface[];
  /** Replaces the flat own-ship, track vector and range rings (`createFlatOverlay`). */
  readonly overlay: MapOverlay;
  /** Replaces the flat follow camera (over the aircraft, turned to the orientation). */
  readonly camera?: FollowCamera;
}

/** What a page adds to its map: see `MapViewProps.extend`. */
export type MapExtension = (map: MapLibreMap) => MapAdditions;

/** The part of the map that places layers (tests supply a fake). */
export type LayerHost = Pick<
  MapLibreMap,
  'on' | 'getLayer' | 'addLayer' | 'moveLayer' | 'getLayersOrder'
>;

/**
 * Keeps custom layers on the map, above the style's layers. They are not part of the style: a
 * restyle that MapLibre can diff keeps them but may add layers above them, and one that it cannot
 * (or a restored WebGL context) drops them. 'style.load' follows both, and the first load.
 */
export function keepLayersOnTop(map: LayerHost, layers: readonly CustomLayerInterface[]): void {
  map.on('style.load', () => {
    for (const layer of layers) if (!map.getLayer(layer.id)) map.addLayer(layer);
    const top = map.getLayersOrder().slice(-layers.length);
    if (layers.every((layer, i) => layer.id === top[i])) return;
    for (const layer of layers) map.moveLayer(layer.id);
  });
}
