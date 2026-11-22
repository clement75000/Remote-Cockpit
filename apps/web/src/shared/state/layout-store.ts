import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { SECTION_IDS, isSectionId, type SectionId } from '../sections';

/** Pages that can be pinned in the secondary pane on wide screens (docs/architecture/17 §4.3). */
export const PINNABLE_PAGES = [
  '/ops/checklists',
  '/flight/fcu',
  '/flight/map',
  '/flight/plan',
  '/flight/radio',
  '/flight/vnav',
] as const;
export type PinnablePage = (typeof PINNABLE_PAGES)[number];

const isPinnable = (value: unknown): value is PinnablePage =>
  typeof value === 'string' && (PINNABLE_PAGES as readonly string[]).includes(value);

interface LayoutState {
  /** Each section reopens the page the pilot left (docs §4.2), as a path. */
  readonly lastPageBySection: Readonly<Partial<Record<SectionId, string>>>;
  /** The last page outside Home: the dashboard's RESUME key. */
  readonly lastPage: string | null;
  /** Page pinned in the secondary pane on ultrawide screens; `null` = no pane. */
  readonly pinned: PinnablePage | null;
  /** The section rail is hidden (the pilot folded it away for room, e.g. on a phone). */
  readonly navHidden: boolean;
  rememberPage: (section: SectionId, path: string) => void;
  setPinned: (page: PinnablePage | null) => void;
  toggleNav: () => void;
}

/** A remembered page must stay inside its section (a stale or hand-edited value is dropped). */
const validPage = (section: SectionId, value: unknown): value is string =>
  typeof value === 'string' && value.startsWith(`/${section}/`);

export const useLayoutStore = create<LayoutState>()(
  persist(
    (set) => ({
      lastPageBySection: {},
      lastPage: null,
      pinned: null,
      navHidden: false,
      rememberPage: (section, path) => {
        set((state) =>
          state.lastPageBySection[section] === path && state.lastPage === path
            ? state
            : {
                lastPageBySection: { ...state.lastPageBySection, [section]: path },
                lastPage: path,
              },
        );
      },
      setPinned: (pinned) => {
        set({ pinned });
      },
      toggleNav: () => {
        set((state) => ({ navHidden: !state.navHidden }));
      },
    }),
    {
      name: 'rc.layout',
      // v1 stored `lastWorkspace` (four workspaces); Home is now the landing page, so it is dropped.
      version: 2,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        lastPageBySection: state.lastPageBySection,
        lastPage: state.lastPage,
        pinned: state.pinned,
        navHidden: state.navHidden,
      }),
      migrate: (persisted) => persisted,
      merge: (persisted, current) => {
        const stored = persisted as
          | {
              lastPageBySection?: unknown;
              lastPage?: unknown;
              pinned?: unknown;
              navHidden?: unknown;
            }
          | undefined;
        const pages: Partial<Record<SectionId, string>> = {};
        const raw = stored?.lastPageBySection;
        if (typeof raw === 'object' && raw !== null)
          for (const [section, path] of Object.entries(raw))
            if (isSectionId(section) && validPage(section, path)) pages[section] = path;
        const lastPage =
          typeof stored?.lastPage === 'string' &&
          SECTION_IDS.some((section) => validPage(section, stored.lastPage))
            ? stored.lastPage
            : null;
        return {
          ...current,
          lastPageBySection: pages,
          lastPage,
          pinned: isPinnable(stored?.pinned) ? stored.pinned : null,
          navHidden: stored?.navHidden === true,
        };
      },
    },
  ),
);
