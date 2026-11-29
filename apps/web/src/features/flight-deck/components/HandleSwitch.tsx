import { makeStyles, tokens } from '@fluentui/react-components';
import { assertNever } from '@remote-cockpit/shared';
import { useId } from 'react';
import type { LeverHandle } from '../models/panels';
import type { LeverWay } from './ToggleSwitch';

/**
 * An overhead light switch as on the A320: a metal nut round the switch hole and a shaft with the
 * switch's own handle (flat ridged paddle, ball-tipped bat, LAND's paddle with three holes),
 * thrown up, thrown down, or seen end-on in the middle position. Drawn in the panel's lettering
 * and paint tokens, so it follows the panel material and the theme.
 */
const useStyles = makeStyles({
  root: { position: 'relative', width: '44px', alignSelf: 'stretch' },
  svg: { position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' },
  light: { stopColor: tokens.colorNeutralForeground1 },
  mid: { stopColor: tokens.colorNeutralForeground3 },
  shade: { stopColor: tokens.colorNeutralStroke2 },
  hole: { fill: tokens.colorNeutralBackground1 },
  /** An outline only: the shape's own gradient fill stays (a CSS fill would override it). */
  edge: { stroke: tokens.colorNeutralBackground1, strokeWidth: 0.8 },
  ridge: { stroke: tokens.colorNeutralStroke2, strokeWidth: 1, strokeLinecap: 'round' },
  shadow: { fill: tokens.colorNeutralBackground1, opacity: 0.4 },
});

/** viewBox: one 44 px column, two touch targets tall; the switch hole at the centre. */
const W = 44;
const H = 88;
const CX = W / 2;
const CY = H / 2;

interface Fills {
  readonly metal: string;
  readonly shaft: string;
  readonly ball: string;
}

/** A rounded rectangle with its drop shadow. */
function Plate({
  x,
  y,
  width,
  height,
  rx,
  fill,
}: {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly rx: number;
  readonly fill: string;
}) {
  const styles = useStyles();
  const box = { x, y, width, height, rx };
  return (
    <>
      <rect {...box} className={styles.shadow} transform="translate(1.5 2)" />
      <rect {...box} fill={`url(#${fill})`} className={styles.edge} />
    </>
  );
}

/** The handle thrown up (the upper position); flipped for the lower one. */
function Thrown({ handle, fills }: { readonly handle: LeverHandle; readonly fills: Fills }) {
  const styles = useStyles();
  switch (handle) {
    case 'land':
      return (
        <>
          <rect x={CX - 2.5} y={20} width={5} height={CY - 20} fill={`url(#${fills.shaft})`} />
          <Plate x={10} y={5} width={W - 20} height={18} rx={4} fill={fills.metal} />
          {[-6, 0, 6].map((dx) => (
            <circle key={dx} cx={CX + dx} cy={14} r={1.8} className={styles.hole} />
          ))}
        </>
      );
    case 'flat':
      return (
        <>
          <rect x={CX - 3} y={24} width={6} height={CY - 24} fill={`url(#${fills.shaft})`} />
          <Plate x={CX - 9} y={9} width={18} height={18} rx={2.5} fill={fills.metal} />
          {[14, 18, 22].map((y) => (
            <line key={y} x1={CX - 6} y1={y} x2={CX + 6} y2={y} className={styles.ridge} />
          ))}
        </>
      );
    case 'bat':
      return (
        <>
          <rect x={CX - 2.5} y={18} width={5} height={CY - 18} fill={`url(#${fills.shaft})`} />
          <circle cx={CX + 1.5} cy={17} r={5.5} className={styles.shadow} />
          <circle cx={CX} cy={15} r={5.5} fill={`url(#${fills.ball})`} className={styles.edge} />
        </>
      );
    default:
      return assertNever(handle);
  }
}

/** The handle seen end-on, in the middle position. */
function EndOn({ handle, fills }: { readonly handle: LeverHandle; readonly fills: Fills }) {
  const styles = useStyles();
  switch (handle) {
    case 'land':
      return <Plate x={11} y={CY - 4} width={W - 22} height={8} rx={3} fill={fills.metal} />;
    case 'flat':
      return <Plate x={CX - 9} y={CY - 3.5} width={18} height={7} rx={2} fill={fills.metal} />;
    case 'bat':
      return (
        <>
          <circle cx={CX + 1.5} cy={CY + 2} r={6} className={styles.shadow} />
          <circle cx={CX} cy={CY} r={6} fill={`url(#${fills.ball})`} className={styles.edge} />
        </>
      );
    default:
      return assertNever(handle);
  }
}

/** The switch drawn for its lever's way: thrown up, thrown down, or end-on in the middle. */
export function HandleSwitch({
  way,
  handle,
}: {
  readonly way: LeverWay;
  readonly handle: LeverHandle;
}) {
  const styles = useStyles();
  const id = useId().replace(/:/g, '');
  const fills: Fills = {
    metal: `lever-metal-${id}`,
    shaft: `lever-shaft-${id}`,
    ball: `lever-ball-${id}`,
  };
  const nut = `lever-nut-${id}`;
  return (
    <span aria-hidden="true" className={styles.root}>
      <svg className={styles.svg} viewBox={`0 0 ${String(W)} ${String(H)}`}>
        <defs>
          {[nut, fills.ball].map((gradient) => (
            <radialGradient key={gradient} id={gradient} cx="0.38" cy="0.32" r="0.75">
              <stop offset="0" className={styles.light} />
              <stop offset="0.5" className={styles.mid} />
              <stop offset="1" className={styles.shade} />
            </radialGradient>
          ))}
          <linearGradient id={fills.metal} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className={styles.light} />
            <stop offset="0.45" className={styles.mid} />
            <stop offset="1" className={styles.shade} />
          </linearGradient>
          <linearGradient id={fills.shaft} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" className={styles.shade} />
            <stop offset="0.45" className={styles.light} />
            <stop offset="1" className={styles.shade} />
          </linearGradient>
        </defs>
        <circle cx={CX + 1} cy={CY + 1.5} r={15} className={styles.shadow} />
        <circle cx={CX} cy={CY} r={15} fill={`url(#${nut})`} className={styles.edge} />
        <circle cx={CX} cy={CY} r={9} className={styles.hole} />
        {way === 'up' ? <Thrown handle={handle} fills={fills} /> : null}
        {way === 'down' ? (
          <g transform={`matrix(1 0 0 -1 0 ${String(H)})`}>
            <Thrown handle={handle} fills={fills} />
          </g>
        ) : null}
        {way === 'mid' ? <EndOn handle={handle} fills={fills} /> : null}
      </svg>
    </span>
  );
}
