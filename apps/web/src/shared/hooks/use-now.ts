import { useEffect, useState } from 'react';

/** Current epoch ms, refreshed every `periodMs`. Drives clocks and staleness checks. */
export function useNow(periodMs = 1_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(Date.now());
    }, periodMs);
    return () => {
      window.clearInterval(id);
    };
  }, [periodMs]);
  return now;
}
