import { describe, expect, it } from 'vitest';
import { err, isOk, mapResult, ok } from './result';
import { assertNever } from './assert-never';

describe('Result', () => {
  it('maps the value of a success', () => {
    const result = mapResult(ok(2), (n) => n * 21);
    expect(result).toEqual({ ok: true, value: 42 });
  });

  it('passes failures through unchanged', () => {
    const failure = err('boom');
    expect(mapResult(failure, (n: number) => n + 1)).toBe(failure);
    expect(isOk(failure)).toBe(false);
  });
});

describe('assertNever', () => {
  it('throws with the unhandled value', () => {
    expect(() => assertNever('x' as never)).toThrow('Unhandled variant: "x"');
  });
});
