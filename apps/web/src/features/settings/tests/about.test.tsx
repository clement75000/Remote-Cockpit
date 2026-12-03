import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { FluentProvider } from '@fluentui/react-components';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { getTheme } from '@remote-cockpit/ui';
import type { HealthResponse } from '@remote-cockpit/shared';
import { queryKeys } from '../../../shared/api/query-keys';
import { AboutPage } from '../components/AboutPage';
import { KOFI_URL, LICENSES_URL, PROJECT_URL } from '../models/links';

const health: HealthResponse = {
  status: 'ok',
  version: '0.1.0',
  commit: 'abc1234',
  uptimeSeconds: 1,
  simulator: {
    provider: 'none',
    connection: 'disconnected',
    transports: {},
    simulatorVersion: null,
  },
};

const renderAbout = () => {
  const queryClient = new QueryClient();
  queryClient.setQueryData(queryKeys.health(), health);
  return render(
    <QueryClientProvider client={queryClient}>
      <FluentProvider theme={getTheme('dark')}>
        <MemoryRouter initialEntries={['/settings/about']}>
          <Routes>
            <Route path="/settings/about" element={<AboutPage />} />
            <Route path="/settings/report" element={<p>report page</p>} />
          </Routes>
        </MemoryRouter>
      </FluentProvider>
    </QueryClientProvider>,
  );
};

describe('Settings › About', () => {
  it('links to Ko-fi in a new tab, without giving the page access to this one', () => {
    renderAbout();
    const kofi = screen.getByRole('link', { name: /support remote cockpit on ko-fi/i });
    expect(kofi.getAttribute('href')).toBe(KOFI_URL);
    expect(kofi.getAttribute('target')).toBe('_blank');
    expect(kofi.getAttribute('rel')).toBe('noopener noreferrer');
    expect(new URL(KOFI_URL).hostname).toBe('ko-fi.com');
  });

  it('says the app is free and links to the source', () => {
    renderAbout();
    expect(screen.getByText(/GNU GPL v3\.0/)).toBeTruthy();
    expect(screen.getByText(/no paid version/i)).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Licences of included software' }).getAttribute('href'),
    ).toBe(LICENSES_URL);
    expect(screen.getByRole('link', { name: 'Source code on GitHub' }).getAttribute('href')).toBe(
      PROJECT_URL,
    );
  });

  it('shows the versions that run, for bug reports', () => {
    renderAbout();
    expect(screen.getByText(/0\.1\.0 \(server abc1234\) · app dev/)).toBeTruthy();
  });

  it('leads to Report a problem', () => {
    renderAbout();
    fireEvent.click(screen.getByRole('button', { name: 'Report a problem' }));
    expect(screen.getByText('report page')).toBeTruthy();
  });
});
