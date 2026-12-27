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

/** Flight › VNAV: the side view of the profile, or the path over the map in 3D. */
export type VnavView = 'profile' | '3d';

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
  readonly vnavView: VnavView;
  /** Relief of the ground in the 3D view (default on). */
  readonly vnavTerrain: boolean;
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
  setVnavView: (view: VnavView) => void;
  setVnavTerrain: (on: boolean) => void;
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

/** The stored preferences: the state without its setters. */
type Preferences = Omit<PreferencesState, Extract<keyof PreferencesState, `set${string}`>>;

const DEFAULTS: Preferences = {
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
  vnavView: 'profile',
  vnavTerrain: true,
};

const oneOf =
  <T extends string>(...values: readonly T[]) =>
  (value: unknown): T | undefined =>
    values.find((candidate) => candidate === value);
const aString = (value: unknown) => (typeof value === 'string' ? value : undefined);
const aBoolean = (value: unknown) => (typeof value === 'boolean' ? value : undefined);

/** Reads each stored value; `undefined` (missing or invalid) keeps the current one. */
const PARSERS: {
  readonly [K in keyof Preferences]: (value: unknown) => Preferences[K] | undefined;
} = {
  theme: (value) => parseThemeSelection(value) ?? undefined,
  mapOrientation: oneOf('northUp', 'trackUp'),
  simBriefPilot: aString,
  mapLayers: parseMapLayers,
  thrustLeverSync: aBoolean,
  vatsimCid: (value) => (typeof value === 'string' && /^\d{0,8}$/.test(value) ? value : undefined),
  weatherStations: (value) =>
    Array.isArray(value)
      ? value.filter((s): s is string => typeof s === 'string').slice(0, 8)
      : undefined,
  density: (value) => (isDensity(value) ? value : undefined),
  largeText: aBoolean,
  wakeLock: aBoolean,
  haptics: aBoolean,
  confirmDestructive: aBoolean,
  massUnit: oneOf('kg', 'lb'),
  lengthUnit: oneOf('m', 'ft'),
  vnavView: oneOf('profile', '3d'),
  vnavTerrain: aBoolean,
};

/** The stored preferences, each one validated, over the current ones. */
function readPreferences(persisted: unknown, current: Preferences): Preferences {
  const stored = new Map<string, unknown>(
    typeof persisted === 'object' && persisted !== null ? Object.entries(persisted) : [],
  );
  const read = <K extends keyof Preferences>(key: K): Preferences[K] =>
    PARSERS[key](stored.get(key)) ?? current[key];
  return {
    theme: read('theme'),
    mapOrientation: read('mapOrientation'),
    simBriefPilot: read('simBriefPilot'),
    mapLayers: read('mapLayers'),
    thrustLeverSync: read('thrustLeverSync'),
    vatsimCid: read('vatsimCid'),
    weatherStations: read('weatherStations'),
    density: read('density'),
    largeText: read('largeText'),
    wakeLock: read('wakeLock'),
    haptics: read('haptics'),
    confirmDestructive: read('confirmDestructive'),
    massUnit: read('massUnit'),
    lengthUnit: read('lengthUnit'),
    vnavView: read('vnavView'),
    vnavTerrain: read('vnavTerrain'),
  };
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => {
      const setter =
        <K extends keyof Preferences>(key: K) =>
        (value: Preferences[K]) => {
          set((state) => ({ ...state, [key]: value }));
        };
      return {
        ...DEFAULTS,
        setTheme: setter('theme'),
        setMapOrientation: setter('mapOrientation'),
        setSimBriefPilot: setter('simBriefPilot'),
        setMapLayerVisible: (group, visible) => {
          set((state) => ({ mapLayers: { ...state.mapLayers, [group]: visible } }));
        },
        setThrustLeverSync: setter('thrustLeverSync'),
        setVatsimCid: setter('vatsimCid'),
        setWeatherStations: setter('weatherStations'),
        setDensity: setter('density'),
        setLargeText: setter('largeText'),
        setWakeLock: setter('wakeLock'),
        setHaptics: setter('haptics'),
        setConfirmDestructive: setter('confirmDestructive'),
        setMassUnit: setter('massUnit'),
        setLengthUnit: setter('lengthUnit'),
        setVnavView: setter('vnavView'),
        setVnavTerrain: setter('vnavTerrain'),
      };
    },
    {
      name: 'rc.preferences',
      version: 2,
      storage: createJSONStorage(() => localStorage),
      partialize: (state): Preferences => readPreferences(state, state),
      // v1 stored `theme: 'day' | 'dark' | 'night'`; parseThemeSelection reads both shapes.
      migrate: (persisted) => persisted,
      merge: (persisted, current) => ({ ...current, ...readPreferences(persisted, current) }),
    },
  ),
);
