import { FluentProvider } from '@fluentui/react-components';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { getTheme } from '@remote-cockpit/ui';
import { usePreferencesStore } from '../shared/state/preferences-store';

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

/** Cross-cutting providers: theme and server-state cache. */
export function AppProviders({ children, queryClient }: AppProvidersProps) {
  const [client] = useState(() => queryClient ?? createQueryClient());
  const themeId = usePreferencesStore((state) => state.theme);
  const theme = getTheme(themeId);

  useEffect(() => {
    document.documentElement.dataset.theme = themeId;
    document.body.style.backgroundColor = theme.colorNeutralBackground1;
  }, [themeId, theme]);

  return (
    <QueryClientProvider client={client}>
      <FluentProvider theme={theme} style={{ height: '100%' }}>
        {children}
      </FluentProvider>
    </QueryClientProvider>
  );
}
