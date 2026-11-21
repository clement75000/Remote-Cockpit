import type { StatusTone } from '@remote-cockpit/ui';
import type { MetarDto } from '@remote-cockpit/shared';

/** Pure METAR display: the decode in the words and units a pilot reads. */

const THIN_SPACE = ' ';
const group = (value: number) =>
  String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, THIN_SPACE);
const three = (degrees: number) => String(degrees === 0 ? 360 : degrees).padStart(3, '0');

/** `270° 15G28 kt (240V300)`, `VRB 2 kt`, `Calm`. */
export function formatWind(wind: MetarDto['wind']): string | null {
  if (!wind) return null;
  if (wind.speedKt === 0 && wind.gustKt === null) return 'Calm';
  const direction = wind.directionDeg === null ? 'VRB' : `${three(wind.directionDeg)}°`;
  const gust = wind.gustKt === null ? '' : `G${String(wind.gustKt)}`;
  const variable =
    wind.variableFromDeg !== null && wind.variableToDeg !== null
      ? ` (${three(wind.variableFromDeg)}V${three(wind.variableToDeg)})`
      : '';
  return `${direction} ${String(wind.speedKt)}${gust} kt${variable}`;
}

/** `10 km or more`, `6 000 m`, `400 m`. */
export function formatVisibility(metar: Pick<MetarDto, 'visibility' | 'cavok'>): string | null {
  const visibility = metar.visibility;
  if (!visibility) return null;
  if (visibility.meters >= 10_000) return visibility.orMore ? '10 km or more' : '10 km';
  if (visibility.meters >= 5000) return `${String(Math.round(visibility.meters / 1000))} km`;
  return `${group(visibility.meters)} m`;
}

/** `FEW 3 000 · BKN 12 000 CB`; `No significant cloud` when none is reported. */
export function formatClouds(metar: Pick<MetarDto, 'clouds' | 'cavok'>): string {
  if (metar.clouds.length === 0) return metar.cavok ? 'CAVOK' : 'No cloud reported';
  return metar.clouds
    .map((layer) => {
      const base = layer.baseFt === null ? '///' : `${group(layer.baseFt)} ft`;
      return `${layer.cover} ${base}${layer.convective ? ` ${layer.convective}` : ''}`;
    })
    .join(' · ');
}

const signed = (value: number) => `${value < 0 ? '−' : ''}${String(Math.abs(value))}`;

/** `09° / 07°C`. */
export function formatTemperature(
  metar: Pick<MetarDto, 'temperatureC' | 'dewpointC'>,
): string | null {
  if (metar.temperatureC === null) return null;
  const dew = metar.dewpointC === null ? '' : ` / ${signed(metar.dewpointC)}°`;
  return `${signed(metar.temperatureC)}°${dew} C`;
}

/** `1016 hPa · 30.00 inHg`. */
export function formatPressure(metar: Pick<MetarDto, 'qnhHpa' | 'altimeterInHg'>): string | null {
  if (metar.qnhHpa === null) return null;
  const inHg = metar.altimeterInHg === null ? '' : ` · ${metar.altimeterInHg.toFixed(2)} inHg`;
  return `${String(metar.qnhHpa)} hPa${inHg}`;
}

/** Reports older than this are flagged: METARs come every 30 or 60 minutes. */
export const METAR_OLD_AFTER_MS = 90 * 60_000;

export function metarAge(
  observedAt: number | null,
  now: number,
): { label: string; old: boolean } | null {
  if (observedAt === null) return null;
  const minutes = Math.max(0, Math.round((now - observedAt) / 60_000));
  const label =
    minutes < 60
      ? `${String(minutes)} min ago`
      : `${String(Math.floor(minutes / 60))} h ${String(minutes % 60).padStart(2, '0')} ago`;
  return { label, old: now - observedAt > METAR_OLD_AFTER_MS };
}

/** Flight category as a status: worse conditions, stronger signal (the label is always shown). */
export const CATEGORY_TONE: Readonly<Record<NonNullable<MetarDto['flightCategory']>, StatusTone>> =
  {
    VFR: 'normal',
    MVFR: 'caution',
    IFR: 'warning',
    LIFR: 'warning',
  };

/** Unique, upper-case, valid station codes, in order. */
export function normaliseStations(stations: readonly (string | null | undefined)[]): string[] {
  const seen = new Set<string>();
  for (const station of stations) {
    const code = station?.trim().toUpperCase() ?? '';
    if (/^[A-Z][A-Z0-9]{3}$/.test(code)) seen.add(code);
  }
  return [...seen];
}
