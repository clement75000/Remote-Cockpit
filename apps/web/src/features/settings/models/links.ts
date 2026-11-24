/** Ko-fi page linked from the About page. */
export const KOFI_USERNAME = 'clement76774';

export const KOFI_URL = `https://ko-fi.com/${KOFI_USERNAME}`;

/** Source code of Remote Cockpit. */
export const PROJECT_URL = 'https://github.com/clement75000/Remote-Cockpit';

/** Licence texts of the included packages, written into the web build by `pnpm build`. */
export const LICENSES_URL = '/THIRD-PARTY-LICENSES.txt';

/** Data and projects the app is built on, credited on the About page. */
export const CREDITS: readonly { readonly name: string; readonly use: string }[] = [
  { name: 'OpenStreetMap contributors', use: 'airport layouts and map data' },
  { name: 'FlyByWire Simulations', use: 'the A32NX and SimBridge' },
  { name: 'SimBrief', use: 'flight plans' },
  { name: 'VATSIM', use: 'online network data' },
];
