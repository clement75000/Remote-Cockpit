# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Remote-Cockpit is a pilot operations platform for MSFS 2020/2024: a tablet or second-screen companion with a moving map, airport diagrams and a taxi assistant. The first supported aircraft is the FlyByWire A32NX. It is a pnpm + Turborepo monorepo in TypeScript. Start reading at `docs/README.md`. The architecture docs are in `docs/architecture/` and the ADRs in `docs/adr/`. Phases and their exit criteria are in `docs/architecture/15-mvp-and-roadmap.md`.

## Commands

Use the pnpm version pinned in `package.json` (`packageManager`). If pnpm isn't installed, use `npx pnpm@<version>`. Node ≥ 22.

```sh
pnpm install
pnpm dev                                      # API :4380 (real simulator) + web http://localhost:5173
pnpm --filter @remote-cockpit/api dev:mock    # API with simulated A32NX, pairing code 424242 (apps/api/.env.mock)
.\start.ps1 [prod|dev|mock]                   # Windows launcher; prod = build, API serves apps/web/dist on :4380

pnpm lint            # ESLint, --max-warnings 0, includes architecture-boundary and colour rules
pnpm typecheck       # tsc --noEmit per workspace (turbo)
pnpm test            # Vitest, all projects (node, packages/ui, apps/web)
pnpm test:coverage   # with coverage thresholds (CI runs this)
pnpm build
pnpm e2e             # Playwright (apps/web/e2e); reuses a running `pnpm dev`
pnpm format:check
```

- To run a single test file: `pnpm vitest run packages/maps/src/core/airport/airport.test.ts`. Filter by test name with `-t "name"`, and pick a project with `--project node`.
- To run Playwright on isolated servers: `E2E_WEB_PORT=5183 E2E_API_PORT=4390 pnpm e2e`. The taxi e2e flow needs `RC_MOCK_SCENARIO=ground`, and isolated servers set it automatically.
- CI runs, in order: format:check → check:fbw → licenses:check → lint → typecheck → test:coverage → build → audit, then e2e. The pre-commit hook runs lint-staged (eslint --fix + prettier).
- The backend is configured through `RC_*` env vars; see `.env.example`. Key ones: `RC_SIM_PROVIDER=none|mock|simbridge`, `RC_AIRPORT_DATA=overpass|mock|none`, `RC_MOCK_SCENARIO=flight|ground`.

## Architecture

Clean-architecture layering (ADR-0002) is **enforced by `eslint.config.js`** through the `FORBIDDEN` map, and backed by pnpm strict resolution:

- `shared` ← `domain` ← pure bounded contexts (`checklist`, `performance`, `maps` core) ← `application` (ports, services, use cases).
- Adapters (`simbridge`, `simconnect`, `vatsim`, `infrastructure`, and `maps/providers`) depend on `application` and below. `simbridge` may also use `simconnect`.
- `apps/api` may use everything except `ui`. It is the **only process that talks to the simulator**, and the only importer of `@remote-cockpit/maps/providers`.
- `apps/web` may use only `ui`, `shared` and the pure packages. It may never use `application` or the adapters.
- When adding a package, update both the `FORBIDDEN` map in `eslint.config.js` and the table in `CONTRIBUTING.md`.

How the pieces fit:

