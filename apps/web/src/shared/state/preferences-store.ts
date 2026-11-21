import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { isHexColor, isPresetId, type ThemeSelection } from '@remote-cockpit/ui';
import {
  ALL_LAYERS_VISIBLE,
  isMapLayerGroup,
  type MapLayerGroup,
  type MapLayerVisibility,
} from '../../features/navigation/models/map-layers';

/** Moving map orientation (docs §16.4). Kept here: a UI preference, not navigation logic. */
export type MapOrientationPreference = 'northUp' | 'trackUp';

/** Client-only preferences (docs/architecture/12-state-management.md §16.4). */
interface PreferencesState {
  readonly theme: ThemeSelection;
  readonly mapOrientation: MapOrientationPreference;
  /** SimBrief username or pilot ID, remembered for "load latest OFP" (Phase 5). */
  readonly simBriefPilot: string;
  /** Map layer filter (which layer groups are shown). */
  readonly mapLayers: MapLayerVisibility;
  /** Thrust levers moved together from the app: one lever dragged moves both (default on). */
  readonly thrustLeverSync: boolean;
  /** The pilot's VATSIM CID, to follow their own connection (Phase 9); empty when not set. */
  readonly vatsimCid: string;
  /** METAR stations the pilot added, beside the flight plan airports (Phase 9). */
  readonly weatherStations: readonly string[];
  setTheme: (theme: ThemeSelection) => void;
  setMapOrientation: (orientation: MapOrientationPreference) => void;
  setSimBriefPilot: (pilot: string) => void;
  setMapLayerVisible: (group: MapLayerGroup, visible: boolean) => void;
  setThrustLeverSync: (sync: boolean) => void;
  setVatsimCid: (cid: string) => void;
  setWeatherStations: (stations: readonly string[]) => void;
}

export const DEFAULT_THEME: ThemeSelection = { kind: 'preset', id: 'dark' };

/** Accepts current and legacy (v1: bare preset id string) persisted values; rejects anything else. */
export function parseThemeSelection(value: unknown): ThemeSelection | null {
  if (isPresetId(value)) return { kind: 'preset', id: value };
  if (typeof value !== 'object' || value === null) return null;
  const candidate = value as { kind?: unknown; id?: unknown; accent?: unknown; mode?: unknown };
  if (candidate.kind === 'preset' && isPresetId(candidate.id)) {
    return { kind: 'preset', id: candidate.id };
  }
  if (
    candidate.kind === 'custom' &&
    typeof candidate.accent === 'string' &&
    isHexColor(candidate.accent) &&
    (candidate.mode === 'light' || candidate.mode === 'dark')
  ) {
    return { kind: 'custom', accent: candidate.accent, mode: candidate.mode };
  }
  return null;
}

/** Stored layer filter, completed with defaults for groups added since it was saved. */
function parseMapLayers(value: unknown): MapLayerVisibility {
  const visibility: Record<MapLayerGroup, boolean> = { ...ALL_LAYERS_VISIBLE };
  if (typeof value === 'object' && value !== null)
    for (const [group, visible] of Object.entries(value))
      if (isMapLayerGroup(group) && typeof visible === 'boolean') visibility[group] = visible;
  return visibility;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      theme: DEFAULT_THEME,
      mapOrientation: 'northUp',
      simBriefPilot: '',
      mapLayers: ALL_LAYERS_VISIBLE,
      thrustLeverSync: true,
      vatsimCid: '',
      weatherStations: [],
      setTheme: (theme) => {
        set({ theme });
      },
      setMapOrientation: (mapOrientation) => {
        set({ mapOrientation });
      },
      setSimBriefPilot: (simBriefPilot) => {
        set({ simBriefPilot });
      },
      setMapLayerVisible: (group, visible) => {
        set((state) => ({ mapLayers: { ...state.mapLayers, [group]: visible } }));
      },
      setThrustLeverSync: (thrustLeverSync) => {
        set({ thrustLeverSync });
      },
      setVatsimCid: (vatsimCid) => {
        set({ vatsimCid });
      },
      setWeatherStations: (weatherStations) => {
        set({ weatherStations });
      },
    }),
    {
      name: 'rc.preferences',
      version: 2,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        theme: state.theme,
        mapOrientation: state.mapOrientation,
        simBriefPilot: state.simBriefPilot,
        mapLayers: state.mapLayers,
        thrustLeverSync: state.thrustLeverSync,
        vatsimCid: state.vatsimCid,
        weatherStations: state.weatherStations,
      }),
      // v1 stored `theme: 'day' | 'dark' | 'night'`; parseThemeSelection reads both shapes.
      migrate: (persisted) => persisted,
      merge: (persisted, current) => {
        const stored = persisted as
          | {
              theme?: unknown;
              mapOrientation?: unknown;
              simBriefPilot?: unknown;
              mapLayers?: unknown;
              thrustLeverSync?: unknown;
              vatsimCid?: unknown;
              weatherStations?: unknown;
            }
          | undefined;
        const theme = parseThemeSelection(stored?.theme) ?? current.theme;
        const mapOrientation =
          stored?.mapOrientation === 'trackUp' || stored?.mapOrientation === 'northUp'
            ? stored.mapOrientation
            : current.mapOrientation;
        const simBriefPilot =
          typeof stored?.simBriefPilot === 'string' ? stored.simBriefPilot : current.simBriefPilot;
        return {
          ...current,
          theme,
          mapOrientation,
          simBriefPilot,
          mapLayers: parseMapLayers(stored?.mapLayers),
          thrustLeverSync:
            typeof stored?.thrustLeverSync === 'boolean'
              ? stored.thrustLeverSync
              : current.thrustLeverSync,
          vatsimCid:
            typeof stored?.vatsimCid === 'string' && /^\d{0,8}$/.test(stored.vatsimCid)
              ? stored.vatsimCid
              : current.vatsimCid,
          weatherStations: Array.isArray(stored?.weatherStations)
            ? stored.weatherStations.filter((s): s is string => typeof s === 'string').slice(0, 8)
            : current.weatherStations,
        };
      },
    },
  ),
);
