import { initialBearing, type GeoPoint } from '@remote-cockpit/domain';
import type { RunwayEnd } from './airport';

/** `08L`, `26R`, `9`, `36C`: number 1-36 plus an optional L/C/R suffix. */
const DESIGNATOR = /^(0?[1-9]|[12][0-9]|3[0-6])([LCR])?$/;

const OPPOSITE_SUFFIX: Readonly<Record<string, string>> = { L: 'R', R: 'L', C: 'C' };

export interface ParsedDesignator {
  readonly number: number;
  readonly suffix: '' | 'L' | 'C' | 'R';
}

export function parseDesignator(value: string): ParsedDesignator | null {
  const match = DESIGNATOR.exec(value.trim().toUpperCase());
  if (!match?.[1]) return null;
  return { number: Number(match[1]), suffix: (match[2] ?? '') as ParsedDesignator['suffix'] };
}

export const formatDesignator = (d: ParsedDesignator): string =>
  `${String(d.number).padStart(2, '0')}${d.suffix}`;

/** Reciprocal end: 08L ↔ 26R. */
export function reciprocal(d: ParsedDesignator): ParsedDesignator {
  const number = ((d.number + 17) % 36) + 1;
  return { number, suffix: (OPPOSITE_SUFFIX[d.suffix] ?? '') as ParsedDesignator['suffix'] };
}

/** Smallest absolute difference between two headings, 0..180. */
export function headingDifference(a: number, b: number): number {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return d > 180 ? 360 - d : d;
}

/**
 * Names both ends of a runway centreline.
 *
 * Designators are magnetic headings rounded to tens, and the centreline is true, so the end whose
 * designator is closest to the centreline's direction is the first point. That is robust to
 * magnetic variation up to ±45°, which covers every airport outside the polar regions. With no
 * usable reference the designators are derived from the true heading, and marked as such.
 */
export function runwayEnds(
  ref: string | null,
  first: GeoPoint,
  last: GeoPoint,
): { readonly ends: readonly [RunwayEnd, RunwayEnd]; readonly derived: boolean } {
  const forward: number = initialBearing(first, last);
  const backward: number = initialBearing(last, first);

  const parts = (ref ?? '')
    .split('/')
    .map(parseDesignator)
    .filter((d): d is ParsedDesignator => d !== null);
  const [a, b] = parts;
  let designators: readonly [ParsedDesignator, ParsedDesignator];
  let derived = false;
  if (a && b) {
    designators =
      headingDifference(forward, a.number * 10) <= headingDifference(forward, b.number * 10)
        ? [a, b]
        : [b, a];
  } else if (a) {
    const other = reciprocal(a);
    designators = headingDifference(forward, a.number * 10) <= 90 ? [a, other] : [other, a];
  } else {
    const fromHeading: ParsedDesignator = {
      number: Math.round(forward / 10) % 36 || 36,
      suffix: '',
    };
    designators = [fromHeading, reciprocal(fromHeading)];
    derived = true;
  }
  return {
    ends: [
      { designator: formatDesignator(designators[0]), threshold: first, headingTrue: forward },
      { designator: formatDesignator(designators[1]), threshold: last, headingTrue: backward },
    ],
    derived,
  };
}
