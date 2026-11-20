import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { THEME_IDS, type ThemeId } from '@remote-cockpit/ui';

/** Client-only preferences (docs/architecture/12-state-management.md §16.4). */
interface PreferencesState {
  readonly theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      theme: 'dark',
      setTheme: (theme) => {
        set({ theme });
      },
    }),
    {
      name: 'rc.preferences',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ theme: state.theme }),
      // Ignore persisted values that are no longer valid (e.g. a removed theme).
      merge: (persisted, current) => {
        const theme = (persisted as { theme?: unknown } | undefined)?.theme;
        return THEME_IDS.some((id) => id === theme)
          ? { ...current, theme: theme as ThemeId }
          : current;
      },
    },
  ),
);
