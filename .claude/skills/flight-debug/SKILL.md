---
name: flight-debug
description: Analyse a recorded Remote Cockpit play session (made with `pnpm record`) to find what worked and what didn't in game — commands that failed or were rejected, buttons that never reached the API, HTTP errors, server errors, simulator link drops, telemetry gaps — then find the root causes in the code and fix them. Use when the user says they recorded a session or flight, asks to analyse/debug/review a recording or what went wrong in game, or asks how to record their actions in the sim.
argument-hint: '[recording folder | "list" | "how"]'
---

# Flight debug: recorded session → root causes → fixes

The recorder (`scripts/flight-recorder/record.mjs`) runs the app, pairs itself as a device called
"Flight recorder", and writes `.data/recordings/<timestamp>/`:

| File             | Holds                                                                                         |
| ---------------- | --------------------------------------------------------------------------------------------- |
| `summary.md`     | Generated report. **Read it first.**                                                          |
| `notes.jsonl`    | The pilot's typed notes (`{t, text, context: {position, autoflight, recentCommands}}`).       |
| `commands.jsonl` | Each command status change: `pending → confirmed \| failed \| rejected`, with `outcome` code. |
| `ws.jsonl`       | Every WS channel, recorded on change (position at 1 Hz); `kind: "recorder"` marks reconnects. |
| `api.log`        | Raw server output. `<iso> [api \| ]<pino JSON>`. Requests are correlated by `reqId`.          |
| `session.json`   | Mode (`dev`/`mock`/`prod`/`attach`), git commit and branch, health at start and end.          |

The pilot's notes are the most important signal: each one is something they noticed. Treat every
note as a bug report to explain, even when the logs look clean.

## If the user asks how to record

Claude cannot fly. Give them the steps from "How to use" at the bottom and stop there.

## 1. Load the recording

- `$ARGUMENTS` empty → latest recording. `list` → run `node scripts/flight-recorder/analyze.mjs --list` and ask which one.
- Regenerate the summary (it may be missing if the session crashed):
  `node scripts/flight-recorder/analyze.mjs [folder]`, then read `summary.md`.
- A **zip from a beta tester** (made by `RemoteCockpitRecorder.exe`, `pnpm record:exe`): unzip it
  into `.data/recordings/` first. `session.json` then has `recorder: "standalone-exe"`, the commit
  the .exe was built from and the tester's `os`. `api.log` is empty (an attached recorder cannot
  see the server output): rely on command outcomes, notes and `ws.jsonl`, and ask the user for
  the tester's server-window text if a server-side cause is suspected. Check
  `simulator.connection.simulatorVersion` to tell MSFS 2020 from 2024.
- Check `session.json`: if `gitCommit` differs from `git rev-parse --short HEAD`, the code changed
  since the recording; look at `git log <commit>..HEAD` before blaming current code, and say so.
  `gitDirty: true` means the session ran uncommitted code.

## 2. Build an issue list

One entry per distinct problem, with evidence (times as `T+mm:ss`, reqIds, command ids). Sources,
in priority order:

