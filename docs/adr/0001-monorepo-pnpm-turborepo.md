# ADR-0001: Monorepo with pnpm workspaces and Turborepo

- **Status:** Accepted
- **Date:** 2026-11-20

## Context

The platform has two apps (web, api) and about 11 packages with strict layering. The packages must evolve together while keeping their boundaries.

## Decision

- Use **pnpm workspaces** (strict, non-hoisted `node_modules`) with **Turborepo** for task orchestration and caching.
- Internal packages export TypeScript source; there is no per-package build.
- All dependency versions are pinned exactly.
- TypeScript is pinned to **6.0.x**, because typescript-eslint does not yet support TS 7 (native).

## Consequences

- ✅ Atomic cross-package changes; one lockfile; fast cached CI.
- ✅ pnpm strictness: a package cannot import what it hasn't declared, which reinforces the layering.
- ⚠️ Contributors need pnpm. Node ≥ 25 no longer bundles corepack, so it is installed with `npm i -g pnpm`.

## Rationale

| Lens            | Rationale                                            |
| --------------- | ---------------------------------------------------- |
| Aviation        | — (enabling decision)                                |
| UX              | Faster iteration on UI and domain together.          |
| Technical       | Turbo caching keeps CI fast as packages grow.        |
| Maintainability | One place for standards, one version of each tool.   |
| Scalability     | New aircraft and provider packages are cheap to add. |
