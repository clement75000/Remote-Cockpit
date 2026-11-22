import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';

const useStyles = makeStyles({
  svg: { width: '28px', height: '24px', flexShrink: 0 },
  bay: { stroke: tokens.colorNeutralStroke1, strokeWidth: 2 },
  leg: {
    transformBox: 'view-box',
    transformOrigin: '8px 4px',
    '@media (prefers-reduced-motion: no-preference)': {
      transitionProperty: 'transform',
      transitionDuration: '250ms',
      transitionTimingFunction: 'linear',
    },
  },
  strut: { stroke: tokens.colorNeutralForeground1, strokeWidth: 3, strokeLinecap: 'round' },
  wheel: { fill: tokens.colorNeutralForeground1 },
  // Status colours: green down and locked, amber in transit (never decoration).
  down: { stroke: aviationVars.avNormal, fill: aviationVars.avNormal },
  transit: { stroke: aviationVars.avCaution, fill: aviationVars.avCaution },
  up: {},
});

export interface GearLegIndicatorProps {
  /** Leg extension, % (0 up … 100 down), as sampled live. */
  readonly extension: number;
  readonly position: 'up' | 'transit' | 'down';
}

/** One gear leg swinging out of its bay, following the live extension. Decorative: the text says it. */
export function GearLegIndicator({ extension, position }: GearLegIndicatorProps) {
  const styles = useStyles();
  const f = Math.min(100, Math.max(0, extension)) / 100;
  // Stowed flat along the belly (−90°), straight down when extended (0°).
  const angle = (1 - f) * -90;
  return (
    <svg className={styles.svg} viewBox="0 0 34 30" aria-hidden="true">
      <line className={styles.bay} x1="2" y1="4" x2="32" y2="4" />
      <g className={styles.leg} style={{ transform: `rotate(${String(angle)}deg)` }}>
        <line
          className={mergeClasses(styles.strut, styles[position])}
          x1="8"
          y1="4"
          x2="8"
          y2="20"
        />
        <circle className={mergeClasses(styles.wheel, styles[position])} cx="8" cy="23" r="5" />
      </g>
    </svg>
  );
}