- **Composition root** (ADR-0004): `apps/api/src/composition-root.ts` wires every object graph by hand with constructor injection: no DI container and no decorators. It picks the providers from config. Tests build their own graphs through its test seams or with the fakes in `@remote-cockpit/application/testing`.
- **Simulator provider** (ADR-0003): every simulator integration implements `ISimulatorProvider` (`packages/application/src/ports/simulator-provider.ts`). The real one is the composite `SimBridgeProvider`: SimBridge HTTP handles MCDU/OFP/terrain, and SimConnect + MobiFlight WASM handle LVARs and events. Aircraft-specific mapping lives in versioned aircraft profiles in `packages/simconnect`. Mock and Test providers live in `infrastructure` and `application/testing`. **Every provider must pass the contract suite** in `packages/application/src/testing/provider-contract.ts`.
- **Commands** (ADR-0007): clients send a closed `AircraftCommand` union, and the profile translates it into `SimAction`s. The command is confirmed by read-back (an expected-state predicate met within 1 s). The lifecycle `pending → confirmed | failed | rejected` is published on the `commands` channel.
- **Transport** (ADR-0005): REST (Fastify, `apps/api/src/http/*.routes.ts`) handles queries, commands and bootstrap. One WebSocket per client at `/ws` (`apps/api/src/ws/`) carries telemetry. It uses a versioned envelope, channel subscriptions, a snapshot on subscribe, per-channel throttling and sequence numbers. The protocol is specified in `docs/architecture/11-api-design.md`. Devices must pair first (`PairingService`, token hashes stored in `RC_DATA_DIR`).
- **Maps** (ADR-0006, ADR-0010): `packages/maps/src/core` is pure. It holds airport graph building and `taxi/` (ATC clearance parser + route resolver). `packages/maps/src/providers` holds the adapters: Overpass/OSM airport source, tile providers. Airport layouts are cached as JSON in `RC_DATA_DIR/airports`. The web app renders with MapLibre.
- **Web state** (ADR-0008): TanStack Query owns all server-originated data. That includes WS-pushed telemetry, which is written into the cache with `setQueryData`. Zustand owns client-only state (prefs, layout, drafts, pairing token). There is one `queryKeys` factory.
- **Web layout**: `apps/web/src/features/<workspace>/` contains `components/`, `hooks/`, `models/` (pure logic, kept out of JSX), `state/` and `tests/`. Features import each other only through their `index.ts`. Containers use feature hooks; presentational components don't fetch.

## Skills

Claude Code skills come from the shared `claude-skills` marketplace ([clement75000/Claude-Skills](https://github.com/clement75000/Claude-Skills)), enabled in `.claude/settings.json`. They are `issues:issue` and `issues:issue-reviewer`; `media:sim-session` (record a flight), `media:studio` (cuts, thumbnails, publish copy) and `media:music` (original scores, or Creative Commons tracks fitted to a cut, samples first); and `ui:design` (page review/redesign) and `ui:verify` (browser check). What they need to know about this repo is in `.claude/skill-notes/`. Change a skill in that repo, not here. `flight-debug` stays local in `.claude/skills/`.

## Rules that lint/tests enforce or reviewers expect

- TypeScript is `strict`, with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. No `any`. No `as` casts to escape types. Parse at boundaries with zod. Use an exhaustive `switch` (lint-enforced) with `assertNever`.
- Physical quantities use the branded unit types from `@remote-cockpit/domain`. Never pass bare numbers across module boundaries.
- **No colour literals outside `packages/ui/src/theme`** (custom rule `theme/no-color-literals`, ADR-0009). Use Fluent `tokens.*` and `aviationVars.*`. Canvas and map code uses `useThemeColors()`. A new token pairing needs an entry in `CONTRAST_REQUIREMENTS` so the theme tests check its contrast. Aviation status colours carry meaning; never use them for decoration.
- Coverage thresholds live in `vitest.config.ts`: ≥ 80 % for domain/application/checklist/performance/maps core, and ≥ 90 % lines for `packages/maps/src/core/taxi`.
- Tests sit next to the code (`*.test.ts`) or in the feature's `tests/`. Node-package tests must match the include glob of the `node` project in `vitest.config.ts`.
- Units: every card that shows a weight has a kg/lb `UnitSwitch` (`apps/web/src/shared/components/UnitSwitch.tsx`) in its header, and every card that shows a distance or length has an m/ft switch. Data stays in kg and m (altitudes and flight levels stay in ft); convert only for display and entry with `shared/format/units.ts`. The choice is one shared preference (`massUnit`, `lengthUnit`).
- React: functional components, each under 200 lines (target under 100). The UI must be keyboard-accessible, with screen-reader names and contrast that works in all themes.
- Licence (ADR-0022): the project is GPL-3.0-only. FlyByWire code may be reused only with its header kept, the file listed in `.github/fbw-derived-files.txt` and credited in `THIRD-PARTY-NOTICES.md` (`pnpm check:fbw`). Never add FlyByWire 3D models, liveries or logos, or Airbus proprietary data. New dependencies need a GPL-3.0-compatible licence (`pnpm licenses:check`).
- Commits use Conventional Commits with a scope, e.g. `feat(navigation): …`. Each phase ends with a docs update and an ADR for any decision that is hard to reverse.
- Branch flow: feature/fix branch ──PR──► `dev` ──(release, later)──► `main`. Create new branches (and worktrees) from `origin/dev`, never from `main`, and open PRs with base **`dev`** (GitHub defaults to `main`; check the base dropdown). Only release merges of `dev` go into `main`. If something lands on `main` directly, merge `main` back into `dev` so they don't diverge.
