import { useMemo } from 'react';
import {
  resolveTheme,
  scaleTypography,
  type AviationTheme,
  type BuiltTheme,
} from '@remote-cockpit/ui';
import { usePreferencesStore } from '../state/preferences-store';

/** Large text mode scales the whole type ramp (docs/architecture/17 §6.3). */
export const LARGE_TEXT_FACTOR = 1.25;

/** The theme the pilot selected, built and contrast-checked (cached per selection). */
export function useResolvedTheme(): BuiltTheme {
  const built = resolveTheme(usePreferencesStore((state) => state.theme));
  const largeText = usePreferencesStore((state) => state.largeText);
  return useMemo(
    () =>
      largeText ? { ...built, theme: scaleTypography(built.theme, LARGE_TEXT_FACTOR) } : built,
    [built, largeText],
  );
}

/**
 * Resolved colour values for consumers that cannot read CSS variables: canvas drawing, map
 * styles (Phase 2), charts. Components styled with `makeStyles` must use `tokens` / `aviationVars`
 * instead, so they follow theme changes without re-rendering.
 */
export function useThemeColors(): AviationTheme {
  return useResolvedTheme().theme;
}
