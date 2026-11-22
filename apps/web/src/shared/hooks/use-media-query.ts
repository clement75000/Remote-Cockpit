import { useSyncExternalStore } from 'react';

/** Size classes (docs/architecture/17-pilot-ux-redesign.md §7) for behaviour, never for styling. */
export const MEDIA = {
  /** Phones: the selected-knob FCU, focus-mode checklists, bottom sheets. */
  phone: '(max-width: 599px)',
  /** Ultrawide / second monitors: the secondary pane. */
  ultrawide: '(min-width: 1920px)',
} as const;

const query = (media: string): MediaQueryList | null =>
  typeof window === 'undefined' || typeof window.matchMedia !== 'function'
    ? null
    : window.matchMedia(media);

/** Live `matchMedia` result; `false` where matchMedia does not exist (tests, SSR). */
export function useMediaQuery(media: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = query(media);
      list?.addEventListener('change', onChange);
      return () => list?.removeEventListener('change', onChange);
    },
    () => query(media)?.matches ?? false,
    () => false,
  );
}
