// Self-test of the harness, no aircraft action: in-app navigation keeps client state (W&B OFP),
// telemetry reads, the checklist page renders. Run after changing lib.mjs.
import { helpers } from '../lib.mjs';

export default async (ctx) => {
  const { page, log } = ctx;
  const { go, press, tele } = helpers(ctx);
  const t = await tele();
  if (!t.ok || Number.isNaN(t.hdg)) throw new Error('telemetry unreadable');
  log(`telemetry OK (HDG ${t.hdg.toFixed(0)}, ALT ${t.alt.toFixed(0)})`);

  await go('/ops/weight-balance', 2);
  await press('Load from SimBrief', { pause: 4 });
  if (!(await page.getByRole('button', { name: 'FROM OFP' }).isVisible()))
    throw new Error('W&B: OFP did not load');
  await go('/flight/map', 2);
  await go('/ops/checklists', 2);
  await go('/ops/weight-balance', 2);
  if (!(await page.getByRole('button', { name: 'FROM OFP' }).isVisible()))
    throw new Error('client state lost across navigation (go() reloaded the page?)');
  log('in-app navigation keeps client state: OK');
};
