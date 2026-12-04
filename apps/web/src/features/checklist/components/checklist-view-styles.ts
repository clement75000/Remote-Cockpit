import { makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';

/** Phone portrait: a smaller title, and side keys at the touch floor so CHECK keeps its width. */
const PHONE = '@media (max-width: 599px)';

export const useChecklistViewStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS, minHeight: 0 },
  nav: {
    display: 'grid',
    // The title may shrink (ellipsis) so it never runs over the neighbour links.
    gridTemplateColumns: 'minmax(44px, 1fr) minmax(0, auto) minmax(44px, 1fr)',
    [PHONE]: { gridTemplateColumns: '44px minmax(0, 1fr) 44px' },
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    minHeight: touchTarget.standard,
  },
  neighbour: {
    display: 'inline-flex',
    alignItems: 'center',
    minHeight: touchTarget.standard,
    paddingInline: tokens.spacingHorizontalS,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    color: tokens.colorNeutralForeground2,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    textDecorationLine: 'none',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
    [PHONE]: { justifyContent: 'center', fontSize: tokens.fontSizeBase500 },
  },
  nextLink: { justifySelf: 'end' },
  // On a phone the neighbours are bare ‹ › keys: the name stays for screen readers only, so the
  // title has the row to itself.
  neighbourName: {
    [PHONE]: {
      position: 'absolute',
      width: '1px',
      height: '1px',
      overflow: 'hidden',
      clipPath: 'inset(50%)',
      whiteSpace: 'nowrap',
    },
  },
  title: {
    justifyContent: 'center',
    margin: 0,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase500,
    letterSpacing: '0.06em',
    textAlign: 'center',
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    [PHONE]: { fontSize: tokens.fontSizeBase400, letterSpacing: '0.02em' },
  },
  meta: {
    display: 'flex',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalS,
    fontFamily: tokens.fontFamilyMonospace,
    color: tokens.colorNeutralForeground2,
  },
  due: { color: aviationVars.avSelected, fontWeight: tokens.fontWeightBold },
  done: { color: aviationVars.avNormal, fontWeight: tokens.fontWeightBold },
  items: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    flexGrow: 1,
    minHeight: 0,
    overflowY: 'auto',
    margin: 0,
    padding: 0,
    listStyle: 'none',
  },
  footer: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) auto auto auto',
    gap: tokens.spacingHorizontalS,
  },
  // The CHECK key keeps one fixed height at every width: "CHECK" over the item on one line,
  // cut with an ellipsis (the marked row above shows it in full). Wrapped, it grew to four lines
  // on a phone and pushed the list off the screen.
  primary: {
    minWidth: 0,
    minHeight: touchTarget.critical,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase400,
  },
  primaryLabel: { display: 'flex', flexDirection: 'column', minWidth: 0, maxWidth: '100%' },
  primaryItem: {
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightRegular,
  },
  secondary: {
    minHeight: touchTarget.critical,
    minWidth: touchTarget.critical,
    [PHONE]: { minWidth: touchTarget.minimum, paddingInline: tokens.spacingHorizontalXS },
  },
  next: {
    display: 'grid',
    placeItems: 'center',
    minHeight: touchTarget.critical,
    borderRadius: tokens.borderRadiusMedium,
    border: `${tokens.strokeWidthThick} solid ${aviationVars.avSelected}`,
    color: tokens.colorNeutralForeground1,
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
    textDecorationLine: 'none',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
  menuItem: { minHeight: touchTarget.standard },
  span2: { gridColumn: 'span 2' },
});
