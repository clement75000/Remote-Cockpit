import { makeStyles, tokens } from '@fluentui/react-components';
import { THRUST_DETENTS, type ThrustDetent } from '@remote-cockpit/domain';
import { aviationVars } from '@remote-cockpit/ui';
import { useId, type PointerEvent } from 'react';
import { DRUM, H, LEVER_X, PAD, W, yOf } from './quadrant-geometry';

const useStyles = makeStyles({
  edge: { stopColor: tokens.colorNeutralStroke1 },
  paint: { stopColor: tokens.colorNeutralBackground2 },
  shine: { stopColor: tokens.colorNeutralStroke2 },
  legend: {
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
    fill: tokens.colorNeutralForeground2,
    textShadow: 'var(--rc-legend-shadow, none)',
  },
  /** Red lettering over the red chevrons: a ring of paint round each letter keeps it readable. */
  reverse: {
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
    fill: aviationVars.avWarning,
    stroke: tokens.colorNeutralBackground2,
    strokeWidth: 3,
    paintOrder: 'stroke',
  },
});

/**
 * The reverse range is printed in red on the drum: a hazard marking (reverse thrust, never in
 * flight), so the warning colour keeps its meaning here.
 */
const REVERSE = aviationVars.avWarning;

/** Printed outboard of each lever, as on the quadrant: an arrow into the gate and its name. */
const GATES: readonly {
  readonly detent: ThrustDetent;
  readonly lines: readonly string[];
  readonly reverse?: boolean;
}[] = [
  { detent: 'toga', lines: ['TO', 'GA'] },
  { detent: 'flexMct', lines: ['FLX', 'MCT'] },
  { detent: 'climb', lines: ['CL'] },
  { detent: 'idle', lines: ['0'] },
  { detent: 'maxRev', lines: ['FULL'], reverse: true },
];

/** The lever angle scale between the levers, every 2.5° from IDLE to TOGA; numbered every 5°. */
const SCALE = Array.from({ length: 19 }, (_, i) => i * 2.5);
const CX = W / 2;
/** The panel's printed line colour (green on the real drum), the lettering colour off the panel. */
const LINE = `var(--rc-panel-line, ${aviationVars.avPanelLegend})`;

interface GateProps {
  readonly side: -1 | 1;
  readonly y: number;
  readonly lines: readonly string[];
  readonly reverse: boolean;
}

function Gate({ side, y, lines, reverse }: GateProps) {
  const styles = useStyles();
  // The arrow points into the slot: right on the captain's side (-1), left on the other.
  const tip = side < 0 ? LEVER_X[1] - 30 : LEVER_X[2] + 30;
  const back = tip + side * 6;
  const textX = back + side * 2;
  const first = lines.length > 1 ? y - 2 : y + 3.5;
  return (
    <g>
      <path
        d={`M${String(tip)} ${String(y)} L${String(back)} ${String(y - 3.5)} L${String(back)} ${String(y + 3.5)} Z`}
        fill={reverse ? REVERSE : tokens.colorNeutralForeground2}
      />
      {lines.map((line, i) => (
        <text
          key={line}
          className={reverse ? styles.reverse : styles.legend}
          x={textX}
          y={first + i * 10.5}
          fontSize={10}
          textAnchor={side < 0 ? 'end' : 'start'}
        >
          {line}
        </text>
      ))}
    </g>
  );
}

/** "A/THR" printed down the auto-thrust range, IDLE to CL, outboard of each lever. */
function AthrRange({ side }: { side: -1 | 1 }) {
  const styles = useStyles();
  const top = yOf(THRUST_DETENTS.climb) + 8;
  const bottom = yOf(THRUST_DETENTS.idle) - 8;
  const lineX = side < 0 ? DRUM.left + 34 : DRUM.right - 34;
  const textX = lineX + side * 12;
  const step = (bottom - top - 10) / 5;
  return (
    <g>
      <line x1={lineX} x2={lineX} y1={top} y2={bottom} stroke={tokens.colorNeutralForeground3} />
      {['A', '/', 'T', 'H', 'R'].map((letter, i) => (
        <text
          key={letter}
          className={styles.legend}
          x={textX}
          y={top + 12 + i * step}
          fontSize={13}
          textAnchor="middle"
        >
          {letter}
        </text>
      ))}
    </g>
  );
}

