import { describe, expect, it } from 'vitest';
import { MAX_PAGES_PER_SECTION, SECTION_IDS, sectionOf } from '../../shared/sections';
import { useLayoutStore } from '../../shared/state/layout-store';
import { isTypingTarget, shortcutAction } from '../shell/use-global-shortcuts';
import { legacyRedirect } from './legacy-redirects';
import { pageUrl, pageVisibleFor, resumePath } from './section-model';
import { SECTIONS, SETTINGS } from './sections';

describe('section table', () => {
  it('holds the seven sections in rail order, each with at most six pages', () => {
    expect(SECTIONS.map((section) => section.id)).toEqual([...SECTION_IDS]);
    for (const section of [...SECTIONS, SETTINGS]) {
      expect(section.pages.length).toBeLessThanOrEqual(MAX_PAGES_PER_SECTION);
      const paths = section.pages.map((page) => page.path);
      expect(new Set(paths).size).toBe(paths.length);
      for (const page of section.pages) expect(page.key.length).toBeLessThanOrEqual(9);
    }
  });

  it('builds page URLs and gates pages by capability', () => {
    const [home, flight] = SECTIONS;
    expect(home && pageUrl(home, { path: '' })).toBe('/');
    expect(flight && pageUrl(flight, { path: 'fcu' })).toBe('/flight/fcu');
    expect(pageVisibleFor({ needs: [] }, () => false)).toBe(true);
    expect(pageVisibleFor({ needs: ['fcu', 'efis'] }, (c) => c === 'efis')).toBe(true);
    expect(pageVisibleFor({ needs: ['fcu'] }, () => false)).toBe(false);
  });

  it('knows the section of a path', () => {
    expect(sectionOf('/')).toBe('home');
    expect(sectionOf('/flight/fcu')).toBe('flight');
    expect(sectionOf('/settings/preferences')).toBeNull();
    expect(sectionOf('/home')).toBeNull();
  });
});

describe('legacy redirects', () => {
  it.each([
    ['/flight-deck', '/flight/fcu'],
    ['/flight-deck/radios', '/flight/radio'],
    ['/flight-deck/ground', '/aircraft/controls'],
    ['/aircraft/brakes', '/aircraft/controls'],
    ['/flight-deck/status', '/settings/diagnostics'],
    ['/flight-deck/nope', '/flight/fcu'],
    ['/navigation', '/flight/map'],
    ['/navigation/taxi', '/airport/taxi'],
    ['/navigation/vnav', '/flight/vnav'],
    ['/navigation/x', '/flight/map'],
    ['/operations', '/ops/checklists'],
    ['/operations/modules', '/ops/checklists'],
    ['/operations/checklists/before-start', '/ops/checklists/before-start'],
    ['/operations/performance/landing', '/ops/performance/landing'],
    ['/settings', '/settings/preferences'],
  ])('%s → %s', (from, to) => {
    expect(legacyRedirect(from)).toBe(to);
  });

  it('leaves other paths alone', () => {
    expect(legacyRedirect('/flight/fcu')).toBeNull();
    expect(legacyRedirect('/settings/diagnostics')).toBeNull();
  });
});

describe('keyboard shortcuts', () => {
  const key = (overrides: Partial<KeyboardEvent>) => ({
    altKey: true,
    ctrlKey: false,
    metaKey: false,
    key: '',
    code: '',
    ...overrides,
  });

  it('maps Alt+F to full screen', () => {
    expect(shortcutAction(key({ code: 'KeyF' }))).toEqual({ kind: 'fullscreen' });
    expect(shortcutAction(key({ code: 'KeyF', altKey: false }))).toBeNull();
  });

  it('maps Alt+digits to sections and Alt+arrows to pages', () => {
    expect(shortcutAction(key({ code: 'Digit0' }))).toEqual({ kind: 'section', index: 0 });
    expect(shortcutAction(key({ code: 'Digit5' }))).toEqual({ kind: 'section', index: 5 });
    expect(shortcutAction(key({ code: 'Digit7' }))).toEqual({ kind: 'section', index: 7 });
    expect(shortcutAction(key({ code: 'Digit8' }))).toBeNull();
    expect(shortcutAction(key({ key: 'ArrowLeft' }))).toEqual({ kind: 'page', step: -1 });
    expect(shortcutAction(key({ key: 'ArrowRight' }))).toEqual({ kind: 'page', step: 1 });
    expect(shortcutAction(key({ code: 'Digit1', altKey: false }))).toBeNull();
    expect(shortcutAction(key({ code: 'Digit1', ctrlKey: true }))).toBeNull();
    expect(shortcutAction(key({ key: 'x' }))).toBeNull();
  });

  it('never acts while the pilot types', () => {
    expect(isTypingTarget(document.createElement('input'))).toBe(true);
    expect(isTypingTarget(document.createElement('textarea'))).toBe(true);
    expect(isTypingTarget(document.createElement('button'))).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});

describe('layout store', () => {
  it('remembers pages per section and drops stale persisted values', async () => {
    useLayoutStore.getState().rememberPage('flight', '/flight/vnav');
    expect(useLayoutStore.getState()).toMatchObject({
      lastPageBySection: { flight: '/flight/vnav' },
      lastPage: '/flight/vnav',
    });
    localStorage.setItem(
      'rc.layout',
      JSON.stringify({
        state: {
          lastWorkspace: 'navigation',
          lastPageBySection: { flight: '/ops/checklists', ops: '/ops/weather', bogus: '/x' },
          lastPage: '/nowhere',
          pinned: '/ops/checklists',
        },
        version: 2,
      }),
    );
    await useLayoutStore.persist.rehydrate();
    expect(useLayoutStore.getState()).toMatchObject({
      lastPageBySection: { ops: '/ops/weather' },
      lastPage: null,
      pinned: '/ops/checklists',
    });
  });
});

describe('resumePath', () => {
  const aircraft = { id: 'aircraft' as const, pages: [{ path: 'engines' }, { path: 'controls' }] };
  it('reopens a remembered page only while it still belongs to the section', () => {
    expect(resumePath(aircraft, '/aircraft/controls', '/aircraft')).toBe('/aircraft/controls');
    expect(resumePath(aircraft, '/aircraft/engines/apu', '/aircraft')).toBe(
      '/aircraft/engines/apu',
    );
    // The overhead moved to its own section: an old remembered link must not hijack ACFT.
    expect(resumePath(aircraft, '/aircraft/overhead', '/aircraft')).toBe('/aircraft');
    expect(resumePath(aircraft, undefined, '/aircraft')).toBe('/aircraft');
  });
});
