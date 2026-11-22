import { makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';

const useStyles = makeStyles({
  badge: {
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.06em',
    whiteSpace: 'nowrap',
    // Amber: the surface is between positions (status, not decoration).
    color: aviationVars.avCaution,
    '@media (prefers-reduced-motion: no-preference)': {
      animationName: { '0%': { opacity: 1 }, '50%': { opacity: 0.35 }, '100%': { opacity: 1 } },
      animationDuration: '0.9s',
      animationIterationCount: 'infinite',
    },
  },
});

/** "IN TRANSIT", pulsing while flaps or gear travel; announced once to screen readers. */
export function TransitBadge({ what }: { readonly what: string }) {
  const styles = useStyles();
  return (
    <span className={styles.badge} role="status" aria-label={`${what} in transit`}>
      IN TRANSIT
    </span>
  );
}
