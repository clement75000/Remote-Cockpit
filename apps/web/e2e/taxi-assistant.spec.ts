import { expect, test } from '@playwright/test';
import { pairDevice } from './fixtures';

/**
 * Taxi assistant end to end (Phase 4 exit criterion), against the Mock provider's ground loop
 * (`RC_MOCK_SCENARIO=ground`, 108 s): stand M1 → taxiway A → taxiway B → holding point B1 →
 * onto runway 36. The pilot enters the clearance at the stand or on A; the app draws the route,
 * counts down to the holding point and warns when the aircraft runs past it.
 */
test('guides a taxi from a typed clearance and warns at the hold-short point', async ({ page }) => {
  test.setTimeout(240_000);
  await pairDevice(page);
  await page.getByTitle('Navigation').click();

  // On the ground, the nearest airport is selected automatically.
  const airportPanel = page.locator('[aria-labelledby="airport-panel-title"]');
  await expect(airportPanel.getByText('Mock airport (scenario layout)')).toBeVisible({
    timeout: 30_000,
  });

  // Wait for a point of the loop before taxiway B, so the whole clearance lies ahead.
  const map = page.getByRole('region', { name: 'Moving map' });
  await expect(
    map.getByRole('group', { name: /^Position on airport, (STAND M1|TWY A)$/ }),
  ).toBeVisible({ timeout: 120_000 });

  const taxiPanel = page.locator('[aria-labelledby="taxi-panel-title"]');
  await taxiPanel
    .getByRole('textbox', { name: /ATC clearance/ })
    .fill('taxi via a, b hold short 36');
  await taxiPanel.getByRole('button', { name: 'Show route' }).click();
  await expect(
    taxiPanel.getByText('TAXI VIA A B HOLD SHORT RWY 36', { exact: true }),
  ).toBeVisible();
  await expect(taxiPanel.getByRole('list', { name: 'Route legs' })).toContainText('B');

  await expect(
    map.getByRole('group', { name: /^Remaining taxi distance, \d+ metres$/ }),
  ).toBeVisible();
  await expect(map.getByText('HOLD SHORT RWY 36 AHEAD')).toBeVisible({ timeout: 110_000 });
  // The mock does not stop at B1: it rolls onto the runway, which must raise a warning.
  await expect(
    map.getByRole('alert').filter({ hasText: 'STOP: HOLD SHORT RWY 36 PASSED' }),
  ).toBeVisible({ timeout: 30_000 });

  await taxiPanel.getByRole('button', { name: 'Clear route' }).click();
  await expect(map.getByRole('group', { name: /Remaining taxi distance/ })).toBeHidden();
});
