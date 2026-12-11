/** What an ATIS of the departure airport says of its runways (`kind` as the network gives it). */
export interface AtisText {
  readonly kind: 'departure' | 'arrival' | 'combined';
  readonly code: string | null;
  readonly lines: readonly string[];
}

export interface AtisRunways {
  /** The ATIS letter, `null` when the station sends none. */
  readonly code: string | null;
  readonly runways: readonly string[];
}

type Use = 'departure' | 'arrival' | 'any';

const RUNWAY_WORDS = new Set(['RWY', 'RWYS', 'RUNWAY', 'RUNWAYS']);
const DEPARTURE_WORDS = new Set(['DEP', 'DEPS', 'DEPARTURE', 'DEPARTURES', 'TAKEOFF', 'T/O']);
const ARRIVAL_WORDS = new Set([
  'ARR',
  'ARRS',
  'ARRIVAL',
  'ARRIVALS',
  'LANDING',
  'LDG',
  'APPROACH',
  'APCH',
  'APP',
  'ILS',
  'RNP',
  'RNAV',
  'VOR',
  'LOC',
]);
// Words that may sit between `RWY` and its numbers, or between two numbers.
const LINKS = new Set(['IN', 'USE', 'AND', '&', 'IS', 'ARE', 'ACTIVE', 'Z', 'Y', 'X']);
const RUNWAY = /^(?:RWYS?)?(\d{2}[LRC]?)$/;

/** `TAKE-OFF`, `TAKE OFF` → `TAKEOFF`; `26L/26R`, `26L,` → separate words. */
function words(text: string): string[] {
  return text
    .toUpperCase()
    .replace(/TAKE[\s-]OFF/g, 'TAKEOFF')
    .split(/[\s,.;/]+/)
    .filter((word) => word !== '');
}

/** The runways an ATIS gives by use: `DEP RWY 26R ARR RWY 26L`, `RUNWAY IN USE 27L FOR DEP`. */
function runwaysByUse(text: string): Map<Use, string[]> {
  const found = new Map<Use, string[]>([
    ['departure', []],
    ['arrival', []],
    ['any', []],
  ]);
  let use: Use = 'any';
  let reading = false;
  let afterFor = false;
  let last: { use: Use; runways: string[] } | null = null;
  const add = (to: Use, runway: string) => {
    const list = found.get(to) ?? [];
    if (!list.includes(runway)) list.push(runway);
    found.set(to, list);
  };
  for (const word of words(text)) {
    const next: Use | null = DEPARTURE_WORDS.has(word)
      ? 'departure'
      : ARRIVAL_WORDS.has(word)
        ? 'arrival'
        : null;
    if (next !== null) {
      // `27L FOR DEP`: the use comes after the runways it qualifies.
      if (afterFor && last !== null && last.use === 'any') {
        const moved = last.runways;
        found.set(
          'any',
          (found.get('any') ?? []).filter((runway) => !moved.includes(runway)),
        );
        for (const runway of moved) add(next, runway);
        last = null;
      } else use = next;
      afterFor = false;
      reading = false;
      continue;
    }
    afterFor = word === 'FOR';
    if (RUNWAY_WORDS.has(word)) {
      reading = true;
      last = { use, runways: [] };
      continue;
    }
    const runway = RUNWAY.exec(word)?.[1];
    if (runway !== undefined && (reading || word.startsWith('RWY'))) {
      if (!reading) last = { use, runways: [] };
      reading = true;
      add(use, runway);
      last?.runways.push(runway);
      continue;
    }
    if (!LINKS.has(word) && !afterFor) reading = false;
  }
  return found;
}

/**
 * The departure runways the ATIS of the departure airport announces (FR-NET-06): the runways
 * given for departure, else those given without a use. Best effort over free text: an ATIS
 * that names no runway gives `null`, and so does an arrival-only ATIS.
 */
export function atisDepartureRunways(atis: readonly AtisText[]): AtisRunways | null {
  const ordered = [
    ...atis.filter((station) => station.kind === 'departure'),
    ...atis.filter((station) => station.kind === 'combined'),
  ];
  for (const station of ordered) {
    const byUse = runwaysByUse(station.lines.join(' '));
    const departure = byUse.get('departure') ?? [];
    const runways = departure.length > 0 ? departure : (byUse.get('any') ?? []);
    if (runways.length > 0) return { code: station.code, runways };
  }
  return null;
}
