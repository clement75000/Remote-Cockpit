import type { AlertEntry } from './alert-log';

/** Home lists the alerts in its ALERTS card: a toast would say it twice. */
const HOME = '/';

/**
 * Cautions and advisories that wait in the strip counter on this page: on the cockpit panels (a
 * toast would sit on a control), on Home (its ALERTS card lists them) and on the page the alert
 * opens (it already shows the matter: a checklist due on the checklist pages). Warnings always pop up.
 */
export function quietHere(
  alert: Pick<AlertEntry, 'route'>,
  pathname: string,
  onPanels: boolean,
): boolean {
  return onPanels || pathname === HOME || (alert.route !== null && samePage(alert.route, pathname));
}

/** Same page: the same section and page segments, whatever follows (`/ops/checklists/taxi`). */
export function samePage(route: string, pathname: string): boolean {
  const page = (path: string) => path.split('/').filter(Boolean).slice(0, 2).join('/');
  return page(route) !== '' && page(route) === page(pathname);
}
