# Remote-Cockpit

A pilot operations platform for Microsoft Flight Simulator 2020/2024. It combines remote cockpit
control, an airline-style EFB, airport navigation with a taxi assistant, VNAV monitoring and a
VATSIM companion. It runs on a tablet, a second monitor, a desktop or a home-cockpit touchscreen.
The first supported aircraft is the FlyByWire A32NX.

> **Status: Phase 5 (Flight plan).** The MVP (Phases 0–4) plus the flight plan:
>
> - device pairing, SimBridge + SimConnect and Mock providers, and live aircraft status;
> - the themed moving map with OpenStreetMap airport diagrams;
> - the taxi assistant (typed ATC clearance → route, hold-short and runway alerts);
> - flight plans from SimBrief or MSFS `.pln` files, with server-side leg sequencing shown on every device;
> - the accessible theme system.
>   See the [roadmap](docs/architecture/15-mvp-and-roadmap.md).

## Quick start

```sh
npm i -g pnpm@12.21.0        # or prefix every command with: npx pnpm@12.21.0
pnpm install
pnpm dev                     # API on :4380 (real simulator), web on http://localhost:5173
pnpm --filter @remote-cockpit/api dev:mock   # API with a simulated A32NX, pairing code 424242
```

The other commands are listed in [CONTRIBUTING.md](CONTRIBUTING.md): lint, typecheck, test, build and e2e.

## Documentation

Start with [docs/README.md](docs/README.md). It covers the 21 architecture deliverables and the ADRs.

## Repository layout

| Path         | Contents                                                                               |
| ------------ | -------------------------------------------------------------------------------------- |
| `apps/api`   | Fastify backend: the composition root and the only process that talks to the simulator |
| `apps/web`   | React + Fluent UI web app, organised in six pilot sections                             |
| `packages/*` | `domain`, `application`, the pure bounded contexts, the adapters, `ui` and `shared`    |

## Contributing

Issues and pull requests are welcome. Before you open a pull request:

- Branch from `dev` and set the PR's base to **`dev`**, not `main` (GitHub suggests `main`). `main` only receives releases from `dev`.
- Write commit messages as [Conventional Commits](https://www.conventionalcommits.org) with a scope, for example `fix(maps): …`.
- Make sure `pnpm lint`, `pnpm typecheck` and `pnpm test` pass. CI runs them, plus the end-to-end tests, and a PR can't be merged until they pass.
- Update the docs if behaviour changes.
- Give any new dependency a GPL-3.0-compatible licence (`pnpm licenses:check`). Never add FlyByWire 3D models, liveries or logos, or Airbus proprietary data.

The coding standards, the architecture rules and the definition of done are in [CONTRIBUTING.md](CONTRIBUTING.md).

**Found a security problem?** Don't open an issue: report it privately as described in [SECURITY.md](SECURITY.md).

## Support

Remote-Cockpit is free, with no paid version. If you'd like to support it, there's a Ko-fi link under **Settings › About**.

## License

Remote-Cockpit is free software under the [GNU GPL v3.0](LICENSE). Third-party components and credits are listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

_For simulation use only._
