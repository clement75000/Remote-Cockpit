import type { GeoPoint } from '@remote-cockpit/domain';
import type { Airport } from '@remote-cockpit/maps';

/**
 * Taxi clearance entry by touch (docs/architecture/17-pilot-ux-redesign.md §8.4.2): the pilot
 * taps the taxiways as ATC reads them, then HOLD SHORT or CROSS a runway. The tokens make the
 * same text the parser reads when typed (ADR-0010), so both inputs share one path.
 */
export type ClearanceToken =
  | { readonly kind: 'taxiway'; readonly name: string }
  | { readonly kind: 'cross'; readonly runway: string }
  | { readonly kind: 'holdShort'; readonly runway: string };

/** "TAXI VIA A A3 B CROSS 26R HOLD SHORT 27L". */
export function clearanceText(tokens: readonly ClearanceToken[]): string {
  if (tokens.length === 0) return '';
  const words = tokens.map((token) => {
    switch (token.kind) {
      case 'taxiway':
        return token.name;
      case 'cross':
        return `CROSS ${token.runway}`;
      case 'holdShort':
        return `HOLD SHORT ${token.runway}`;
    }
  });
  return `TAXI VIA ${words.join(' ')}`;
}

/** A clearance needs a limit; HOLD SHORT ends it. */
export const canAddToken = (tokens: readonly ClearanceToken[]): boolean =>
  tokens.at(-1)?.kind !== 'holdShort';

/** Runway designators of the airport, both ends: `08L`, `26R`, sorted. */
export function runwayDesignators(airport: Airport | null): readonly string[] {
  if (!airport) return [];
  return [...new Set(airport.runways.flatMap((runway) => runway.name.split('/')))]
    .map((name) => name.trim())
    .filter((name) => name !== '')
    .toSorted();
}

/** Every named taxiway of the airport, sorted naturally (A, A2, A10, B). */
export function taxiwayNames(airport: Airport | null): readonly string[] {
  if (!airport) return [];
  const names = airport.taxiways
    .filter((taxiway) => taxiway.kind === 'taxiway' && taxiway.name)
    .map((taxiway) => taxiway.name ?? '');
  return [...new Set(names)].toSorted((a, b) => a.localeCompare(b, 'en', { numeric: true }));
}

/** Within this distance two centreline points belong to the same junction. */
const JUNCTION_M = 15;
const METRES_PER_DEGREE = 111_320;

const close = (a: GeoPoint, b: GeoPoint): boolean => {
  const dy = (a.lat - b.lat) * METRES_PER_DEGREE;
  const dx = (a.lon - b.lon) * METRES_PER_DEGREE * Math.cos((a.lat * Math.PI) / 180);
  return dx * dx + dy * dy <= JUNCTION_M * JUNCTION_M;
};

/**
 * The taxiways that meet `name` (a shared or nearby centreline point): the chips offered after it.
 * Unknown names or no airport: every taxiway, so the pilot is never stuck.
 */
export function connectedTaxiways(airport: Airport | null, name: string | null): readonly string[] {
  const all = taxiwayNames(airport);
  if (!airport || !name) return all;
  const own = airport.taxiways.filter((t) => t.name === name).flatMap((t) => t.centerline);
  if (own.length === 0) return all;
  const connected = new Set<string>();
  for (const taxiway of airport.taxiways) {
    if (!taxiway.name || taxiway.name === name || connected.has(taxiway.name)) continue;
    if (taxiway.centerline.some((point) => own.some((mine) => close(point, mine))))
      connected.add(taxiway.name);
  }
  return all.filter((candidate) => connected.has(candidate));
}

/** The taxiway chips to offer next: after a taxiway, the ones meeting it; else all of them. */
export function nextTaxiwayChips(
  airport: Airport | null,
  tokens: readonly ClearanceToken[],
): readonly string[] {
  const last = tokens.findLast((token) => token.kind === 'taxiway');
  return connectedTaxiways(airport, last?.kind === 'taxiway' ? last.name : null);
}
