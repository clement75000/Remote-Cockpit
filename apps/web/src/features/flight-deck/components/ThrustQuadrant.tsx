import { makeStyles, tokens } from '@fluentui/react-components';
import { THRUST_DETENTS, type LeverAngle } from '@remote-cockpit/domain';
import { useEffect, useState, type PointerEvent } from 'react';
import {
  THRUST_OPTIONS,
  angleAtFraction,
  leverFraction,
  snapLever,
} from '../models/flight-controls';
import { FIT_REGION_VAR } from '../../../shared/hooks/use-fit-height';
import { HANDLE, LeverHandle } from './LeverHandle';

/** Drawing units; the SVG scales to the card. */
const W = 240;
const H = 340;
const PAD = 26;
const LEVER_X = { 1: 44, 2: W - 44 } as const;
const yOf = (angle: number) => PAD + leverFraction(angle) * (H - 2 * PAD);

const useStyles = makeStyles({
  svg: {
    width: '100%',
    maxWidth: '340px',
    // What is left of the screen once the header, the instrument bar and the detent keys are
    // placed, so the page fits without scrolling; never smaller than a usable lever.
    maxHeight: 'max(280px, calc(100dvh - 400px))',
    height: 'auto',
    // From 1024px the card is as tall as the cards beside it: the drawing fills it (out of the
    // flow, so it does not make the row taller), letterboxed to keep its proportions. Never
    // taller than the page region less the card's header and detent keys: on a short tablet that
    // scrolls, the stacked cards beside it made the card (and the levers) taller than the screen.
    '@media (min-width: 1024px)': {
      position: 'absolute',
      inset: 0,
      width: '100%',
      height: '100%',
      maxWidth: 'none',
      maxHeight: `max(200px, calc(var(${FIT_REGION_VAR}, 100dvh) - 150px))`,
    },
    // The finger drags the lever: no page scroll or zoom on the quadrant.
    touchAction: 'none',
    userSelect: 'none',
  },
});

interface Hold {
  readonly target: 1 | 2 | 'both';
  readonly angle: number;
}

/** A release, shown until the aircraft's read-back moves away from `from`. */
interface Released extends Hold {
  readonly from: readonly [number, number];
}

export interface ThrustQuadrantProps {
  /** Read back from the aircraft. */
  readonly lever1: number;
  readonly lever2: number;
  /** Levers synchronised: a lever grabbed moves both. */
  readonly sync: boolean;
  /** A lever, or both (`undefined`), let go at an angle. */
  readonly onSet: (angle: LeverAngle, lever?: 1 | 2) => void;
}

/** The lever angle under the finger: screen → drawing units → place along the track. */
function angleAt(svg: SVGSVGElement | null, clientY: number): number {
  // The drawing may be letterboxed inside the element: map through the screen transform.
  // Not implemented everywhere (e.g. jsdom).
  const ctm = svg && 'getScreenCTM' in svg ? svg.getScreenCTM() : null;
  if (svg && ctm) {
    const point = new DOMPoint(0, clientY).matrixTransform(ctm.inverse());
    return angleAtFraction((point.y - PAD) / (H - 2 * PAD));
  }
  const box = svg?.getBoundingClientRect();
  if (!box || box.height === 0) return THRUST_DETENTS.idle;
  const drawingY = ((clientY - box.top) / box.height) * H;
  return angleAtFraction((drawingY - PAD) / (H - 2 * PAD));
}

const svgOf = (element: SVGElement): SVGSVGElement | null =>
  element instanceof SVGSVGElement ? element : element.ownerSVGElement;

/** Keeps the pointer on the quadrant while dragging (not available everywhere, e.g. jsdom). */
function capture(svg: SVGSVGElement | null, pointerId: number): void {
  try {
    svg?.setPointerCapture(pointerId);
  } catch {
    // Without capture the drag still works while the finger stays on the quadrant.
  }
}

/**
 * The thrust levers as on the pedestal: two tracks with the A320 detents between them and the
 * reverse range below IDLE. Drag a lever (both when synchronised), or the scale between them
 * for both; on release the lever drops into the detent it is near.
 */