/** The reverse range printed outboard of each lever: red chevrons down to FULL, "R E V" on them. */
function ReverseRange({ side, hatch }: { side: -1 | 1; hatch: string }) {
  const styles = useStyles();
  const top = yOf(THRUST_DETENTS.revIdle) - 6;
  const bottom = yOf(THRUST_DETENTS.maxRev) - 8;
  // On the 24-unit chevron grid, so both columns' chevrons are whole.
  const x = side < 0 ? LEVER_X[1] - 50 : LEVER_X[2] + 30;
  // The edge line away from the lever, ending in the arrow down to FULL.
  const edge = side < 0 ? x + 24 : x;
  return (
    <g>
      <rect x={x} y={top} width={24} height={bottom - top} fill={`url(#${hatch})`} />
      <path
        d={`M${String(edge)} ${String(top)} V${String(bottom)} l${String(-side * 6)} -6`}
        fill="none"
        stroke={REVERSE}
        strokeWidth={2}
      />
      {['R', 'E', 'V'].map((letter, i) => (
        <text
          key={letter}
          className={styles.reverse}
          x={x + 12}
          y={top + 13 + i * ((bottom - top - 8) / 3)}
          fontSize={11}
          textAnchor="middle"
        >
          {letter}
        </text>
      ))}
    </g>
  );
}

/**
 * The quadrant's drum: its paint shaded round the curve with the printed green edges, the two
 * lever slots, the detents outboard of each lever, and the lever angle scale between them, where
 * a drag moves both levers. Drawing only: the levers and wheels go on top.
 */
export function QuadrantHousing({
  onGrabBoth,
}: {
  readonly onGrabBoth: (event: PointerEvent<SVGElement>) => void;
}) {
  const styles = useStyles();
  const id = useId().replace(/:/g, '');
  const drum = `quadrant-drum-${id}`;
  const hatch = `quadrant-rev-${id}`;
  const idle = yOf(THRUST_DETENTS.idle);
  return (
    <g aria-hidden="true">
      <defs>
        <linearGradient id={drum} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" className={styles.edge} />
          <stop offset="0.14" className={styles.paint} />
          <stop offset="0.5" className={styles.shine} />
          <stop offset="0.86" className={styles.paint} />
          <stop offset="1" className={styles.edge} />
        </linearGradient>
        {/* Chevrons pointing down the reverse range. */}
        <pattern id={hatch} width={24} height={8} patternUnits="userSpaceOnUse">
          <path d="M2 0 L12 6 L22 0" fill="none" stroke={REVERSE} strokeWidth={2} />
        </pattern>
      </defs>
      <rect
        x={DRUM.left}
        y={4}
        width={DRUM.right - DRUM.left}
        height={H - 8}
        rx={10}
        fill={`url(#${drum})`}
      />
      {[DRUM.left + 4, DRUM.right - 4].map((x) => (
        <line key={x} x1={x} x2={x} y1={10} y2={H - 10} stroke={LINE} strokeWidth={2.5} />
      ))}
      {/* Reverse, behind the latch below IDLE: the drum in shadow. */}
      <rect
        x={DRUM.left + 7}
        y={idle + 6}
        width={DRUM.right - DRUM.left - 14}
        height={H - PAD - idle + 8}
        rx={6}
        fill={tokens.colorNeutralBackground1}
        opacity={0.35}
      />
      {([1, 2] as const).map((lever) => (
        <rect
          key={lever}
          x={LEVER_X[lever] - 7}
          y={PAD - 12}
          width={14}
          height={H - 2 * PAD + 24}
          rx={7}
          fill={tokens.colorNeutralBackground1}
          stroke={tokens.colorNeutralStroke1}
        />
      ))}
      {GATES.flatMap(({ detent, lines, reverse = false }) =>
        ([-1, 1] as const).map((side) => (
          <Gate
            key={`${detent}${String(side)}`}
            side={side}
            y={yOf(THRUST_DETENTS[detent])}
            lines={lines}
            reverse={reverse}
          />
        )),
      )}
      <ReverseRange side={-1} hatch={hatch} />
      <ReverseRange side={1} hatch={hatch} />
      <AthrRange side={-1} />
      <AthrRange side={1} />
      {/* The scale between the levers: dragging it moves both. */}
      <g onPointerDown={onGrabBoth} style={{ cursor: 'grab' }}>
        <rect x={CX - 30} y={0} width={60} height={H} fill="transparent" />
        {/* All the ticks as one path: the drawing stays light to render and to query. */}
        <path
          d={SCALE.map((angle) => {
            const y = String(yOf(angle));
            const reach = angle % 5 === 0 ? 16 : 12;
            return `M${String(CX - reach)} ${y}H${String(CX - 9)}M${String(CX + 9)} ${y}H${String(CX + reach)}`;
          }).join('')}
          stroke={tokens.colorNeutralForeground3}
        />
        {SCALE.filter((angle) => angle % 5 === 0).map((angle) => (
          <text
            key={angle}
            className={styles.legend}
            x={CX}
            y={yOf(angle) + 3.5}
            fontSize={10}
            textAnchor="middle"
          >
            {angle}
          </text>
        ))}
      </g>
    </g>
  );
}
