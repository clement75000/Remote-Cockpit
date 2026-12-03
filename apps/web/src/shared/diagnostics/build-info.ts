/** Set by `vite.config.ts` (`define`); absent in unit tests. */
declare const __RC_WEB_COMMIT__: string | undefined;

/** The commit the web app was built from (`abc1234`, `abc1234-dirty`), `dev` without a build. */
export const WEB_COMMIT: string = typeof __RC_WEB_COMMIT__ === 'string' ? __RC_WEB_COMMIT__ : 'dev';
