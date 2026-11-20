import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { FluentProvider } from '@fluentui/react-components';
import type { ReactElement } from 'react';
import { AnnunciatorButton } from './components/AnnunciatorButton';
import { StatusLight } from './components/StatusLight';
import { ValueReadout } from './components/ValueReadout';
import { THEME_IDS, getTheme } from './theme/themes';

const renderWithTheme = (ui: ReactElement) =>
  render(<FluentProvider theme={getTheme('dark')}>{ui}</FluentProvider>);

describe('AnnunciatorButton', () => {
  it('exposes engaged state to assistive technology', () => {
    renderWithTheme(
      <AnnunciatorButton label="AP1" accessibleName="Autopilot 1" state="on" onPress={vi.fn()} />,
    );
    const button = screen.getByRole('button', { name: 'Autopilot 1, engaged' });
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.getAttribute('aria-busy')).toBe('false');
  });

  it('marks pending commands as busy and not pressed', () => {
    renderWithTheme(<AnnunciatorButton label="LOC" state="pending" onPress={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'LOC, pending confirmation' });
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.getAttribute('aria-pressed')).toBe('false');
  });

  it('calls onPress when tapped, but not when disabled', () => {
    const onPress = vi.fn();
    const { rerender } = renderWithTheme(
      <AnnunciatorButton label="APPR" state="off" onPress={onPress} />,
    );
    fireEvent.click(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalledOnce();

    rerender(
      <FluentProvider theme={getTheme('dark')}>
        <AnnunciatorButton label="APPR" state="off" onPress={onPress} disabled />
      </FluentProvider>,
    );
    fireEvent.click(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalledOnce();
  });

  it('describes failed and fault states in words, not only colour', () => {
    renderWithTheme(
      <>
        <AnnunciatorButton label="AP2" state="failed" onPress={vi.fn()} />
        <AnnunciatorButton label="EXPED" state="fault" onPress={vi.fn()} />
      </>,
    );
    expect(screen.getByRole('button', { name: 'AP2, command not confirmed' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'EXPED, fault' })).toBeDefined();
  });
});

describe('ValueReadout', () => {
  it('shows the value with its unit and a spoken description', () => {
    renderWithTheme(
      <ValueReadout
        label="ALT"
        value="23 450"
        unit="ft"
        accessibleLabel="Altitude"
        accessibleUnit="feet"
      />,
    );
    const group = screen.getByRole('group', { name: 'Altitude, 23 450 feet' });
    expect(group.textContent).toBe('ALT23 450ft');
  });

  it('replaces missing or stale values with dashes', () => {
    renderWithTheme(
      <>
        <ValueReadout label="GS" value={null} unit="kt" />
        <ValueReadout label="IAS" value="250" unit="kt" stale />
      </>,
    );
    expect(screen.getByRole('group', { name: 'GS, not available' }).textContent).toBe('GS---');
    expect(screen.getByRole('group', { name: 'IAS, not available' }).textContent).toBe('IAS---');
  });
});

describe('StatusLight', () => {
  it('renders its label alongside the tone', () => {
    renderWithTheme(<StatusLight tone="caution" label="Degraded" />);
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('Degraded');
    expect(status.getAttribute('data-tone')).toBe('caution');
  });
});

describe('themes', () => {
  it('provides aviation tokens for every theme', () => {
    for (const id of THEME_IDS) {
      const theme = getTheme(id);
      expect(theme.avNormal).toMatch(/^#[0-9A-F]{6}$/i);
      expect(theme.colorNeutralBackground1).toBeTruthy();
    }
  });

  it('uses a near-black background for night mode', () => {
    expect(getTheme('night').colorNeutralBackground1).toBe('#0A0605');
  });
});
