import { expect, test } from '@playwright/test';
import { pairDevice } from './fixtures';

test.describe('startup and shell', () => {
  test('rejects a wrong pairing code', async ({ page }) => {
    await page.goto('/');
    await page.getByPlaceholder('000000').fill('000001');
    await page.getByRole('button', { name: 'Pair device' }).click();
    await expect(page.getByText('Check the code shown on the simulator PC.')).toBeVisible();
  });

  test(
    'pairs onto Home, switches sections and themes, and remembers pages',
    {
      tag: '@layout',
    },
    async ({ page }) => {
      await pairDevice(page);
      await expect(page).toHaveURL(/\/$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();

      await page.getByTitle('Flight', { exact: true }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Flight' })).toBeVisible();
      await page.getByRole('navigation', { name: 'Flight pages' }).getByText('VNAV').click();
      // The section remembers a page once it has rendered: wait for that before leaving it.
      await expect
        .poll(() => page.evaluate(() => localStorage.getItem('rc.layout')))
        .toContain('/flight/vnav');
      await page.getByTitle('Operations').click();
      await expect(page.getByRole('heading', { level: 1, name: 'Operations' })).toBeVisible();

      await page.getByRole('button', { name: 'Night theme' }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');

      // After a reload Home comes first; the Flight key reopens the page left there.
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
      await page.getByTitle('Flight', { exact: true }).click();
      await expect(page).toHaveURL(/\/flight\/vnav$/);
    },
  );

  test('sends old workspace URLs to their new page', async ({ page }) => {
    await pairDevice(page);
    await page.goto('/navigation/taxi');
    await expect(page).toHaveURL(/\/airport\/taxi$/);
  });

  test('has no horizontal scroll', { tag: '@layout' }, async ({ page }) => {
    await pairDevice(page);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
  });
});
