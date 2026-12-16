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

/**
 * The readouts follow the server's flight phase, and the e2e mock flies a ground loop: left alone,
 * the card shows the ground set (GS, HDG, PARK BRK…) once the phase arrives, and the flight set
 * (with the altitude) only in the moment before. Each test pins the phase it measures, in the REST
 * answer and in every `checklist` push, so what it sees never depends on timing.
 */
async function pinPhase(page: Page, phase: string): Promise<void> {
  await page.route('**/api/v1/checklists/session', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: withPhase(await response.json(), phase) });
  });
  await page.routeWebSocket(/\/ws(\?|$)/, (ws) => {
    const server = ws.connectToServer();
    ws.onMessage((message) => {
      server.send(message);
    });
    server.onMessage((message) => {
      ws.send(typeof message === 'string' ? pinnedMessage(message, phase) : message);
    });
  });
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const withPhase = (session: unknown, phase: string): unknown =>
  isRecord(session) ? { ...session, phase } : session;

/** A server message with the checklist session's phase replaced; any other message unchanged. */
function pinnedMessage(text: string, phase: string): string {
  const message: unknown = JSON.parse(text);
  if (!isRecord(message) || message.channel !== 'checklist') return text;
  return JSON.stringify({ ...message, payload: withPhase(message.payload, phase) });
}

// The app keeps polling the checklist session: a request can still be inside `route.fetch()` when
// a test ends, and Playwright then fails the run with "route.fetch: Test ended" (CI run #330).
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

for (const { phase, set, first } of [
  { phase: 'cruise', set: 'flight', first: 'Altitude' },
  { phase: 'taxiOut', set: 'ground', first: 'Ground speed' },
]) {
  test(`the ${set} readouts never overlap, whatever the window width`, async ({ page }) => {
    await pinPhase(page, phase);
    await pairDevice(page);
    await expect(page.getByRole('group', { name: new RegExp(`^${first}, `) })).toBeVisible();
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      expect(await spilling(page, WIDEST), `${String(width)} px`).toEqual([]);
    }
  });
}
