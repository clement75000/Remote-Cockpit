import { Navigate, useLocation, type RouteObject } from 'react-router';
import { DashboardPage } from '../features/dashboard';
import { RouteErrorPage } from '../features/diagnostics';
import { legacyRedirect } from './navigation/legacy-redirects';
import { SECTIONS, SETTINGS } from './navigation/sections';
import { AppShell } from './shell/AppShell';
import { SectionLayout } from './shell/SectionLayout';

/** Old workspace URLs go to their new page; anything else to Home. */
function LegacyOrHome() {
  const { pathname } = useLocation();
  return <Navigate to={legacyRedirect(pathname) ?? '/'} replace />;
}

/**
 * Route table (docs/architecture/17-pilot-ux-redesign.md §3.3). Home is the landing page: after a
 * reload in flight the pilot needs the situation first, and RESUME is one touch away on it.
 */
export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AppShell />,
    // A page that crashes shows the error with Reload and Report, not a blank screen.
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <DashboardPage /> },
      ...SECTIONS.filter((section) => section.id !== 'home').map((section) => ({
        path: `${section.id}/*`,
        element: <SectionLayout section={section} />,
      })),
      // The overhead was an ACFT page before it became the OVHD section: keep old links working.
      { path: 'aircraft/overhead', element: <Navigate to="/overhead/adirs" replace /> },
      // The lights moved from the ACFT LIGHTS page to the overhead's PRESS/LT page.
      { path: 'aircraft/lighting', element: <Navigate to="/overhead/press-lt" replace /> },
      { path: 'settings/*', element: <SectionLayout section={SETTINGS} /> },
      { path: '*', element: <LegacyOrHome /> },
    ],
  },
];
