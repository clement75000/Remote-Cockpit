import { makeStyles, tokens } from '@fluentui/react-components';
import { touchTarget } from '@remote-cockpit/ui';

export const useMovingMapStyles = makeStyles({
  frame: {
    position: 'relative',
    height: 'clamp(200px, 62dvh, 900px)',
    boxSizing: 'border-box',
    borderRadius: tokens.borderRadiusLarge,
    overflow: 'hidden',
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground1,
  },
  // One top row, so the alerts and the data box share the width and never overlap: the data box
  // top right (left of the map keys' column), the alerts top left; when both do not fit, the
  // alerts wrap below. The lower edge is left to the thumb keys (docs/17 §8.4.1).
  topBar: {
    position: 'absolute',
    top: tokens.spacingVerticalM,
    left: tokens.spacingHorizontalM,
    right: `calc(2 * ${tokens.spacingHorizontalS} + ${touchTarget.minimum})`,
    display: 'flex',
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    gap: tokens.spacingVerticalXS,
    // Display only: drags and taps go through to the map.
    pointerEvents: 'none',
    '@media (max-width: 767px), (max-height: 499px)': {
      top: tokens.spacingVerticalS,
      left: tokens.spacingHorizontalS,
    },
  },
  data: {
    flex: '0 1 auto',
    minWidth: 0,
    maxWidth: '100%',
    boxSizing: 'border-box',
    display: 'flex',
    flexWrap: 'wrap',
    columnGap: tokens.spacingHorizontalL,
    rowGap: tokens.spacingVerticalS,
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground2,
    boxShadow: tokens.shadow8,
    '@media (max-width: 767px), (max-height: 499px)': {
      columnGap: tokens.spacingHorizontalS,
      rowGap: 0,
      padding: `${tokens.spacingVerticalXXS} ${tokens.spacingHorizontalSNudge}`,
    },
  },
  overlayTop: {
    // Pushed to the left of the row (row-reverse: the right margin takes the free space).
    flex: '1 1 260px',
    minWidth: 0,
    marginRight: 'auto',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: tokens.spacingVerticalXS,
  },
  notice: {
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalS}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground2,
  },
  loading: { width: '100%', height: '100%', display: 'grid', placeItems: 'center' },
});
