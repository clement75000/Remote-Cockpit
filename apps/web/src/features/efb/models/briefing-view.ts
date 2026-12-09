import type {
  AirportBriefing,
  OfpTransition,
  ThreatLevel,
  WeatherSource,
} from '@remote-cockpit/domain';
import type { StatusTone } from '@remote-cockpit/ui';
import { formatFlightLevel } from '../../../shared/format/aviation-format';

/** Pure briefing display. */

export const THREAT_TONE: Record<ThreatLevel, StatusTone> = {
  warning: 'warning',
  caution: 'caution',
  advisory: 'neutral',
};

export const WEATHER_SOURCE_LABEL: Record<WeatherSource, string> = {
  live: 'Live METAR',
  ofp: 'METAR from the OFP (may be old)',
  none: 'No METAR',
};

/** `10 kt head · 6 kt from the right (gusts 9)`. */
export function formatRunwayWind(wind: AirportBriefing['runwayWind']): string | null {
  if (!wind) return null;
  if (wind.variable) return `Variable: up to ${String(wind.gustCrosswindKt)} kt crosswind`;
  const along =
    wind.headwindKt >= 0
      ? `${String(wind.headwindKt)} kt head`
      : `${String(-wind.headwindKt)} kt tail`;
  const side = wind.from === null ? '' : ` from the ${wind.from}`;
  const gust =
    wind.gustCrosswindKt > wind.crosswindKt ? ` (gusts ${String(wind.gustCrosswindKt)})` : '';
  return `${along} · ${String(wind.crosswindKt)} kt cross${side}${gust}`;
}

/** `TA 5000 ft · TL FL070`. */
export function formatTransition(transition: OfpTransition | null): string | null {
  if (!transition || (transition.altitudeFt === null && transition.levelFt === null)) return null;
  const parts: string[] = [];
  if (transition.altitudeFt !== null) parts.push(`TA ${String(transition.altitudeFt)} ft`);
  if (transition.levelFt !== null) parts.push(`TL ${formatFlightLevel(transition.levelFt)}`);
  return parts.join(' · ');
}

/** `FL350`. */
export const formatLevel = (feet: number | null): string | null =>
  feet === null ? null : formatFlightLevel(feet);

/** Change groups of a TAF: each starts a new line (a `TEMPO` after `PROBnn` stays with it). */
const CHANGE = /^(PROB\d{2}|BECMG|TEMPO|FM\d{6})$/;

/**
 * A raw METAR or TAF as lines to read: the base report, then one line per change group,
 * whatever line breaks the source had.
 */
export function weatherLines(text: string): string[] {
  const lines: string[][] = [];
  let previous = '';
  for (const token of text.trim().split(/\s+/)) {
    const starts = CHANGE.test(token) && !(token === 'TEMPO' && /^PROB\d{2}$/.test(previous));
    const current = lines.at(-1);
    if (!current || (starts && current.length > 0)) lines.push([token]);
    else current.push(token);
    previous = token;
  }
  return lines.map((line) => line.join(' ')).filter((line) => line !== '');
}
