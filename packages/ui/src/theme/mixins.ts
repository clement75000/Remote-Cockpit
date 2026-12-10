/**
 * Hidden from the eye, still read by screen readers (the usual "visually hidden" pattern).
 * Spread it into a style, or under a media query to hide only on some screens.
 */
export const visuallyHidden = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
} as const;
