import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { Link, useLocation } from 'react-router';
import { aviationVars } from '@remote-cockpit/ui';
import { useChecklistSession } from '../../features/checklist';
import { sectionBase, sectionOf, type SectionId } from '../../shared/sections';
import { useLayoutStore } from '../../shared/state/layout-store';
import { SECTIONS } from '../navigation/sections';

const useStyles = makeStyles({
  root: {
    gridArea: 'nav',
    display: 'grid',
    gridAutoFlow: 'column',
    gridAutoColumns: 'minmax(0, 1fr)',
    // The instrument bar below owns the bottom safe area.
    backgroundColor: tokens.colorNeutralBackground2,
    borderTop: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    '@media (min-width: 1024px) and (orientation: landscape), (min-width: 1280px)': {
      gridAutoFlow: 'row',
      gridAutoRows: 'max-content',
      gridAutoColumns: 'auto',
      paddingBottom: 0,
      paddingLeft: 'env(safe-area-inset-left)',
      borderTop: 'none',
      borderRight: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    },
  },
  key: {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.spacingVerticalXXS,
    minWidth: 0,
    minHeight: '64px',
    color: tokens.colorNeutralForeground2,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.06em',
    textDecorationLine: 'none',
    touchAction: 'manipulation',
    borderTop: '3px solid transparent',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '-3px' },
    '@media (min-width: 1024px) and (orientation: landscape), (min-width: 1280px)': {
      width: '80px',
      minHeight: '72px',
      borderTop: 'none',
      borderLeft: '3px solid transparent',
    },
  },
  // Two cues: the raised fill and the cyan edge bar.
  active: {
    color: tokens.colorNeutralForeground1,
    backgroundColor: tokens.colorNeutralBackground4,
    borderTopColor: aviationVars.avSelected,
    '@media (min-width: 1024px) and (orientation: landscape), (min-width: 1280px)': {
      borderLeftColor: aviationVars.avSelected,
    },
  },
  // Something is due in the section: a diamond, so it is a shape and not only a colour.
  badge: {
    position: 'absolute',
    top: '8px',
    right: 'calc(50% - 22px)',
    width: '9px',
    height: '9px',
    transform: 'rotate(45deg)',
    backgroundColor: aviationVars.avSelected,
  },
});

/**
 * Section keys (docs/architecture/17-pilot-ux-redesign.md §4.1): a bottom bar on phones and
 * portrait tablets (thumb reach), a left rail on landscape tablets and desktops. A key reopens
 * the page the pilot left in its section; the key of the section already shown goes to its
 * first page, like the MCDU page keys.
 */
export function SectionNav() {
  const styles = useStyles();
  const { pathname } = useLocation();
  const lastPage = useLayoutStore((state) => state.lastPageBySection);
  const due = useChecklistSession().data?.due ?? null;
  const current = sectionOf(pathname);
  const badges: Partial<Record<SectionId, string>> = due ? { ops: 'checklist due' } : {};

  return (
    <nav className={styles.root} aria-label="Sections">
      {SECTIONS.map((section) => {
        const id = section.id === 'settings' ? 'home' : section.id;
        const active = current === id;
        const base = sectionBase(id);
        const badge = badges[id];
        return (
          <Link
            key={id}
            to={active ? base : (lastPage[id] ?? base)}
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
