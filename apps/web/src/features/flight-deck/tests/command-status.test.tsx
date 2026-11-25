import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CommandStatus, PROBLEM_VISIBLE_MS } from '../components/CommandStatus';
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

  it('writes a refusal for a few seconds, then hides it until the next one', () => {
    vi.useFakeTimers();
    try {
      const { update } = setup(at('rejected', 'No ground power unit is connected'));
      expect(screen.getByText(/^REFUSED/)).toBeDefined();
      act(() => {
        vi.advanceTimersByTime(PROBLEM_VISIBLE_MS);
      });
      expect(screen.queryByText(/^REFUSED/)).toBeNull();
      // The same refusal again, after a new command: written again.
      update(at('pending'));
      update(at('rejected', 'No ground power unit is connected'));
      expect(screen.getByText(/^REFUSED/)).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });
});
