import { expect, test } from '@playwright/test';
import { pairDevice } from './fixtures';

/**
 * Phase 9: follow the pilot's VATSIM connection by CID, read the online ATC and the ATIS with the
 * live METAR. Runs against the Mock network (`RC_NETWORK=mock`), where CID 1000001 flies the
 * simulated aircraft.
 */
test('tracks the VATSIM CID and shows the ATC and ATIS of the flight', async ({ page }) => {
  await pairDevice(page);
  await page.getByTitle('Online').click();

  await page.getByRole('link', { name: 'Set your CID in Settings' }).click();
  await page.getByRole('button', { name: 'Pilot identity' }).click();
  await page.getByRole('textbox', { name: /VATSIM CID/ }).fill('1000001');
  await page.getByRole('button', { name: 'Save CID' }).click();
  await page.getByTitle('Online').click();
  const connection = page.getByRole('article', { name: 'Your VATSIM connection' });
  await expect(connection.getByText('AFR1234')).toBeVisible();
  await expect(
    page.getByRole('article', { name: 'Filed flight plan' }).getByText('LFPG → EGLL'),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: /VATSIM AFR1234/ })).toBeVisible();

  await page
    .getByRole('navigation', { name: 'Online pages' })
    .getByRole('link', { name: 'ATC' })
    .click();
  const lfpg = page.getByRole('article', { name: 'ATC at LFPG' });
  await expect(lfpg.getByText('LFPG_DEL')).toBeVisible();
  await expect(lfpg.getByText('121.805')).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'En-route control' }).getByText('LFFF_CTR'),
  ).toBeVisible();

  await page
    .getByRole('navigation', { name: 'Online pages' })
    .getByRole('link', { name: 'ATIS' })
    .click();
  const atis = page.getByRole('region', { name: 'ATIS and METAR LFPG' });
  await expect(atis.getByLabel('Information K')).toBeVisible();
  await expect(atis.getByRole('article', { name: 'METAR LFPG' })).toBeVisible();

  // The CID is remembered on this device.
  await page.reload();
  await page
    .getByRole('navigation', { name: 'Online pages' })
    .getByRole('link', { name: 'PILOT' })
    .click();
  await expect(
    page.getByRole('article', { name: 'Your VATSIM connection' }).getByText('AFR1234'),
  ).toBeVisible();
});
