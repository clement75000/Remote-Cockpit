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

  it('draws the FCU signs and letters, and a leading Mach point on a cell of its own', () => {
    expect(toCells('+15oo').map((cell) => cell.lit)).toEqual(['gx', 'bc', 'acdfg', 'cdeg', 'cdeg']);
    expect(toCells('Std').map((cell) => cell.lit)).toEqual(['acdfg', 'defg', 'bcdeg']);
    expect(toCells('.78')[0]).toEqual({ lit: '', point: true });
  });

  it('draws the FCU variant upright, with the plus stroke and no ghost of unlit segments', () => {
    const { container } = render(<SegmentDisplay variant="fcu" text="+1" />);
    // Seven segments per cell, plus the plus sign's vertical stroke.
    expect(container.querySelectorAll('polygon')).toHaveLength(2 * 7 + 1);
    expect(container.querySelector('g')?.getAttribute('transform')).toContain('skewX(0)');
  });
});
