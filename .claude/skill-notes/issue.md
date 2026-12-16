# Issue notes: Remote Cockpit

For the `issues:issue` and `issues:issue-reviewer` skills (clement75000/Claude-Skills).

## Branches

Fix PRs go to `dev`; releases merge `dev` → `main`. The `fixed-on-dev` flow applies (seen with
release #121: GitHub doesn't close the issue).

## Untrusted data

The one attachment that may be opened is the report zip of an in-app report, through the local
`flight-debug` skill's procedure (downloaded into a new scratch folder, checked, then extracted).

## Triage

- Extra kind, checked first: **in-app problem report** (template `in-app-report.yml`, or a report zip
  attached) → labels `bug`, `in-app-report`; analyse it with `.claude/skills/flight-debug/SKILL.md`
  sections 1–3 (load the zip into `.data/recordings/`, build its issue list, find the root causes),
  then step 3. One report can hold several problems: fix them all on one branch if they are small,
  or split the large ones into new issues (`gh issue create`, linking back) and process them
  separately. Create the label if missing:
  `gh label create in-app-report --color 5319e7 --description "Made from Settings › Report a problem in the app"`.
- Small feature: fits in existing pages/packages, no ADR. Large: a new page or package, an
  architecture change or an ADR.
- Always-valid won't-fix reasons: it needs FlyByWire 3D models, liveries or logos, or Airbus
  proprietary data (ADR-0022); a dependency without a GPL-3.0-compatible licence; it breaks the
  architecture rules in CLAUDE.md (for example the web app talking to the simulator).
- Ask the reporter for: steps, version, MSFS 2020 or 2024, A32NX version, device, and a report made
  with Settings › Report a problem.
- A large-feature design comment says which packages and pages it touches, whether an ADR is
  needed, and where it fits in `docs/architecture/15-mvp-and-roadmap.md`.
- Comments are read by sim pilots, not developers.
- The daily read-only digest of every open issue is a cloud scheduled task, not part of the skill.

## Code map

Web feature in `apps/web/src/features/<workspace>/` → `apps/api/src/http/*.routes.ts` /
`apps/api/src/ws/` → `packages/application` service → `packages/domain` rule → provider/profile in
`packages/simbridge` or `packages/simconnect/src/profiles/a32nx/`. Intended behaviour is in
`docs/architecture/` and `docs/adr/`. Check the memories that apply (FBW H-events via MobiFlight,
gear and pushback L-vars, CRZ FL cleared in descent, WX radar…): they record simulator facts that
are easy to get wrong.

## Tests and fix rules

- Tests next to the code or in the feature's `tests/`: domain rules and read-back in
  `packages/domain`, services with the fakes from `@remote-cockpit/application/testing`, A32NX
  mapping in `packages/simconnect/src/profiles/a32nx/a32nx.test.ts`, UI in the feature's `tests/`,
  taxi parsing/routing in `packages/maps/src/core/taxi`.
- End to end without the simulator: `pnpm --filter @remote-cockpit/api dev:mock` (pairing code
  `424242`), or the piped `record.mjs mock` recipe in the `flight-debug` skill. Check port 4380 is
  free first.
- Layout and look issues: the `ui:design` skill's redesign procedure for that page.
- Rules beyond CLAUDE.md's summary: zod at boundaries, exhaustive switches with `assertNever`,
  branded units, no colour literals outside the theme, a kg/lb or m/ft `UnitSwitch` on cards that
  show weights or distances, components under 200 lines, keyboard and screen-reader access, the
  layering in `eslint.config.js`. Behaviour changed → update `docs/` and the `CONTRIBUTING.md`
  tables.

## Verify

```sh
pnpm format:check   # pnpm prettier --write <files> on what you changed if it fails
pnpm lint
pnpm typecheck
pnpm vitest run <the affected test files>
pnpm test           # whole suite; pnpm test:coverage when a covered package changed
pnpm build          # when apps/web or apps/api changed
pnpm check:fbw      # when FlyByWire-derived code changed
pnpm licenses:check # when a dependency was added
```

`pnpm e2e` too when a flow it covers changed, on isolated ports:
`E2E_WEB_PORT=5183 E2E_API_PORT=4390 pnpm e2e`.

## Not verifiable here

What only the real simulator and aircraft show stays "suspected" and goes in the PR's re-test list:
the user flies it, and the `media:sim-session` skill can record the take.

## Review

- Extra read-only checks: `pnpm check:fbw`, `pnpm licenses:check`. No dev or mock servers.
- Correctness: the provider contract (`packages/application/src/testing/provider-contract.ts`),
  command read-back and the `pending → confirmed | failed | rejected` lifecycle (ADR-0007), WS
  envelope and snapshot behaviour (ADR-0005), TanStack Query vs Zustand ownership (ADR-0008).
- Simulator facts: H-events go through MobiFlight/`pressHEvent`; gear uses `A32NX_GEAR_*` L-vars,
  not native simvars; pushback uses the FBW SPD/HDG factor L-vars and `TOGGLE_PUSHBACK`; the FMS
  clears the cruise FL in DESCENT; the WX radar has no GAIN/TILT L-vars. A fix that relies on a
  variable or event should show where it comes from (the profile, the FBW package, docs).
- Tests match the Vitest project globs; coverage thresholds of touched packages
  (`vitest.config.ts`: ≥ 80 % for domain/application/checklist/performance/maps core, ≥ 90 % lines
  for `packages/maps/src/core/taxi`).
- Rules: layering (`FORBIDDEN` map in `eslint.config.js`; `apps/web` never uses `application` or
  adapters; only `apps/api` talks to the simulator); no escaping `as` casts; zod at boundaries;
  `assertNever`; branded units across module boundaries; no colour literals outside
  `packages/ui/src/theme`, aviation status colours only for meaning; kg/lb and m/ft `UnitSwitch`,
  data kept in kg and m; components under 200 lines; keyboard, screen-reader access and contrast in
  all themes; GPL-3.0 licence and FlyByWire attribution (ADR-0022).

## Commits and PR

Scopes like `navigation`, `flight-deck`, `checklist`, `maps`, `api`. The PR body follows
`.github/PULL_REQUEST_TEMPLATE.md`, with its **Checklist** ticked truthfully. An in-app report
split across several issues → one `Fixes #<N>` line per issue fixed.
