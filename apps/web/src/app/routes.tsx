import { Navigate, type RouteObject } from 'react-router';
import { FlightDeckWorkspace } from '../features/flight-deck';
import { NavigationWorkspace } from '../features/navigation';
import { OperationsWorkspace } from '../features/efb';
import { OnlineWorkspace } from '../features/vatsim';
import { SettingsPage } from '../features/settings';
import { useLayoutStore } from '../shared/state/layout-store';
import { AppShell } from './shell/AppShell';

/** Reopens the workspace the pilot used last. */
function LastWorkspaceRedirect() {
  const lastWorkspace = useLayoutStore((state) => state.lastWorkspace);
  return <Navigate to={`/${lastWorkspace}`} replace />;
}

/** Route table (docs/architecture/06-information-architecture.md §9). */
export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <LastWorkspaceRedirect /> },
      { path: 'flight-deck/*', element: <FlightDeckWorkspace /> },
      { path: 'navigation/*', element: <NavigationWorkspace /> },
      { path: 'operations/*', element: <OperationsWorkspace /> },
      { path: 'online/*', element: <OnlineWorkspace /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <LastWorkspaceRedirect /> },
    ],
  },
];
