import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { FluentProvider } from '@fluentui/react-components';
import { MemoryRouter } from 'react-router';
import type { ReactNode } from 'react';
import { getTheme } from '@remote-cockpit/ui';
import { Card, CardDensityContext, CardEmpty, CardLink } from './components/Card';

const wrap = (node: ReactNode) =>
  render(
    <FluentProvider theme={getTheme('dark')}>
      <MemoryRouter>{node}</MemoryRouter>
    </FluentProvider>,
  );

describe('Card', () => {
  it('is a region named by its heading, with its actions in the header', () => {
    wrap(
      <Card id="c1" icon="fuel" title="Fuel" titleStyle="sentence" actions={<button>kg</button>}>
        <p>body</p>
      </Card>,
    );
    const region = screen.getByRole('region', { name: 'Fuel' });
    expect(within(region).getByRole('heading', { level: 2, name: 'Fuel' })).toBeDefined();
    expect(within(region).getByRole('button', { name: 'kg' })).toBeDefined();
    expect(within(region).getByText('body')).toBeDefined();
  });

  it('renders as an article with an h3 when asked', () => {
    wrap(
      <Card as="article" headingLevel="h3" id="c2" icon="weather" title="Planned weather">
        <p>x</p>
      </Card>,
    );
    expect(screen.getByRole('article', { name: 'Planned weather' })).toBeDefined();
    expect(screen.getByRole('heading', { level: 3, name: 'Planned weather' })).toBeDefined();
  });

  it('keeps tags beside the title and can take a longer spoken name', () => {
    wrap(
      <Card
        as="article"
        id="c4"
        label="METAR LFPG"
        icon="weather"
        title="LFPG"
        titleStyle="ident"
        tags={<span>VFR</span>}
      >
        <p>x</p>
      </Card>,
    );
    const card = screen.getByRole('article', { name: 'METAR LFPG' });
    expect(
      within(card).getByRole('heading', { name: 'LFPG' }).nextElementSibling?.textContent,
    ).toBe('VFR');
  });

  it('writes STALE when its data stopped updating, not by colour alone', () => {
    const { rerender } = wrap(
      <Card id="c3" icon="aircraftState" title="AIRCRAFT STATE" status="stale">
        <p>x</p>
      </Card>,
    );
    expect(screen.getByText('⚠ STALE')).toBeDefined();
    rerender(
      <FluentProvider theme={getTheme('dark')}>
        <MemoryRouter>
          <Card id="c3" icon="aircraftState" title="AIRCRAFT STATE" status={null}>
            <p>x</p>
          </Card>
        </MemoryRouter>
      </FluentProvider>,
    );
    expect(screen.queryByText('⚠ STALE')).toBeNull();
  });

  it('takes the density of a page that must fit one screen over its own', () => {
    wrap(
      <>
        <Card id="d1" icon="fuel" title="ROOMY" density="comfortable">
          <p>x</p>
        </Card>
        <CardDensityContext.Provider value="compact">
          <Card id="d2" icon="fuel" title="DENSE" density="comfortable">
            <p>x</p>
          </Card>
        </CardDensityContext.Provider>
      </>,
    );
    const roomy = screen.getByRole('region', { name: 'ROOMY' }).className;
    const dense = screen.getByRole('region', { name: 'DENSE' }).className;
    expect(dense).not.toBe(roomy);
  });

  it('says when it is empty and offers the step that fills it', () => {
    wrap(
      <CardEmpty action={<CardLink to="/flight/plan">LOAD ›</CardLink>}>No flight plan.</CardEmpty>,
    );
    expect(screen.getByText('No flight plan.')).toBeDefined();
    expect(screen.getByRole('link', { name: 'LOAD ›' }).getAttribute('href')).toBe('/flight/plan');
  });

  it('gives a short link a spoken name', () => {
    wrap(
      <CardLink to="/flight/fcu" label="Open the FCU">
        FCU ›
      </CardLink>,
    );
    expect(screen.getByRole('link', { name: 'Open the FCU' })).toBeDefined();
  });
});
