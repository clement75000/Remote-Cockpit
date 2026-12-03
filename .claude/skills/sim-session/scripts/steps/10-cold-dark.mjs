// COLD & DARK flow, its checklist, then jet bridge, baggage and catering.
import { helpers, CAM } from '../lib.mjs';

export default async (ctx) => {
  const { page, wait, shot, log } = ctx;
  const { api, go, press, cam, scene, checklist } = helpers(ctx);
  const extPwr = async () =>
    (await api('/aircraft/systems')).json?.overhead?.lights?.externalPower ?? {};

  // Fresh checklist session for the flight.
  await go('/ops/checklists', 2);
  await page
    .getByRole('button', { name: 'New flight' })
    .click({ timeout: 3000 })
    .catch(() => undefined);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /New flight|Start|Confirm|Yes/i })
    .first()
    .click({ timeout: 2000 })
    .catch(() => undefined);
  await scene('gate', 4);

  await cam(CAM.overhead);
  await go('/overhead/elec-air');
  await press('Battery 1, off');
  await press('Battery 2, off');
  // EXT PWR only takes the load once the GPU is there (AVAIL lit): pressing before did nothing.
  for (let i = 0; i < 30 && !(await extPwr()).lower; i++) await wait(1);
  await press('External power, off', { pause: 2 });
  if (!(await extPwr()).upper)
    log('WARNING EXT PWR not ON (no GPU?): the APU will power the aircraft');

  await go('/overhead/press-lt');
  await press('APU master switch, off', { pause: 5 });
  await press('APU start, off');
  await press('Crew oxygen supply, off');

  await go('/overhead');
  for (const n of [1, 3, 2])
    await press('NAV', { inGroup: `radio:ADIRS ${n} mode selector`, role: 'radio' });

  await go('/overhead/press-lt');
  await press('Emergency exit lights: move up');
  await press('No smoking signs: move up');
  await press('Navigation and logo lights: move up');

  await cam(CAM.pilot);
  const progress = await checklist('cold-and-dark');
  await shot('checklist');
  if (progress !== 'COMPLETE') throw new Error(`cold and dark: ${progress}`);

  await cam('drone');
  await go('/airport/services');
  await press(/^Jet bridge:/);
  await press(/^Baggage truck:/);
  await press(/^Catering truck:/);
  await scene('gate', 40);
  await wait(1);
};
