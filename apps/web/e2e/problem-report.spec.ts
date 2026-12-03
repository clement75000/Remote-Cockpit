import { expect, test } from '@playwright/test';
import { pairDevice } from './fixtures';

test('records a problem and turns it into a zip and a prefilled GitHub issue', async ({ page }) => {
  await pairDevice(page);
  await page.goto('/settings/report');

  // A recording left over from another test would make this one share it: start clean.
  const discard = page.getByRole('button', { name: 'Discard the recording' });
  if (await discard.isVisible()) await discard.click();

  await page.getByRole('button', { name: 'Start recording' }).click();
  await expect(page.getByText(/Recording for/)).toBeVisible();
  await expect(page.getByRole('link', { name: /Recording a problem/ })).toBeVisible();

  await page.getByRole('button', { name: 'This button did nothing' }).click();
  await expect(page.getByText('Noted: “This button did nothing”')).toBeVisible();

  await page.getByRole('button', { name: 'Stop and report' }).click();
  await page.getByRole('textbox', { name: /What went wrong/ }).fill('e2e: AP1 does not engage');
  await page.getByRole('button', { name: 'Create the report' }).click();

  const issue = page.getByRole('link', { name: /Open the GitHub issue/ });
  await expect(issue).toBeVisible();
  const url = new URL((await issue.getAttribute('href')) ?? '');
  expect(url.hostname).toBe('github.com');
  expect(url.searchParams.get('template')).toBe('in-app-report.yml');
  expect(url.searchParams.get('what')).toBe('e2e: AP1 does not engage');
  expect(url.searchParams.get('digest')).toContain('1 note');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /Download the report/ }).click();
  expect((await download).suggestedFilename()).toMatch(/^remote-cockpit-report-.+\.zip$/);

  // The recording is over on every device: the strip no longer shows REC.
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('link', { name: /Recording a problem/ })).toBeHidden();
});
