import { timestamp, type Timestamp } from '../units';

/**
 * METAR decoder (WMO FM 15 with the common US variants): the fields a pilot reads before
 * departure and approach. Unknown groups are skipped, never fatal: the raw report is always kept
 * and shown beside the decode. Plain unit-suffixed numbers: the result crosses the wire unchanged.
 */

export interface MetarWind {
  /** True direction; `null` when variable (`VRB`). Calm is 0° at 0 kt. */
  readonly directionDeg: number | null;
  readonly speedKt: number;
  readonly gustKt: number | null;
  /** Variable direction range (`250V310`). */
  readonly variableFromDeg: number | null;
  readonly variableToDeg: number | null;
}

export interface MetarVisibility {
  readonly meters: number;
  /** `9999`, `P6SM`, CAVOK: at least this much. */
  readonly orMore: boolean;
}

export type CloudCover = 'FEW' | 'SCT' | 'BKN' | 'OVC' | 'VV';

export interface CloudLayer {
  /** `VV`: sky obscured, `baseFt` is the vertical visibility. */
  readonly cover: CloudCover;
  readonly baseFt: number | null;
  readonly convective: 'CB' | 'TCU' | null;
}

/** FAA flight category, from the ceiling and the visibility. */
export type FlightCategory = 'VFR' | 'MVFR' | 'IFR' | 'LIFR';

export interface Metar {
  readonly station: string;
  readonly raw: string;
  /** Observation time; `null` when the report has no valid time group. */
  readonly observedAt: Timestamp | null;
  readonly automated: boolean;
  readonly wind: MetarWind | null;
  readonly visibility: MetarVisibility | null;
  readonly cavok: boolean;
  /** Present weather groups as reported (`-RA`, `TSRA`, `BR`). */
  readonly weather: readonly string[];
  readonly clouds: readonly CloudLayer[];
  readonly temperatureC: number | null;
  readonly dewpointC: number | null;
  readonly qnhHpa: number | null;
  readonly altimeterInHg: number | null;
  /** Lowest broken, overcast or obscured layer. */
  readonly ceilingFt: number | null;
  readonly flightCategory: FlightCategory | null;
  /** Trend forecast (`NOSIG`, `BECMG …`, `TEMPO …`). */
  readonly trend: string | null;
}

const HPA_PER_INHG = 33.8639;
const METERS_PER_STATUTE_MILE = 1609.344;
const KT_PER_MPS = 1.943_84;
const KT_PER_KMH = 0.539_957;

const STATION = /^[A-Z][A-Z0-9]{3}$/;
const TIME = /^(\d{2})(\d{2})(\d{2})Z$/;
const WIND = /^(\d{3}|VRB)(\d{2,3})(?:G(\d{2,3}))?(KT|MPS|KMH)$/;
const WIND_VARIATION = /^(\d{3})V(\d{3})$/;
const VIS_METERS = /^(\d{4})(?:NDV)?$/;
const VIS_SM = /^([PM])?(?:(\d{1,2})|(\d)\/(\d{1,2}))SM$/;
const WHOLE_MILES = /^\d$/;
const CLOUD = /^(FEW|SCT|BKN|OVC)(\d{3}|\/\/\/)(CB|TCU|\/\/\/)?$/;
const VERTICAL_VISIBILITY = /^VV(\d{3}|\/\/\/)$/;
const TEMPERATURE = /^(M?\d{2})\/(M?\d{2})?$/;
const QNH = /^Q(\d{4})$/;
const ALTIMETER = /^A(\d{4})$/;
const WEATHER =
  /^(?:\+|-|VC)?(?:MI|PR|BC|DR|BL|SH|TS|FZ)?(?:DZ|RA|SN|SG|IC|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PY|PO|SQ|FC|SS|DS)*$/;
const TREND_START = new Set(['NOSIG', 'BECMG', 'TEMPO']);

const temperature = (value: string): number =>
  value.startsWith('M') ? -Number(value.slice(1)) : Number(value);

/**
 * Observation time from the `ddhhmmZ` group: the latest such time not after `now` (+1 h of clock
 * skew), which handles reports issued in the previous month.
 */
function observationTime(day: number, hour: number, minute: number, now: number): Timestamp | null {
  if (day < 1 || day > 31 || hour > 23 || minute > 59) return null;
  const reference = new Date(now);
  for (let monthsBack = 0; monthsBack < 2; monthsBack++) {
    const at = Date.UTC(
      reference.getUTCFullYear(),
      reference.getUTCMonth() - monthsBack,
      day,
      hour,
      minute,
    );
    if (new Date(at).getUTCDate() === day && at <= now + 3_600_000) return timestamp(at);
  }
  return null;
}

/** FAA categories: LIFR < 500 ft / 1 SM ≤ IFR < 1000 ft / 3 SM ≤ MVFR ≤ 3000 ft / 5 SM < VFR. */
export function flightCategory(
  ceilingFt: number | null,
  visibilityMeters: number | null,
): FlightCategory | null {
  if (ceilingFt === null && visibilityMeters === null) return null;
  const ceiling = ceilingFt ?? Number.POSITIVE_INFINITY;
  const miles =
    visibilityMeters === null
      ? Number.POSITIVE_INFINITY
      : visibilityMeters / METERS_PER_STATUTE_MILE;
  if (ceiling < 500 || miles < 1) return 'LIFR';
  if (ceiling < 1000 || miles < 3) return 'IFR';
  if (ceiling <= 3000 || miles <= 5) return 'MVFR';
  return 'VFR';
}

const toKnots = (value: number, unit: string): number =>
  unit === 'MPS'
    ? Math.round(value * KT_PER_MPS)
    : unit === 'KMH'
      ? Math.round(value * KT_PER_KMH)
      : value;