export function ThrustQuadrant({ lever1, lever2, sync, onSet }: ThrustQuadrantProps) {
  const styles = useStyles();
  const [hold, setHold] = useState<Hold | null>(null);
  const [released, setReleased] = useState<Released | null>(null);
  useEffect(() => {
    if (!released) return;
    const timer = setTimeout(() => {
      setReleased(null);
    }, 1500);
    return () => {
      clearTimeout(timer);
    };
  }, [released]);

  const grab = (lever: 1 | 2 | 'both') => (event: PointerEvent<SVGElement>) => {
    event.stopPropagation();
    const svg = svgOf(event.currentTarget);
    capture(svg, event.pointerId);
    setHold({ target: sync ? 'both' : lever, angle: angleAt(svg, event.clientY) });
  };
  const release = () => {
    if (!hold) return;
    const angle = snapLever(hold.angle);
    onSet(angle, hold.target === 'both' ? undefined : hold.target);
    setReleased({ ...hold, angle, from: [lever1, lever2] });
    setHold(null);
  };
  // A release is shown until the read-back changes (or after a moment, if it never does).
  const pending = released?.from[0] === lever1 && released.from[1] === lever2 ? released : null;
  const shown = (lever: 1 | 2, readBack: number) => {
    const moving = hold ?? pending;
    return moving && (moving.target === 'both' || moving.target === lever)
      ? moving.angle
      : readBack;
  };

  return (
    <svg
      className={styles.svg}
      viewBox={`0 0 ${String(W)} ${String(H)}`}
      onPointerMove={(event) => {
        if (hold) setHold({ ...hold, angle: angleAt(event.currentTarget, event.clientY) });
      }}
      onPointerUp={release}
      onPointerCancel={() => {
        setHold(null);
      }}
    >
      <title>Thrust levers</title>
      {/* Reverse range, below IDLE */}
      <rect
        x={0}
        y={yOf(THRUST_DETENTS.idle)}
        width={W}
        height={yOf(THRUST_DETENTS.maxRev) - yOf(THRUST_DETENTS.idle) + PAD / 2}
        fill={tokens.colorNeutralBackground4}
        rx={8}
      />
      {/* The scale between the levers: dragging it moves both. */}
      <g onPointerDown={grab('both')} style={{ cursor: 'grab' }} aria-hidden="true">
        <rect x={74} y={0} width={W - 148} height={H} fill="transparent" />
        {THRUST_OPTIONS.map(({ value, label }) => {
          const y = yOf(THRUST_DETENTS[value]);
          return (
            <g key={value}>
              <line
                x1={20}
                x2={W - 20}
                y1={y}
                y2={y}
                stroke={tokens.colorNeutralStroke1}
                strokeWidth={2}
              />
              <text
                x={W / 2}
                y={y - 5}
                textAnchor="middle"
                fontSize={12}
                fontWeight={700}
                fontFamily={tokens.fontFamilyMonospace}
                fill={tokens.colorNeutralForeground2}
              >
                {label}
              </text>
            </g>
          );
        })}
      </g>
      {([1, 2] as const).map((lever) => {
        const angle = shown(lever, lever === 1 ? lever1 : lever2);
        const x = LEVER_X[lever];
        return (
          <g key={lever}>
            <rect
              x={x - 5}
              y={PAD - HANDLE.height / 2}
              width={10}
              height={H - 2 * PAD + HANDLE.height}
              rx={5}
              fill={tokens.colorNeutralBackground1}
              stroke={tokens.colorNeutralStroke2}
            />
            <LeverHandle
              lever={lever}
              x={x}
              y={yOf(angle)}
              angle={angle}
              active={hold !== null && (hold.target === 'both' || hold.target === lever)}
              onGrab={grab(lever)}
              onMove={(target) => {
                onSet(target, sync ? undefined : lever);
              }}
            />
          </g>
        );
      })}
    </svg>
  );
}
