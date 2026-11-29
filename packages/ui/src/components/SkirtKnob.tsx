import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars } from '../theme/themes';
import { polar } from './rotary-geometry';
import { KNOB_RADIUS, TICK_RADIUS, VIEW } from './rotary-styles';

/**
 * The A320 overhead's selector knob (PACK FLOW, zone temperatures): a light-grey skirt, domed and
 * lit from the top left, with a raised pointer fin across it, over a printed scale arc. Drawn in
 * the panel's lettering and paint tokens, so it follows the panel material and the theme.
 */
const useStyles = makeStyles({
  arc: { fill: 'none', stroke: tokens.colorNeutralForeground1, strokeWidth: 1.6 },
  tick: { stroke: tokens.colorNeutralForeground1, strokeWidth: 2, strokeLinecap: 'round' },
  tickActive: { stroke: aviationVars.avSelected, strokeWidth: 3.5 },
  shadow: { fill: tokens.colorNeutralBackground1, opacity: 0.45 },
  skirt: { stroke: tokens.colorNeutralBackground1, strokeWidth: 1.2 },
  skirtLight: { stopColor: tokens.colorNeutralForeground1 },
  skirtMid: { stopColor: tokens.colorNeutralForeground3 },
  skirtShade: { stopColor: tokens.colorNeutralStroke2 },
  fin: { stroke: tokens.colorNeutralStroke2, strokeWidth: 1 },
  index: { stroke: tokens.colorNeutralBackground1, strokeWidth: 2.2, strokeLinecap: 'round' },
});

const { cx, cy } = VIEW;
const R = KNOB_RADIUS;
/** The printed arc runs just inside the ticks, a little past the end detents. */
const ARC_RADIUS = TICK_RADIUS.inner;
const ARC_OVERRUN = 8;

/** A dense scale (zone temperatures) prints about this many marks, as on the panel. */
const MAX_MARKS = 5;

/** Whether detent `i` of `count` gets a printed mark: every one, or evenly spread on dense scales. */
function printedMark(i: number, count: number): boolean {
  if (count <= MAX_MARKS + 2) return true;
  const step = (count - 1) / (MAX_MARKS - 1);
  return Array.from({ length: MAX_MARKS }, (_, k) => Math.round(k * step)).includes(i);
}

const num = (value: number) => String(Math.round(value * 100) / 100);

/** The printed scale: an arc over the knob's travel, its marks, and the selected detent's tick. */
export function SkirtScale({
  angles,
  current,
}: {
  readonly angles: readonly number[];
  readonly current: number | null;
}) {
  const styles = useStyles();
  const first = (angles[0] ?? 0) - ARC_OVERRUN;
  const last = (angles[angles.length - 1] ?? 0) + ARC_OVERRUN;
  const from = polar(cx, cy, ARC_RADIUS, first);
  const to = polar(cx, cy, ARC_RADIUS, last);
  const large = last - first > 180 ? 1 : 0;
  return (
    <>
      <path
        d={`M ${num(from.x)} ${num(from.y)} A ${String(ARC_RADIUS)} ${String(ARC_RADIUS)} 0 ${String(large)} 1 ${num(to.x)} ${num(to.y)}`}
        className={styles.arc}
      />
      {angles.map((angle, i) => {
        if (i !== current && !printedMark(i, angles.length)) return null;
        const a = polar(cx, cy, ARC_RADIUS, angle);
        const b = polar(cx, cy, TICK_RADIUS.outer, angle);
        return (
          <line
            key={i}
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            className={mergeClasses(styles.tick, i === current && styles.tickActive)}
          />
        );
      })}
    </>
  );
}

/** The skirt: its shadow on the panel, then the domed body (state outline drawn by the caller). */
export function SkirtBody({ gradientId }: { readonly gradientId: string }) {
  const styles = useStyles();
  return (
    <>
      <radialGradient id={gradientId} cx="0.36" cy="0.3" r="0.8">
        <stop offset="0" className={styles.skirtLight} />
        <stop offset="0.55" className={styles.skirtMid} />
        <stop offset="1" className={styles.skirtShade} />
      </radialGradient>
      <circle cx={cx + 2} cy={cy + 3} r={R} className={styles.shadow} />
      <circle cx={cx} cy={cy} r={R} fill={`url(#${gradientId})`} className={styles.skirt} />
    </>
  );
}

/** The raised fin across the skirt, pointed at the selected detent, its index line on top. */
export function SkirtFin({ gradientId }: { readonly gradientId: string }) {
  const styles = useStyles();
  const w = 9;
  const tip = cy - R + 1;
  const shoulder = cy - R + 15;
  const tail = cy + R - 4;
  const d = [
    `M ${String(cx)} ${String(tip)}`,
    `L ${String(cx + w)} ${String(shoulder)}`,
    `L ${String(cx + w)} ${String(tail - 6)}`,
    `Q ${String(cx + w)} ${String(tail)} ${String(cx)} ${String(tail)}`,
    `Q ${String(cx - w)} ${String(tail)} ${String(cx - w)} ${String(tail - 6)}`,
    `L ${String(cx - w)} ${String(shoulder)}`,
    'Z',
  ].join(' ');
  return (
    <>
      <path d={d} fill={`url(#${gradientId})`} className={styles.fin} />
      <line x1={cx} y1={tip + 4} x2={cx} y2={cy - 4} className={styles.index} />
    </>
  );
}
