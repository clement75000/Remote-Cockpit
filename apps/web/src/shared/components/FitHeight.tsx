import type { ReactNode } from 'react';
import { useFitHeight } from '../hooks/use-fit-height';

export interface FitHeightProps {
  readonly children: ReactNode;
}

/**
 * Shrinks a one-screen page so it fits without a vertical scrollbar on short screens (a 14"
 * 1080p laptop at 125 % scaling leaves ~540 px), down to 70 %; below that it scrolls as before.
 */
export function FitHeight({ children }: FitHeightProps) {
  const { ref, scale } = useFitHeight<HTMLDivElement>();
  return (
    <div ref={ref} data-fit-scale={scale} style={scale === 1 ? undefined : { zoom: scale }}>
      {children}
    </div>
  );
}
