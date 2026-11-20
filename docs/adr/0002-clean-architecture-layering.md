# ADR-0002: Clean Architecture layering, enforced mechanically

- **Status:** Accepted
- **Date:** 2026-11-20

## Context

The brief requires a simulator-independent core, no business logic in the UI, and no hidden dependencies. Guidelines alone erode over time.

## Decision

1. Layers: `domain` → `checklist` / `performance` / `maps/core` → `application` → adapters → `apps/*`. Dependencies point inward only.
2. Enforcement:
   - **ESLint `no-restricted-imports`**, configured per package in the root `eslint.config.js`.
   - **pnpm strict resolution**: an undeclared dependency does not resolve.
3. `apps/web` does not declare `application` or any adapter as a dependency.

We considered `eslint-plugin-boundaries`. Its configuration API changed significantly in v7. The core rule plus pnpm strictness gives the same guarantees with less configuration.

## Consequences

- ✅ A layering violation fails `pnpm lint` in CI.
- ⚠️ A new package needs a new block in the boundary config, which is documented in CONTRIBUTING.

## Rationale

| Lens            | Rationale                                                                                                |
| --------------- | -------------------------------------------------------------------------------------------------------- |
| Aviation        | Aviation logic (limits, invariants) is testable in isolation, the way certified software is partitioned. |
| UX              | The UI stays thin and fast to change.                                                                    |
| Technical       | Swapping a provider never touches the core.                                                              |
| Maintainability | Architecture erosion is caught automatically.                                                            |
| Scalability     | New adapters plug in without affecting existing ones.                                                    |
