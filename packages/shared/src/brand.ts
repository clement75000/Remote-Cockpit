/** Nominal typing helper: `Brand<number, 'Feet'>` is not assignable from a bare `number`. */
export type Brand<T, B extends string> = T & { readonly __brand: B };