/** `text` without the run of `char` at its end. A loop: `/=+$/` is quadratic on a long `=` run. */
function withoutTrailing(text: string, char: string): string {
  let end = text.length;
  while (end > 0 && text[end - 1] === char) end -= 1;
  return text.slice(0, end);
}

/** Decodes one METAR (or SPECI). `null` when the text has no station identifier. */
export function parseMetar(raw: string, now: number): Metar | null {
  const text = withoutTrailing(raw.trim(), '=').replace(/\s+/g, ' ');
  const tokens = text.split(' ');
  let i = 0;
  if (tokens[i] === 'METAR' || tokens[i] === 'SPECI') i++;
  const station = tokens[i];
  if (!station || !STATION.test(station)) return null;
  i++;

  let observedAt: Timestamp | null = null;
  let automated = false;
  let wind: MetarWind | null = null;
  let variation: { from: number; to: number } | null = null;
  let visibility: MetarVisibility | null = null;
  let cavok = false;
  const weather: string[] = [];
  const clouds: CloudLayer[] = [];
  let temperatureC: number | null = null;
  let dewpointC: number | null = null;
  let qnhHpa: number | null = null;
  let altimeterInHg: number | null = null;
  let trend: string | null = null;

  for (; i < tokens.length; i++) {
    const token = tokens[i] ?? '';
    if (token === 'RMK') break;
    if (TREND_START.has(token)) {
      const remarks = tokens.indexOf('RMK', i);
      trend = tokens.slice(i, remarks < 0 ? undefined : remarks).join(' ');
      break;
    }
    let match: RegExpExecArray | null;
    if ((match = TIME.exec(token)) && observedAt === null) {
      observedAt = observationTime(Number(match[1]), Number(match[2]), Number(match[3]), now);
    } else if (token === 'AUTO') {
      automated = true;
    } else if ((match = WIND.exec(token)) && wind === null) {
      const unit = match[4] ?? 'KT';
      wind = {
        directionDeg: match[1] === 'VRB' ? null : Number(match[1]),
        speedKt: toKnots(Number(match[2]), unit),
        gustKt: match[3] === undefined ? null : toKnots(Number(match[3]), unit),
        variableFromDeg: null,
        variableToDeg: null,
      };
    } else if ((match = WIND_VARIATION.exec(token)) && variation === null) {
      variation = { from: Number(match[1]), to: Number(match[2]) };
    } else if (token === 'CAVOK') {
      cavok = true;
      visibility = { meters: 10_000, orMore: true };
    } else if ((match = VIS_METERS.exec(token)) && visibility === null) {
      const value = Number(match[1]);
      visibility = { meters: value === 9999 ? 10_000 : value, orMore: value === 9999 };
    } else if (WHOLE_MILES.test(token) && VIS_SM.test(tokens[i + 1] ?? '') && visibility === null) {
      // `1 1/2SM`: whole miles, then the fraction.
      const fraction = VIS_SM.exec(tokens[i + 1] ?? '');
      const part = fraction?.[3] && fraction[4] ? Number(fraction[3]) / Number(fraction[4]) : 0;
      visibility = {
        meters: Math.round((Number(token) + part) * METERS_PER_STATUTE_MILE),
        orMore: false,
      };
      i++;
    } else if ((match = VIS_SM.exec(token)) && visibility === null) {
      const miles = match[2] ? Number(match[2]) : Number(match[3]) / Number(match[4]);
      visibility = {
        meters: Math.round(miles * METERS_PER_STATUTE_MILE),
        orMore: match[1] === 'P',
      };
    } else if ((match = CLOUD.exec(token))) {
      const cover = match[1];
      if (cover === 'FEW' || cover === 'SCT' || cover === 'BKN' || cover === 'OVC')
        clouds.push({
          cover,
          baseFt: match[2] === '///' ? null : Number(match[2]) * 100,
          convective: match[3] === 'CB' || match[3] === 'TCU' ? match[3] : null,
        });
    } else if ((match = VERTICAL_VISIBILITY.exec(token))) {
      clouds.push({
        cover: 'VV',
        baseFt: match[1] === '///' ? null : Number(match[1]) * 100,
        convective: null,
      });
    } else if ((match = TEMPERATURE.exec(token)) && temperatureC === null) {
      temperatureC = temperature(match[1] ?? '');
      dewpointC = match[2] === undefined ? null : temperature(match[2]);
    } else if ((match = QNH.exec(token))) {
      qnhHpa = Number(match[1]);
      altimeterInHg ??= Math.round((qnhHpa / HPA_PER_INHG) * 100) / 100;
    } else if ((match = ALTIMETER.exec(token))) {
      altimeterInHg = Number(match[1]) / 100;
      qnhHpa ??= Math.round(altimeterInHg * HPA_PER_INHG);
    } else if (
      token.length >= 2 &&
      WEATHER.test(token) &&
      !['NSC', 'NCD', 'SKC', 'CLR', 'NSW', 'COR', 'NIL'].includes(token)
    ) {
      weather.push(token);
    }
  }

  const ceilingFt =
    clouds
      .filter((layer) => layer.cover === 'BKN' || layer.cover === 'OVC' || layer.cover === 'VV')
      .map((layer) => layer.baseFt)
      .filter((base): base is number => base !== null)
      .sort((a, b) => a - b)[0] ?? null;

  return {
    station,
    raw: text,
    observedAt,
    automated,
    wind:
      wind && variation
        ? { ...wind, variableFromDeg: variation.from, variableToDeg: variation.to }
        : wind,
    visibility,
    cavok,
    weather,
    clouds,
    temperatureC,
    dewpointC,
    qnhHpa,
    altimeterInHg,
    ceilingFt,
    flightCategory: flightCategory(ceilingFt, visibility?.meters ?? null),
    trend,
  };
}
