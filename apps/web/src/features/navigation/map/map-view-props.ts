import type { Ref } from 'react';
import type { TrafficTarget } from '@remote-cockpit/domain';
import type { Airport, TaxiRoute } from '@remote-cockpit/maps';
import type { MapTileSourceDto, NetworkCoverageDto } from '@remote-cockpit/shared';
import type { BuiltTheme } from '@remote-cockpit/ui';
import type { MapOrientation } from '../models/map-camera';
import type { MapLayerVisibility } from '../models/map-layers';
import type { MapContent } from '../models/map-style';
import type { MapTerrain } from '../models/terrain-layers';
import type { MapSample } from '../models/ownship-frame';
import type { MapCamera } from '../state/map-view-store';
import type { MapExtension } from './map-extension';

export interface MapViewHandle {
  zoomIn(): void;
  zoomOut(): void;
  /** One-touch zoom presets (GATE / TAXI / RWY, docs/architecture/17 §8.4.1). */
  zoomTo(zoom: number): void;
}

/** What the map's style is built from: a change of any of these restyles the map. */
export interface MapStyleInputs {
  readonly sources: readonly MapTileSourceDto[];
  readonly built: BuiltTheme;
  /** Airport diagram drawn under the own-ship (Phase 3); `null` = none. */
  readonly airport: Airport | null;
  /** Cleared taxi route (Phase 4); `null` = none. */
  readonly route: TaxiRoute | null;
  /** Active flight plan and its sequencing (Phase 5); `null` = none. */
  readonly flightPlan: NonNullable<MapContent['flightPlan']> | null;
  /** Online ATC coverage (Phase 9); `null` = none. */
  readonly coverage: NetworkCoverageDto | null;
  /** The ground in relief, on the 3D view only; `null` or absent = flat. */
  readonly terrain?: MapTerrain | null;
  /** Layer filter chosen by the pilot. */
  readonly visibility: MapLayerVisibility;
}

export interface MapViewProps extends MapStyleInputs {
  /** Other aircraft around (Phase 5+); `null` = none. */
  readonly traffic: {
    readonly targets: readonly TrafficTarget[];
    readonly ownAltitudeFt: number | null;
  } | null;
  readonly sample: MapSample | null;
  readonly orientation: MapOrientation;
  readonly follow: boolean;
  /** Where the map was left last time it was shown; `null` = start from the world view. */
  readonly initialCamera: MapCamera | null;
  /**
   * How far the pilot may tilt the map, in degrees (`MAX_PITCH_3D` for a 3D view). Read once, when
   * the map is created. By default the map stays flat and gestures only pan, zoom and rotate it.
   */
  readonly maxPitch?: number;
  /**
   * Adds WebGL layers to the map and takes over the drawing above it. Called once, when the map is
   * created: what it draws may change later through the page's own reference to it.
   */
  readonly extend?: MapExtension;
  /** The camera came to rest (pilot gesture, zoom key or follow step): remember it. */
  readonly onCameraChange: (camera: MapCamera) => void;
  /** The pilot panned or rotated the map: stop following. */
  readonly onUserMoved: () => void;
  readonly onBaseMapError?: () => void;
  /** No usable WebGL: the map shows a message instead, and the page may show something else. */
  readonly onUnsupported?: () => void;
  readonly ref?: Ref<MapViewHandle>;
}

/** The latest props, for map callbacks that outlive the render they were created in. */
export interface LatestProps {
  readonly current: Omit<MapViewProps, 'ref'>;
}
