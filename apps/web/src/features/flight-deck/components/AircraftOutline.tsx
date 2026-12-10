import { makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';
import { VIEW_HEIGHT, VIEW_WIDTH, type GroundMarker } from '../models/ground-view';

const useStyles = makeStyles({
  svg: { position: 'absolute', inset: 0, width: '100%', height: '100%' },
  body: {
    fill: tokens.colorNeutralBackground3,
    stroke: tokens.colorNeutralStroke1,
    strokeWidth: 2,
    strokeLinejoin: 'round',
  },
  leader: { stroke: tokens.colorNeutralStroke1, strokeWidth: 1.5, strokeDasharray: '4 3' },
  closed: { fill: aviationVars.avNormal },
  open: { fill: aviationVars.avCaution },
  off: { fill: tokens.colorNeutralForeground3 },
});

/** Left half of the aircraft, nose up; the right half is its mirror about the centre line. */
const HALF = [
  // Fuselage: nose, cabin, tail cone.
  'M160 18 C150 22 146 40 146 62 L146 390 C146 405 152 420 160 428',
  // Wing: root, swept leading edge, tip, trailing edge back to the root.
  'M146 178 L42 246 L42 258 L146 232',
  // Horizontal stabiliser.
  'M148 372 L102 404 L102 412 L150 400',
].join(' ');

/**
 * An original, simplified top-down outline of a narrow-body twin (not FlyByWire or Airbus artwork,
 * ADR-0022), with a dotted leader line from each chip to the place it marks. Decoration: the chips
 * carry every name and state, so the drawing is hidden from screen readers.
 */
export function AircraftOutline({ markers }: { readonly markers: readonly GroundMarker[] }) {
  const styles = useStyles();
  return (
    <svg
      className={styles.svg}
      viewBox={`0 0 ${String(VIEW_WIDTH)} ${String(VIEW_HEIGHT)}`}
      aria-hidden="true"
      focusable="false"
    >
      <path className={styles.body} d={HALF} />
      <path
        className={styles.body}
        d={HALF}
        transform={`translate(${String(VIEW_WIDTH)} 0) scale(-1 1)`}
      />
      <ellipse className={styles.body} cx={100} cy={226} rx={8} ry={18} />
      <ellipse className={styles.body} cx={220} cy={226} rx={8} ry={18} />
      {markers.map((marker) => {
        const y = (marker.row / 100) * VIEW_HEIGHT;
        const x = marker.side === 'left' ? 40 : VIEW_WIDTH - 40;
        return (
          <g key={marker.id}>
            <line
              className={styles.leader}
              x1={x}
              y1={y}
              x2={marker.anchor.x}
              y2={marker.anchor.y}
            />
            <circle
              className={styles[marker.tone]}
              cx={marker.anchor.x}
              cy={marker.anchor.y}
              r={5}
            />
          </g>
        );
      })}
    </svg>
  );
}
