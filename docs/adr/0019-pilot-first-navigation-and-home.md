# ADR-0019: Pilot-first navigation: six sections, Home as the landing page, one section table

- **Status:** Accepted
- **Date:** 2026-11-22

## Context

The redesign in [17-pilot-ux-redesign](../architecture/17-pilot-ux-redesign.md) found that the four workspaces of [06](../architecture/06-information-architecture.md) had outgrown their structure:

- Flight Deck had 10 page keys. At 360 px that is three rows of keys before any control.
- Nothing showed the situation at a glance: `/` reopened the last workspace.
- Each workspace hand-rolled its own tabs and routes (four copies). Navigation also had a second tab implementation.
- STATUS (link diagnostics) and MORE (planned modules) sat among the pilot's pages.

Three decisions are hard to reverse, because URLs, bookmarks, e2e tests and the pilot's muscle memory all depend on them:

1. how the pages are grouped;
2. what the app opens on;
3. where the navigation is defined.

## Decision

### Six sections, at most six pages each

| Section  | Key  | Pages                                        |
| -------- | ---- | -------------------------------------------- |
| Home     | HOME | Dashboard                                    |
| Flight   | FLT  | FCU · EFIS · RADIO · F-PLN · VNAV · MAP      |
| Aircraft | ACFT | OVHD · ENG · F/CTL · BRAKES · LIGHTS · CABIN |
| Airport  | APT  | TAXI · INFO · SERVICES                       |
| Ops      | OPS  | CHECKLIST · PERF · W&B · WX                  |
| Online   | NET  | PILOT · ATC · ATIS · TRAFFIC · ASSIST        |

Settings (Preferences, Connections, Diagnostics) is reached from the status strip, not from the section bar.

- **Grouping.** Pages are grouped by what the pilot is doing, not by ATA chapter:
  - Flight holds what is set while flying, next to the navigation it drives: FCU ↔ F-PLN ↔ VNAV is the in-flight loop.
  - Aircraft holds the switches.
  - Airport holds the ground work.
- **At most six pages per section**, so the page keys always fit one row at 360 px. A unit test on the table enforces it. A section that needs a seventh page is split; keys never wrap.
- **No placeholder pages.** A page appears when its phase is delivered (CHARTS, BRIEF and FUEL are not shown yet).
- Six section keys fit a phone bar at 60 px each, which is above the 56 px preferred size. So there is no "MORE" menu: every section is one touch.

### Home is the landing page

- `/` is the dashboard, always.
- After a reload in flight the pilot needs the situation first.
- Each section key reopens the page last used in that section (`lastPageBySection`), and Home's RESUME key reopens the last page anywhere. Restoring the last page therefore costs one touch, while the situation costs none.

### One section table drives the navigation

- `apps/web/src/app/navigation/sections.tsx` is data: `SectionDef { id, key, label, icon, pages: PageDef[] }`, where `PageDef` has `path`, `key`, `title`, `needs` (capability gating) and `element`.
- One generic `SectionLayout` renders the page keys and the routes of any section. Its landing page is rendered at the section root, never redirected: the old per-workspace lesson is now structural.
- Features export their pages through their `index.ts`. The app layer composes them, so features no longer know which section shows them.
- **Old URLs** (`/flight-deck/*`, `/navigation/*`, `/operations/*`) go through `legacyRedirect()`, a pure and tested function, to their new page.

## Consequences

- One page-key component (`PageKeys`) and one layout replace five tab rows and four workspace components.
- The shell is a fixed-height frame (`100dvh`). Only the page region scrolls, so the strip, the section keys and the page keys never scroll away.
- The persisted layout store moves to version 2: `lastWorkspace` is dropped and `lastPageBySection`, `lastPage` and `pinned` are added. An old value simply lands on Home.
- Feature tests render their pages through the real section routes (`test-utils/section-routes.tsx`), so they also cover the navigation.
- The `airport-map` and `taxi-assistant` placeholder folders stay empty. The map and taxi code keeps living in `navigation`, and Airport composes it.

### Rationale

| Lens            | Rationale                                                                                                                  |
| --------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Aviation        | Sections follow the crew's task flow (fly, switch, taxi, prepare, talk). Home answers "what now?" like a captain's glance. |
| UX              | Every page is ≤ 2 touches away and the frequent ones are 1. Page keys never wrap, and nothing scrolls away.                |
| Technical       | One table, one layout, one redirect function: the routes are data, tested for the ≤ 6 rule and for every legacy URL.       |
| Maintainability | A new page is one table row. A new section is one entry, and the tests say when a section must be split.                   |
| Scalability     | New aircraft hide pages by capability; new phases add pages without touching the shell.                                    |
