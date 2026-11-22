import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FlapsIndicator } from '../components/FlapsIndicator';
import { GearLegIndicator } from '../components/GearLegIndicator';

describe('live transit drawings', () => {
  it('turns the flap with the live surface, and shows the lever target while moving', () => {
    const { getByRole, container, rerender } = render(
      <FlapsIndicator surface={25} lever="3" moving />,
    );
    expect(
      getByRole('meter', { name: 'Flap surface position' }).getAttribute('aria-valuetext'),
    ).toBe('10 degrees');
    const paths = () => container.querySelectorAll('path');
    expect(paths()).toHaveLength(3); // wing, target outline, flap
    expect(paths()[2]?.getAttribute('style')).toContain('rotate(10deg)');
    rerender(<FlapsIndicator surface={50} lever="3" moving={false} />);
    expect(paths()).toHaveLength(2);
    expect(paths()[1]?.getAttribute('style')).toContain('rotate(20deg)');
  });

  it('swings a gear leg from stowed to down as it extends', () => {
    const { container, rerender } = render(<GearLegIndicator extension={0} position="up" />);
    const leg = () => container.querySelector('g')?.getAttribute('style') ?? '';
    expect(leg()).toContain('rotate(-90deg)');
    rerender(<GearLegIndicator extension={50} position="transit" />);
    expect(leg()).toContain('rotate(-45deg)');
    rerender(<GearLegIndicator extension={100} position="down" />);
    expect(leg()).toContain('rotate(0deg)');
  });
});
