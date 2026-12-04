import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';

/** Segment cell geometry, in SVG user units: digit width, height, stroke thickness, joint gap. */
const W = 9;
const H = 18;
const T = 1.9;
const GAP = 0.4;
/** Distance from one digit to the next (the decimal point sits in the space between). */
const PITCH = W + 3.2;
/** Forward lean of the digits, as on the A320 RMP and ATC panel. */
const SLANT = 0.1;
const PAD = 1;

type Segment = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g';
const SEGMENTS: readonly Segment[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

const horizontal = (y: number): string => {
  const x1 = T / 2 + GAP;
  const x2 = W - T / 2 - GAP;
  const h = T / 2;
  return `${x1},${y} ${x1 + h},${y - h} ${x2 - h},${y - h} ${x2},${y} ${x2 - h},${y + h} ${x1 + h},${y + h}`;
};
const vertical = (x: number, y1: number, y2: number): string => {
  const a = y1 + GAP;
  const b = y2 - GAP;
  const h = T / 2;
  return `${x},${a} ${x + h},${a + h} ${x + h},${b - h} ${x},${b} ${x - h},${b - h} ${x - h},${a + h}`;
};

const SHAPES: Readonly<Record<Segment, string>> = {
  a: horizontal(T / 2),
  b: vertical(W - T / 2, T / 2, H / 2),
  c: vertical(W - T / 2, H / 2, H - T / 2),
  d: horizontal(H - T / 2),
  e: vertical(T / 2, H / 2, H - T / 2),
  f: vertical(T / 2, T / 2, H / 2),
  g: horizontal(H / 2),
};
/** Glyph `x`: the vertical stroke of a plus sign, drawn only when lit (the FCU's V/S sign). */
const PLUS_STROKE = vertical(W / 2, H / 2 - W / 2 + T / 2, H / 2 + W / 2 - T / 2);

const GLYPHS: Readonly<Record<string, string>> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abdeg',
  '3': 'abcdg',
  '4': 'bcfg',
  '5': 'acdfg',
  '6': 'acdefg',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
  '-': 'g',
  /** The BAT voltmeters' unit, as the panel's segment display draws it. */
  V: 'bcdef',
  /** Signs and letters the FCU and EFIS windows draw: "+15oo", "−08oo", "Std", "FL". */
  '+': 'gx',
  '−': 'g',
  o: 'cdeg',
  S: 'acdfg',
  t: 'defg',
  d: 'bcdeg',
  F: 'aefg',
  L: 'def',
  ' ': '',
};

interface Cell {
  readonly lit: string;
  readonly point: boolean;
}

/** "124.500" → six cells, the point carried by the digit before it as on a real display. */
export function toCells(text: string): readonly Cell[] {
  const cells: Cell[] = [];
  for (const char of text) {
    const last = cells.at(-1);
    if (char === '.' && last && !last.point) cells[cells.length - 1] = { ...last, point: true };
    // A leading point (Mach ".78") sits on a blank cell of its own.
    else if (char === '.') cells.push({ lit: '', point: true });
    else cells.push({ lit: GLYPHS[char] ?? '', point: false });
  }
  return cells;
}

const useStyles = makeStyles({
  window: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: '100%',
    boxSizing: 'border-box',
    padding: '0.16em 0.22em',
    border: `${tokens.strokeWidthThicker} solid ${tokens.colorNeutralStroke1}`,
    borderRadius: tokens.borderRadiusSmall,
    backgroundColor: tokens.colorNeutralBackground1,
    boxShadow: `inset 0 2px 6px ${tokens.colorNeutralShadowKeyDarker}`,
    color: aviationVars.avDisplay,
    lineHeight: 1,
  },
  digits: {
    display: 'block',
    height: '1em',
    maxWidth: '100%',
    overflow: 'visible',
    // A faint bloom around the lit segments, in the digits' own colour.
    filter: 'drop-shadow(0 0 0.05em currentColor)',
  },
  unlit: { opacity: 0.09 },
  /** The FCU's LCD: no frame of its own (the window is the glass) and no ghost segments. */
  bare: {
    padding: 0,
    border: 'none',
    borderRadius: 0,
    backgroundColor: 'transparent',
    boxShadow: 'none',
  },
  ghostless: { opacity: 0 },
});

/**
 * `rmp`: the radio and ATC panels' slanted digits in their own window. `fcu`: the FCU and EFIS
 * LCDs' upright digits, drawn straight on the caller's glass.
 */
export type SegmentVariant = 'rmp' | 'fcu';

/**
 * A seven-segment display (RMP frequencies, ATC squawk, FCU and QNH windows): amber digits, on
 * the RMP slanted with the unlit segments faintly visible. Decorative: the caller gives the value its accessible name.
 */
export function SegmentDisplay({
  text,
  className,
  variant = 'rmp',
}: {
  readonly text: string;
  readonly className?: string;
  readonly variant?: SegmentVariant;
}) {
  const styles = useStyles();
  const cells = toCells(text);
  const fcu = variant === 'fcu';
  const slant = fcu ? 0 : SLANT;
  const unlit = fcu ? styles.ghostless : styles.unlit;
  const lean = H * slant;
  const width = cells.length * PITCH - (PITCH - W) + lean + 2 * PAD + 2;
  const height = H + 2 * PAD;
  return (
    <span className={mergeClasses(styles.window, fcu && styles.bare, className)} aria-hidden="true">
      <svg
        className={styles.digits}
        viewBox={`0 0 ${width} ${height}`}
        width={`${(width / height).toFixed(3)}em`}
        height="1em"
        fill="currentColor"
        focusable="false"
      >
        <g
          transform={`translate(${PAD + lean} ${PAD}) skewX(${-Math.atan(slant) * (180 / Math.PI)})`}
        >
          {cells.map((cell, index) => (
            <g key={index} transform={`translate(${index * PITCH} 0)`}>
              {SEGMENTS.map((segment) => (
                <polygon
                  key={segment}
                  points={SHAPES[segment]}
                  className={cell.lit.includes(segment) ? undefined : unlit}
                />
              ))}
              {cell.lit.includes('x') ? <polygon points={PLUS_STROKE} /> : null}
              {cell.point ? <circle cx={W + 1.6} cy={H - T / 2} r={T * 0.55} /> : null}
            </g>
          ))}
        </g>
      </svg>
    </span>
  );
}
