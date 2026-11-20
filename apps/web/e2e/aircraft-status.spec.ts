import { expect, test } from '@playwright/test';
import { pairDevice } from './fixtures';

test('streams live aircraft data from the simulator (mock A32NX)', async ({ page }) => {
  await pairDevice(page);
  await expect(page.getByText('Sim connected (mock)')).toBeVisible();
  await expect(page.getByText('A32NX', { exact: true })).toBeVisible();

  const altitude = page.getByRole('group', { name: /^Altitude, \d/ });
  await expect(altitude).toBeVisible();
  await expect(page.getByLabel('Aircraft position')).toHaveText(/^N49°\d{2}\.\d{2}' E002°/);

  // Live: the ground speed readout keeps updating while the mock A32NX taxis.
  const groundSpeed = page.getByRole('group', { name: /^Ground speed, / });
  await expect(groundSpeed).toHaveAttribute('aria-label', /Ground speed, \d+ knots/);
  const first = await groundSpeed.getAttribute('aria-label');
  await expect(groundSpeed).not.toHaveAttribute('aria-label', first ?? '', { timeout: 15_000 });
});
