import { describe, expect, it } from 'vitest';
import { BATTERY_PB, X_FEED_PB, pushbuttonLights } from './pushbuttons';

describe('pushbuttonLights', () => {
  it('lights exactly the halves the aircraft lights', () => {
    expect(pushbuttonLights(BATTERY_PB, { upper: false, lower: true })).toEqual({
      upper: { text: 'FAULT', tone: 'amber', lit: false },
      lower: { text: 'OFF', tone: 'white', lit: true },
    });
    expect(pushbuttonLights(X_FEED_PB, { upper: true, lower: true })).toEqual({
      upper: { text: 'OPEN', tone: 'green', lit: true },
      lower: { text: 'ON', tone: 'white', lit: true },
    });
  });

  it('keeps the lens dark when the aircraft does (no power)', () => {
    const dark = pushbuttonLights(BATTERY_PB, { upper: false, lower: false });
    expect(dark.upper?.lit).toBe(false);
    expect(dark.lower?.lit).toBe(false);
  });

  it('omits a legend the button does not have', () => {
    expect(pushbuttonLights({ onDescription: 'on' }, { upper: true, lower: true })).toEqual({});
  });
});
