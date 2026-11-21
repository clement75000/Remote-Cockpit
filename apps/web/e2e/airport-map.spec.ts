import { expect, test } from '@playwright/test';
import { pairDevice } from './fixtures';

/**
 * Airport map against the Mock providers (`RC_AIRPORT_DATA=mock`): the mock airport is traced
 * from the mock flight, so no network is involved. The airport is chosen by ICAO because the
 * looping mock flight may be airborne, when the nearest airport is not looked up.
 */
test('shows an airport chosen by ICAO and where the aircraft is on it', async ({ page }) => {
  await pairDevice(page);
  await page.getByTitle('Navigation').click();
  await page
    .getByRole('navigation', { name: 'Navigation pages' })
    .getByRole('link', { name: 'TAXI' })
    .click();

  const panel = page.locator('[aria-labelledby="airport-panel-title"]');
  const icao = panel.getByRole('textbox', { name: 'ICAO code' });

  await icao.fill('zz');
  await panel.getByRole('button', { name: 'Show' }).click();
  await expect(panel.getByText('Enter a four-character ICAO code, e.g. LFPG.')).toBeVisible();

  await icao.fill('zzzz');
  await panel.getByRole('button', { name: 'Show' }).click();
  await expect(panel.getByText('No airport data for ZZZZ.')).toBeVisible();

  await icao.fill('lfpg');
  await panel.getByRole('button', { name: 'Show' }).click();
  await expect(
    panel.getByText('Paris-Charles-de-Gaulle (mock: departure route only)'),
  ).toBeVisible();
  await expect(panel.getByRole('list', { name: 'Runways' })).toContainText('RWY 09R/27L');

  // The moving map now reports the aircraft's position relative to the airport.
  const map = page.getByRole('region', { name: 'Moving map' });
  await expect(map.getByRole('group', { name: /^Position on airport, / })).toBeVisible();

  // Back to automatic selection.
  await panel.getByRole('button', { name: 'Nearest airport' }).click();
  await expect(panel.getByRole('button', { name: 'Nearest airport' })).toBeHidden();
});
