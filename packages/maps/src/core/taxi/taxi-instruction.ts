import { err, ok, type Result } from '@remote-cockpit/shared';
import { formatDesignator, parseDesignator } from '../airport/runway';

/**
 * Taxi clearance parser (FR-NAV-05, docs/architecture/04-domain-model.md §6.7).
 *
 * Accepts the ICAO phraseology (Doc 4444 §12.3.4 / Doc 9432) in the forms pilots type, e.g.
 *   TAXI VIA A A3 B HOLD SHORT 26L
 *   TAXI TO HOLDING POINT A1 RUNWAY 26L VIA N, A
 *   RUNWAY 09 VIA B CROSS RUNWAY 04 HOLD SHORT OF RUNWAY 09
 *   TAXI TO STAND K12 VIA B, TL40
 * Case, commas and full stops are ignored. The result is a structured clearance plus a
 * canonical read-back, so the pilot can check what was understood.
 */
export type TaxiDestination =
  | { readonly kind: 'runway'; readonly runway: string }
  | { readonly kind: 'holdingPoint'; readonly name: string; readonly runway: string | null }
  | { readonly kind: 'stand'; readonly name: string };

export type HoldShortTarget =
  | { readonly kind: 'runway'; readonly runway: string }
  | { readonly kind: 'taxiway'; readonly name: string };

export interface TaxiInstruction {
  /** Taxiways to follow, in order (normalised: `A3`, `TL40`). */
  readonly via: readonly string[];
  readonly destination: TaxiDestination | null;
  readonly holdShort: HoldShortTarget | null;
  /** Runway designators the clearance allows the aircraft to cross (`04`, `26L`). */
  readonly crossings: readonly string[];
}

export type TaxiParseError =
  | { readonly kind: 'empty' }
  | { readonly kind: 'missingVia' }
  | { readonly kind: 'noClearanceLimit' }
  | { readonly kind: 'expected'; readonly expected: string; readonly found: string | null }
  | { readonly kind: 'unexpected'; readonly token: string };

const KEYWORDS = new Set([
  'TAXI',
  'TO',
  'VIA',
  'HOLD',
  'SHORT',
  'OF',
  'CROSS',
  'AND',
  'RUNWAY',
  'RWY',
  'HOLDING',
  'POINT',
  'STAND',
  'GATE',
  'TAXIWAY',
  'TWY',
  'THEN',
]);

/** Taxiway, stand and holding-point identifiers: letters and digits, up to 6 characters. */
const IDENTIFIER = /^[A-Z0-9]{1,6}$/;

/** `Taxiway A3` and `twy a3` both mean `A3`. */
export function normalizeTaxiwayName(name: string): string {
  return name
    .toUpperCase()
    .replace(/^(TAXIWAY|TWY)\s*/, '')
    .replace(/\s+/g, '');
}

class Tokens {
  private index = 0;
  constructor(private readonly tokens: readonly string[]) {}
  peek(offset = 0): string | null {
    return this.tokens[this.index + offset] ?? null;
  }
  next(): string | null {
    const token = this.peek();
    if (token !== null) this.index += 1;
    return token;
  }
  accept(...words: string[]): boolean {
    const token = this.peek();
    if (token !== null && words.includes(token)) {
      this.index += 1;
      return true;
    }
    return false;
  }
  get done(): boolean {
    return this.index >= this.tokens.length;
  }
}

type Step<T> = Result<T, TaxiParseError>;
const expected = (what: string, found: string | null): Step<never> =>
  err({ kind: 'expected', expected: what, found });

function runway(tokens: Tokens): Step<string> {
  tokens.accept('RUNWAY', 'RWY');
  const token = tokens.next();
  const designator = token === null ? null : parseDesignator(token);
  return designator ? ok(formatDesignator(designator)) : expected('a runway designator', token);
}

function identifier(tokens: Tokens, what: string): Step<string> {
  tokens.accept('TAXIWAY', 'TWY');
  const token = tokens.next();
  return token !== null && IDENTIFIER.test(token) && !KEYWORDS.has(token)
    ? ok(token)
    : expected(what, token);
}

function destination(tokens: Tokens): Step<TaxiDestination> {
  if (tokens.accept('HOLDING')) {
    if (!tokens.accept('POINT')) return expected('POINT', tokens.peek());
    // "HOLDING POINT RUNWAY 26L" names only the runway; "HOLDING POINT A1 [RUNWAY 26L]" both.
    if (tokens.peek() === 'RUNWAY' || tokens.peek() === 'RWY') {
      const rwy = runway(tokens);
      return rwy.ok ? ok({ kind: 'runway', runway: rwy.value }) : rwy;
    }
    const name = identifier(tokens, 'a holding point name');
    if (!name.ok) return name;
    if (tokens.peek() === 'RUNWAY' || tokens.peek() === 'RWY') {
      const rwy = runway(tokens);
      return rwy.ok ? ok({ kind: 'holdingPoint', name: name.value, runway: rwy.value }) : rwy;
    }
    return ok({ kind: 'holdingPoint', name: name.value, runway: null });
  }
  if (tokens.accept('STAND', 'GATE')) {
    const name = identifier(tokens, 'a stand name');
    return name.ok ? ok({ kind: 'stand', name: name.value }) : name;
  }
  const rwy = runway(tokens);
  return rwy.ok ? ok({ kind: 'runway', runway: rwy.value }) : rwy;
}

