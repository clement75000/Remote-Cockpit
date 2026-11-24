import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FluentProvider } from '@fluentui/react-components';
import { getTheme } from '@remote-cockpit/ui';
import { AboutPage } from '../components/AboutPage';
import { KOFI_URL, PROJECT_URL } from '../models/links';

const renderAbout = () =>
  render(
    <FluentProvider theme={getTheme('dark')}>
      <AboutPage />
    </FluentProvider>,
  );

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
    expect(screen.getByText(/no paid version/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Source code on GitHub' }).getAttribute('href')).toBe(
      PROJECT_URL,
    );
  });
});
