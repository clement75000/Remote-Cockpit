import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { isHexColor, isPresetId, type ThemeSelection } from '@remote-cockpit/ui';

/** Client-only preferences (docs/architecture/12-state-management.md §16.4). */
interface PreferencesState {
  readonly theme: ThemeSelection;
  setTheme: (theme: ThemeSelection) => void;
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
      setTheme: (theme) => {
        set({ theme });
      },
    }),
    {
      name: 'rc.preferences',
      version: 2,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ theme: state.theme }),
      // v1 stored `theme: 'day' | 'dark' | 'night'`; parseThemeSelection reads both shapes.
      migrate: (persisted) => persisted,
      merge: (persisted, current) => {
        const theme = parseThemeSelection((persisted as { theme?: unknown } | undefined)?.theme);
        return theme ? { ...current, theme } : current;
      },
    },
  ),
);
