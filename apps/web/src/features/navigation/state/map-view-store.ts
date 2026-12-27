import { create } from 'zustand';
import type { GeoPoint } from '@remote-cockpit/domain';
import type { View3d } from '../models/view-3d';
import { followReducer, type FollowAction } from '../models/map-camera';

/** Where the map camera was looking when the pilot last saw it. */
export interface MapCamera {
  readonly center: GeoPoint;
  readonly zoom: number;
  readonly bearing: number;
  /** Tilt from straight down, in degrees; always 0 on the flat maps. */
  readonly pitch: number;
}

/** Each page with a moving map remembers its own view (Flight › MAP, Airport › TAXI, Flight › VNAV). */
export type MapViewId = 'map' | 'taxi' | 'vnav';

export interface MapViewMemory {
  readonly camera: MapCamera | null;
  readonly follow: boolean;
}

export const INITIAL_MAP_VIEW: MapViewMemory = { camera: null, follow: true };

/**
 * The moving maps' views (camera and follow mode), kept while the pilot visits other pages so
 * each map reopens where they left it. Not persisted: like the airport selection it belongs to
 * the current session, and a fresh session starts on the aircraft.
 */
interface MapViewState {
  readonly views: Readonly<Record<MapViewId, MapViewMemory>>;
  /** How Flight › VNAV looks at the path in 3D. */
  readonly view3d: View3d;
  saveCamera: (id: MapViewId, camera: MapCamera) => void;
  dispatchFollow: (id: MapViewId, action: FollowAction) => void;
  setView3d: (view: View3d) => void;
}

export const INITIAL_MAP_VIEWS: MapViewState['views'] = {
  map: INITIAL_MAP_VIEW,
  taxi: INITIAL_MAP_VIEW,
  vnav: INITIAL_MAP_VIEW,
};

export const useMapViewStore = create<MapViewState>()((set) => ({
  views: INITIAL_MAP_VIEWS,
  view3d: 'behind',
  saveCamera: (id, camera) => {
    set((state) => ({ views: { ...state.views, [id]: { ...state.views[id], camera } } }));
  },
  dispatchFollow: (id, action) => {
    set((state) => {
      const view = state.views[id];
      return {
        views: { ...state.views, [id]: { ...view, follow: followReducer(view.follow, action) } },
      };
    });
  },
  setView3d: (view3d) => {
    set({ view3d });
  },
}));
