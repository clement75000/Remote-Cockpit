import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { FluentProvider } from '@fluentui/react-components';
import type { ReactElement } from 'react';
import { AnnunciatorButton } from './components/AnnunciatorButton';
import { StatusLight } from './components/StatusLight';
import { ValueReadout } from './components/ValueReadout';
import { SwitchSelector } from './components/SwitchSelector';
import { RotarySelector } from './components/RotarySelector';
import { getTheme } from './theme/themes';
import { DENSITY_CSS, isDensity, touchTarget } from './theme/sizing';
import { BottomSheet } from './components/BottomSheet';
import { ProgressSegments } from './components/ProgressSegments';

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

describe('AnnunciatorButton armed', () => {
  it('tells armed from engaged in name, legend and bar', () => {
    renderWithTheme(
      <>
        <AnnunciatorButton
          label="A/THR"
          accessibleName="Autothrust"
          state="on"
          lit
          armed
          legend="ARMED"
          size="critical"
          onPress={vi.fn()}
        />
        <AnnunciatorButton label="AP1" state="pending" lit armed onPress={vi.fn()} />
        <AnnunciatorButton label="LOC" state="on" armed onPress={vi.fn()} />
      </>,
    );
    const athr = screen.getByRole('button', { name: 'Autothrust, armed' });
    expect(athr.textContent).toContain('ARMED');
    expect(screen.getByRole('button', { name: 'AP1, armed, pending confirmation' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'LOC, armed' })).toBeDefined();
    const [armedBar, , locBar] = screen.getAllByTestId('annunciator-bar');
    const { container } = renderWithTheme(
      <AnnunciatorButton label="X" state="on" onPress={vi.fn()} />,
    );
    const engagedBar = container.querySelector('[data-testid="annunciator-bar"]');
    expect(armedBar?.className).toBe(locBar?.className);
    expect(armedBar?.className).not.toBe(engagedBar?.className);
  });
});

describe('density', () => {
  it('declares the touch targets per density, comfortable by default', () => {
    expect(DENSITY_CSS).toContain(':root{--rc-target-minimum:44px;--rc-target-standard:56px');
    expect(DENSITY_CSS).toContain(':root[data-density="cockpit"]');
    expect(touchTarget.critical).toBe('var(--rc-target-critical, 72px)');
    expect(isDensity('compact')).toBe(true);
    expect(isDensity('huge')).toBe(false);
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

describe('BottomSheet', () => {
  it('steps through peek, half and full from its handle', () => {
    renderWithTheme(
      <BottomSheet title="TAXI" summary="A A1 · 1.2 km">
        <p>Panel</p>
      </BottomSheet>,
    );
    const handle = screen.getByRole('button', { name: 'TAXI: expand' });
    expect(handle.textContent).toContain('A A1 · 1.2 km');
    expect(screen.queryByText('Panel')).toBeNull();
    fireEvent.click(handle);
    expect(screen.getByText('Panel')).toBeDefined();
    expect(handle.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(handle);
    fireEvent.click(screen.getByRole('button', { name: 'TAXI: collapse' }));
    expect(screen.queryByText('Panel')).toBeNull();
  });
});

describe('ProgressSegments and caution readouts', () => {
  it('counts done and skipped lines and speaks a caution', () => {
    renderWithTheme(
      <>
        <ProgressSegments label="P" segments={['done', 'skipped', 'current', 'pending']} />
        <ValueReadout label="GS" accessibleLabel="Ground speed" value="35" caution />
      </>,
    );
    const bar = screen.getByRole('progressbar', { name: 'P' });
    expect(bar.getAttribute('aria-valuetext')).toBe('2 of 4');
    expect(screen.getByRole('group', { name: 'Ground speed, 35, caution' }).textContent).toContain(
      '⚠',
    );
  });
});

describe('RotarySelector', () => {
  const options = [
    { value: 'off', label: 'OFF' },
    { value: 'nav', label: 'NAV' },
    { value: 'att', label: 'ATT' },
  ] as const;

  it('checks the read-back position and selects by legend, knob tap and arrow keys', () => {
    const onSelect = vi.fn();
    renderWithTheme(
      <RotarySelector
        label="IR 1"
        accessibleLabel="ADIRS 1"
        options={options}
        value="att"
        onSelect={onSelect}
        protectFirst
      />,
    );
    expect(screen.getByRole('radiogroup', { name: 'ADIRS 1' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'ATT' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: 'OFF' }));
    expect(onSelect).toHaveBeenLastCalledWith('off');
    const knob = screen.getByTestId('rotary-knob');
    knob.setPointerCapture = vi.fn();
    fireEvent.pointerDown(knob, { pointerId: 1, clientX: 0, clientY: 0 });
    fireEvent.pointerUp(knob, { pointerId: 1, clientX: 0, clientY: 0 });
    expect(onSelect).toHaveBeenLastCalledWith('nav');
    fireEvent.keyDown(screen.getByRole('radio', { name: 'ATT' }), { key: 'ArrowLeft' });
    expect(onSelect).toHaveBeenCalledTimes(3);
  });

  it('marks a pending target and ignores input when disabled', () => {
    const onSelect = vi.fn();
    const { rerender } = renderWithTheme(
      <RotarySelector label="IR 2" options={options} value={null} onSelect={onSelect} />,
    );
    fireEvent.click(screen.getByRole('radio', { name: 'NAV' }));
    expect(onSelect).toHaveBeenCalledWith('nav');
    rerender(
      <RotarySelector
        label="IR 2"
        options={options}
        value={null}
        onSelect={onSelect}
        state="pending"
        disabled
      />,
    );
    expect(screen.getByRole('radiogroup').getAttribute('aria-busy')).toBe('true');
    expect(
      screen.getAllByRole('radio').every((radio) => radio.getAttribute('aria-checked') === 'false'),
    ).toBe(true);
  });
});
