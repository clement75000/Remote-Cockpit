import { expect, test, type Page } from '@playwright/test';
import { pairDevice } from './fixtures';

/**
 * Phase 8 exit criterion: a checklist is completed end to end, and the progress survives a reload
 * (it is the server's, FR-OPS-09). Both projects run at once against the same server, so each one
 * uses its own checklist and resets only that one, never the whole flight.
 */
const CHECKLIST: Readonly<Record<string, { readonly id: string; readonly title: string }>> = {
  'tablet-landscape': { id: 'securing', title: 'SECURING THE AIRCRAFT' },
  'tablet-portrait': { id: 'cruise', title: 'CRUISE' },
};

/** RESET sits in the ⋯ menu (docs/architecture/17 §8.3.1), never beside the CHECK key. */
async function resetChecklist(page: Page, title: string): Promise<void> {
  const more = page.getByRole('button', { name: 'More checklist actions' });
  await more.click();
  const reset = page.getByRole('menuitem', { name: 'RESET' });
  if ((await reset.getAttribute('aria-disabled')) === 'true') {
    await page.keyboard.press('Escape');
    return;
  }
  await reset.click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog.getByText(`Reset ${title}?`)).toBeVisible();
  await dialog.getByRole('button', { name: 'Reset' }).click();
  await expect(dialog).toBeHidden();
}

test('completes a checklist and keeps it complete after a reload', async ({ page }, testInfo) => {
  // RESET asks first only with "Confirm destructive actions" on (off by default).
  await page.addInitScript(() => {
    localStorage.setItem(
      'rc.preferences',
      JSON.stringify({ state: { confirmDestructive: true }, version: 2 }),
    );
  });
  const checklist = CHECKLIST[testInfo.project.name] ?? { id: 'cruise', title: 'CRUISE' };
  await pairDevice(page);
  await page.getByTitle('Operations').click();
  await expect(page.getByRole('navigation', { name: 'Checklists' })).toBeVisible();

  await page
    .getByRole('navigation', { name: 'Checklists' })
    .getByRole('link', { name: new RegExp(`^${checklist.title},`) })
    .click();
  await expect(page).toHaveURL(new RegExp(`/ops/checklists/${checklist.id}$`));
  await expect(page.getByRole('heading', { level: 2, name: checklist.title })).toBeVisible();
  await resetChecklist(page, checklist.title);

  // The big key checks the next line each time; it names the line it acts on.
  const complete = page.getByText('Checklist complete');
  const checkKey = page.getByRole('button', { name: /^CHECK / });
  for (let guard = 0; guard < 20 && !(await complete.isVisible()); guard += 1) {
    const label = (await checkKey.textContent()) ?? '';
    await checkKey.click();
    // Its line is done: the key moves on to the next line, or goes once the checklist is complete.
    await expect(page.getByRole('button', { name: label, exact: true })).toBeHidden();
  }
  await expect(complete).toBeVisible();
  const items = page.getByRole('list', { name: `${checklist.title} items` });
  await expect(items.getByRole('checkbox', { checked: false })).toHaveCount(0);

  await page.reload();
  // The page loads everything again; shared CI runners can be slow to answer.
  await expect(page.getByRole('heading', { level: 2, name: checklist.title })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByText('Checklist complete')).toBeVisible();
  await expect(
    page
      .getByRole('navigation', { name: 'Checklists' })
      .getByRole('link', { name: new RegExp(`^${checklist.title}, (\\d+) of \\1, Done$`) }),
  ).toBeVisible();
});

test('unchecks an item with a tap', async ({ page }, testInfo) => {
  // A checklist of its own per project, again: BEFORE TAKEOFF has items no sensor touches.
  const id = testInfo.project.name === 'tablet-portrait' ? 'descent' : 'before-takeoff';
  await pairDevice(page);
  await page.goto(`/ops/checklists/${id}`);
  const row = page.getByRole('checkbox').first();
  await expect(row).toBeVisible();
  const before = await row.getAttribute('aria-checked');
  await row.click();
  await expect(row).not.toHaveAttribute('aria-checked', before ?? 'false');
  await row.click();
  await expect(row).toHaveAttribute('aria-checked', before ?? 'false');
});
