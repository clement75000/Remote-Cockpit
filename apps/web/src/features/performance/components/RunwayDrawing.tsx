import { makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';
import type { DiagramArea, DiagramMarker, RunwayDiagram } from '../models/runway-diagram';

/** Drawing units: the runway spans LEFT…WIDTH − RIGHT, whatever its length. */
const WIDTH = 300;
const LEFT = 24;
const RIGHT = 6;
const RUNWAY = { y: 22, height: 18 };
const BAR = { height: 8, rows: [50, 64] };
const HEIGHT = 78;

const useStyles = makeStyles({
  svg: { display: 'block', width: '100%', height: 'auto' },
  runway: { fill: tokens.colorNeutralStroke1 },
  displaced: { fill: tokens.colorNeutralStroke2 },
  extension: {
    fill: 'none',
    stroke: tokens.colorNeutralForeground2,
    strokeWidth: 1.5,
    strokeDasharray: '4 3',
  },
  centreline: { stroke: tokens.colorNeutralBackground1, strokeWidth: 1.5, strokeDasharray: '8 6' },
  mark: { fill: tokens.colorNeutralForeground1, stroke: tokens.colorNeutralForeground1 },
  available: { stroke: tokens.colorNeutralForeground1, strokeWidth: 2 },
  // Status colours mean within or exceeded, and the list below says it in words too.
  within: { fill: aviationVars.avNormal },
  exceeded: { fill: aviationVars.avWarning },
});

/** The drawing of a runway diagram; the card around it says the same in words. */
export function RunwayDrawing({ diagram }: { readonly diagram: RunwayDiagram }) {
  const styles = useStyles();
  const x = (metres: number): number =>
    LEFT + (Math.max(0, metres) / diagram.extent) * (WIDTH - LEFT - RIGHT);
  return (
    <svg
      className={styles.svg}
      viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`}
      aria-hidden="true"
      focusable="false"
    >
      {diagram.areas.map((area) => (
        <Area key={area.kind} area={area} x={x} />
      ))}
      {diagram.areas
        .filter((area) => area.kind === 'runway')
        .map((area) => (
          <line
            key="centreline"
            className={styles.centreline}
            x1={x(area.from) + 6}
            x2={x(area.to) - 6}
            y1={RUNWAY.y + RUNWAY.height / 2}
            y2={RUNWAY.y + RUNWAY.height / 2}
          />
        ))}
      {diagram.markers.map((marker) => (
        <Marker key={marker.kind} marker={marker} x={x} />
      ))}
      {diagram.bars.map((bar, row) => {
        const y = BAR.rows[row] ?? 0;
        return (
          <g key={bar.label}>
            <rect
              className={bar.within ? styles.within : styles.exceeded}
              x={x(bar.from)}
              y={y}
              width={Math.max(1, x(bar.to) - x(bar.from))}
              height={BAR.height}
            />
            <line
              className={styles.available}
              x1={x(bar.from + bar.available)}
              x2={x(bar.from + bar.available)}
              y1={y - 2}
              y2={y + BAR.height + 2}
            />
          </g>
        );
      })}
    </svg>
  );
}

type Scale = (metres: number) => number;

function Area({ area, x }: { readonly area: DiagramArea; readonly x: Scale }) {
  const styles = useStyles();
  const width = Math.max(1, x(area.to) - x(area.from));
  switch (area.kind) {
    case 'runway':
    case 'displaced':
      return (
        <rect
          className={area.kind === 'runway' ? styles.runway : styles.displaced}
          x={x(area.from)}
          y={RUNWAY.y}
          width={width}
          height={RUNWAY.height}
        />
      );
    case 'stopway':
      return (
        <rect
          className={styles.extension}
          x={x(area.from)}
          y={RUNWAY.y + 3}
          width={width}
          height={RUNWAY.height - 6}
        />
      );
    case 'clearway':
      return (
        <rect
          className={styles.extension}
          x={x(area.from)}
          y={RUNWAY.y - 8}
          width={width}
          height={RUNWAY.height + 16}
        />
      );
  }
}

function Marker({ marker, x }: { readonly marker: DiagramMarker; readonly x: Scale }) {
  const styles = useStyles();
  const mid = RUNWAY.y + RUNWAY.height / 2;
  switch (marker.kind) {
    case 'aircraft': {
      // Pointing along the runway: at brake release, or before the threshold on approach.
      const at = marker.at < 0 ? LEFT - 14 : x(marker.at) + 2;
      const y = marker.at < 0 ? RUNWAY.y - 10 : mid;
      return (
        <path
          className={styles.mark}
          d={`M ${String(at)} ${String(y - 5)} L ${String(at + 12)} ${String(y)} L ${String(at)} ${String(y + 5)} Z`}
        />
      );
    }
    case 'threshold':
      return (
        <rect
          className={styles.mark}
          x={x(marker.at) - 1.5}
          y={RUNWAY.y - 2}
          width={3}
          height={RUNWAY.height + 4}
        />
      );
    case 'liftoff':
      return (
        <path
          className={styles.mark}
          d={`M ${String(x(marker.at) - 5)} ${String(RUNWAY.y - 3)} L ${String(x(marker.at))} ${String(RUNWAY.y - 11)} L ${String(x(marker.at) + 5)} ${String(RUNWAY.y - 3)} Z`}
        />
      );
    case 'touchdown':
      return (
        <path
          className={styles.mark}
          d={`M ${String(x(marker.at) - 5)} ${String(RUNWAY.y - 11)} L ${String(x(marker.at))} ${String(RUNWAY.y - 3)} L ${String(x(marker.at) + 5)} ${String(RUNWAY.y - 11)} Z`}
        />
      );
  }
}
