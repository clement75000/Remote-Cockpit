import { makeStyles, tokens } from '@fluentui/react-components';

export const useMovingMapStyles = makeStyles({
  frame: {
    position: 'relative',
    height: 'clamp(320px, 62vh, 900px)',
    boxSizing: 'border-box',
    borderRadius: tokens.borderRadiusLarge,
    overflow: 'hidden',
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground1,
  },
  // Top right: GS and the taxi figures; the lower edge is left to the thumb keys (docs/17 §8.4.1).
  data: {
    position: 'absolute',
    right: tokens.spacingHorizontalM,
    top: tokens.spacingVerticalM,
    maxWidth: `min(50%, calc(100% - 2 * ${tokens.spacingHorizontalM}))`,
    display: 'flex',
    flexWrap: 'wrap',
    columnGap: tokens.spacingHorizontalL,
    rowGap: tokens.spacingVerticalS,
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground2,
    boxShadow: tokens.shadow8,
  },
  overlayTop: {
    position: 'absolute',
    top: tokens.spacingVerticalM,
    left: tokens.spacingHorizontalM,
    // The left half: the data box takes the right one.
    maxWidth: `calc(50% - 2 * ${tokens.spacingHorizontalM})`,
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
