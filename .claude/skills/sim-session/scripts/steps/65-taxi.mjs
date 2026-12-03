// The PILOT taxis (parking brake off, tiller); the app follows on the taxi map, the TAXI checklist
// runs once rolling. No camera cuts: the pilot has the camera. Ends after 5 s stopped once the route
// is nearly done (or when <session>/STOP appears). Navigation is client-side, so the route the
// 60-after-start step set stays on the map — never reload the page here.
import { helpers } from '../lib.mjs';

export default async (ctx) => {
  const { page, log, shot, wait, config } = ctx;
  const { go, tele, checklist, manual, stopRequested } = helpers(ctx);
  manual('taxis');
  const remaining = async () => {
    const t =
      (await page
        .locator('main')
        .textContent()
        .catch(() => '')) ?? '';
    // textContent runs the readouts together ("RMN1646mNEXTN2"): no \b after the unit.
    const m = t.match(/RMN\s*([\d\s.,]+?)\s*(km|m)(?![a-z])/);
    if (!m) return NaN;
    const v = Number(m[1].replace(/[^\d.]/g, ''));
    return m[2] === 'km' ? v * 1000 : v;
  };

  await go('/airport/taxi', 2);
  // Each step is a new browser: the route 60-after-start set is gone. Set it again (no camera).
  const hasRoute = () =>
    page
      .getByText(/HOLDING POINT|RMN/)
      .first()
      .isVisible()
      .catch(() => false);
  if (!(await hasRoute())) {
    await page
      .getByRole('button', { name: /Type instead/ })
      .click({ timeout: 3000 })
      .catch(() => undefined);
    const box = page.getByRole('textbox', { name: 'ATC clearance' });
    await box.fill(config.taxiClearance).catch(() => undefined);
    await page
      .getByRole('button', { name: 'Show route' })
      .click()
      .catch(() => undefined);
    await wait(3);
    log(
      (await hasRoute()) ? 'taxi route set again' : 'WARNING no taxi route: end the step with STOP',
    );
  }
  let checked = false;
  let stopped = 0;
  let movedOnce = false;
  for (let i = 0; i < 45 * 60 && !stopRequested(); i++) {
    const t = await tele();
    const rmn = await remaining();
    if (t.gs >= 3) movedOnce = true;
    if (!checked && t.gs >= 5) {
      await wait(10);
      log(`taxi checklist: ${await checklist('taxi')}`);
      await go('/airport/taxi', 1);
      checked = true;
    }
    // Arrival: stopped after moving, within 80 m of the end of the route. Without a readable route
    // it never ends by itself (a stop at a crossing is not an arrival): use the STOP file.
    const near = Number.isFinite(rmn) && rmn < 80;
    stopped = movedOnce && t.gs < 1 && near ? stopped + 1 : 0;
    if (stopped >= 5) break;
    if (i % 30 === 0) log(`GS ${t.gs.toFixed(0)} RMN ${rmn}`);
    if (i % 60 === 30) await shot(`taxi-${i}`);
    await wait(1);
  }
  await shot('holding-point');
  log('at the holding point');
};
