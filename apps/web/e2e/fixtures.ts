import { expect, type Page } from '@playwright/test';

/** Development pairing code, fixed by `apps/api/.env.mock`. */
export const DEV_PAIRING_CODE = '424242';

/** Startup workflow (UF-1): pair this browser with the server through the UI. */
export async function pairDevice(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Pair this device' })).toBeVisible();
  await page.getByPlaceholder('000000').fill(DEV_PAIRING_CODE);
  await page.getByRole('button', { name: 'Pair device' }).click();
  await expect(page.getByRole('navigation', { name: 'Workspaces' })).toBeVisible();
}
