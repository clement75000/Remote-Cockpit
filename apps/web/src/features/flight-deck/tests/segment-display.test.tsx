import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SegmentDisplay, toCells } from '../components/SegmentDisplay';

describe('SegmentDisplay', () => {
  it('carries the decimal point on the digit before it', () => {
    expect(toCells('124.500')).toEqual([
      { lit: 'bc', point: false },
      { lit: 'abdeg', point: false },
      { lit: 'bcfg', point: true },
      { lit: 'acdfg', point: false },
      { lit: 'abcdef', point: false },
      { lit: 'abcdef', point: false },
    ]);
  });

  it('draws every segment of every digit, lit or not, and is hidden from screen readers', () => {
    const { container } = render(<SegmentDisplay text="7000" />);
    expect(container.querySelectorAll('polygon')).toHaveLength(4 * 7);
    expect(container.querySelector('circle')).toBeNull();
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
  });
});
