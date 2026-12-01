import { makeStyles, tokens } from '@fluentui/react-components';
import { PITCH_TRIM_RANGE, type TrimAngle } from '@remote-cockpit/domain';
import { useEffect, useId, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { formatPitchTrim } from '../models/flight-controls';
import {
  WHEEL_PAGE,
  WHEEL_STEP,
  clampTrim,
  trimAfterDrag,
  trimScaleMarks,
  wheelStripes,
} from '../models/trim-wheel';
import { TRIM_SCALE, WHEEL, capture, drawingY, svgOf } from './quadrant-geometry';

const useStyles = makeStyles({
  rimDark: { stopColor: tokens.colorNeutralBackground1 },
  rimLit: { stopColor: tokens.colorNeutralBackground4 },
  legend: {
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
    fill: tokens.colorNeutralForeground2,
    textShadow: 'var(--rc-legend-shadow, none)',
  },
});

const CY = (WHEEL.top + WHEEL.bottom) / 2;
const RADIUS = (WHEEL.bottom - WHEEL.top) / 2 - 6;
/** How far up and down the scale shows beside the wheel. */
const REACH = RADIUS - 8;

type Side = 'left' | 'right';

/** One wheel seen from above, its grip stripes turning with the trim, and its scale. */
function Wheel({ side, trim, rim }: { side: Side; trim: number; rim: string }) {
  const styles = useStyles();
  const cx = WHEEL[side];
  const scale = TRIM_SCALE[side];
  const out = side === 'left' ? -1 : 1;
  const numberX = (scale.inner + scale.outer) / 2 + out * 2;
  const marks = trimScaleMarks(trim, REACH);
  return (
    <g>
      <rect
        x={cx - WHEEL.width / 2}
        y={WHEEL.top}
        width={WHEEL.width}
        height={WHEEL.bottom - WHEEL.top}
        rx={WHEEL.width / 2}
        fill={`url(#${rim})`}
        stroke={tokens.colorNeutralBackground1}
      />
      {wheelStripes(trim, RADIUS).map(({ offset, facing }) => (
        <rect
          key={offset}
          x={cx - WHEEL.width / 2 + 6}
          y={CY + offset - (13 * facing) / 2}
          width={WHEEL.width - 12}
          height={13 * facing}
          rx={Math.min(4, 6 * facing)}
          fill={tokens.colorNeutralForeground3}
          opacity={0.35 + 0.6 * facing}
        />
      ))}
      {/* All the ticks as one path; numbers and their sense ("2" over "UP") on the whole degrees. */}
      <path
        d={marks
          .map(({ offset, major }) => {
            const y = String(CY + offset);
            return `M${String(scale.inner)} ${y}h${String(out * (major ? 9 : 5))}`;
          })
          .join('')}
        stroke={tokens.colorNeutralForeground3}
      />
      {marks
        .filter(({ major }) => major)
        .map(({ degrees, offset, sense }) => (
          <text
            key={degrees}
            className={styles.legend}
            x={numberX}
            y={CY + offset + 3}
            fontSize={11}
            textAnchor="middle"
          >
            {Math.abs(degrees)}
            {sense ? (
              <tspan x={numberX} dy={9} fontSize={7.5}>
                {sense}
              </tspan>
            ) : null}
          </text>
        ))}
      {/* The index the scale is read against. */}
      <path
        d={`M${String(scale.inner)} ${String(CY)} l${String(-out * 7)} -5 v10 Z`}
        fill={tokens.colorNeutralForeground1}
      />
    </g>
  );
}

interface Drag {
  readonly fromY: number;
  readonly start: number;
  readonly trim: number;
}

export interface TrimWheelsProps {
  /** Read back from the aircraft, degrees (positive = nose up). */
  readonly pitch: number;
  readonly onTrim: (angle: TrimAngle) => void;
}

/**
 * The two pitch trim wheels either side of the quadrant: drag one (down = pull back = nose up)
 * and the trim is set when it is let go; arrows turn it a tenth, Page Up / Down a degree. The
 * wheels are one control: the captain's is the slider, the other turns with it.
 */
export function TrimWheels({ pitch, onTrim }: TrimWheelsProps) {
  const styles = useStyles();
  const rim = `trim-rim-${useId().replace(/:/g, '')}`;
  const [drag, setDrag] = useState<Drag | null>(null);
  // Where the wheel was turned to: shown until the aircraft's trim gets there (it runs there at
  // the trim motor's rate), or a few seconds if it never does.
  const [released, setReleased] = useState<number | null>(null);
  useEffect(() => {
    if (released === null) return;
    const timer = setTimeout(() => {
      setReleased(null);
    }, 4000);
    return () => {
      clearTimeout(timer);
    };
  }, [released]);
  const pending = released !== null && clampTrim(pitch) !== released ? released : null;
  const trim = drag?.trim ?? pending ?? pitch;

  const set = (angle: TrimAngle) => {
    if (angle === clampTrim(pitch)) {
      setReleased(null);
      return;
    }
    onTrim(angle);
    setReleased(angle);
  };
  const handlers = {
    onPointerDown: (event: PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      const fromY = drawingY(svgOf(event.currentTarget), event.clientY);
      if (fromY === null) return;
      capture(event.currentTarget, event.pointerId);
      setDrag({ fromY, start: trim, trim });
    },
    onPointerMove: (event: PointerEvent<SVGGElement>) => {
      if (!drag) return;
      const y = drawingY(svgOf(event.currentTarget), event.clientY);
      if (y !== null) setDrag({ ...drag, trim: trimAfterDrag(drag.start, y - drag.fromY) });
    },
    onPointerUp: (event: PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      if (drag) set(clampTrim(drag.trim));
      setDrag(null);
    },
    onPointerCancel: () => {
      setDrag(null);
    },
    style: { cursor: 'ns-resize', touchAction: 'none' },
  };
  const onKeyDown = (event: KeyboardEvent<SVGGElement>) => {
    const steps: Readonly<Record<string, number>> = {
      ArrowUp: WHEEL_STEP,
      ArrowRight: WHEEL_STEP,
      ArrowDown: -WHEEL_STEP,
      ArrowLeft: -WHEEL_STEP,
      PageUp: WHEEL_PAGE,
      PageDown: -WHEEL_PAGE,
    };
    const step = event.altKey ? undefined : steps[event.key];
    if (step === undefined) return;
    event.preventDefault();
    set(clampTrim(trim + step));
  };

  return (
    <>
      <defs>
        <linearGradient id={rim} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" className={styles.rimDark} />
          <stop offset="0.45" className={styles.rimLit} />
          <stop offset="1" className={styles.rimDark} />
        </linearGradient>
      </defs>
      <g
        role="slider"
        tabIndex={0}
        aria-label="Pitch trim wheel"
        aria-orientation="vertical"
        aria-valuemin={PITCH_TRIM_RANGE.min}
        aria-valuemax={PITCH_TRIM_RANGE.max}
        aria-valuenow={clampTrim(trim)}
        aria-valuetext={formatPitchTrim(trim)}
        onKeyDown={onKeyDown}
        {...handlers}
      >
        <Wheel side="left" trim={trim} rim={rim} />
      </g>
      <g aria-hidden="true" {...handlers}>
        <Wheel side="right" trim={trim} rim={rim} />
      </g>
    </>
  );
}
