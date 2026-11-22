import { FluentProvider } from '@fluentui/react-components';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { useDensityStyles } from '@remote-cockpit/ui';
import { usePreferencesStore } from '../shared/state/preferences-store';
import { useResolvedTheme } from '../shared/theme/use-theme';

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { refetchOnWindowFocus: false } },
  });
}

export interface AppProvidersProps {
  readonly children: ReactNode;
  /** Tests pass an isolated client. */
  readonly queryClient?: QueryClient;
}

/** Applies the theme outside React's tree: document attributes, page background, browser UI. */
function useDocumentTheme(): void {
  const { definition, theme } = useResolvedTheme();
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = definition.id.startsWith('custom') ? 'custom' : definition.id;
    root.dataset.themeMode = definition.mode;
    root.style.colorScheme = definition.mode;
    document.body.style.backgroundColor = theme.colorNeutralBackground1;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme.colorNeutralBackground2);
  }, [definition, theme]);
}

/**
 * Touch-target density on the document root (docs/architecture/17 §6.4). Large text brings
 * cockpit-size targets with it, so bigger labels never overflow their keys.
 */
function useDocumentDensity(): void {
  useDensityStyles();
  const density = usePreferencesStore((state) => state.density);
  const largeText = usePreferencesStore((state) => state.largeText);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.density = largeText && density === 'comfortable' ? 'cockpit' : density;
    root.dataset.largeText = String(largeText);
  }, [density, largeText]);
}

/** Cross-cutting providers: theme and server-state cache. */
export function AppProviders({ children, queryClient }: AppProvidersProps) {
  const [client] = useState(() => queryClient ?? createQueryClient());
  const { theme } = useResolvedTheme();
  useDocumentTheme();
  useDocumentDensity();

  return (
    <QueryClientProvider client={client}>
      <FluentProvider theme={theme} style={{ height: '100%' }}>
        {children}
      </FluentProvider>
    </QueryClientProvider>
  );
}
