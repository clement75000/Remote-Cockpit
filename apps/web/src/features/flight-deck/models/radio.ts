import {
  isValidFrequency,
  isValidSquawk,
  kilohertz,
  type Kilohertz,
  type RadioId,
} from '@remote-cockpit/domain';

export const RADIOS: readonly {
  readonly id: RadioId;
  readonly label: string;
  readonly name: string;
}[] = [
  { id: 'com1', label: 'COM 1', name: 'COM 1' },
  { id: 'com2', label: 'COM 2', name: 'COM 2' },
  { id: 'nav1', label: 'NAV 1', name: 'NAV 1' },
  { id: 'nav2', label: 'NAV 2', name: 'NAV 2' },
];

const isCom = (radio: RadioId) => radio === 'com1' || radio === 'com2';

/** COM with three decimals (8.33 kHz channels), NAV with two: "121.805", "110.30". */
export const formatFrequency = (radio: RadioId, frequencyKhz: number): string =>
  (frequencyKhz / 1000).toFixed(isCom(radio) ? 3 : 2);

export type FrequencyInput =
  | { readonly ok: true; readonly frequency: Kilohertz }
  | { readonly ok: false; readonly message: string };

/**
 * What the pilot types, e.g. "121.8", "121.805" or "1218" (decimal point optional after three
 * digits). Validated with the domain rule the server applies.
 */
export function parseFrequency(radio: RadioId, text: string): FrequencyInput {
  const compact = text.trim().replace(',', '.');
  const match = /^(\d{3})\.?(\d{0,3})$/.exec(compact);
  const range = isCom(radio) ? '118.000-136.990' : '108.00-117.95';
  if (!match)
    return { ok: false, message: `Type a frequency, e.g. ${isCom(radio) ? '121.805' : '110.30'}.` };
  const [, mhz = '', decimals = ''] = match;
  const frequency = kilohertz(Number(mhz) * 1000 + Number(decimals.padEnd(3, '0')));
  return isValidFrequency(radio, frequency)
    ? { ok: true, frequency }
    : { ok: false, message: `Not a ${isCom(radio) ? 'COM' : 'NAV'} channel (${range} MHz).` };
}

export type SquawkInput =
  { readonly ok: true; readonly code: string } | { readonly ok: false; readonly message: string };

export function parseSquawk(text: string): SquawkInput {
  const code = text.trim();
  return isValidSquawk(code)
    ? { ok: true, code }
    : { ok: false, message: 'Four digits, each from 0 to 7.' };
}
