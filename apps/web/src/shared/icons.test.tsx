import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FluentProvider } from '@fluentui/react-components';
import { getTheme } from '@remote-cockpit/ui';
import { SECTIONS, SETTINGS } from '../app/navigation/sections';
import { PANEL_ICONS, panelIcon } from '../features/flight-deck/components/ControlPanel';
import { IconHeading } from './components/IconHeading';
import { ICONS } from './icons';

describe('icons', () => {
  it('heads a card with a decorative icon tile and names it by its text only', () => {
    render(
      <FluentProvider theme={getTheme('dark')}>
        <IconHeading icon="checklist" id="t" variant="subtitle">
          CHECKLIST
        </IconHeading>
      </FluentProvider>,
    );
    const heading = screen.getByRole('heading', { level: 2, name: 'CHECKLIST' });
    const tile = heading.querySelector('[aria-hidden="true"]');
    expect(tile?.querySelector('svg')).not.toBeNull();
  });

  it('gives every page and every panel legend an icon', () => {
    for (const section of [...SECTIONS, SETTINGS])
      for (const page of section.pages) expect(ICONS[page.icon]).toBeDefined();
    for (const icon of Object.values(PANEL_ICONS)) expect(ICONS[icon]).toBeDefined();
    expect(panelIcon('ADIRS')).toBe('adirs');
    expect(panelIcon('EFIS CAPT')).toBe('efis');
    expect(panelIcon('COM 1')).toBe('radio');
    expect(panelIcon('NAV 2')).toBe('adirs');
    expect(panelIcon('SOMETHING NEW')).toBe('overhead');
  });

  it('keeps the page icons distinct within a section, so keys differ by shape', () => {
    for (const section of SECTIONS) {
      const icons = section.pages.map((page) => page.icon);
      expect(new Set(icons).size).toBe(icons.length);
    }
  });
});
