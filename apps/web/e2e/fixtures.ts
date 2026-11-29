import { expect, type Page } from '@playwright/test';

/** Development pairing code, fixed by `apps/api/.env.mock`. */
export const DEV_PAIRING_CODE = '424242';

/**
 * The first load compiles the app's chunks on the Vite dev server, while another worker renders
 * WebGL in software: on a busy CI runner that can take longer than the default 5 s `expect`.
 */
const APP_LOAD_TIMEOUT_MS = 20_000;

/** Startup workflow (UF-1): pair this browser with the server through the UI. */
export async function pairDevice(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Pair this device' })).toBeVisible({
    timeout: APP_LOAD_TIMEOUT_MS,
  });
  await page.getByPlaceholder('000000').fill(DEV_PAIRING_CODE);
  await page.getByRole('button', { name: 'Pair device' }).click();
  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible({
    timeout: APP_LOAD_TIMEOUT_MS,
  });
}
