import { useCallback, useEffect, useRef, useState } from 'react';

/** After the last move, the slider shows the read-back again. */
const DRAFT_HOLD_MS = 1_000;

/**
 * A slider that commands the aircraft while it is dragged: the thumb follows the finger (a local
 * draft), and the value is sent at most every `intervalMs`, always ending on the last position.
 * Once the finger has rested, the slider shows the read-back again.
 */
export function useSliderDraft(
  readBack: number,
  send: (value: number) => void,
  intervalMs: number,
): { readonly value: number; readonly move: (value: number) => void } {
  const [draft, setDraft] = useState<number | null>(null);
  const lastSent = useRef(0);
  const trailing = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sendRef = useRef(send);
  sendRef.current = send;

  useEffect(
    () => () => {
      if (trailing.current) clearTimeout(trailing.current);
      if (hold.current) clearTimeout(hold.current);
    },
    [],
  );

  const move = useCallback(
    (value: number) => {
      setDraft(value);
      if (trailing.current) clearTimeout(trailing.current);
      const wait = lastSent.current + intervalMs - Date.now();
      const fire = () => {
        trailing.current = null;
        lastSent.current = Date.now();
        sendRef.current(value);
      };
      if (wait <= 0) fire();
      else trailing.current = setTimeout(fire, wait);
      if (hold.current) clearTimeout(hold.current);
      hold.current = setTimeout(
        () => {
          setDraft(null);
        },
        Math.max(wait, 0) + DRAFT_HOLD_MS,
      );
    },
    [intervalMs],
  );

  return { value: draft ?? readBack, move };
}
