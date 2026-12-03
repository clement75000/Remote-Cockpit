/** API semantic version, reported by /health and sent as the outbound User-Agent. */
export const API_VERSION = '0.1.0';

/** Set by `build.mjs` (esbuild `define`); absent when the API runs from source (`tsx`). */
declare const __RC_BUILD_COMMIT__: string | undefined;

/**
 * The commit the API was built from (`abc1234`, `abc1234-dirty`), `dev` when it runs from source.
 * Reports carry it so a bug is looked for in the code that actually ran.
 */
export const API_COMMIT: string =
  typeof __RC_BUILD_COMMIT__ === 'string' ? __RC_BUILD_COMMIT__ : 'dev';
