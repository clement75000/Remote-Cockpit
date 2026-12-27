import { makeStyles, tokens } from '@fluentui/react-components';
import { touchTarget } from '@remote-cockpit/ui';

/** Phones and landscape phones: the smallest keys, hugging the edge, so the map stays visible. */
const SMALL = '@media (max-width: 767px), (max-height: 499px)';

/** The keys over a moving map, the same on every map. */
export const useMapControlStyles = makeStyles({
  // Lower right edge: the thumb of a hand holding the tablet (docs/architecture/17 §8.4.1).
  root: {
    position: 'absolute',
    right: tokens.spacingHorizontalS,
    // A bottom sheet over the map (phones) sets how much room it takes. The attribution badge
    // sits left of this column (MapView), so the keys can use the whole edge.
    bottom: `var(--rc-map-bottom, ${tokens.spacingVerticalS})`,
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    // A short map: the column scrolls rather than running off the top.
    maxHeight: `calc(100% - ${tokens.spacingVerticalS} - var(--rc-map-bottom, ${tokens.spacingVerticalS}))`,
    overflowY: 'auto',
    scrollbarWidth: 'none',
  },
  // Compact keys that still meet the minimum touch target (NFR-05).
  button: {
    width: touchTarget.minimum,
    minWidth: touchTarget.minimum,
    height: touchTarget.minimum,
    minHeight: touchTarget.minimum,
    paddingInline: 0,
    boxShadow: tokens.shadow8,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
  },
  // The orientation key carries a label next to its icon: let it widen.
  labelled: { width: 'auto', paddingInline: tokens.spacingHorizontalXS },
  // After a pan: a large pill at the lower left, away from the zoom keys.
  recenter: {
    position: 'absolute',
    left: tokens.spacingHorizontalM,
    // Above the attribution badge (a pan collapses it to its 24 px info key).
    bottom: `var(--rc-map-bottom, 40px)`,
    minHeight: touchTarget.standard,
    paddingInline: tokens.spacingHorizontalL,
    borderRadius: tokens.borderRadiusCircular,
    [SMALL]: {
      left: tokens.spacingHorizontalS,
      minHeight: touchTarget.minimum,
    },
    boxShadow: tokens.shadow16,
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
  },
});
