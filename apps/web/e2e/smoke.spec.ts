import { expect, test } from '@playwright/test';

test.describe('Phase 0 smoke', () => {
  test('loads the shell, switches workspaces and themes', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/flight-deck$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Flight Deck' })).toBeVisible();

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
    await page.goto('/');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
  });
});
