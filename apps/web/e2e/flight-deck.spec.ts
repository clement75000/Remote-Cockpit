import { expect, test } from '@playwright/test';
import { pairDevice } from './fixtures';

/**
 * Flight Deck controls against the Mock A32NX: a command goes out, the aircraft reads it back,
 * and the control shows CONFIRMED with the new read-back value. Both projects share one mock
 * aircraft, so assertions are relative to what the aircraft shows when the test starts.
 */
test('sends an FCU command and shows its read-back confirmation', async ({ page }) => {
  await pairDevice(page);
  await page.getByTitle('Flight', { exact: true }).click();
  await expect(page).toHaveURL(/\/flight$/);

  const altitude = page.getByLabel(/^Selected altitude: \d+ feet$/);
  await expect(altitude).toBeVisible();
  const before = await altitude.getAttribute('aria-label');
  // A reused dev server keeps its state: stay inside the FCU range whatever the start value.
  const feet = Number(/\d+/.exec(before ?? '')?.[0] ?? 0);
  const direction = feet > 40_000 ? 'decrease' : 'increase';

  await page.getByRole('button', { name: `Selected altitude: ${direction} by 1000` }).click();
  await expect(page.getByRole('status', { name: 'Selected altitude: CONFIRMED' })).toBeVisible();
  await expect(altitude).not.toHaveAttribute('aria-label', before ?? '');
});

test('asks for confirmation before a guarded engine command', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'rc.preferences',
      JSON.stringify({ state: { confirmDestructive: true }, version: 2 }),
    );
  });
  await pairDevice(page);
  // ENGINES sits beside LDG GEAR on F/CTL.
  await page.goto('/aircraft/controls');

  const master = page.getByRole('group', { name: 'Engine 1 master' });
  await expect(master.getByRole('button', { name: 'ON', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // The lever's lower half moves it to OFF.
  await master.getByRole('button', { name: 'Engine 1 master: off' }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog.getByText('ENG 1 MASTER OFF')).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  // Nothing was sent: the engine keeps running.
  await expect(master.getByRole('button', { name: 'ON', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('switches a light and reads the new position back', async ({ page }, testInfo) => {
  // One light per project: both projects run at once against the same mock aircraft.
  const light =
    testInfo.project.name === 'tablet-portrait' ? 'Runway turn-off lights' : 'Wing lights';
  await pairDevice(page);
  // The exterior lights are on the overhead's lower tab, as toggle levers.
  await page.goto('/overhead/press-lt');

  const control = page.getByRole('group', { name: light });
  const on = control.getByRole('button', { name: 'ON', exact: true });
  const target = (await on.getAttribute('aria-pressed')) === 'true' ? 'OFF' : 'ON';
  // A tap on the lever's upper half moves it up (to ON), on its lower half down (to OFF).
  await page
    .getByRole('button', { name: `${light}: ${target === 'ON' ? 'move up' : 'move down'}` })
    .click();
  await expect(control.getByRole('button', { name: target, exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('status', { name: `${light}: CONFIRMED` })).toBeVisible();
});
