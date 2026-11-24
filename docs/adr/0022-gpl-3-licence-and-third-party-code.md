# ADR-0022: Remote-Cockpit is GPL-3.0, and third-party code is checked in CI

- **Status:** Accepted
- **Date:** 2026-11-24

## Context

Remote-Cockpit had no licence: by default nobody could reuse it, and it was unclear what it could reuse. It is free, with no paid version, and it is built around the FlyByWire A32NX and SimBridge, which are GPL-3.0 (the A32NX's 3D models are CC BY-NC 4.0). Risk R4 kept FlyByWire's GPL code out because a non-GPL project may not include it. Two decisions are hard to reverse:

1. the project's licence, which every contribution is then made under;
2. what code and data from others may enter the repository, and how that is enforced.

## Decision

### GPL-3.0-only

- The project is licensed under the GNU GPL v3.0 only (`LICENSE`, `"license": "GPL-3.0-only"` in every `package.json`). Anyone may use, change and share it; a modified version that is distributed must stay GPL-3.0 with its source.
- GPL-3.0 is the licence of FlyByWire's code, so their code may now be reused, with conditions (below). It also keeps a closed, paid fork from being made of a free project.

### Third-party code and data

- **FlyByWire code** may be reused only if the file keeps FlyByWire's copyright and licence header, is listed in `.github/fbw-derived-files.txt`, and is credited in `THIRD-PARTY-NOTICES.md`. `pnpm check:fbw` (CI) fails on any tracked file with a FlyByWire copyright or GPL header that is not listed.
- **Never used:** FlyByWire 3D models, textures or liveries (CC BY-NC 4.0 and Microsoft's Game Content Usage Rules), FlyByWire logos, and Airbus proprietary documents (FCOM, QRH, performance tables).
- **Aircraft facts** (variable and event names, station positions, limits) may be used; they describe the aircraft being flown.
- **Dependencies** must have a GPL-3.0-compatible licence. `pnpm licenses:check` (CI) fails on any production dependency whose licence is not on the allow-list in `scripts/compliance.mjs`, or is unknown.
- **Notices ship with the program:** `pnpm build` writes every included package's licence text to `apps/web/dist/THIRD-PARTY-LICENSES.txt`, served by the app and included in the installer's package with `LICENSE` and `THIRD-PARTY-NOTICES.md`.
- ADR-0018 stays as decided: the performance model remains clean-room, because it also avoids proprietary Airbus data and keeps the model ours and explained.

## Consequences

- ✅ Reusing FlyByWire code is now possible, and a pasted file without credit is caught in CI.
- ✅ A dependency with an incompatible licence is caught before it ships.
- ⚠️ Anyone who receives a build is entitled to its source. While the repository is private, builds should only be shared with people who can see the source, or the source should be offered with them.
- ⚠️ Changing the licence later needs the agreement of every contributor whose code is in the project.

## Rationale

| Lens            | Rationale                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------------ |
| Aviation        | The A32NX community's code and knowledge can be built on, rather than re-derived.                      |
| UX              | Pilots get a free tool that cannot be turned into a closed, paid copy.                                 |
| Technical       | Two CI checks turn the licence rules into mechanical guardrails.                                       |
| Maintainability | Every borrowed file is listed in one place with its origin; notices are generated, not hand-kept.      |
| Licensing       | One licence, compatible with FlyByWire's; R4 is now handled by attribution instead of exclusion alone. |
