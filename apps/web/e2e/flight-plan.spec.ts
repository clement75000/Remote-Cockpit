import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { pairDevice } from './fixtures';

const PLAN_FILE = fileURLToPath(new URL('./fixtures/lfpg-lfpo.pln', import.meta.url));
/** One elevation tile (terrarium encoding): 500 m everywhere. */
const TERRAIN_TILE = fileURLToPath(new URL('./fixtures/terrain-500m.png', import.meta.url));

/**
 * Terrain without the public tiles: the server offers a source that only this page can answer.
 * Returns how many tiles were requested so far.
 */
async function serveTerrain(page: Page): Promise<() => number> {
  let requested = 0;
  await page.route('**/api/v1/map/sources', (route) =>
    route.fulfill({
      json: {
        sources: [],
        terrain: {
          id: 'e2e',
          name: 'E2E terrain',
          kind: 'raster-dem',
          encoding: 'terrarium',
          tiles: ['https://terrain.test/{z}/{x}/{y}.png'],
          tileSize: 256,
          minZoom: 0,
          maxZoom: 12,
          attribution: 'E2E terrain',
        },
      },
    }),
  );
  await page.route('https://terrain.test/**', (route) => {
    requested += 1;
    return route.fulfill({
      path: TERRAIN_TILE,
      headers: { 'access-control-allow-origin': '*' },
    });
  });
  return () => requested;
}

/**
 * Flight plan end to end (Phase 5): load an MSFS .pln file, read it like the F-PLN page, and see
 * the server's sequencing (the mock aircraft is on the ground at LFPG: first leg active) on the
 * table and the map, and its computed vertical profile (VNAV, Phase 6). Clearing the plan removes
 * it everywhere.
 */
test('loads an MSFS flight plan and shows its active leg', async ({ page }, testInfo) => {
  // The active plan is server-wide state: running this in both layouts at once would let one
  // run clear the plan under the other. The panel layout is covered by component tests.
  test.skip(testInfo.project.name !== 'tablet-landscape', 'server-wide plan: one layout only');
  const terrainTiles = await serveTerrain(page);
  await pairDevice(page);
  await page.getByTitle('Flight', { exact: true }).click();
  await page
    .getByRole('navigation', { name: 'Flight pages' })
    .getByRole('link', { name: 'F-PLN' })
    .click();
  const panel = page.locator('[aria-labelledby="flight-plan-title"]');
  const clear = panel.getByRole('button', { name: 'Clear plan' });
  // Start clean: the plan is shared by every device, an earlier test may have loaded one.
  if (await clear.isVisible()) await clear.click();

  await panel.getByLabel('MSFS flight plan file').setInputFiles(PLAN_FILE);
  await expect(panel.getByText('LFPG/27L → LFPO')).toBeVisible();
  await expect(panel.getByText('SID MOCK1A', { exact: true })).toBeVisible();

  const table = panel.getByRole('table', { name: 'Flight plan legs' });
  await expect(table.getByText('SID MOCK1A · LFPG/27L')).toBeVisible(); // procedure header row
  await expect(table.getByRole('row')).toHaveCount(5); // header + SID header + PG276, RBT, LFPO
  // The server sequences on every aircraft sample and pushes the active leg at 1 Hz.
  await expect(table.locator('tr[aria-current="step"]')).toContainText('PG276', {
    timeout: 10_000,
  });

  // The map page shows the plan's next waypoint.
  await page
    .getByRole('navigation', { name: 'Flight pages' })
    .getByRole('link', { name: 'MAP' })
    .click();
  const map = page.getByRole('region', { name: 'Moving map' });
  await expect(map.getByRole('group', { name: 'Next waypoint, PG276' })).toBeVisible();
  await expect(
    map.getByRole('group', { name: /^Distance to next waypoint, \d+\.\d nautical miles$/ }),
  ).toBeVisible();

  expect(terrainTiles()).toBe(0);

  // VNAV (Phase 6): the computed profile of this plan, labelled advisory, on its own page.
  await page
    .getByRole('navigation', { name: 'Flight pages' })
    .getByRole('link', { name: 'VNAV' })
    .click();
  const vnav = page.locator('[aria-labelledby="vnav-title"]');
  await expect(vnav.getByText('ADVISORY')).toBeVisible();
  await expect(
    vnav.getByRole('img', { name: /Computed vertical profile, advisory/ }),
  ).toBeVisible();
  const points = vnav.getByRole('table', { name: 'Vertical profile points and constraints' });
  for (const point of ['T/C', 'T/D', 'BOD'])
    await expect(points.getByRole('cell', { name: point, exact: true })).toBeVisible();
  // The mock aircraft is on the ground at LFPG: before departure, no descent advice.
  await expect(vnav.getByRole('status')).toContainText('PREFLIGHT', { timeout: 10_000 });

  // The same path over the map in 3D: loaded on demand, seen three ways, remembered.
  const chart = vnav.getByRole('img', { name: /Computed vertical profile, advisory/ });
  await vnav.getByRole('button', { name: '3D' }).click();
  const path3d = vnav.getByRole('region', { name: 'Vertical path in 3D' });
  await expect(path3d.getByTestId('path-3d-overlay')).toBeAttached({ timeout: 20_000 });
  await expect(chart).toBeHidden();
  await expect(path3d.getByText(/^VERT ×\d+$/)).toBeVisible();
  await expect(path3d.getByText('ADVISORY', { exact: true })).toBeVisible();
  await expect(points).toBeVisible();
  const view = (name: string) => path3d.getByRole('button', { name });
  await expect(view('Behind the aircraft')).toHaveAttribute('aria-pressed', 'true');
  await view('Side view of the path').press('Enter');
  await expect(view('Side view of the path')).toHaveAttribute('aria-pressed', 'true');
  await expect(view('Behind the aircraft')).toHaveAttribute('aria-pressed', 'false');
  // The terrain is there from the start, on this page only, and never without its warning.
  const terrain = path3d.getByRole('button', { name: 'Terrain', exact: true });
  const notForClearance = path3d.getByText('TERRAIN NOT FOR CLEARANCE');
  await expect(terrain).toHaveAttribute('aria-pressed', 'true');
  await expect(notForClearance).toBeVisible();
  await expect.poll(terrainTiles).toBeGreaterThan(0);
  await terrain.press('Enter');
  await expect(terrain).toHaveAttribute('aria-pressed', 'false');
  await expect(notForClearance).toBeHidden();
  await expect(view('Side view of the path')).toHaveAttribute('aria-pressed', 'true');
  // Off is remembered, and loads nothing.
  await page.reload();
  const requested = terrainTiles();
  await expect(path3d.getByTestId('path-3d-overlay')).toBeAttached({ timeout: 20_000 });
  await expect(terrain).toHaveAttribute('aria-pressed', 'false');
  await view('Top view').click();
  expect(terrainTiles()).toBe(requested);
  await vnav.getByRole('button', { name: 'PROFILE' }).click();
  await expect(chart).toBeVisible();
  await expect(path3d).toBeHidden();

  await page
    .getByRole('navigation', { name: 'Flight pages' })
    .getByRole('link', { name: 'F-PLN' })
    .click();
  await clear.click();
  await expect(panel.getByText(/No flight plan/)).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Flight pages' })
    .getByRole('link', { name: 'MAP' })
    .click();
  await expect(map.getByRole('group', { name: /Next waypoint/ })).toBeHidden();
});
