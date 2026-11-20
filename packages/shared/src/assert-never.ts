/** Compile-time exhaustiveness guard for discriminated unions. */
export function assertNever(value: never, message = 'Unhandled variant'): never {
  throw new Error(`${message}: ${JSON.stringify(value)}`);
}
