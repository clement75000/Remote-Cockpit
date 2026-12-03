import {
  AirplaneTakeOff24Regular,
  ClipboardTaskListLtr24Regular,
  Globe24Regular,
  Home24Regular,
  Map24Regular,
  Camera24Regular,
  Settings24Regular,
  WrenchScrewdriver24Regular,
  Grid24Regular,
} from '@fluentui/react-icons';
import type { ReactElement } from 'react';
import { ChecklistsPage } from '../../features/checklist';
import { DashboardPage } from '../../features/dashboard';
import { BriefingPage, FlightWeatherPage, OfpPage } from '../../features/efb';
import {
  CameraPage,
  EfisPage,
  FLIGHT_DECK_PAGES,
  FcuPage,
  FlightControlsPage,
  GroundPage,
  OVERHEAD_PAGES,
  OverheadPage,
  RadiosPage,
  type OverheadTab,
  StatusPage,
} from '../../features/flight-deck';
import {
  AirportInfoPage,
  MapPage,
  PlanPage,
  TaxiPage,
  VnavRoutePage,
} from '../../features/navigation';
import { ReportPage } from '../../features/diagnostics';
import { PerformancePage } from '../../features/performance';
import { AboutPage, ConnectionsPage, PreferencesPage } from '../../features/settings';
import {
  AtcAssistantPage,
  AtisPage,
  ControllersPage,
  NetworkTrafficPage,
  PilotPage,
} from '../../features/vatsim';
import { WeightBalancePage } from '../../features/weight-balance';
import type { IconName } from '../../shared/icons';
import type { PageDef, SectionDef } from './section-model';

/** A flight deck control page, with its legend, title and capability gating from the feature. */
/** Icon of each flight deck page, by path. */
const DECK_ICONS: Readonly<Record<string, IconName>> = {
  fcu: 'fcu',
  efis: 'efis',
  radio: 'radio',
  views: 'camera',
  overhead: 'overhead',
  engines: 'engines',
  controls: 'flightControls',
  lighting: 'lighting',
  services: 'services',
};

/** Icon of each OVHD page key, after its lead panel. */
const OVERHEAD_ICONS: Readonly<Record<OverheadTab, IconName>> = {
  adirs: 'adirs',
  elecAir: 'electrical',
  pressLt: 'antiIce',
};

function deckPage(path: string, element: ReactElement): PageDef {
  const page = FLIGHT_DECK_PAGES.find((candidate) => candidate.path === path);
  if (!page) throw new Error(`No flight deck page ${path}`);
  return {
    path,
    key: page.label,
    title: page.title,
    needs: page.needs,
    element,
    icon: DECK_ICONS[path] ?? 'overhead',
  };
}

const page = (
  path: string,
  key: string,
  title: string,
  icon: IconName,
  element: ReactElement,
): PageDef => ({ path, key, title, needs: [], element, icon });

export const HOME: SectionDef = {
  id: 'home',
  key: 'HOME',
  label: 'Home',
  icon: <Home24Regular />,
  pages: [page('', 'HOME', 'Dashboard', 'home', <DashboardPage />)],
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
      page('plan', 'F-PLN', 'Flight plan', 'flightPlan', <PlanPage />),
      page(
        'vnav',
        'VNAV',
        'Vertical profile and descent advisor (advisory)',
        'vnav',
        <VnavRoutePage />,
      ),
      page('map', 'MAP', 'Moving map', 'map', <MapPage />),
    ],
  },
  {
    id: 'aircraft',
    key: 'ACFT',
    label: 'Aircraft',
    icon: <WrenchScrewdriver24Regular />,
    pages: [deckPage('controls', <FlightControlsPage />)],
  },
  {
    // The overhead has its own section: its groups are the page keys, each filling one screen.
    id: 'overhead',
    key: 'OVHD',
    label: 'Overhead',
    icon: <Grid24Regular />,
    pages: OVERHEAD_PAGES.map((group) => ({
      path: group.path,
      key: group.label,
      title: group.title,
      needs: group.needs,
      element: <OverheadPage group={group.id} />,
      icon: OVERHEAD_ICONS[group.id],
    })),
  },
  {
    id: 'airport',
    key: 'APT',
    label: 'Airport',
    icon: <Map24Regular />,
    pages: [
      page('taxi', 'TAXI', 'Taxi: airport map and clearance', 'taxi', <TaxiPage />),
      page('info', 'INFO', 'Airport, runways and facts', 'airport', <AirportInfoPage />),
      deckPage('services', <GroundPage />),
    ],
  },
  {
    id: 'ops',
    key: 'OPS',
    label: 'Operations',
    icon: <ClipboardTaskListLtr24Regular />,
    pages: [
      {
        ...page('checklists', 'CHECKLIST', 'Normal checklists', 'checklist', <ChecklistsPage />),
        alsoMatches: ['checklists/:checklistId'],
      },
      {
        ...page(
          'performance',
          'PERF',
          'Takeoff and landing performance',
          'performance',
          <PerformancePage />,
        ),
        alsoMatches: ['performance/*'],
      },
      page(
        'weight-balance',
        'W&B',
        'Loadsheet and CG envelope',
        'weightBalance',
        <WeightBalancePage />,
      ),
      page('ofp', 'OFP', 'SimBrief operational flight plan', 'ofp', <OfpPage />),
      page('briefing', 'BRIEF', 'Departure and arrival briefings', 'briefing', <BriefingPage />),
      page('weather', 'WX', 'Live METARs of the flight', 'weather', <FlightWeatherPage />),
    ],
  },
  {
    id: 'online',
    key: 'NET',
    label: 'Online',
    icon: <Globe24Regular />,
    pages: [
      page('pilot', 'PILOT', 'Your VATSIM connection', 'pilot', <PilotPage />),
      page('controllers', 'ATC', 'Online controllers and frequencies', 'atc', <ControllersPage />),
      page('atis', 'ATIS', 'ATIS and METAR of your airports', 'atis', <AtisPage />),
      page('traffic', 'TRAFFIC', 'Network traffic nearby', 'traffic', <NetworkTrafficPage />),
      page(
        'atc-assistant',
        'ASSIST',
        'ATC assistant: your clearance',
        'clearance',
        <AtcAssistantPage />,
      ),
    ],
  },
  {
    id: 'camera',
    key: 'CAM',
    label: 'Cameras',
    icon: <Camera24Regular />,
    pages: [deckPage('views', <CameraPage />)],
  },
];

/** Settings: rare, reached from the status strip, not from the section bar. */
export const SETTINGS: SectionDef = {
  id: 'settings',
  key: 'SET',
  label: 'Settings',
  icon: <Settings24Regular />,
  pages: [
    page(
      'preferences',
      'PREFS',
      'Appearance, display and accessibility',
      'appearance',
      <PreferencesPage />,
    ),
    page(
      'connections',
      'LINK',
      'Simulator link and this device',
      'connections',
      <ConnectionsPage />,
    ),
    page(
      'diagnostics',
      'DIAG',
      'Aircraft status and command round trip',
      'diagnostics',
      <StatusPage />,
    ),
    page(
      'report',
      'ISSUE',
      'Report a problem: record it, then send it in a GitHub issue',
      'report',
      <ReportPage />,
    ),
    page('about', 'ABOUT', 'About, credits and support', 'about', <AboutPage />),
  ],
};
