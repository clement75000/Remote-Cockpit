import { describe, expect, it } from 'vitest';
import { OVERHEAD_PAGES } from './overhead-tabs';

describe('OVERHEAD_PAGES', () => {
  it('lists the overhead groups in overhead order, with unique paths', () => {
    expect(OVERHEAD_PAGES.map((page) => page.label)).toEqual(['FIRE/FUEL', 'ELEC/AIR', 'PRESS/LT']);
    expect(new Set(OVERHEAD_PAGES.map((page) => page.path)).size).toBe(OVERHEAD_PAGES.length);
  });

  it('gates every page on at least one capability', () => {
    for (const page of OVERHEAD_PAGES) expect(page.needs.length).toBeGreaterThan(0);
  });
});
