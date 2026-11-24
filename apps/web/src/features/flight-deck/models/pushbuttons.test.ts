import { describe, expect, it } from 'vitest';
import { BATTERY_PB, pushbuttonLights } from './pushbuttons';

describe('pushbuttonLights', () => {
  it('lights the white OFF legend only when the battery is released', () => {
    expect(pushbuttonLights(BATTERY_PB, false)).toEqual({
      upper: { text: 'FAULT', tone: 'fault', lit: false },
      lower: { text: 'OFF', tone: 'off', lit: true },
    });
    expect(pushbuttonLights(BATTERY_PB, true).lower?.lit).toBe(false);
  });

  it('lights FAULT only on a reported fault', () => {
    expect(pushbuttonLights(BATTERY_PB, true, true).upper?.lit).toBe(true);
    expect(pushbuttonLights(BATTERY_PB, true).upper?.lit).toBe(false);
  });

  it('omits a legend the button does not have', () => {
    expect(pushbuttonLights({ onDescription: 'on' }, true)).toEqual({});
  });
});
