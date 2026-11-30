import { makeStyles } from '@fluentui/react-components';
import { THRUST_DETENTS, type LeverAngle, type TrimAngle } from '@remote-cockpit/domain';
import { useEffect, useState, type PointerEvent } from 'react';
import { angleAtFraction, snapLever } from '../models/flight-controls';
import { FIT_REGION_VAR } from '../../../shared/hooks/use-fit-height';
import { LeverHandle } from './LeverHandle';
import { QuadrantHousing } from './QuadrantHousing';
import { TrimWheels } from './TrimWheels';
import { H, LEVER_X, PAD, W, capture, drawingY, svgOf, yOf } from './quadrant-geometry';

const useStyles = makeStyles({
  svg: {
    width: '100%',
    maxWidth: '440px',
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
      maxHeight: `max(200px, calc(var(${FIT_REGION_VAR}, 100dvh) - 180px))`,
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
  /** Pitch trim read back, degrees (positive = nose up): the wheels beside the quadrant. */
  readonly pitchTrim: number;
  readonly onTrim: (angle: TrimAngle) => void;
}

/** The lever angle under the finger: screen → drawing units → place along the track. */
function angleAt(svg: SVGSVGElement | null, clientY: number): number {
  const y = drawingY(svg, clientY);
  return y === null ? THRUST_DETENTS.idle : angleAtFraction((y - PAD) / (H - 2 * PAD));
}

/**
 * The thrust levers as on the A320 pedestal: the quadrant's drum with the detents printed
 * outboard of each lever, the lever angle scale between them and the reverse range below IDLE,
 * and the pitch trim wheels either side. Drag a lever (both when synchronised), or the scale
 * between them for both; on release the lever drops into the detent it is near.
 */
export function ThrustQuadrant(props: ThrustQuadrantProps) {
  const { lever1, lever2, sync, onSet } = props;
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
      <QuadrantHousing onGrabBoth={grab('both')} />
      <TrimWheels pitch={props.pitchTrim} onTrim={props.onTrim} />
      {([1, 2] as const).map((lever) => {
        const angle = shown(lever, lever === 1 ? lever1 : lever2);
        const x = LEVER_X[lever];
        return (
          <LeverHandle
            key={lever}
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
        );
      })}
    </svg>
  );
}
