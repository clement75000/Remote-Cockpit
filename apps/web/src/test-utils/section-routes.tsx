import { Route } from 'react-router';
import { SECTIONS, SETTINGS } from '../app/navigation/sections';
import { SectionLayout } from '../app/shell/SectionLayout';

/** The section routes of the app, without the shell: feature tests render their pages in them. */
export function sectionRoutes() {
  return [...SECTIONS, SETTINGS]
    .filter((section) => section.id !== 'home')
    .map((section) => (
      <Route
        key={section.id}
        path={`/${section.id}/*`}
        element={<SectionLayout section={section} />}
      />
    ));
}
