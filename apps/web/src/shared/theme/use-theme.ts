import { resolveTheme, type AviationTheme, type BuiltTheme } from '@remote-cockpit/ui';
import { usePreferencesStore } from '../state/preferences-store';

/** The theme the pilot selected, built and contrast-checked (cached per selection). */
export function useResolvedTheme(): BuiltTheme {
  return resolveTheme(usePreferencesStore((state) => state.theme));
}

/**
 * Resolved colour values for consumers that cannot read CSS variables: canvas drawing, map
 * styles (Phase 2), charts. Components styled with `makeStyles` must use `tokens` / `aviationVars`
 * instead, so they follow theme changes without re-rendering.
 */
export function useThemeColors(): AviationTheme {
  return useResolvedTheme().theme;
}
