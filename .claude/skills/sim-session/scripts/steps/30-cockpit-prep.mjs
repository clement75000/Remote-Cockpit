// COCKPIT PREPARATION flow and checklist (after the pilot's MCDU), then takeoff performance
// FROM FLIGHT (needs the MCDU flight plan). Prints FLEX / V1 / VR / V2 for PERF TAKE OFF.
import { helpers, CAM } from '../lib.mjs';
import { flightPlan, giveCard, perfCard } from '../mcdu.mjs';

export default async (ctx) => {
  const { page, log, shot, wait, config } = ctx;
  const { api, go, press, cam, checklist, manual } = helpers(ctx);

  await cam(CAM.overhead);
  await go('/overhead');
  for (const pump of [
    'Left tank pump 1',
    'Left tank pump 2',
    'Centre tank left transfer',
    'Centre tank right transfer',
    'Right tank pump 1',
    'Right tank pump 2',
  ])
    await press(`${pump}, off`, { pause: 0.9, optional: true });
  await go('/overhead/press-lt');
  await press('Seat belt signs: move up');

  await cam(CAM.fcu);
  await go('/flight/efis');
  for (const b of await page.getByRole('button', { name: /QNH: set the simulator value/ }).all())
    if (await b.isEnabled()) {
      await b.click();
      await wait(1.2);
    }
  await go('/flight/fcu');
  const target = config.initialAltitudeFt;
  const alt = page.getByRole('spinbutton', { name: /^Selected altitude/ });
  let current = Number(((await alt.textContent()) ?? '0').replace(/\D/g, '')) || 0;
  for (let guard = 0; current !== target && guard < 60; guard++) {
    const step = Math.abs(target - current) >= 1000 ? 1000 : 100;
    const up = current < target;
    await press(`Selected altitude: ${up ? 'increase' : 'decrease'} by ${step}`, { pause: 0.5 });
    current += up ? step : -step;
  }

  await cam(CAM.pilot);
  const progress = await checklist('cockpit-preparation');
  if (progress !== 'COMPLETE') throw new Error(`cockpit preparation: ${progress}`);

  await cam(CAM.front);
  await go('/ops/performance');
  await press(/^FROM FLIGHT/, { pause: 4 });
  await shot('takeoff-perf');
  const result =
    (await page
      .getByRole('region', { name: /^TAKEOFF · CONF/ })
      .textContent()
      .catch(() => '')) ?? '';
  if (!/V1\s*\d/.test(result)) log(`WARNING no takeoff result on the perf page: ${result}`);
  // Everything the pilot types for PERF TAKE OFF, in one card (also in <session>/mcdu.txt).
  giveCard(ctx, perfCard(await flightPlan(api, config), result, config));
  // The pilot now works the MCDU: no cuts until their "ready" (run-step --pilot-ready).
  manual('works the MCDU: PERF TAKE OFF');
};
