import type { BuiltTheme } from '@remote-cockpit/ui';
import type { MapLayerVisibility } from '../models/map-layers';
import type { OwnshipFrame } from '../models/map-redraw';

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
  remove(): void;
}
