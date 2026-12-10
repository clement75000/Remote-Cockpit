import { expect, test } from '@playwright/test';
import { pairDevice } from './fixtures';

/**
 * Phase 10: a loadsheet is computed as it is entered, plotted on the CG envelope, compared with
 * what the (mock) aircraft carries, and sent behind the guard. The mock aircraft may be moving
 * when the test runs, so the push ends CONFIRMED (stopped) or REFUSED (taxiing): both are the
 * read-back lifecycle working.
 */
test('computes a loadsheet and sends it to the aircraft behind the guard', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'rc.preferences',
      JSON.stringify({ state: { confirmDestructive: true }, version: 2 }),
    );
  });
  await pairDevice(page);
  await page.goto('/ops/weight-balance');
  await expect(page.getByRole('heading', { name: 'LOADSHEET' })).toBeVisible();

  await page.getByRole('button', { name: 'CLEAR' }).click();
  await page.getByRole('textbox', { name: 'PAX', exact: true }).fill('150');
  await page.getByRole('textbox', { name: 'FREIGHT FWD', exact: true }).fill('1000');
  await page.getByRole('textbox', { name: 'FREIGHT AFT', exact: true }).fill('1191');
  await page.getByRole('textbox', { name: 'BLOCK FUEL', exact: true }).fill('9800');
  await page.getByRole('textbox', { name: 'TAXI FUEL', exact: true }).fill('200');
  await page.getByRole('textbox', { name: 'TRIP FUEL', exact: true }).fill('6100');

  const table = page.getByRole('table', { name: 'Loadsheet' });
  await expect(table.getByRole('row', { name: /^ZFW 60.291 64.300/ })).toBeVisible();
  await expect(table.getByRole('row', { name: /^LW 63.791 67.400/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /CG envelope chart\. ZFW 60.291 kg/ })).toBeVisible();
  // The mock aircraft reports its load (aircraft.load channel): its ZFW with the CG, then the app's.
  const aircraft = page.getByRole('table', { name: 'Aircraft load' });
  await expect(aircraft.getByRole('row', { name: /^ZFW [\d ]+ \d+\.\d \d+\.\d$/ })).toBeVisible();

  await page.getByRole('button', { name: 'SEND TO AIRCRAFT' }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog.getByText('SEND LOADSHEET')).toBeVisible();
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('status', { name: /^Loadsheet: (CONFIRMED|REFUSED)/ })).toBeVisible({
    timeout: 10_000,
  });
});
