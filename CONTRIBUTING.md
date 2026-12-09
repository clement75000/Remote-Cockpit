# Contributing to Remote-Cockpit

## Prerequisites

- Node.js ≥ 22. Node 24 LTS is recommended; see `.nvmrc`.
- pnpm, the version pinned in `package.json` → `packageManager`. Install it with `npm i -g pnpm@<version>`, or run it without installing as `npx pnpm@<version> <command>`. Node ≥ 25 no longer bundles corepack.
- Optional, for live testing:
  - MSFS 2020/2024
  - FBW A32NX
  - FBW SimBridge
  - the MobiFlight WASM module

## Commands

| Command               | Purpose                                                                                                                                                                                                                                                     |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install`        | Install all workspaces                                                                                                                                                                                                                                      |
| `pnpm dev`            | Run api + web in watch mode (`scripts/dev.mjs`; Ctrl+C stops both at once)                                                                                                                                                                                  |
| `pnpm lint`           | ESLint (includes architecture boundary rules)                                                                                                                                                                                                               |
| `pnpm typecheck`      | `tsc --noEmit` for every workspace                                                                                                                                                                                                                          |
| `pnpm test`           | Vitest (unit + integration)                                                                                                                                                                                                                                 |
| `pnpm test:coverage`  | Vitest with coverage thresholds                                                                                                                                                                                                                             |
| `pnpm build`          | Production builds                                                                                                                                                                                                                                           |
| `pnpm e2e`            | Playwright end-to-end tests. Reuses a running `pnpm dev`; set `E2E_WEB_PORT=5183 E2E_API_PORT=4390` to run on fresh, isolated servers. The taxi flow needs the ground-only mock loop (`RC_MOCK_SCENARIO=ground`), which isolated servers set automatically. |
| `pnpm check:fbw`      | Fails on undeclared FlyByWire code ([licence rules](#licence-and-third-party-code))                                                                                                                                                                         |
| `pnpm licenses:check` | Fails on a dependency licence that is not GPL-3.0-compatible                                                                                                                                                                                                |
| `pnpm format`         | Prettier write                                                                                                                                                                                                                                              |

## Feature workflow

For every feature:

1. **Analyze**
2. **Model**
3. **Define interfaces**
4. **Write tests**
5. **Implement domain logic**
6. **Implement infrastructure**
7. **Implement UI**
8. **Validate architecture**
9. **Document decisions** (ADR when a decision is hard to reverse)

## Licence and third-party code

Remote-Cockpit is licensed under the [GPL-3.0](LICENSE); contributions are made under the same licence. The rules ([ADR-0022](docs/adr/0022-gpl-3-licence-and-third-party-code.md)):

- **FlyByWire code** (GPL-3.0) may be reused only if you keep its copyright and licence header, list the file in `.github/fbw-derived-files.txt` and credit the source in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). `pnpm check:fbw` fails otherwise.
- **Never** add FlyByWire 3D models, textures, liveries or logos, or Airbus proprietary documents and tables. Aircraft facts (variable and event names, positions, limits) are fine.
- **Dependencies** need a GPL-3.0-compatible licence. `pnpm licenses:check` lists any that is not on the allow-list in `scripts/compliance.mjs`.
- Credit any new data source or bundled asset in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

Both checks run in CI.

## Coding standards

### TypeScript

- `strict`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` are on; don't turn them off.
- No `any`, no `@ts-ignore` / `@ts-expect-error` without a linked issue, no `as` casts to escape the type system. Parse with zod at boundaries instead.
- Prefer `readonly`, discriminated unions and exhaustive `switch` with `assertNever`.
- Units are branded types from `@remote-cockpit/domain`; never pass bare numbers across module boundaries for physical quantities.

### Architecture

Layering is enforced by `eslint.config.js` (see [ADR-0002](docs/adr/0002-clean-architecture-layering.md)):

| Package                                                                            | May depend on                                                             |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `domain`                                                                           | `shared`                                                                  |
| `checklist`, `performance`                                                         | `domain`, `shared`                                                        |
| `maps` (core)                                                                      | `domain`, `shared`                                                        |
| `application`                                                                      | the above                                                                 |
| adapters (`simbridge`, `simconnect`, `vatsim`, `infrastructure`, `maps` providers) | `application` and below; `simbridge` may also use `simconnect` (ADR-0003) |
| `apps/api`                                                                         | everything except `ui`                                                    |
| `apps/web`                                                                         | `ui`, `shared` and the pure packages only                                 |

**Adding a package?** Add it to the boundary table in `eslint.config.js` and here.

### Colours and themes (ADR-0009)

- Never write a colour value outside `packages/ui/src/theme`. The `theme/no-color-literals` lint rule enforces this.
- In `makeStyles`, use Fluent `tokens.*` and `aviationVars.*`. For canvas, map or chart code that needs real values, use `useThemeColors()`.
- When a component pairs two tokens in a new way (e.g. a new text colour on a new surface), add the pair to `CONTRAST_REQUIREMENTS`. The theme tests then guarantee it for every preset and custom accent.
- Aviation status colours carry meaning (amber = caution). Don't use them for decoration.

### React

- Functional components only.
- Components under 200 lines (target under 100).
- No data fetching in presentational components; containers use feature hooks.
- No business logic in JSX: compute in `models/` (pure) or domain packages.
- Server data goes in React Query, client-only state in Zustand. See [state management](docs/architecture/12-state-management.md).
- Features import each other only through their `index.ts`.

### Testing

- Domain/application coverage ≥ 80% (enforced by Vitest thresholds).
- Tests live next to the code (`*.test.ts`) or in the feature's `tests/` folder.
- Every simulator provider must pass the provider contract suite (`@remote-cockpit/application/testing`).
- Shared fixtures live in `testing/` entry points: `@remote-cockpit/domain/testing` (a cold & dark A320 cockpit) and `@remote-cockpit/application/testing` (fakes, the sample cockpit, the contract suite). Production code never imports them.

## Definition of Done

A feature is done only when it is:

- [ ] Implemented
- [ ] Tested (unit; integration where it crosses a process boundary)
- [ ] Documented (docs + ADR if needed)
- [ ] Typed (no escapes)
- [ ] Linted (including boundaries)
- [ ] Responsive (tablet portrait/landscape, desktop)
- [ ] Accessible (keyboard, screen-reader names, contrast in all 3 themes)
- [ ] Free of new architectural debt (reviewed)

## Commits

Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:`), with a scope where useful (`feat(taxi-assistant): …`).
