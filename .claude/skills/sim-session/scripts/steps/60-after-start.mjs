// AFTER START flow and checklist, TAXI flow, and the taxi clearance on the taxi map.
// The clearance must parse and resolve: test it beforehand with 08-taxi-route-test.mjs (no sim
// action). At EDDM "runway 08L via E1 C4 W1 N2 N A1" resolved; "taxi to holding point A1 runway
// 08L via ..." was refused ("Cannot find HOLDING POINT A1").
import { helpers, CAM } from '../lib.mjs';

export default async (ctx) => {
  const { page, shot, wait, config } = ctx;
  const { go, press, cam, scene, checklist, manual } = helpers(ctx);

  await cam(CAM.pedestal);
  await go('/aircraft/controls');
  await press('NORM', {
    inGroup: 'radio:Engine mode selector',
    role: 'radio',
    fallback: { type: 'engine.mode', mode: 'norm' },
  });
  await cam(CAM.overhead);
  await go('/overhead/elec-air');
  await press('APU bleed, on');
  await go('/overhead/press-lt');
  await press('APU master switch, on');
  await cam(CAM.flapsBrake);
  await go('/aircraft/controls');
  await press('ARM', {
    inGroup: 'Ground spoilers',
    fallback: { type: 'speedbrake.arm', armed: true },
  });
  await press('Rudder trim: reset');
  await press(config.flaps, {
    inGroup: 'Flaps lever',
    fallback: { type: 'flaps.set', position: config.flaps },
    pause: 2,
  });
  await cam(CAM.pedestal);
  await page.getByRole('textbox', { name: 'T.O. TRIM' }).fill(config.toTrim);
  await press('Set T.O. TRIM', { pause: 2 });
  await scene('engineStart', 6);

  await cam(CAM.pilot);
  const after = await checklist('after-start');
  if (after !== 'COMPLETE') throw new Error(`after start: ${after}`);

  // TAXI flow (the parking brake stays on: the pilot releases it to taxi).
  await cam(CAM.overhead);
  await go('/overhead/press-lt');
  await press('Nose light: move up');
  await press('Runway turn-off lights: move up');
  await cam(CAM.autobrkGear);
  await go('/aircraft/controls');
  await press('MAX', { inGroup: 'Autobrake', fallback: { type: 'brakes.autobrake', mode: 'max' } });
  await cam(CAM.fcu);
  await go('/flight/efis');
  await press('Predictive windshear: move right');
  await press('Takeoff configuration test, off', { pause: 3 });

  await cam(CAM.pilot);
  await go('/airport/taxi', 3);
  await page
    .getByRole('button', { name: /Type instead/ })
    .click({ timeout: 3000 })
    .catch(() => undefined);
  await wait(1);
  const box = page.getByRole('textbox', { name: 'ATC clearance' });
  await box.fill('');
  await box.pressSequentially(config.taxiClearance, { delay: 50 });
  await press('Show route', { pause: 3 });
  const error = await page
    .getByText(/Cannot|No route/)
    .first()
    .textContent({ timeout: 800 })
    .catch(() => null);
  if (error) throw new Error(`taxi route refused: ${error}`);
  await press('Zoom to the taxi view', { optional: true });
  await shot('route');
  // The pilot releases the brakes and taxis: their camera until AP1 (auto() in 70-takeoff).
  manual('taxis');
};
