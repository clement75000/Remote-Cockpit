import {
  AirplaneTakeOff24Regular,
  ClipboardTaskListLtr24Regular,
  Globe24Regular,
  Home24Regular,
  Map24Regular,
  Settings24Regular,
  WrenchScrewdriver24Regular,
} from '@fluentui/react-icons';
import type { ReactElement } from 'react';
import { ChecklistsPage } from '../../features/checklist';
import { DashboardPage } from '../../features/dashboard';
import { FlightWeatherPage } from '../../features/efb';
import {
  CabinPage,
  EfisPage,
  EnginesPage,
  FLIGHT_DECK_PAGES,
  FcuPage,
  FlightControlsPage,
  GroundPage,
  LightingPage,
  OverheadPage,
  RadiosPage,
  StatusPage,
} from '../../features/flight-deck';
import {
  AirportInfoPage,
  MapPage,
  PlanPage,
  TaxiPage,
  VnavRoutePage,
} from '../../features/navigation';
import { PerformancePage } from '../../features/performance';
import { ConnectionsPage, PreferencesPage } from '../../features/settings';
import {
  AtcAssistantPage,
  AtisPage,
  ControllersPage,
  NetworkTrafficPage,
  PilotPage,
} from '../../features/vatsim';
import { WeightBalancePage } from '../../features/weight-balance';
import type { PageDef, SectionDef } from './section-model';

/** A flight deck control page, with its legend, title and capability gating from the feature. */
function deckPage(path: string, element: ReactElement): PageDef {
  const page = FLIGHT_DECK_PAGES.find((candidate) => candidate.path === path);
  if (!page) throw new Error(`No flight deck page ${path}`);
  return { path, key: page.label, title: page.title, needs: page.needs, element };
}

const page = (path: string, key: string, title: string, element: ReactElement): PageDef => ({
  path,
  key,
  title,
  needs: [],
  element,
});

export const HOME: SectionDef = {
  id: 'home',
  key: 'HOME',
  label: 'Home',
  icon: <Home24Regular />,
  pages: [page('', 'HOME', 'Dashboard', <DashboardPage />)],
};

/** The section keys, in rail order. Home's single page is the dashboard at `/`. */
export const SECTIONS: readonly SectionDef[] = [
  HOME,
  {
    id: 'flight',
    key: 'FLT',
    label: 'Flight',
    icon: <AirplaneTakeOff24Regular />,
    pages: [
      deckPage('fcu', <FcuPage />),
      deckPage('efis', <EfisPage />),
      deckPage('radio', <RadiosPage />),
      page('plan', 'F-PLN', 'Flight plan', <PlanPage />),
      page('vnav', 'VNAV', 'Vertical profile and descent advisor (advisory)', <VnavRoutePage />),
      page('map', 'MAP', 'Moving map', <MapPage />),
    ],
  },
  {
    id: 'aircraft',
    key: 'ACFT',
    label: 'Aircraft',
    icon: <WrenchScrewdriver24Regular />,
    pages: [
      deckPage('overhead', <OverheadPage />),
      deckPage('engines', <EnginesPage />),
      deckPage('controls', <FlightControlsPage />),
      deckPage('brakes', <GroundPage part="brakes" />),
      deckPage('lighting', <LightingPage />),
      deckPage('cabin', <CabinPage />),
    ],
  },
  {
    id: 'airport',
    key: 'APT',
    label: 'Airport',
    icon: <Map24Regular />,
    pages: [
      page('taxi', 'TAXI', 'Taxi: airport map and clearance', <TaxiPage />),
      page('info', 'INFO', 'Airport, runways and facts', <AirportInfoPage />),
      deckPage('services', <GroundPage part="doors" />),
    ],
  },
  {
    id: 'ops',
    key: 'OPS',
    label: 'Operations',
    icon: <ClipboardTaskListLtr24Regular />,
    pages: [
      {
        ...page('checklists', 'CHECKLIST', 'Normal checklists', <ChecklistsPage />),
        alsoMatches: ['checklists/:checklistId'],
      },
      {
        ...page('performance', 'PERF', 'Takeoff and landing performance', <PerformancePage />),
        alsoMatches: ['performance/*'],
      },
      page('weight-balance', 'W&B', 'Loadsheet and CG envelope', <WeightBalancePage />),
      page('weather', 'WX', 'Live METARs of the flight', <FlightWeatherPage />),
    ],
  },
  {
    id: 'online',
    key: 'NET',
    label: 'Online',
    icon: <Globe24Regular />,
    pages: [
      page('pilot', 'PILOT', 'Your VATSIM connection', <PilotPage />),
      page('controllers', 'ATC', 'Online controllers and frequencies', <ControllersPage />),
      page('atis', 'ATIS', 'ATIS and METAR of your airports', <AtisPage />),
      page('traffic', 'TRAFFIC', 'Network traffic nearby', <NetworkTrafficPage />),
      page('atc-assistant', 'ASSIST', 'ATC assistant: your clearance', <AtcAssistantPage />),
    ],
  },
];

/** Settings: rare, reached from the status strip, not from the section bar. */
export const SETTINGS: SectionDef = {
  id: 'settings',
  key: 'SET',
  label: 'Settings',
  icon: <Settings24Regular />,
  pages: [
    page('preferences', 'PREFS', 'Appearance, display and accessibility', <PreferencesPage />),
    page('connections', 'LINK', 'Simulator link and this device', <ConnectionsPage />),
    page('diagnostics', 'DIAG', 'Aircraft status and command round trip', <StatusPage />),
  ],
};
