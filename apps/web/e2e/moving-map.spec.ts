import { expect, test } from '@playwright/test';
import { pairDevice } from './fixtures';

test('moving map follows the aircraft, breaks follow on pan, and recenters', async ({ page }) => {
  await pairDevice(page);
  await page.getByTitle('Flight', { exact: true }).click();
  await page.getByRole('navigation', { name: 'Flight pages' }).getByText('MAP').click();

  const map = page.getByRole('region', { name: 'Moving map' });
  await expect(map.locator('canvas.maplibregl-canvas')).toBeVisible();
  await expect(map.getByRole('group', { name: /^Ground speed, \d+ knots$/ })).toBeVisible();
  await expect(map.getByRole('group', { name: /^Track true, \d{3} degrees true$/ })).toBeVisible();

  // North-up / track-up toggle, remembered across reloads.
  await map.getByRole('button', { name: 'North up, switch to track up' }).click();
  await expect(map.getByRole('button', { name: 'Track up, switch to north up' })).toBeVisible();

  // Panning stops auto-centering and offers Recenter.
  await expect(map.getByRole('button', { name: 'Recenter on aircraft' })).toBeHidden();
  const box = await map.locator('canvas.maplibregl-canvas').boundingBox();
  if (!box) throw new Error('map canvas has no size');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 150, box.y + box.height / 2 - 80, { steps: 8 });
  await page.mouse.up();
  const recenter = map.getByRole('button', { name: 'Recenter on aircraft' });
  await expect(recenter).toBeVisible();
  await recenter.click();
  await expect(recenter).toBeHidden();

  await page.reload();
  await expect(
    page
      .getByRole('region', { name: 'Moving map' })
      .getByRole('button', { name: 'Track up, switch to north up' }),
  ).toBeVisible();
});
