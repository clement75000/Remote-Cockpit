import { expect, test, type Page } from '@playwright/test';
import { pairDevice } from './fixtures';

/**
 * Home › AIRCRAFT STATE (issue #99): no readout spills into the next one at any window width.
 * The mock aircraft is parked, so its figures are short; the widest values the formatters produce
 * in flight (altitude with its trend arrow, a signed vertical speed) are written into the cells
 * before measuring.
 */
const WIDEST: Record<string, string> = {
  Altitude: '39,000 ▲',
  'Vertical speed': '-6,000',
};

// Each test sets its own viewport, so none is tagged `@layout`: they run in one project only.
const WIDTHS = [360, 480, 600, 768, 900, 1024, 1280, 1500, 1912];

/** Readouts whose value is wider than their own cell, described. */
function spilling(page: Page, widest: Record<string, string>): Promise<string[]> {
  return page.evaluate((values) => {
    const card = document.querySelector('[aria-labelledby="home-state-title"]') ?? document;
    return Array.from(card.querySelectorAll('[role="group"][aria-label]')).flatMap((group) => {
      const name = (group.getAttribute('aria-label') ?? '').split(',')[0] ?? '';
      const value = group.lastElementChild;
      if (!(value instanceof HTMLElement)) return [];
      const text = values[name];
      if (text !== undefined) value.textContent = text;
      const range = document.createRange();
      range.selectNodeContents(value);
      const right = range.getBoundingClientRect().right;
      const edge = group.getBoundingClientRect().right + 0.5;
      return right > edge ? [`${name} "${value.textContent ?? ''}"`] : [];
    });
  }, widest);
}

test('the aircraft state readouts never overlap, whatever the window width', async ({ page }) => {
  await pairDevice(page);
  await expect(page.getByRole('group', { name: /^Altitude, / })).toBeVisible();
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    expect(await spilling(page, WIDEST), `${String(width)} px`).toEqual([]);
  }
});
