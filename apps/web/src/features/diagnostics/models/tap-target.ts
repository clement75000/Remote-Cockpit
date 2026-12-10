/** What the pilot can tap: the nearest of these around the element that was hit. */
const INTERACTIVE = [
  'button',
  'a[href]',
  'summary',
  'select',
  'input[type="checkbox"]',
  'input[type="radio"]',
  'input[type="range"]',
  '[role="button"]',
  '[role="switch"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="menuitemradio"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="option"]',
  '[role="slider"]',
].join(', ');

const MAX_LABEL = 120;

export interface TapTarget {
  /** Accessible name, with its state before the tap, e.g. `AP1 (was off)`. */
  readonly label: string;
  readonly role: string;
}

const clip = (text: string): string => text.replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL);

function accessibleName(element: Element): string {
  const aria = element.getAttribute('aria-label');
  if (aria?.trim()) return clip(aria);
  const labelledBy = element.getAttribute('aria-labelledby');
  if (labelledBy) {
    const text = labelledBy
      .split(/\s+/)
      .map((id) => element.ownerDocument.getElementById(id)?.textContent ?? '')
      .join(' ');
    if (text.trim()) return clip(text);
  }
  const text = element.textContent;
  if (text.trim()) return clip(text);
  const title = element.getAttribute('title');
  return title?.trim() ? clip(title) : '(unnamed)';
}

/** `pressed`/`checked` before the tap: what the pilot saw when they pressed it. */
function stateBefore(element: Element): string | null {
  const value =
    element.getAttribute('aria-pressed') ??
    element.getAttribute('aria-checked') ??
    element.getAttribute('aria-selected');
  if (value === 'true') return 'was on';
  if (value === 'false') return 'was off';
  if (value === 'mixed') return 'was mixed';
  return null;
}

/**
 * The control a tap landed on, named as a screen reader would name it. Text the pilot types is
 * never read: only what the control is called.
 */
export function describeTap(target: EventTarget | null): TapTarget | null {
  if (!(target instanceof Element)) return null;
  const element = target.closest(INTERACTIVE);
  if (!element) return null;
  const role =
    element.getAttribute('role') ??
    (element.tagName === 'A' ? 'link' : element.tagName.toLowerCase());
  const state = stateBefore(element);
  const name = accessibleName(element);
  return { label: state ? clip(`${name} (${state})`) : name, role };
}