1. **Each pilot note.** The summary lists what happened ±30 s around it. Classify:
   - _No command or write request in the window_ → the click never left the UI (web bug: disabled
     control, handler not wired, guard dialog, wrong feature hook), or the action is something the
     app doesn't support yet. Look in `apps/web/src/features/<workspace>/`.
   - _Command `rejected`_ → a domain rule refused it (`packages/domain/src/cockpit/command-rules.ts`).
     Decide whether the rule is right (value really invalid) or wrong (rule too strict, UI offered a
     value it shouldn't, unit mismatch such as kt vs Mach or ft vs FL).
   - _Command `failed`_ → it was sent but read-back never saw the expected state within 1 s
     (`packages/domain/src/cockpit/readback.ts`). Usually the A32NX profile writes the wrong
     LVAR/event or reads back the wrong variable: `packages/simconnect/src/profiles/a32nx/`
     (`a32nx-commands.ts`, `a32nx-cockpit-state.ts`). Check whether the state did change later in
     `ws.jsonl` (`aircraft.autoflight` / `aircraft.systems`): a late change means the timeout or
     the predicate is too tight, no change means the write itself is wrong.
   - _Confirmed, but the pilot says it didn't work_ → the read-back predicate is checking the wrong
     thing, or the UI shows stale state (TanStack Query cache, `setQueryData` path in the web app).
2. **Commands table**: any type with failures or pending-at-end, and p95 round trips above ~500 ms.
3. **HTTP errors**: 5xx are always bugs. 4xx: 401 = pairing/token issue, 422/409 see above, 404 on a
   data route = missing data (airport layout, flight plan). Find details with
   `grep '"reqId":"req-42"' api.log`.
4. **Server warnings/errors**: group by root cause, not by message; read the stack in `api.log`.
5. **Simulator link / telemetry**: disconnects, WS reconnects, position gaps ≥ 5 s, channels that
   never carried data (e.g. `flightPlan` empty although the pilot loaded one).

To dig into `ws.jsonl` / `commands.jsonl`, use short `node -e` scripts that filter by `channel` and
time window rather than reading whole files; they can be large after a long flight.

## 3. Find the root cause

For each issue, follow the data path for that feature and confirm the cause in the code before
changing anything: web feature → `apps/api/src/http/*.routes.ts` → `packages/application` service →
domain rule → provider/profile (`packages/simbridge`, `packages/simconnect`). Architecture notes in
`docs/architecture/` and ADRs in `docs/adr/` explain intended behaviour (ADR-0007 for commands).

Label each cause **confirmed** (reproduced or read unambiguously in code) or **suspected** (needs
the real simulator). Never present a guess as confirmed.

## 4. Reproduce, then fix

- Write a failing test first, next to the code: domain rules and read-back in `packages/domain`,
  services with the fakes from `@remote-cockpit/application/testing`, A32NX mapping in
  `packages/simconnect/src/profiles/a32nx/a32nx.test.ts` (with `testing/fake-simconnect.ts`), UI in
  the feature's `tests/`. Providers must still pass `provider-contract.ts`.
- To reproduce end to end without the simulator: `node scripts/flight-recorder/record.mjs mock`
  with piped input, pairing a second device with code `424242` and sending the command with curl;
  the session stops when the piped input ends. Example:
  ```sh
  { sleep 15; T=$(curl -s -X POST localhost:4380/api/v1/pairing -H 'content-type: application/json' \
      -d '{"code":"424242","deviceName":"repro"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')
    curl -s -X POST localhost:4380/api/v1/commands -H "authorization: Bearer $T" \
      -H 'content-type: application/json' -d '{"command":{"type":"autoflight.set","button":"ap1","on":true}}'
    sleep 3; echo "repro note"; sleep 2; } | node scripts/flight-recorder/record.mjs mock
  ```
  Check port 4380 is free first. The mock cannot reproduce wrong LVAR/event names: those need a
  profile unit test plus a re-check in the real sim.
- Fix following CLAUDE.md (strict types, branded units, no colour literals, layering rules).
- Run `pnpm lint`, `pnpm typecheck` and `pnpm test` (or the affected test files) and report the
  real results. Don't commit unless the user asks; if they do, use Conventional Commits with a scope.

## 5. Report

Start with a short verdict (what worked, what didn't). Then a table:

| #   | What the pilot saw | Evidence | Root cause (confirmed/suspected) | Fix | Verified by |
| --- | ------------------ | -------- | -------------------------------- | --- | ----------- |

End with what to re-test in the sim next session, for anything only the real aircraft can confirm.

## How to use (tell the user this when they ask)

1. Start the app through the recorder instead of `start.ps1` / `pnpm dev`:
   - `pnpm record` — dev mode, real simulator (web on http://localhost:5173)
   - `pnpm record prod` — built app on :4380 for the tablet on the LAN (`pnpm build` first)
   - `pnpm record mock` — simulated A32NX, pairing code 424242
   - `pnpm record --attach http://127.0.0.1:4380 --code 123456` — app already running; the code is
     the one shown in its console.
2. Fly as usual. The recorder prints command results (✓ / ✗), HTTP errors, warnings and the pairing
   code for the tablet.
3. Whenever something looks wrong — or right, after a fix — type a short note in the recorder window
   and press Enter, e.g. `AP1 pressed, nothing on the FCU` or `taxi route went through closed
taxiway B`. Notes right after the moment work best: they capture the aircraft state.
4. Press Ctrl+C to stop. The recording and `summary.md` land in `.data/recordings/<timestamp>/`.
5. In Claude Code run `/flight-debug` (latest recording) or `/flight-debug <folder>`.
