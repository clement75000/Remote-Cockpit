import { expect, test } from '@playwright/test';
import { pairDevice } from './fixtures';

test('streams live aircraft data from the simulator (mock A32NX)', async ({ page }) => {
  await pairDevice(page);
  await page.getByRole('navigation', { name: 'Flight Deck pages' }).getByText('STATUS').click();
  await expect(page.getByText('Sim connected (mock)')).toBeVisible();
  await expect(page.getByText('A32NX', { exact: true })).toBeVisible();

  const altitude = page.getByRole('group', { name: /^Altitude, \d/ });
  await expect(altitude).toBeVisible();
  await expect(page.getByLabel('Aircraft position')).toHaveText(/^N49°\d{2}\.\d{2}' E002°/);

  const groundSpeed = page.getByRole('group', { name: /^Ground speed, / });
  await expect(groundSpeed).toHaveAttribute('aria-label', /Ground speed, \d+ knots/);

  // Live: the position keeps updating. The mock never stands still for more than 10 s, and
  // 0.01' of latitude/longitude is ~18 m, so any 20 s window shows a change.
  const position = page.getByLabel('Aircraft position');
  const first = await position.textContent();
  await expect(position).not.toHaveText(first ?? '', { timeout: 20_000 });
});
