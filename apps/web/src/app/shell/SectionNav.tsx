import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { Link, useLocation } from 'react-router';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { useChecklistSession } from '../../features/checklist';
import { sectionBase, sectionOf, type SectionId } from '../../shared/sections';
import { useLayoutStore } from '../../shared/state/layout-store';
import { resumePath } from '../navigation/section-model';
import { SECTIONS } from '../navigation/sections';
import { PHONE_PORTRAIT } from './layout-queries';

/** Phones and short (landscape phone) screens: a narrow rail of small keys. */
const SMALL = '@media (max-width: 767px), (max-height: 499px)';

/** The rail's id, for the menu key's `aria-controls`. */
export const SECTION_NAV_ID = 'section-nav';

const useStyles = makeStyles({
  root: {
    gridArea: 'nav',
    display: 'flex',
    flexDirection: 'column',
    minHeight: 0,
    paddingLeft: 'env(safe-area-inset-left)',
    // Seven keys do not fit a landscape phone's height: the rail scrolls, the page does not.
    overflowY: 'auto',
    overflowX: 'hidden',
    scrollbarWidth: 'none',
    backgroundColor: tokens.colorNeutralBackground2,
    borderRight: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    // A bottom row of equal keys, the thumb's reach; it scrolls sideways if a ninth key comes.
    [PHONE_PORTRAIT]: {
      flexDirection: 'row',
      overflowX: 'auto',
      overflowY: 'hidden',
      paddingLeft: 'env(safe-area-inset-left)',
      paddingRight: 'env(safe-area-inset-right)',
      borderRight: 'none',
      borderTop: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    },
  },
  key: {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.spacingVerticalXXS,
    width: '80px',
    minHeight: '72px',
    color: tokens.colorNeutralForeground2,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.06em',
    textDecorationLine: 'none',
    touchAction: 'manipulation',
    borderLeft: '3px solid transparent',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '-3px' },
    [SMALL]: {
      width: '56px',
      minHeight: touchTarget.standard,
      fontSize: tokens.fontSizeBase100,
      letterSpacing: '0.02em',
    },
    // The edge bar moves to the top of the key.
    [PHONE_PORTRAIT]: {
      flexGrow: 1,
      flexBasis: 0,
      width: 'auto',
      minWidth: touchTarget.minimum,
      minHeight: touchTarget.standard,
      borderLeftWidth: 0,
      borderTop: '3px solid transparent',
    },
  },
  // Two cues: the raised fill and the cyan edge bar.
  active: {
    color: tokens.colorNeutralForeground1,
    backgroundColor: tokens.colorNeutralBackground4,
    borderLeftColor: aviationVars.avSelected,
    [PHONE_PORTRAIT]: { borderTopColor: aviationVars.avSelected },
  },
  // Something is due in the section: a diamond, so it is a shape and not only a colour.
  badge: {
    position: 'absolute',
    top: '6px',
    right: '8px',
    width: '9px',
    height: '9px',
    transform: 'rotate(45deg)',
    backgroundColor: aviationVars.avSelected,
  },
});

/**
 * Section keys (docs/architecture/17-pilot-ux-redesign.md §4.1): a left rail, narrower on
 * landscape phones, a bottom row in phone portrait; hidden with the strip's menu key (`NavToggle`). A key reopens
 * the page the pilot left in its section; the key of the section already shown goes to its
 * first page, like the MCDU page keys.
 */
export function SectionNav() {
  const styles = useStyles();
  const { pathname } = useLocation();
  const lastPage = useLayoutStore((state) => state.lastPageBySection);
  const due = useChecklistSession().data?.due ?? null;
  const hidden = useLayoutStore((state) => state.navHidden);
  const current = sectionOf(pathname);
  const badges: Partial<Record<SectionId, string>> = due ? { ops: 'checklist due' } : {};

  if (hidden) return null;
  return (
    <nav id={SECTION_NAV_ID} className={styles.root} aria-label="Sections">
      {SECTIONS.map((section) => {
        const id = section.id === 'settings' ? 'home' : section.id;
        const active = current === id;
        const base = sectionBase(id);
        const badge = badges[id];
        return (
          <Link
            key={id}
            to={active ? base : resumePath(section, lastPage[id], base)}
            title={section.label}
            aria-label={badge ? `${section.label}, ${badge}` : section.label}
            aria-current={active ? 'page' : undefined}
            className={mergeClasses(styles.key, active && styles.active)}
          >
            {section.icon}
            <span aria-hidden="true">{section.key}</span>
            {badge ? <span className={styles.badge} aria-hidden="true" /> : null}
          </Link>
        );
      })}
    </nav>
  );
}
