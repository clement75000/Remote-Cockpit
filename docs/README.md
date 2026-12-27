# Remote-Cockpit Documentation

## Getting started

- [User tutorial](user-tutorial.md): installing with App Installer, pairing a tablet, a first-session quick start, a full flight walkthrough, every page of the app, troubleshooting
- [Running Remote Cockpit](running.md): prod, dev and mock modes, `start.ps1`, pnpm commands, pairing, recording

## Reading order

| #   | Document                                                                                   | Deliverables |
| --- | ------------------------------------------------------------------------------------------ | ------------ |
| 01  | [Executive Summary & Product Vision](architecture/01-executive-summary.md)                 | 1, 2         |
| 02  | [User Personas](architecture/02-personas.md)                                               | 3            |
| 03  | [Functional & Non-Functional Requirements](architecture/03-requirements.md)                | 4, 5         |
| 04  | [Domain Model](architecture/04-domain-model.md)                                            | 6            |
| 05  | [System Architecture](architecture/05-system-architecture.md)                              | 7            |
| 06  | [Information Architecture & Sitemap](architecture/06-information-architecture.md)          | 8, 9         |
| 07  | [User Flows](architecture/07-user-flows.md)                                                | 10           |
| 08  | [Wireframes](architecture/08-wireframes.md)                                                | 11           |
| 09  | [Design System](architecture/09-design-system.md)                                          | 12           |
| 10  | [Folder Structure & Component Architecture](architecture/10-folder-structure.md)           | 13, 14       |
| 11  | [API Design](architecture/11-api-design.md)                                                | 15           |
| 12  | [State Management Strategy](architecture/12-state-management.md)                           | 16           |
| 13  | [Simulator Integration (SimBridge + SimConnect)](architecture/13-simulator-integration.md) | 17           |
| 14  | [Security Design](architecture/14-security.md)                                             | 18           |
| 15  | [MVP Plan & Development Roadmap](architecture/15-mvp-and-roadmap.md)                       | 19, 21       |
| 16  | [Risk Analysis](architecture/16-risk-analysis.md)                                          | 20           |
| 17  | [Pilot-First UX Redesign](architecture/17-pilot-ux-redesign.md)                            | —            |

## Architecture Decision Records

| ADR                                                             | Title                                                      |
| --------------------------------------------------------------- | ---------------------------------------------------------- |
| [0001](adr/0001-monorepo-pnpm-turborepo.md)                     | Monorepo with pnpm workspaces and Turborepo                |
| [0002](adr/0002-clean-architecture-layering.md)                 | Clean Architecture layering, enforced mechanically         |
| [0003](adr/0003-simbridge-plus-simconnect.md)                   | SimBridge + SimConnect composite simulator provider        |
| [0004](adr/0004-manual-di-composition-root.md)                  | Manual constructor DI in a single composition root         |
| [0005](adr/0005-websocket-event-telemetry.md)                   | WebSocket event channel for telemetry                      |
| [0006](adr/0006-maplibre-provider-based-maps.md)                | MapLibre GL rendering with provider-based map data         |
| [0007](adr/0007-intent-commands-with-readback.md)               | Intent-based aircraft commands with read-back confirmation |
| [0008](adr/0008-react-query-zustand-split.md)                   | React Query for server state, Zustand for client state     |
| [0009](adr/0009-generated-accessible-theme-system.md)           | Generated, contrast-enforced theme system                  |
| [0010](adr/0010-taxi-assistant.md)                              | Taxi assistant: clearance parsing, ordered routing         |
| [0012](adr/0012-live-fms-link-and-traffic.md)                   | Live FMS flight plan (A32NX) and simulator traffic         |
| [0011](adr/0011-flight-plan-sources-and-sequencing.md)          | Flight plan: SimBrief and .pln sources, server sequencing  |
| [0013](adr/0013-vnav-computed-advisory-profile.md)              | VNAV: computed advisory vertical profile, on the server    |
| [0014](adr/0014-flight-deck-commands.md)                        | Flight Deck commands: read-back, guards, SimConnect        |
| [0015](adr/0015-checklists-sensing-and-session.md)              | Checklists: due-checklist sensing, server-owned session    |
| [0016](adr/0016-vatsim-public-data-and-cid-tracking.md)         | VATSIM: public data, demand-driven poller, CID tracking    |
| [0017](adr/0017-weight-and-balance-loadsheet.md)                | W&B: aircraft data, pure loadsheet, loading by read-back   |
| [0018](adr/0018-clean-room-takeoff-landing-performance.md)      | Clean-room takeoff/landing model, flyPad references        |
| [0019](adr/0019-pilot-first-navigation-and-home.md)             | Pilot-first navigation: six sections, Home, section table  |
| [0020](adr/0020-briefings-from-ofp-and-weather.md)              | Briefings from the OFP and the METARs, on the client       |
| [0021](adr/0021-simulator-cameras.md)                           | Simulator cameras: SimVar commands, views saved per card   |
| [0022](adr/0022-gpl-3-licence-and-third-party-code.md)          | GPL-3.0 licence; third-party code and licences checked     |
| [0023](adr/0023-in-app-problem-recording-and-github-reports.md) | Problems recorded in the app, reported as GitHub issues    |
| [0024](adr/0024-camera-travelling-plans.md)                     | Camera travelling plans, flown by the SimConnect transport |
| [0025](adr/0025-vnav-path-in-3d.md)                             | VNAV path in 3D: WebGL layer, one scale, terrain           |

To add an ADR, copy the structure of an existing one: Status, Context, Decision, Consequences, and the five-lens Rationale table. Number it sequentially and link it here.
