import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  isDensity,
  isHexColor,
  isPresetId,
  type Density,
  type ThemeSelection,
} from '@remote-cockpit/ui';
import {
  ALL_LAYERS_VISIBLE,
  isMapLayerGroup,
  type MapLayerGroup,
  type MapLayerVisibility,
} from '../../features/navigation/models/map-layers';

/** Moving map orientation (docs §16.4). Kept here: a UI preference, not navigation logic. */
export type MapOrientationPreference = 'northUp' | 'trackUp';

export type MassUnit = 'kg' | 'lb';
export type LengthUnit = 'm' | 'ft';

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
  /** Touch target sizes (docs/architecture/17 §6.4): comfortable, compact (mouse), cockpit. */
  readonly density: Density;
  /** Large text mode: type ramp ×1.25, and cockpit-size targets so nothing overflows. */
  readonly largeText: boolean;
  /** Keep the screen awake while the simulator link is up (Screen Wake Lock API). */
  readonly wakeLock: boolean;
  /** A short vibration on a confirmed press, where the device supports it. */
  readonly haptics: boolean;
  /** Ask before a guarded command, a checklist reset or an unpair (default off). */
  readonly confirmDestructive: boolean;
  /** Unit of every weight shown (switch on each card that shows one). */
  readonly massUnit: MassUnit;
  /** Unit of every horizontal distance and length (runways, takeoff/landing, taxi, elevation). */
  readonly lengthUnit: LengthUnit;
  setTheme: (theme: ThemeSelection) => void;
  setMapOrientation: (orientation: MapOrientationPreference) => void;
  setSimBriefPilot: (pilot: string) => void;
  setMapLayerVisible: (group: MapLayerGroup, visible: boolean) => void;
  setThrustLeverSync: (sync: boolean) => void;
  setVatsimCid: (cid: string) => void;
  setWeatherStations: (stations: readonly string[]) => void;
  setDensity: (density: Density) => void;
  setLargeText: (on: boolean) => void;
  setWakeLock: (on: boolean) => void;
  setHaptics: (on: boolean) => void;
  setConfirmDestructive: (on: boolean) => void;
  setMassUnit: (unit: MassUnit) => void;
  setLengthUnit: (unit: LengthUnit) => void;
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
      density: 'comfortable',
      largeText: false,
      wakeLock: true,
      haptics: false,
      confirmDestructive: false,
      massUnit: 'kg',
      lengthUnit: 'm',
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
      setDensity: (density) => {
        set({ density });
      },
      setLargeText: (largeText) => {
        set({ largeText });
      },
      setWakeLock: (wakeLock) => {
        set({ wakeLock });
      },
      setHaptics: (haptics) => {
        set({ haptics });
      },
      setConfirmDestructive: (confirmDestructive) => {
        set({ confirmDestructive });
      },
      setMassUnit: (massUnit) => {
        set({ massUnit });
      },
      setLengthUnit: (lengthUnit) => {
        set({ lengthUnit });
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
        density: state.density,
        largeText: state.largeText,
        wakeLock: state.wakeLock,
        haptics: state.haptics,
        confirmDestructive: state.confirmDestructive,
        massUnit: state.massUnit,
        lengthUnit: state.lengthUnit,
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
              density?: unknown;
              largeText?: unknown;
              wakeLock?: unknown;
              haptics?: unknown;
              confirmDestructive?: unknown;
              massUnit?: unknown;
              lengthUnit?: unknown;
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
          density: isDensity(stored?.density) ? stored.density : current.density,
          largeText: typeof stored?.largeText === 'boolean' ? stored.largeText : current.largeText,
          wakeLock: typeof stored?.wakeLock === 'boolean' ? stored.wakeLock : current.wakeLock,
          haptics: typeof stored?.haptics === 'boolean' ? stored.haptics : current.haptics,
          confirmDestructive:
            typeof stored?.confirmDestructive === 'boolean'
              ? stored.confirmDestructive
              : current.confirmDestructive,
          massUnit:
            stored?.massUnit === 'kg' || stored?.massUnit === 'lb'
              ? stored.massUnit
              : current.massUnit,
          lengthUnit:
            stored?.lengthUnit === 'm' || stored?.lengthUnit === 'ft'
              ? stored.lengthUnit
              : current.lengthUnit,
        };
      },
    },
  ),
);
