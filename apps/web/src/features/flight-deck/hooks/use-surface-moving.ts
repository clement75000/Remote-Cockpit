import { useEffect, useRef, useState } from 'react';

/** A change smaller than this, in %, is sampling noise, not travel. */
const NOISE = 0.3;
/** How long after the last change the surface still counts as travelling (live samples at 4 Hz). */
const HOLD_MS = 800;

/**
 * Whether a surface is travelling, judged by its live samples moving rather than by a table of
 * expected positions: the aircraft's surface percentages do not match the lever angles exactly,
 * so a settled surface would otherwise read IN TRANSIT forever.
 */
export function useSurfaceMoving(value: number): boolean {
  const last = useRef(value);
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    if (Math.abs(value - last.current) < NOISE) return undefined;
    last.current = value;
    setMoving(true);
    const timer = setTimeout(() => {
      setMoving(false);
    }, HOLD_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [value]);
  return moving;
}
