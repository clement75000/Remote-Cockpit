import type { ClientEvent } from '@remote-cockpit/shared';

type Setting = string | number | boolean;

/** One preference as a short value: objects (the theme) as compact JSON, cut to 80 characters. */
export function settingValue(value: unknown): Setting {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')
    return typeof value === 'string' ? value.slice(0, 80) : value;
  // These stringify to `undefined`, whatever `JSON.stringify`'s declared type says.
  if (value === undefined || typeof value === 'function' || typeof value === 'symbol') return 'n/a';
  return JSON.stringify(value).slice(0, 80);
}

/** The preferences that change what the pilot sees; never their identities (SimBrief, VATSIM). */
export const REPORTED_SETTINGS = [
  'theme',
  'density',
  'largeText',
  'massUnit',
  'lengthUnit',
  'mapOrientation',
  'thrustLeverSync',
  'confirmDestructive',
  'haptics',
  'wakeLock',
] as const;

export interface DeviceFacts {
  readonly userAgent: string;
  readonly width: number;
  readonly height: number;
  readonly pixelRatio: number;
  readonly webCommit: string;
  /** The preferences store's state; only `REPORTED_SETTINGS` are read. */
  readonly preferences: object;
}

/** The `context` event: what this device and its web app are, sent when a recording starts. */
export function contextEvent(t: string, facts: DeviceFacts): ClientEvent {
  const preferences = new Map<string, unknown>(Object.entries(facts.preferences));
  const settings: Record<string, Setting> = {};
  for (const key of REPORTED_SETTINGS) {
    if (preferences.has(key)) settings[key] = settingValue(preferences.get(key));
  }
  return {
    t,
    type: 'context',
    userAgent: facts.userAgent.slice(0, 400),
    viewport: `${String(facts.width)}×${String(facts.height)} @${String(facts.pixelRatio)}x`,
    webCommit: facts.webCommit,
    settings,
  };
}
