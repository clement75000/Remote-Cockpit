import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { FluentProvider } from '@fluentui/react-components';
import type { ReactElement } from 'react';
import { AnnunciatorButton } from './components/AnnunciatorButton';
import { StatusLight } from './components/StatusLight';
import { ValueReadout } from './components/ValueReadout';
import { SwitchSelector } from './components/SwitchSelector';
import { getTheme } from './theme/themes';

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

describe('AnnunciatorButton with read-back', () => {
  it('keeps showing the real state while a command is pending or failed', () => {
    renderWithTheme(
      <>
        <AnnunciatorButton label="AP1" state="pending" lit onPress={vi.fn()} />
        <AnnunciatorButton label="AP2" state="failed" lit={false} onPress={vi.fn()} />
      </>,
    );
    const ap1 = screen.getByRole('button', { name: 'AP1, engaged, pending confirmation' });
    expect(ap1.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'AP2, off, command not confirmed' })).toBeDefined();
  });
});

describe('SwitchSelector', () => {
  const options = [
    { value: 'off', label: 'OFF' },
    { value: 'auto', label: 'AUTO' },
    { value: 'on', label: 'ON' },
  ] as const;

  it('shows the read-back position as pressed and reports taps', () => {
    const onSelect = vi.fn();
    renderWithTheme(
      <SwitchSelector
        label="STROBE"
        accessibleLabel="Strobe lights"
        options={options}
        value="auto"
        onSelect={onSelect}
        state="pending"
      />,
    );
    const group = screen.getByRole('group', { name: 'Strobe lights' });
    expect(group.getAttribute('aria-busy')).toBe('true');
    expect(screen.getByRole('button', { name: 'AUTO' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'ON' }).getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'ON' }));
    expect(onSelect).toHaveBeenCalledWith('on');
  });

  it('presses nothing while the position is unknown and can be disabled', () => {
    const onSelect = vi.fn();
    renderWithTheme(
      <SwitchSelector label="BEACON" options={options} value={null} onSelect={onSelect} disabled />,
    );
    for (const button of screen.getAllByRole('button')) {
      expect(button.getAttribute('aria-pressed')).toBe('false');
      fireEvent.click(button);
    }
    expect(onSelect).not.toHaveBeenCalled();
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
