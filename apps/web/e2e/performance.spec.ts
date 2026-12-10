import { expect, test } from '@playwright/test';
import { pairDevice } from './fixtures';

/**
 * Phase 11: takeoff and landing performance are computed as they are entered, labelled for
 * simulation use only, and warn when the runway is too short.
 */
test('computes takeoff and landing performance with warnings', async ({ page }) => {
  await pairDevice(page);
  await page.goto('/ops/performance');
  await page.getByRole('button', { name: 'RESET' }).click();

  const takeoff = page.getByRole('region', { name: /^TAKEOFF · CONF/ });
  await expect(takeoff.getByRole('note')).toHaveText('SIMULATION USE ONLY · ADVISORY');
  await expect(page.getByRole('status', { name: 'Takeoff possible' })).toBeVisible();
  await expect(takeoff.getByText('FLEX', { exact: true })).toBeVisible();

  await page.getByRole('textbox', { name: 'TOW', exact: true }).fill('79000');
  await page.getByRole('textbox', { name: 'RWY LENGTH', exact: true }).fill('1500');
  await expect(page.getByRole('status', { name: 'Takeoff not possible' })).toBeVisible();
  await expect(takeoff.getByText(/^Runway too short/)).toBeVisible();

  await page.getByRole('link', { name: 'LANDING' }).click();
  await page.getByRole('button', { name: 'RESET' }).click();
  await expect(page.getByRole('status', { name: 'Landing within the runway' })).toBeVisible();
  await expect(
    page.getByRole('table', { name: /^LANDING DISTANCE REQUIRED/ }).getByRole('row'),
  ).toHaveCount(3);
  await page.getByRole('textbox', { name: 'RWY LENGTH', exact: true }).fill('900');
  await expect(page.getByRole('status', { name: 'Landing beyond the runway' })).toBeVisible();
});
