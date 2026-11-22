/**
 * Old URLs (four workspaces, before docs/architecture/17-pilot-ux-redesign.md) → new URLs, so
 * bookmarks and pinned tablet home-screen links keep working. `null`: not a legacy URL.
 */
const FLIGHT_DECK: Readonly<Record<string, string>> = {
  '': '/flight/fcu',
  fcu: '/flight/fcu',
  efis: '/flight/efis',
  radios: '/flight/radio',
  controls: '/aircraft/controls',
  overhead: '/aircraft/overhead',
  engines: '/aircraft/engines',
  lighting: '/aircraft/lighting',
  cabin: '/aircraft/lighting',
  ground: '/aircraft/controls',
  status: '/settings/diagnostics',
};

const NAVIGATION: Readonly<Record<string, string>> = {
  '': '/flight/map',
  map: '/flight/map',
  plan: '/flight/plan',
  vnav: '/flight/vnav',
  taxi: '/airport/taxi',
};

export function legacyRedirect(pathname: string): string | null {
  const [, workspace = '', page = '', ...rest] = pathname.split('/');
  switch (workspace) {
    case 'flight-deck':
      return FLIGHT_DECK[page] ?? '/flight/fcu';
    case 'navigation':
      return NAVIGATION[page] ?? '/flight/map';
    case 'operations': {
      if (page === '' || page === 'modules') return '/ops/checklists';
      return ['/ops', page, ...rest].join('/');
    }
    case 'settings':
      return page === '' ? '/settings/preferences' : null;
    case 'aircraft':
      // The brakes have their cards on the flight controls page, the cabin's on the lights page.
      if (page === 'brakes') return '/aircraft/controls';
      return page === 'cabin' ? '/aircraft/lighting' : null;
    default:
      return null;
  }
}
