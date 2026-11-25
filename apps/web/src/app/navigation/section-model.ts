import type { ReactElement } from 'react';
import type { Capability } from '@remote-cockpit/domain';
import type { IconName } from '../../shared/icons';
import type { SectionId } from '../../shared/sections';

/** One page of a section (docs/architecture/17-pilot-ux-redesign.md §10.1): data, not JSX routes. */
export interface PageDef {
  /** Path inside the section, e.g. `fcu`; the page key links to `/<section>/<path>`. */
  readonly path: string;
  /** Page key legend. */
  readonly key: string;
  readonly title: string;
  /** Shown when the aircraft has any of these (FR-PLT-03); empty = always. */
  readonly needs: readonly Capability[];
  readonly element: ReactElement;
  /** Icon of the page key, shared with the page's cards. */
  readonly icon: IconName;
  /** Extra route patterns rendering the same page, e.g. `checklists/:checklistId`. */
  readonly alsoMatches?: readonly string[];
}

export interface SectionDef {
  readonly id: SectionId | 'settings';
  /** Section key legend (rail and bar). */
  readonly key: string;
  readonly label: string;
  readonly icon: ReactElement;
  readonly pages: readonly PageDef[];
}

/** Capability gating: a page the aircraft cannot use is hidden, never disabled-but-visible. */
export const pageVisibleFor = (
  page: Pick<PageDef, 'needs'>,
  can: (capability: Capability) => boolean,
): boolean => page.needs.length === 0 || page.needs.some(can);

/** URL of a page. */
export const pageUrl = (section: Pick<SectionDef, 'id'>, page: Pick<PageDef, 'path'>): string =>
  section.id === 'home' ? '/' : `/${section.id}/${page.path}`;

/**
 * Where a section key leads: the page the pilot left there, if that page still belongs to the
 * section (pages move between sections, e.g. the overhead left ACFT), else the section itself.
 */
export function resumePath(
  section: Pick<SectionDef, 'id'> & { readonly pages: readonly Pick<PageDef, 'path'>[] },
  remembered: string | undefined,
  base: string,
): string {
  if (remembered === undefined) return base;
  const known = section.pages.some((page) => {
    const url = pageUrl(section, page);
    return remembered === url || remembered.startsWith(`${url}/`);
  });
  return known ? remembered : base;
}
