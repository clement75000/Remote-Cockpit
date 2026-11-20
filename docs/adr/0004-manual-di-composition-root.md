# ADR-0004: Manual constructor DI in a single composition root

- **Status:** Accepted
- **Date:** 2026-11-20

## Context

The brief requires dependency injection without hidden dependencies. The options are a decorator/reflection container (Inversify, tsyringe, NestJS) or plain constructor injection.

## Decision

- Use plain **constructor injection**. Every object graph is assembled in `apps/api/src/composition-root.ts`, using factory functions that receive typed config.
- Tests assemble their own graphs, with Test providers.
- No decorators and no `reflect-metadata`.

## Consequences

- ✅ The dependency graph is explicit, type-checked and readable; missing dependencies are compile errors.
- ✅ No framework lock-in; domain classes stay framework-free.
- ⚠️ The composition root grows with the system. It will be split per bounded context (`compose/simulator.ts`, `compose/network.ts`) when it passes about 150 lines.

## Rationale

| Lens            | Rationale                                                    |
| --------------- | ------------------------------------------------------------ |
| Aviation        | —                                                            |
| UX              | —                                                            |
| Technical       | Compile-time safety beats runtime resolution errors.         |
| Maintainability | No magic: new contributors read the wiring as ordinary code. |
| Scalability     | Splitting the root per context scales linearly.              |
