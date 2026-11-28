import { useEffect } from 'react';

/** An element the on-screen keyboard is open for: iOS pans the page to keep it visible. */
function editing(element: Element | null): boolean {
  return (
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement ||
    (element instanceof HTMLElement && element.isContentEditable)
  );
}

/**
 * Puts the document back at the top when iOS leaves it scrolled (after the keyboard closes or
 * the browser's bars change, e.g. Chrome's translate bar), which hid the status strip under the
 * address bar. While a field is being edited the pan is the browser keeping it in view: left alone.
 */
export function useViewportLock(): void {
  useEffect(() => {
    const reset = () => {
      if (editing(document.activeElement)) return;
      if (window.scrollX !== 0 || window.scrollY !== 0) window.scrollTo(0, 0);
    };
    const later = () => {
      // The keyboard closes after the blur: wait for the focus to settle.
      setTimeout(reset, 100);
    };
    const viewport = window.visualViewport;
    window.addEventListener('scroll', reset, { passive: true });
    window.addEventListener('focusout', later);
    viewport?.addEventListener('resize', reset);
    return () => {
      window.removeEventListener('scroll', reset);
      window.removeEventListener('focusout', later);
      viewport?.removeEventListener('resize', reset);
    };
  }, []);
}
