// BEFORE START flow and checklist. External power goes off only once the API reports APU AVAIL.
import { helpers, CAM } from '../lib.mjs';

export default async (ctx) => {
  const { page, config } = ctx;
  const { go, press, cam, scene, until, checklist } = helpers(ctx);

  await cam(CAM.pedestal);
  await go('/flight/radio');
  await page.getByRole('textbox', { name: 'SQUAWK' }).fill(config.squawk);
  await press('Set SQUAWK');

  await cam('drone');
  await go('/airport/services');
  await press(/^Jet bridge:/);
  await press(/^Baggage truck:/);
  await press(/^Catering truck:/);
  await scene('gate', 30);
  for (const door of ['Main door, forward left', 'Catering door, aft right', 'Forward cargo door'])
    await press('CLOSED', { inGroup: door });
  await scene('gate', 10);

  await cam(CAM.overhead);
  await until('APU AVAIL', (t) => t.apuAvail, { timeoutS: 180 });
  await go('/overhead/elec-air');
  await press('APU bleed, off');
  await press('External power, on', { pause: 2 });
  await go('/airport/services');
  await press(/^Ground power unit:/);
  await go('/overhead/press-lt');
  await press('Beacon: move up');
  await scene('pushback', 6);

  await cam(CAM.pilot);
  const progress = await checklist('before-start');
  if (progress !== 'COMPLETE') throw new Error(`before start: ${progress}`);
};
