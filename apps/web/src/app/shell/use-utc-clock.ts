import { useNow } from '../../shared/hooks/use-now';

/** Formats a date as Zulu time, e.g. "14:32Z". */
export const formatZulu = (date: Date): string =>
  `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}Z`;

/** Current UTC time as "HH:MMZ", refreshed every second so the minute rolls over promptly. */
export function useUtcClock(): string {
  return formatZulu(new Date(useNow()));
}
