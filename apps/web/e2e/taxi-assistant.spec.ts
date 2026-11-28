import { expect, test } from '@playwright/test';
import { pairDevice } from './fixtures';

/**
 * Taxi assistant end to end (Phase 4 exit criterion), against the Mock provider's ground loop
 * (`RC_MOCK_SCENARIO=ground`) on real Paris-CDG geometry: the unnamed link → taxiway Q → Q5 →
 * past the holding point of runway 27L onto the runway. The pilot enters the clearance before
 * Q5; the app draws the route, counts down to the holding point and warns when the aircraft
 * runs past it. The e2e server runs the mock 3× faster (`RC_MOCK_TIME_SCALE`): one loop takes
 * about 25 s, and each wait below allows close to two.
 */
test('guides a taxi from a typed clearance and warns at the hold-short point', async ({ page }) => {
  test.setTimeout(120_000);
  await pairDevice(page);
  await page.getByTitle('Airport').click();
  await page
    .getByRole('navigation', { name: 'Airport pages' })
    .getByRole('link', { name: 'TAXI' })
    .click();

  // On the ground, the nearest airport is selected automatically.
  const airportPanel = page.locator('[aria-labelledby="airport-panel-title"]');
  await expect(
    airportPanel.getByText('Paris-Charles-de-Gaulle (mock: departure route only)'),
  ).toBeVisible({
    timeout: 30_000,
  });

  // Wait for a point of the loop before Q5, so the whole clearance lies ahead.
  const map = page.getByRole('region', { name: 'Moving map' });
  await expect(map.getByRole('group', { name: /^Position on airport, (TLN|TWY Q)$/ })).toBeVisible({
    timeout: 45_000,
  });

  const taxiPanel = page.locator('[aria-labelledby="taxi-panel-title"]');
  await taxiPanel.getByRole('button', { name: '⌨ Type instead' }).click();
  await taxiPanel
    .getByRole('textbox', { name: /ATC clearance/ })
    .fill('taxi via q, q5 hold short 27l');
  await taxiPanel.getByRole('button', { name: 'Show route' }).click();
  await expect(
    taxiPanel.getByText('TAXI VIA Q Q5 HOLD SHORT RWY 27L', { exact: true }),
  ).toBeVisible();
  await expect(taxiPanel.getByRole('list', { name: 'Route legs' })).toContainText('Q5');

  await expect(
    map.getByRole('group', { name: /^Remaining taxi distance, \d+ metres$/ }),
  ).toBeVisible();
  await expect(map.getByText('HOLD SHORT RWY 27L AHEAD')).toBeVisible({ timeout: 45_000 });
  // The mock does not stop at the holding point: it rolls onto the runway, raising a warning.
  await expect(
    map.getByRole('alert').filter({ hasText: 'STOP: HOLD SHORT RWY 27L PASSED' }),
  ).toBeVisible({ timeout: 20_000 });

  await taxiPanel.getByRole('button', { name: 'Clear route' }).click();
  await expect(map.getByRole('group', { name: /Remaining taxi distance/ })).toBeHidden();
});
