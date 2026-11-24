/**
 * Ko-fi page shown on Settings › About. Placeholder until the real page exists: the hyphen makes
 * it an invalid Ko-fi name, so the link can't land on someone else's page.
 * TODO: replace with the real Ko-fi username.
 */
export const KOFI_USERNAME = 'your-kofi-name';

export const KOFI_URL = `https://ko-fi.com/${KOFI_USERNAME}`;

/** Source code of Remote Cockpit. */
export const PROJECT_URL = 'https://github.com/clement75000/Remote-Cockpit';

/** Data and projects the app is built on, credited on the About page. */
export const CREDITS: readonly { readonly name: string; readonly use: string }[] = [
  { name: 'OpenStreetMap contributors', use: 'airport layouts and map data' },
  { name: 'FlyByWire Simulations', use: 'the A32NX and SimBridge' },
  { name: 'SimBrief', use: 'flight plans' },
  { name: 'VATSIM', use: 'online network data' },
];
