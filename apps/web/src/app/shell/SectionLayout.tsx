import { makeStyles, tokens } from '@fluentui/react-components';
import { useEffect, useRef } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { useCapability } from '../../features/flight-deck';
import { PageKeys } from '../../shared/components/PageKeys';
import { isSectionId } from '../../shared/sections';
import { useLayoutStore } from '../../shared/state/layout-store';
import { pageUrl, pageVisibleFor, type SectionDef } from '../navigation/section-model';
import { SCROLLBAR_GUTTER_VAR, useScrollbarGutter } from './use-scrollbar-gutter';

const GUTTER = `var(${SCROLLBAR_GUTTER_VAR}, 0px)`;
/** 8px (spacingHorizontalS) between the cards and a classic scrollbar; 0 for overlay scrollbars. */
const SCROLLBAR_GAP = `calc(min(${GUTTER}, 1px) * 8)`;

const useStyles = makeStyles({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    height: '100%',
    minHeight: 0,
  },
  // The page keys never scroll away: only the page region scrolls (docs/architecture/17 §7).
  // `position: relative` makes it the containing block of absolutely positioned content (visually
  // hidden labels, knob legends): without it they are placed against the page, escape this
  // region's clipping and stretch the document, so the whole window scrolls.
  page: {
    position: 'relative',
    flexGrow: 1,
    minHeight: 0,
    overflowY: 'auto',
    overflowX: 'hidden',
    // A classic (desktop) scrollbar gets its own room, with a gap, instead of the cards' right
    // borders running flush into it; the room is kept on pages that fit, so nothing shifts.
    scrollbarGutter: 'stable',
    paddingRight: SCROLLBAR_GAP,
  },
  // The page keys end on the cards' right edge, whatever the device's scrollbar width.
  keys: { flexShrink: 0, paddingRight: `calc(${GUTTER} + ${SCROLLBAR_GAP})` },
  srOnly: {
    position: 'absolute',
    width: '1px',
    height: '1px',
    overflow: 'hidden',
    clipPath: 'inset(50%)',
    whiteSpace: 'nowrap',
  },
});

/** Remembers the page the pilot is on, so the section key reopens it (docs §4.2). */
function useRememberPage(section: SectionDef): void {
  const { pathname } = useLocation();
  const rememberPage = useLayoutStore((state) => state.rememberPage);
  useEffect(() => {
    const id = section.id;
    if (isSectionId(id) && id !== 'home' && pathname.startsWith(`/${id}/`))
      rememberPage(id, pathname);
  }, [pathname, rememberPage, section.id]);
}

/**
 * One section: its page keys (one row) and its pages. The landing page is rendered at the
 * section root, never redirected: a redirect runs after paint, and a tap on another section in
 * between would be undone by it.
 */
export function SectionLayout({ section }: { readonly section: SectionDef }) {
  const styles = useStyles();
  const can = useCapability();
  const root = useRef<HTMLElement>(null);
  const region = useRef<HTMLDivElement>(null);
  useScrollbarGutter(root, region);
  useRememberPage(section);
  const pages = section.pages.filter((page) => pageVisibleFor(page, can));
  const [first] = pages;
  const base = `/${section.id}`;
  return (
    <section ref={root} className={styles.root} aria-labelledby="section-title">
      <h1 id="section-title" className={styles.srOnly}>
        {section.label}
      </h1>
      {pages.length > 1 ? (
        <div className={styles.keys}>
          <PageKeys
            label={`${section.label} pages`}
            keys={pages.map((page) => ({
              to: pageUrl(section, page),
              label: page.key,
              title: page.title,
              icon: page.icon,
              ...(page === first ? { alsoActiveAt: [base, `${base}/`] } : {}),
            }))}
          />
        </div>
      ) : null}
      <div ref={region} className={styles.page}>
        <Routes>
          {first ? <Route index element={first.element} /> : null}
          {pages.flatMap((page) =>
            [page.path, ...(page.alsoMatches ?? [])].map((path) => (
              <Route key={path} path={path} element={page.element} />
            )),
          )}
          <Route
            path="*"
            element={first ? <Navigate to={pageUrl(section, first)} replace /> : null}
          />
        </Routes>
      </div>
    </section>
  );
}
