import { expect, test, type Page } from '@playwright/test';
import { pairDevice } from './fixtures';

/**
 * No horizontal overflow on a phone (docs/architecture/17 §7): nothing in `main` crosses its
 * right edge unless it sits in a deliberate sideways scroller (tab strips, wide tables), and the
 * strip's Night and Settings keys stay on screen.
 */
const ROUTES = [
  '/',
  '/flight/fcu',
  '/flight/efis',
  '/flight/radio',
  '/flight/plan',
  '/flight/vnav',
  '/flight/map',
  '/overhead/adirs',
  '/overhead/elec-air',
  '/overhead/press-lt',
  '/aircraft/controls',
  '/airport/taxi',
  '/airport/info',
  '/airport/services',
  '/ops/checklists',
  '/ops/performance',
  '/ops/weight-balance',
  '/ops/ofp',
  '/ops/briefing',
  '/ops/weather',
  '/online/pilot',
  '/online/controllers',
  '/online/atis',
  '/online/traffic',
  '/online/atc-assistant',
  '/camera/views',
  '/settings/preferences',
  '/settings/connections',
  '/settings/diagnostics',
  '/settings/about',
];

// Each test sets its own viewport, so none is tagged `@layout`: they run in one project only.

const SIZES = [
  { name: 'phone portrait', width: 360, height: 740 },
  { name: 'phone landscape', width: 800, height: 375 },
];

/** Elements crossing `main`'s right edge outside a sideways scroller, described. */
function overflowing(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const main = document.querySelector('main');
    if (!main) return ['no main'];
    const edge = main.getBoundingClientRect().right + 1;
    const scrolls = (el: Element) => {
      for (let p = el.parentElement; p && p !== main; p = p.parentElement)
        if (['auto', 'scroll'].includes(getComputedStyle(p).overflowX)) return true;
      return false;
    };
    return Array.from(main.querySelectorAll('*'))
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.right > edge && !scrolls(el);
      })
      .slice(0, 5)
      .map((el) => `${el.tagName} "${(el.textContent ?? '').trim().slice(0, 30)}"`);
  });
}

/** Routes per test: small enough for the workers to share them, large enough to pair rarely. */
const CHUNK = 10;
const CHUNKS = Array.from({ length: Math.ceil(ROUTES.length / CHUNK) }, (_, i) =>
  ROUTES.slice(i * CHUNK, (i + 1) * CHUNK),
);

for (const size of SIZES) {
  for (const routes of CHUNKS) {
    test(`pages fit a ${size.name}: ${routes[0] ?? ''} …`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width: size.width, height: size.height });
      await pairDevice(page);
      for (const route of routes) {
        await page.goto(route);
        await expect(page.getByRole('heading', { level: 1 })).toBeAttached();
        // Late content (live data, the map) may still be arriving: retry until nothing overflows.
        await expect.poll(() => overflowing(page), { message: route }).toEqual([]);
        for (const name of ['Night theme', 'Settings', 'Section menu'])
          await expect(
            page.getByRole(name === 'Settings' ? 'link' : 'button', { name, exact: true }),
          ).toBeInViewport();
      }
    });
  }
}

test('the section rail hides and shows from the strip on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await pairDevice(page);
  const menu = page.getByRole('button', { name: 'Section menu' });
  await menu.click();
  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeHidden();
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeHidden();
  await menu.click();
  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible();
});
