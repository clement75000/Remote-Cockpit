import { makeStyles, tokens } from '@fluentui/react-components';
import type { DiagramArea, DiagramMarker } from '../models/runway-diagram';

/** Drawing units: the runway runs up from `start` (its beginning) to `end`. */
export const GEOMETRY = {
  width: 290,
  height: 300,
  start: 262,
  end: 14,
  runwayX: 76,
  runwayWidth: 28,
  /** Labels to the left of the runway end here. */
  labelX: 69,
  barX: 126,
  barPitch: 40,
  barWidth: 12,
  /**
   * Label size in drawing units: drawn at least as wide as the viewBox (RunwayDrawing), so never
   * under the 13 px floor (docs/architecture/17 §6.3). Room left for "LIFTOFF", four-letter column
   * names abreast and a seven-character margin beside the last column.
   */
  fontSize: 13,
} as const;
const G = GEOMETRY;
/** Height of the aircraft symbol. */
const AIRCRAFT_HEIGHT = 14;

/** Top of the aircraft symbol: on the runway at brake release, or below it on the approach. */
export const aircraftTipY = (marker: DiagramMarker, y: (metres: number) => number): number =>
  marker.at < 0 ? G.start + 14 : y(marker.at) - 18;

/**
 * Baseline of the designator painted at the runway start: above the aircraft when it stands
 * there (takeoff), just above the start otherwise (landing, the aircraft is below the runway).
 */
export const designatorY = (mode: 'takeoff' | 'landing', startY: number): number =>
  mode === 'takeoff' ? startY - 18 - 4 : startY - 6;

const MID = G.runwayX + G.runwayWidth / 2;

const useStyles = makeStyles({
  runway: { fill: tokens.colorNeutralStroke1 },
  centreline: { stroke: tokens.colorNeutralBackground1, strokeWidth: 1.5, strokeDasharray: '8 6' },
  /** Not for landing: outlined only, so it never reads as runway ahead of the threshold. */
  displaced: { fill: 'none', stroke: tokens.colorNeutralForeground2, strokeWidth: 1.5 },
  arrow: { fill: 'none', stroke: tokens.colorNeutralForeground2, strokeWidth: 1.5 },
  extension: {
    fill: 'none',
    stroke: tokens.colorNeutralForeground2,
    strokeWidth: 1.5,
    strokeDasharray: '4 3',
  },
  mark: { fill: tokens.colorNeutralForeground1 },
  label: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: `${String(GEOMETRY.fontSize)}px`,
    fontWeight: tokens.fontWeightSemibold,
    fill: tokens.colorNeutralForeground2,
  },
});

type Scale = (metres: number) => number;

function Label({ at, children }: { readonly at: number; readonly children: string }) {
  const styles = useStyles();
  return (
    <text className={styles.label} x={G.labelX} y={at + 3} textAnchor="end">
      {children}
    </text>
  );
}

/** Runway, displaced threshold, stopway or clearway, with its name to the left. */
export function RunwayArea({ area, y }: { readonly area: DiagramArea; readonly y: Scale }) {
  const styles = useStyles();
  const top = y(area.to);
  const height = Math.max(1, y(area.from) - top);
  const middle = top + height / 2;
  switch (area.kind) {
    case 'runway':
      return (
        <g>
          <rect
            className={styles.runway}
            x={G.runwayX}
            y={top}
            width={G.runwayWidth}
            height={height}
          />
          <line
            className={styles.centreline}
            x1={MID}
            x2={MID}
            y1={top + 6}
            y2={top + height - 34}
          />
        </g>
      );
    case 'displaced':
      // Outlined, with the arrows painted towards the threshold.
      return (
        <g>
          <rect
            className={styles.displaced}
            x={G.runwayX}
            y={top}
            width={G.runwayWidth}
            height={height}
          />
          {height > 16 && (
            <path
              className={styles.arrow}
              d={`M ${String(MID - 6)} ${String(middle + 3)} L ${String(MID)} ${String(middle - 3)} L ${String(MID + 6)} ${String(middle + 3)}`}
            />
          )}
          <Label at={middle}>DTHR</Label>
        </g>
      );
    case 'stopway':
      return (
        <g>
          <rect
            className={styles.extension}
            x={G.runwayX + 4}
            y={top}
            width={G.runwayWidth - 8}
            height={height}
          />
          <Label at={middle}>SWY</Label>
        </g>
      );
    case 'clearway':
      return (
        <g>
          <rect
            className={styles.extension}
            x={G.runwayX - 5}
            y={top}
            width={G.runwayWidth + 10}
            height={height}
          />
          <Label at={top + 6}>CWY</Label>
        </g>
      );
  }
}

/** The aircraft, the threshold bar, and the liftoff and touchdown points, named. */
export function RunwayMarker({ marker, y }: { readonly marker: DiagramMarker; readonly y: Scale }) {
  const styles = useStyles();
  switch (marker.kind) {
    case 'aircraft': {
      // Nose up the runway: at brake release, or below the runway on the approach.
      const tip = aircraftTipY(marker, y);
      return (
        <path
          className={styles.mark}
          d={`M ${String(MID)} ${String(tip)} L ${String(MID + 6)} ${String(tip + AIRCRAFT_HEIGHT)} L ${String(MID - 6)} ${String(tip + AIRCRAFT_HEIGHT)} Z`}
        />
      );
    }
    case 'threshold':
      return (
        <g>
          <rect
            className={styles.mark}
            x={G.runwayX - 2}
            y={y(marker.at) - 1.5}
            width={G.runwayWidth + 4}
            height={3}
          />
          <Label at={y(marker.at)}>THR</Label>
        </g>
      );
    case 'liftoff':
    case 'touchdown': {
      const at = y(marker.at);
      const side = G.runwayX - 3;
      // Liftoff points up, climbing away; touchdown points down, onto the runway.
      const up = marker.kind === 'liftoff' ? -1 : 1;
      const d = `M ${String(side - 9)} ${String(at - 4 * up)} L ${String(side - 1)} ${String(at - 4 * up)} L ${String(side - 5)} ${String(at + 4 * up)} Z`;
      return (
        <g>
          <path className={styles.mark} d={d} />
          <line
            className={styles.arrow}
            x1={G.runwayX}
            x2={G.runwayX + G.runwayWidth}
            y1={at}
            y2={at}
          />
          <text className={styles.label} x={side - 11} y={at + 3} textAnchor="end">
            {marker.kind === 'liftoff' ? 'LIFTOFF' : 'TDZ'}
          </text>
        </g>
      );
    }
  }
}
