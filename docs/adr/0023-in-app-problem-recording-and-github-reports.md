# ADR-0023: Problems are recorded in the app and reported as GitHub issues with a zip

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

Most bugs only show up in someone's real flight: their aircraft version, their network, their tablet. Before this decision, reporting one meant running a separate console program (`RemoteCockpitRecorder.exe`), typing a pairing code, finding the zip it wrote, and filing an issue by hand. That program could not see the server's log. Nothing recorded what the pilot tapped. The installed app had no error capture and showed no version. Few problems were reported, and those that were often lacked the facts needed to find the cause.

Several decisions here are hard to reverse:

1. what is recorded, and where it happens;
2. whether recording is always on;
3. how a report leaves the user's PC;
4. what a public report may contain.

## Decision

### The API records; every device reports what it saw

- `DiagnosticsRecorder` (`apps/api/src/diagnostics/`) keeps **one recording at a time** for every device. Any paired device starts it, and every device shows it with a REC timer in the status strip.
- The server records its own data, with no extra process and no pairing slot:
  - its **log**: a pino tee stream, raised to `debug` while recording;
  - **every telemetry channel**: an internal observer of the `TelemetryHub` that WebSocket clients also use, throttled per channel (position at 1 Hz);
  - **each command's lifecycle**.
- Clients add what only they see, in batches every 2 s to `POST /api/v1/diagnostics/recording/events`:
  - taps, named by their accessible name and their state before the tap (`AP1 (was off)`);
  - page changes;
  - every API call with its status;
  - JavaScript errors, with stacks and React component stacks;
  - the telemetry link's state;
  - the device and web build.

  Event times are moved onto the server's clock using the batch's `sentAt`. Text the pilot types into the app is never recorded.

- The folder format is the one `pnpm record` writes (`api.log`, `ws.jsonl`, `commands.jsonl`, `notes.jsonl`, `session.json`), plus `ui.jsonl` and `report.json`. The same analyser (`scripts/flight-recorder/analyze.mjs`) and the flight-debug skill read both.

### Start and stop, not always on

- The pilot starts a recording when they want one, and adds one-tap notes when something goes wrong. A recording stops on its own after 2 h or 50 MB and then waits for its report. The server keeps the last 10 reports in `RC_DATA_DIR/recordings`.
- With nothing recorded in the background, the app costs nothing when nobody is reporting. That matters because the API shares the CPU with MSFS.
- For a problem nobody recorded, each device always keeps its last 50 errors in memory. A report made without a recording is a **snapshot**: every channel's current state, the device, and those errors. A page that crashes shows a screen with **Reload** and **Report this problem** (a route `errorElement`), so a crash becomes a snapshot report in two taps.

### A zip attached to a prefilled GitHub issue

- Stopping produces a report: the user's description, a digest (counts of failed commands, HTTP errors, warnings, app errors, telemetry gaps), and a zip written by the API itself, with no extra dependency.
- The report screen offers two buttons:
  - **Download the report (.zip)**: fetched with the device token, then saved by the browser;
  - **Open the GitHub issue**: the `in-app-report` issue form, filled in from the URL with the description, digest, report id and versions. The URL is cut to stay under 7 KB.
- The user drags the zip into the issue. GitHub cannot take a file through a URL, so this one step stays manual.
- No hosted upload service is used: it would need a backend, storage, and privacy handling for what is a free, local app.
- The issue form's field ids and `issue-url.ts` must stay in step.

### What a public report may contain

- Issues are public, so data is redacted before it is written, not when it is shared:
  - keys named `authorization`, `token`, `cookie`, `password` or `secret` are dropped;
  - IPv4 addresses are masked (`127.0.0.1` stays), and `remoteAddress` becomes `this-pc` or `lan`;
  - `token`, `username`, `userid`, `pilotid` and `key` query values are replaced.
- The device context lists display preferences only, never SimBrief or VATSIM identities.
- The flight plan, the aircraft's state and the app's logs are included. The report screen says so before the user opens the issue.

### Builds carry their commit

`/health` gains `commit`. The API (`build.mjs`) and the web app (`vite.config.ts`) embed their git commit at build time: `abc1234`, `abc1234-dirty`, `RC_BUILD_COMMIT` when built without git, `dev` from source. About shows both commits, and reports carry both, so a browser running an older build than the server is visible.

## Consequences

- Reporting needs nothing beyond the app and a GitHub account. `RemoteCockpitRecorder.exe` is no longer needed for testers. `pnpm record` stays for development and sim sessions.
- Claude Code can work from an issue number: download the zip, extract it into `.data/recordings/`, run the analyser, and trace a tap to its command and its read-back.
- While recording, the server logs at debug level and writes a few kB/s to disk.
- Recording is shared by every device. Two people reporting at once share one recording.
- A report from a production build has minified stacks. The message, component stack, tap labels and server log usually pin the cause; source maps are not shipped.
