import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { SECTION_IDS, sectionBase, sectionOf } from '../../shared/sections';
import { useLayoutStore } from '../../shared/state/layout-store';
import { SECTIONS } from '../navigation/sections';
import { pageUrl, pageVisibleFor, resumePath } from '../navigation/section-model';
import { useCapability } from '../../features/flight-deck';
import { toggleFullscreen } from './FullscreenToggle';

/** Keys typed into a field never navigate. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

export type ShortcutAction =
  | { readonly kind: 'section'; readonly index: number }
  | { readonly kind: 'page'; readonly step: 1 | -1 }
  | { readonly kind: 'fullscreen' }
  | null;

/**
 * Keyboard model (docs/architecture/17 §4.2): Alt+0 Home, Alt+1…5 the sections, Alt+←/→ the
 * pages of the section, Alt+F full screen. Alt+C (check the next checklist line) is handled by the checklist pages.
 */
export function shortcutAction(
  event: Pick<KeyboardEvent, 'altKey' | 'ctrlKey' | 'metaKey' | 'key' | 'code'>,
): ShortcutAction {
  if (!event.altKey || event.ctrlKey || event.metaKey) return null;
  const digit = /^Digit([0-9])$/.exec(event.code)?.[1];
  if (digit !== undefined) {
    const index = Number(digit);
    return index < SECTION_IDS.length ? { kind: 'section', index } : null;
  }
  if (event.key === 'ArrowRight') return { kind: 'page', step: 1 };
  if (event.key === 'ArrowLeft') return { kind: 'page', step: -1 };
  if (event.code === 'KeyF') return { kind: 'fullscreen' };
  return null;
}

/** Installs the section and page keyboard shortcuts on the window. */
export function useGlobalShortcuts(): void {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const lastPage = useLayoutStore((state) => state.lastPageBySection);
  const can = useCapability();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      const action = shortcutAction(event);
      if (!action) return;
      event.preventDefault();
      if (action.kind === 'fullscreen') {
        toggleFullscreen();
        return;
      }
      if (action.kind === 'section') {
        const id = SECTION_IDS[action.index];
        if (!id) return;
        const target = SECTIONS.find((candidate) => candidate.id === id);
        void navigate(target ? resumePath(target, lastPage[id], sectionBase(id)) : sectionBase(id));
        return;
      }
      const current = sectionOf(pathname);
      const section = SECTIONS.find((candidate) => candidate.id === current);
      const pages = section?.pages.filter((page) => pageVisibleFor(page, can)) ?? [];
      if (!section || pages.length < 2) return;
      const urls = pages.map((page) => pageUrl(section, page));
      const index = Math.max(
        0,
        urls.findIndex((url) => pathname.startsWith(url)),
      );
      const next = urls[(index + action.step + urls.length) % urls.length];
      if (next) void navigate(next);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [navigate, pathname, lastPage, can]);
}