const startsDestination = (token: string | null): boolean =>
  token === 'RUNWAY' ||
  token === 'RWY' ||
  token === 'HOLDING' ||
  token === 'STAND' ||
  token === 'GATE';

export function parseTaxiInstruction(text: string): Result<TaxiInstruction, TaxiParseError> {
  const words = text
    .toUpperCase()
    .replace(/[,.;:]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return err({ kind: 'empty' });
  const tokens = new Tokens(words);

  let dest: TaxiDestination | null = null;
  let holdShort: HoldShortTarget | null = null;
  const via: string[] = [];
  const crossings: string[] = [];

  tokens.accept('TAXI');
  while (!tokens.done) {
    if (tokens.accept('TO') || (dest === null && startsDestination(tokens.peek()))) {
      const parsed = destination(tokens);
      if (!parsed.ok) return parsed;
      dest = parsed.value;
    } else if (tokens.accept('VIA') || (via.length === 0 && isIdentifier(tokens.peek()))) {
      // Taxiway list: identifiers, optionally joined by AND / THEN.
      do {
        const name = identifier(tokens, 'a taxiway name');
        if (!name.ok) return name;
        via.push(normalizeTaxiwayName(name.value));
      } while (
        tokens.accept('AND', 'THEN') ||
        isIdentifier(tokens.peek()) ||
        tokens.peek() === 'TAXIWAY' ||
        tokens.peek() === 'TWY'
      );
    } else if (tokens.accept('CROSS')) {
      do {
        const rwy = runway(tokens);
        if (!rwy.ok) return rwy;
        crossings.push(rwy.value);
      } while (tokens.accept('AND'));
    } else if (tokens.accept('HOLD')) {
      if (!tokens.accept('SHORT')) return expected('SHORT', tokens.peek());
      tokens.accept('OF');
      const next = tokens.peek();
      if (next === 'TAXIWAY' || next === 'TWY') {
        const name = identifier(tokens, 'a taxiway name');
        if (!name.ok) return name;
        holdShort = { kind: 'taxiway', name: normalizeTaxiwayName(name.value) };
      } else if (next === 'RUNWAY' || next === 'RWY' || (next !== null && parseDesignator(next))) {
        const rwy = runway(tokens);
        if (!rwy.ok) return rwy;
        holdShort = { kind: 'runway', runway: rwy.value };
      } else {
        const name = identifier(tokens, 'a runway or taxiway');
        if (!name.ok) return name;
        holdShort = { kind: 'taxiway', name: normalizeTaxiwayName(name.value) };
      }
    } else {
      return err({ kind: 'unexpected', token: tokens.peek() ?? '' });
    }
  }

  if (via.length === 0) return err({ kind: 'missingVia' });
  if (dest === null && holdShort === null) return err({ kind: 'noClearanceLimit' });
  return ok({ via, destination: dest, holdShort, crossings });
}

function isIdentifier(token: string | null): boolean {
  return token !== null && IDENTIFIER.test(token) && !KEYWORDS.has(token);
}

/** Pilot-readable explanation of a parse error. */
export function describeTaxiParseError(error: TaxiParseError): string {
  switch (error.kind) {
    case 'empty':
      return 'Enter the taxi clearance, e.g. TAXI VIA A B HOLD SHORT 26L.';
    case 'missingVia':
      return 'The clearance needs a route: VIA and at least one taxiway.';
    case 'noClearanceLimit':
      return 'The clearance needs a limit: HOLD SHORT …, or TO a runway, holding point or stand.';
    case 'expected':
      return error.found === null
        ? `Expected ${error.expected} at the end.`
        : `Expected ${error.expected}, found "${error.found}".`;
    case 'unexpected':
      return `Did not understand "${error.token}".`;
  }
}

const destinationText = (d: TaxiDestination): string => {
  switch (d.kind) {
    case 'runway':
      return `HOLDING POINT RWY ${d.runway}`;
    case 'holdingPoint':
      return `HOLDING POINT ${d.name}${d.runway ? ` RWY ${d.runway}` : ''}`;
    case 'stand':
      return `STAND ${d.name}`;
  }
};

/** Canonical read-back, e.g. `TAXI TO HOLDING POINT RWY 26L VIA A A3 HOLD SHORT RWY 26L`. */
export function formatTaxiInstruction(instruction: TaxiInstruction): string {
  const parts = ['TAXI'];
  if (instruction.destination) parts.push('TO', destinationText(instruction.destination));
  parts.push('VIA', instruction.via.join(' '));
  if (instruction.crossings.length > 0)
    parts.push('CROSS', instruction.crossings.map((r) => `RWY ${r}`).join(' AND '));
  if (instruction.holdShort)
    parts.push(
      'HOLD SHORT',
      instruction.holdShort.kind === 'runway'
        ? `RWY ${instruction.holdShort.runway}`
        : `TWY ${instruction.holdShort.name}`,
    );
  return parts.join(' ');
}
