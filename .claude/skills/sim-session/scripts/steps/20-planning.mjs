// SimBrief OFP into the app, W&B from the OFP sent to the aircraft (fuel + boarding).
// Afterwards the PILOT does the MCDU (INIT REQUEST, INIT B once boarded): the app cannot.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { helpers, CAM } from '../lib.mjs';
import { flightPlan, giveCard, initCard, readLoadsheet } from '../mcdu.mjs';

export default async (ctx) => {
  const { page, shot, session, config } = ctx;
  const { api, go, press, cam, scene, manual } = helpers(ctx);

  await cam(CAM.pilot);
  await go('/flight/plan');
  const id = page.getByRole('textbox', { name: 'SimBrief username or pilot ID' });
  if (await id.isVisible().catch(() => false)) await id.fill(config.simbriefId);
  await press('Load latest OFP', { pause: 6 });
  await shot('plan');

  await cam(CAM.front);
  await go('/flight/map', 6);
  await go('/ops/ofp', 6);

  // The W&B page keeps the OFP in memory: Load from SimBrief first, then FROM OFP appears.
  await cam(CAM.pilot);
  await go('/ops/weight-balance');
  await press('Load from SimBrief', { pause: 4 });
  await press('FROM OFP', { pause: 4 });
  await cam('drone');
  await press('SEND TO AIRCRAFT', { pause: 6 });
  await scene('boarding', 30);
  await shot('loadsheet');
  const sheet = await page
    .getByRole('region', { name: 'LOADSHEET', exact: true })
    .ariaSnapshot()
    .catch(() => '');
  writeFileSync(join(session, 'loadsheet.txt'), sheet);
  // Everything the pilot types for INIT A/B, in one card (also in <session>/mcdu.txt).
  giveCard(ctx, initCard(await flightPlan(api, config), await readLoadsheet(page)));
  // The pilot now works the MCDU: no cuts until their "ready" (run-step --pilot-ready).
  manual('works the MCDU: INIT A/B');
};
