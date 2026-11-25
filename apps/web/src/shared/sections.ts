/**
 * The eight sections (docs/architecture/17-pilot-ux-redesign.md §3.1). Section ids double as the
 * first URL segment; Home is `/`. Each section holds at most `MAX_PAGES_PER_SECTION` pages, so
 * its page keys fit one row at 360 px (tested on the section table).
 */
export const SECTION_IDS = [
  'home',
  'flight',
  'aircraft',
  'overhead',
  'airport',
  'ops',
  'online',
  'camera',
] as const;
export type SectionId = (typeof SECTION_IDS)[number];

export const MAX_PAGES_PER_SECTION = 6;

export const isSectionId = (value: unknown): value is SectionId =>
  typeof value === 'string' && (SECTION_IDS as readonly string[]).includes(value);

/** URL of a section: Home is the root, the others their id. */
export const sectionBase = (id: SectionId): string => (id === 'home' ? '/' : `/${id}`);

/** The section a pathname belongs to; settings and unknown paths have none. */
export function sectionOf(pathname: string): SectionId | null {
  if (pathname === '/' || pathname === '') return 'home';
  const segment = pathname.split('/')[1];
  return isSectionId(segment) && segment !== 'home' ? segment : null;
}
