import { expect, test } from '@playwright/test';
import { pairDevice } from './fixtures';

test.describe('startup and shell', () => {
  test('rejects a wrong pairing code', async ({ page }) => {
    await page.goto('/');
    await page.getByPlaceholder('000000').fill('000001');
    await page.getByRole('button', { name: 'Pair device' }).click();
    await expect(page.getByText('Check the code shown on the simulator PC.')).toBeVisible();
  });

  test('pairs, then switches workspaces and themes, and remembers both', async ({ page }) => {
    await pairDevice(page);
    await expect(page).toHaveURL(/\/flight-deck$/);

    await page.getByTitle('Navigation').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Navigation' })).toBeVisible();
    await page.getByTitle('Operations').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Operations' })).toBeVisible();

    await page.getByRole('button', { name: 'Night theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');

    await page.reload();
    await expect(page).toHaveURL(/\/operations$/);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
  });

  test('has no horizontal scroll', async ({ page }) => {
    await pairDevice(page);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
  });
});
