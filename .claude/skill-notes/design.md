# Design notes: Remote Cockpit

For the `ui:design` skill (clement75000/Claude-Skills). A bare route (`/ops/performance`) is a page
of the web app.

## Source of truth

[docs/architecture/17-pilot-ux-redesign.md](../../docs/architecture/17-pilot-ux-redesign.md): §2
human-factors rules, §6 design system, §7 responsive strategy (the audit's size classes), §8
wireframes. Read §2, §6, §7 and the page's §8 wireframe, if there is one, before judging anything.
Also respect the memories "pilot-first UI, dedicated pages" and "unit switches on cards".

## Locate the page

Route → [apps/web/src/app/navigation/sections.tsx](../../apps/web/src/app/navigation/sections.tsx)
→ the page component → its feature folder `apps/web/src/features/<feature>/` (`components/`,
`hooks/`, `models/`). The shell around it: `app/shell/SectionLayout.tsx`, page keys, status strip.
The dominant element is the §2.4 one (FCU windows, checklist line, map…).

## Serve it (isolated ports)

Never start a mock API on 4380/5173: a leftover one hijacks the user's real-simulator session.

```sh
RC_PORT=4390 pnpm --filter @remote-cockpit/api dev:mock          # RC_MOCK_SCENARIO=ground for the taxi page
RC_API_URL=http://127.0.0.1:4390 pnpm --filter @remote-cockpit/web exec vite --port 5183 --strictPort --bypass-lock
```

`--bypass-lock` runs beside the user's own `pnpm dev`; not `dev -- …` (vite gets a literal `--` and
ignores the port). Then audit with
`--base http://localhost:5183 --code 424242` (the mock's pairing code). Run it once more with
`--density cockpit` (largest targets, large text) and with `--theme night` and light if colour is in
scope.

## Extra checklist (pilot perspective)

- Flight controls (FCU, radios, AP keys) never scroll at any size (§2.7); `main` never scrolls.
- Readouts use the type ramp (`readout-hero/xl/l`, `label-key`, `label-caption`); values ≥ 16 px.
- Colour semantics (Airbus): magenta managed, cyan selected/armed, green active, amber caution, red
  warning, never alone.
- Every §6.6 state (armed, pending, failed, stale, unavailable) has room and doesn't shift the layout.
- Weight cards have a kg/lb, distance cards an m/ft `UnitSwitch` in the header.
- Spacing tokens 4/8/12/16/24/32/48, gutters 16/24/32 by size class; touch targets from
  `touchTarget.*` (standard/flightControl/critical per role); radii 6 (keys) / 10 (panels);
  elevation by surface step, not shadow. Irreversible actions guarded (§2.8); reach per §2.5.
- Fewer taps: no panel that should be its own page stacked under another (ask before moving
  features between pages).

## Styling rules

Components < 200 lines (split them), pure layout logic in `models/`, presentational components
don't fetch, features import each other only via `index.ts`. Fluent `makeStyles`, `tokens.*`,
`aviationVars.*`, `touchTarget.*` from `packages/ui/src/theme`; **no colour literals** outside the
theme (lint enforces it). A new reusable layout primitive goes in `packages/ui`. New token pairs →
`CONTRAST_REQUIREMENTS`.

## Verify

`pnpm lint`, `pnpm typecheck`, `pnpm vitest run apps/web` (update tests that assert on structure),
and the page's e2e spec plus `apps/web/e2e/mobile-layout.spec.ts`:
`E2E_WEB_PORT=5183 E2E_API_PORT=4390 pnpm e2e <spec>`.
