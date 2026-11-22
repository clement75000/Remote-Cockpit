# 10 — Folder Structure & Component Architecture

> Deliverables covered: **(13) Folder Structure**, **(14) Component Architecture**

## 13. Folder structure

```
remote-cockpit/
├─ apps/
│  ├─ api/                         Fastify backend: the composition root, the ONLY process touching the sim
│  │  └─ src/
│  │     ├─ main.ts                process entry (config → root → listen)
│  │     ├─ config.ts              env parsing (zod)
│  │     ├─ composition-root.ts    builds the object graph (manual DI)
│  │     ├─ http/                  route plugins per resource (health, aircraft, commands, …)
│  │     └─ ws/                    WebSocket gateway (subscriptions, throttling)
│  └─ web/                         React SPA
│     ├─ e2e/                      Playwright specs (critical workflows)
│     └─ src/
│        ├─ app/                   shell, providers, router, layout
│        ├─ features/              ← one folder per pilot feature (below)
│        └─ shared/                web-only cross-feature utilities (api client, ws client, query keys)
├─ packages/
│  ├─ domain/                      shared kernel: units, geo, aircraft state, flight plan, capabilities, events
│  ├─ application/                 ports (I*Service, ISimulatorProvider), use cases, EventBus, contract tests
│  ├─ checklist/                   checklist bounded context (pure)
│  ├─ performance/                 W&B + takeoff/landing performance (pure)
│  ├─ maps/                        src/core (pure airport/taxi logic) + src/providers (OSM, OpenAIP, …)
│  ├─ simbridge/                   FBW SimBridge client adapter
│  ├─ simconnect/                  SimConnect adapter + src/profiles/<aircraft>/
│  ├─ vatsim/                      VATSIM feed / OAuth adapter
│  ├─ infrastructure/              weather, SimBrief, persistence, logging, clock
│  ├─ ui/                          Fluent v9 themes + aviation components
│  └─ shared/                      cross-process contracts (zod DTO schemas), Result, small utilities
├─ docs/                           architecture, ADRs
└─ .github/workflows/              CI
```

**Package scope:** `@remote-cockpit/<name>`.

**Internal packages:**

- Internal packages export their TypeScript source (`"exports": "./src/index.ts"`).
- Vite, Vitest and tsx compile them in place, so there is no per-package build step to keep in sync.
- `apps/api` is bundled with esbuild for production.

### Feature folder (web)

```
apps/web/src/features/<feature>/
├─ components/     presentational + container components (< 200 lines, target < 100)
├─ hooks/          use<Feature>… hooks: the ONLY place components get data/actions from
├─ services/       API/WS calls for this feature (pure functions over the shared api client)
├─ models/         view models, mappers from DTOs → view models (pure)
├─ tests/          unit + component tests
└─ index.ts        public API: what other features/app may import (lint-enforced)
```

Subfolders are created when a feature first needs them, so no empty placeholder folders are committed.

**Features:** `dashboard` (Home), `phase` (operational phase and its profile), `alerts` (global alert log), `flight-deck`, `navigation`, `flight-plan`, `airport-map`, `taxi-assistant`, `vnav`, `efb`, `checklist`, `performance`, `weight-balance`, `weather`, `vatsim`, `settings`. Features export pages; `app/navigation/sections.tsx` places them in the six sections ([ADR-0019](../adr/0019-pilot-first-navigation-and-home.md)).

**Cross-feature rule:**

- A feature imports another feature only through its `index.ts`. Deep imports are linted.
- Shared needs move to `apps/web/src/shared` (web-only) or to a package (cross-process).

## 14. Component architecture

### Composition, top-down

```mermaid
flowchart TB
  App --> Providers[AppProviders<br/>FluentProvider · QueryClientProvider · TelemetryProvider]
  Providers --> Shell[AppShell]
  Shell --> StatusStrip
  Shell --> WorkspaceNav
  Shell --> Outlet[Router Outlet]
  Outlet --> FDW[FlightDeckWorkspace]
  FDW --> FcuPanel
  FcuPanel --> FcuWindow1[FcuWindow · SPD]
  FcuPanel --> AnnunciatorButton
  FcuWindow1 --> ValueReadout
  FcuWindow1 --> Stepper
```

### Layered responsibilities

| Layer              | Example                     | Rules                                                                         |
| ------------------ | --------------------------- | ----------------------------------------------------------------------------- |
| **Workspace**      | `FlightDeckWorkspace`       | Layout and module routing only. No data fetching.                             |
| **Container**      | `FcuPanel`                  | Calls hooks (`useAutoflight`, `useAircraftCommand`), passes plain props down. |
| **Presentational** | `FcuWindow`, `ValueReadout` | Props in, events out. No hooks except UI-local state. Storybook-able.         |
| **Hook**           | `useAutoflight()`           | Selects from React Query cache, maps DTO → view model, exposes commands.      |
| **Service**        | `commandsService.send()`    | Typed calls to `/api/v1`, zod-validated responses.                            |

### Data access pattern

```ts
// features/flight-deck/hooks/useAutoflight.ts
export function useAutoflight(): AutoflightViewModel | undefined {
  const { data } = useAircraftState(); // React Query, fed by WS
  return data ? toAutoflightViewModel(data.autoflight) : undefined; // pure mapper in models/
}
```

**No prop drilling.**

- Containers read through hooks.
- Cross-cutting concerns (theme, connection, pairing) come from context-backed hooks.
- Deep trees use local composition (`children`) rather than threading props.

### Rationale

| Lens            | Rationale                                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------------------------- |
| Aviation        | Features match pilot tasks, so an aviation SME can review a feature folder end to end.                           |
| UX              | The presentational/container split allows rapid UI iteration and visual tests without a simulator.               |
| Technical       | Source-exported internal packages avoid build orchestration, and pnpm strictness enforces declared dependencies. |
| Maintainability | A predictable folder skeleton, public `index.ts` APIs, and small components.                                     |
| Scalability     | Features are independently maintainable and can later be extracted into packages or lazy chunks.                 |
