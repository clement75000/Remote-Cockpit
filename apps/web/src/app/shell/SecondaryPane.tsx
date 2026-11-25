import { Button, makeStyles, tokens } from '@fluentui/react-components';
import { Dismiss20Regular } from '@fluentui/react-icons';
import { touchTarget } from '@remote-cockpit/ui';
import { MEDIA, useMediaQuery } from '../../shared/hooks/use-media-query';
import { useLayoutStore } from '../../shared/state/layout-store';
import { pageUrl } from '../navigation/section-model';
import { SECTIONS } from '../navigation/sections';

const useStyles = makeStyles({
  pane: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    flexBasis: '34%',
    flexShrink: 0,
    minWidth: '420px',
    minHeight: 0,
    paddingLeft: tokens.spacingHorizontalL,
    borderLeft: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
  },
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  title: {
    margin: 0,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase300,
    letterSpacing: '0.08em',
    color: tokens.colorNeutralForeground2,
  },
  // Containing block for absolutely positioned content, so it scrolls and clips with the pane.
  body: { position: 'relative', flexGrow: 1, minHeight: 0, overflowY: 'auto' },
  close: { minWidth: touchTarget.standard, minHeight: touchTarget.standard },
});

/** The pinned page and its section/page definitions. */
function findPinned(path: string) {
  for (const section of SECTIONS)
    for (const page of section.pages) if (pageUrl(section, page) === path) return { section, page };
  return null;
}

/**
 * Ultrawide / second monitor (docs/architecture/17 §4.3): a page pinned beside the primary page,
 * e.g. the checklist beside the map. Only pages that need no route of their own can be pinned
 * (`PINNABLE_PAGES`).
 */
export function SecondaryPane() {
  const styles = useStyles();
  const wide = useMediaQuery(MEDIA.ultrawide);
  const pinned = useLayoutStore((state) => state.pinned);
  const setPinned = useLayoutStore((state) => state.setPinned);
  const found = pinned ? findPinned(pinned) : null;
  if (!wide || !pinned || !found) return null;
  return (
    <aside className={styles.pane} aria-labelledby="secondary-title">
      <div className={styles.header}>
        <h2 id="secondary-title" className={styles.title}>
          {found.section.key} › {found.page.key}
        </h2>
        <Button
          className={styles.close}
          appearance="subtle"
          icon={<Dismiss20Regular />}
          aria-label={`Unpin ${found.page.title}`}
          onClick={() => {
            setPinned(null);
          }}
        />
      </div>
      <div className={styles.body}>{found.page.element}</div>
    </aside>
  );
}
