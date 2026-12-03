// Tries taxi clearances in the app's resolver without touching the aircraft.
// Tests flight.json's taxiClearance, or CLEARANCES="a|b|c" node run-step.mjs steps/08-taxi-route-test.mjs
export default async ({ page, BASE, log, shot, config }) => {
  await page.goto(BASE + '/airport/taxi');
  await page.waitForTimeout(3000);
  await page
    .getByRole('button', { name: /Type instead/ })
    .click({ timeout: 3000 })
    .catch(() => undefined);
  const list = (process.env.CLEARANCES ?? config.taxiClearance ?? '').split('|').filter(Boolean);
  if (!list.length) log('no clearance: set taxiClearance in flight.json or CLEARANCES="a|b"');
  for (const [i, clearance] of list.entries()) {
    await page.getByRole('textbox', { name: 'ATC clearance' }).fill(clearance);
    await page.getByRole('button', { name: 'Show route' }).click();
    await page.waitForTimeout(2500);
    const error = await page
      .getByText(/Cannot|No route/)
      .first()
      .textContent({ timeout: 800 })
      .catch(() => null);
    const ok = await page
      .getByText(/to HOLDING POINT|km to|m to/)
      .first()
      .textContent({ timeout: 800 })
      .catch(() => null);
    log(`${error ? 'REFUSED' : 'OK'}: ${clearance} → ${error ?? ok}`);
    await shot(`route-${i}`);
  }
};
