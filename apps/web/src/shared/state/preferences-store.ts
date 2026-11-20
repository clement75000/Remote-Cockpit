import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { isHexColor, isPresetId, type ThemeSelection } from '@remote-cockpit/ui';

/** Moving map orientation (docs §16.4). Kept here: a UI preference, not navigation logic. */
export type MapOrientationPreference = 'northUp' | 'trackUp';

/** Client-only preferences (docs/architecture/12-state-management.md §16.4). */
interface PreferencesState {
  readonly theme: ThemeSelection;
  readonly mapOrientation: MapOrientationPreference;
  setTheme: (theme: ThemeSelection) => void;
  setMapOrientation: (orientation: MapOrientationPreference) => void;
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

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      theme: DEFAULT_THEME,
      mapOrientation: 'northUp',
      setTheme: (theme) => {
        set({ theme });
      },
      setMapOrientation: (mapOrientation) => {
        set({ mapOrientation });
      },
    }),
    {
      name: 'rc.preferences',
      version: 2,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ theme: state.theme, mapOrientation: state.mapOrientation }),
      // v1 stored `theme: 'day' | 'dark' | 'night'`; parseThemeSelection reads both shapes.
      migrate: (persisted) => persisted,
      merge: (persisted, current) => {
        const stored = persisted as { theme?: unknown; mapOrientation?: unknown } | undefined;
        const theme = parseThemeSelection(stored?.theme) ?? current.theme;
        const mapOrientation =
          stored?.mapOrientation === 'trackUp' || stored?.mapOrientation === 'northUp'
            ? stored.mapOrientation
            : current.mapOrientation;
        return { ...current, theme, mapOrientation };
      },
    },
  ),
);
