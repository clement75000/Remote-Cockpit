import type { ReactNode } from 'react';
import { useFitHeight } from '../hooks/use-fit-height';

export interface FitHeightProps {
  readonly children: ReactNode;
}

/**
 * Shrinks a one-screen page so it fits without a vertical scrollbar on short screens (a 14"
 * 1080p laptop at 125 % scaling leaves ~540 px), down to 70 %; below that it scrolls as before.
 * The hook sets the zoom on the element itself; `data-fit-scale` reports it.
 */
export function FitHeight({ children }: FitHeightProps) {
  const { ref, scale } = useFitHeight<HTMLDivElement>();
  return (
    <div ref={ref} data-fit-scale={scale}>
      {children}
    </div>
  );
}
