import { tokens } from '@fluentui/react-components';
import { THRUST_DETENTS, type LeverAngle } from '@remote-cockpit/domain';
import { aviationVars } from '@remote-cockpit/ui';
import type { KeyboardEvent, PointerEvent } from 'react';
import {
  THRUST_STEP,
  formatLever,
  formatLeverPercent,
  nextDetent,
  nudgedAngle,
} from '../models/flight-controls';

export interface LeverHandleProps {
  readonly lever: 1 | 2;
  /** Centre of the handle in the quadrant's drawing. */
  readonly x: number;
  readonly y: number;
  /** The angle shown: the read-back, or where the finger holds it. */
  readonly angle: number;
  readonly active: boolean;
  readonly onGrab: (event: PointerEvent<SVGGElement>) => void;
  /** Keyboard: move this lever to an angle. */
  readonly onMove: (angle: LeverAngle) => void;
}

export const HANDLE = { width: 60, height: 30 } as const;

/**
 * One thrust lever handle: dragged by touch or mouse (the quadrant follows the finger), and a
 * slider for the keyboard — arrows nudge it, Page Up / Page Down jump to the next detent.
 */
export function LeverHandle({ lever, x, y, angle, active, onGrab, onMove }: LeverHandleProps) {
  const onKeyDown = (event: KeyboardEvent<SVGGElement>) => {
    const moves: Readonly<Record<string, () => LeverAngle>> = {
      ArrowUp: () => nudgedAngle(angle, THRUST_STEP),
      ArrowRight: () => nudgedAngle(angle, THRUST_STEP),
      ArrowDown: () => nudgedAngle(angle, -THRUST_STEP),
      ArrowLeft: () => nudgedAngle(angle, -THRUST_STEP),
      PageUp: () => nextDetent(angle, 1),
      PageDown: () => nextDetent(angle, -1),
    };
    // Alt+arrows are the page shortcuts (pages, thrust detents), not a lever nudge.
    const move = event.altKey ? undefined : moves[event.key];
    if (!move) return;
    event.preventDefault();
    onMove(move());
  };
  return (
    <g
      role="slider"
      tabIndex={0}
      aria-label={`Thrust lever ${String(lever)}`}
      aria-orientation="vertical"
      aria-valuemin={THRUST_DETENTS.maxRev}
      aria-valuemax={THRUST_DETENTS.toga}
      aria-valuenow={Math.round(angle * 10) / 10}
      aria-valuetext={`${formatLever(angle)}, ${formatLeverPercent(angle)}`}
      onPointerDown={onGrab}
      onKeyDown={onKeyDown}
      style={{ cursor: 'grab', outline: 'none' }}
    >
      <rect
        x={x - HANDLE.width / 2}
        y={y - HANDLE.height / 2}
        width={HANDLE.width}
        height={HANDLE.height}
        rx={6}
        fill={tokens.colorNeutralBackground6}
        stroke={active ? aviationVars.avSelected : tokens.colorNeutralStroke1}
        strokeWidth={active ? 3 : 2}
      />
      {/* The lever's travel, read back live: follows the sim's throttle keys and axes. */}
      <text
        x={x}
        y={y + 4.5}
        textAnchor="middle"
        fontSize={12}
        fontWeight={700}
        fontFamily={tokens.fontFamilyMonospace}
        fill={tokens.colorNeutralForeground1}
      >
        {formatLeverPercent(angle)}
      </text>
      <text
        x={x}
        y={y - HANDLE.height / 2 - 6}
        textAnchor="middle"
        fontSize={13}
        fontWeight={700}
        fontFamily={tokens.fontFamilyMonospace}
        fill={tokens.colorNeutralForeground1}
      >
        {String(lever)}
      </text>
    </g>
  );
}
