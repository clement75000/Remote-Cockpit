import { useRef, useState, type PointerEvent } from 'react';
import { accumulateTurn, turnDetents } from '../models/knob-turn';

interface Drag {
  readonly pointerId: number;
  y: number;
  at: number;
  travel: number;
}

export interface KnobTurn {
  /** Detents turned so far by the finger on the window; 0 when not turning. */
  readonly detents: number;
  /** Spread on the element the finger turns (the window). */
  readonly handlers: {
    readonly onPointerDown: (event: PointerEvent<HTMLElement>) => void;
    readonly onPointerMove: (event: PointerEvent<HTMLElement>) => void;
    readonly onPointerUp: (event: PointerEvent<HTMLElement>) => void;
    readonly onPointerCancel: () => void;
  };
}

/**
 * A finger turning an FCU knob up or down its window: the detents count up while it moves, and one
 * command goes when it lifts (`onTurn`), so a long turn never floods the aircraft. A cancelled
 * gesture (the browser took it, a second finger) turns nothing.
 */
export function useKnobTurn(
  onTurn: (detents: number) => void,
  disabled: boolean,
  haptics = false,
): KnobTurn {
  const [detents, setDetents] = useState(0);
  const drag = useRef<Drag | null>(null);
  const cancel = () => {
    drag.current = null;
    setDetents(0);
  };
  return {
    detents,
    handlers: {
      onPointerDown: (event) => {
        if (disabled || event.button !== 0 || drag.current) return;
        try {
          // Keeps the turn going when the finger slides off the window; not in every engine.
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // No capture: the turn ends where the finger leaves the window.
        }
        drag.current = {
          pointerId: event.pointerId,
          y: event.clientY,
          at: event.timeStamp,
          travel: 0,
        };
      },
      onPointerMove: (event) => {
        const current = drag.current;
        if (current?.pointerId !== event.pointerId) return;
        const travel = accumulateTurn(
          current.travel,
          event.clientY - current.y,
          event.timeStamp - current.at,
        );
        const before = turnDetents(current.travel);
        current.y = event.clientY;
        current.at = event.timeStamp;
        current.travel = travel;
        const now = turnDetents(travel);
        if (now === before) return;
        if (haptics && typeof navigator.vibrate === 'function') navigator.vibrate(5);
        setDetents(now);
      },
      onPointerUp: (event) => {
        const current = drag.current;
        if (current?.pointerId !== event.pointerId) return;
        cancel();
        const turned = turnDetents(current.travel);
        if (turned !== 0) onTurn(turned);
      },
      onPointerCancel: cancel,
    },
  };
}
