import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CommandStatus } from '../components/CommandStatus';
import type { ControlLifecycle } from '../models/command-lifecycle';

const at = (
  status: ControlLifecycle['status'],
  detail: string | null = null,
): ControlLifecycle => ({
  status,
  detail,
});

function setup(lifecycle: ControlLifecycle) {
  const tree = (current: ControlLifecycle) => (
    <CommandStatus lifecycle={current} control="Altitude">
      <button type="button">ALT</button>
    </CommandStatus>
  );
  const view = render(tree(lifecycle));
  const frame = () => screen.getByRole('button', { name: 'ALT' }).parentElement?.className;
  const update = (next: ControlLifecycle) => {
    view.rerender(tree(next));
  };
  return { frame, update };
}

describe('CommandStatus', () => {
  it('announces each step but writes no text for a success', () => {
    const { update } = setup(at('pending'));
    expect(screen.getByRole('status').textContent).toBe('Altitude: SENDING…');
    update(at('confirmed'));
    expect(screen.getByRole('status').textContent).toBe('Altitude: CONFIRMED');
    expect(screen.queryByText('CONFIRMED')).toBeNull();
  });

  it('glows when a pending command is confirmed, not for an old confirmation', () => {
    const { frame, update } = setup(at('confirmed'));
    const settled = frame();
    update(at('pending'));
    update(at('confirmed'));
    expect(frame()).not.toBe(settled);
  });

  it('writes out a failure with its reason', () => {
    setup(at('rejected', 'Engine running'));
    expect(screen.getByText('REFUSED: Engine running')).toBeTruthy();
  });
});
