import { useLayoutEffect, useRef, useState } from 'react';

export interface ElementSize {
  readonly width: number;
  readonly height: number;
}

/**
 * The rendered size of an element in CSS px, kept up to date as it resizes; `null` until it is
 * measured (and where layout does not exist, as in jsdom). Lets a chart draw in real pixels, so
 * its text keeps its size whatever room the layout gives it.
 */
export function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<ElementSize | null>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const measure = () => {
      const width = Math.round(element.clientWidth);
      const height = Math.round(element.clientHeight);
      setSize((previous) =>
        width === 0 || height === 0
          ? previous
          : previous?.width === width && previous.height === height
            ? previous
            : { width, height },
      );
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  return { ref, size };
}
