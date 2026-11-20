import { useEffect, useState } from 'react';

/** Formats a date as Zulu time, e.g. "14:32Z". */
export const formatZulu = (date: Date): string =>
  `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}Z`;

/** Current UTC time as "HH:MMZ", refreshed every second so the minute rolls over promptly. */
export function useUtcClock(): string {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 1_000);
    return () => {
      window.clearInterval(id);
    };
  }, []);
  return formatZulu(now);
}
