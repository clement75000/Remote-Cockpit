---
name: sim-session
description: Drive the Remote Cockpit app against the REAL simulator (MSFS + FlyByWire A32NX) through a full departure — gate to climb — step by step along the app's own normal checklists, with or without recording a picture-in-picture video (game full screen with sound, app in the corner) and a titled final cut. Also a hands-off watch mode: the user flies and uses the app themselves while it records and logs every app input. Use when the user asks to test the app in the real sim end to end, run a flight/departure through the app, film/record/make a video or demo of the app in the game, record themselves flying with the app, or reuse "the sim session workflow".
argument-hint: '[record | no-record] [step name | "watch" | "compose" | "edit" | "check"]'
---

# Sim session: the app flies the checklists, the pilot flies the aircraft

Scripts in `.claude/skills/sim-session/scripts/`. Each **step** is a Playwright script that
uses the running app exactly like a tablet (clicks on the real UI) and reads the aircraft through
the app's own REST API. `run-step.mjs` runs one step and exits; with `--record` it also films it.

```sh
cd .claude/skills/sim-session/scripts
node run-step.mjs steps/<step>.mjs [--record] [--pilot-ready] [--headed] [--name <take>] [--session <dir>] [--config <flight.json>]
node compose.mjs <session dir> [--skip a,b]          # recorded steps → <session>/preview.mp4
node edit.mjs <session dir> <session>/edl.json       # titled cut → <session>/final.mp4
```

`$ARGUMENTS`: `record` → pass `--record` to every flight step; `no-record` (default) → don't.
A step name runs only that step; `watch` runs a hands-off watch take (below); `compose` assembles
the preview; `edit` makes the titled cut; `check` runs 05 + 06 only.

Session folder (default `.data/sim-sessions/<local date>/`, gitignored): `flight.json`, `shots/`,
`logs/<step>.log` (every step's log, times = seconds into its video segment),
`video/<step>/{app.mkv, game.mkv, game.wav}` (older takes: `page@*.webm`), `marks.jsonl` (start times for alignment),
`loadsheet.txt`, `mcdu.txt` (the MCDU cards), `segments/`, `preview.mp4`, `edl.json`, `final.mp4`,
`PILOT` (camera lock, below), `STOP` (below). The browser profile (pairing) is shared in
`.data/sim-sessions/browser-profile/`.

## What Claude cannot do — and the pilot (user) must

Load the flight (aircraft cold and dark at a gate, windowed or borderless MSFS), the MCDU (= FMS:
INIT REQUEST, INIT B, PERF TAKE OFF), steering on the ground (taxi), rotation at VR, and anything
in the sim's menus. Say exactly what and when, one short checklist at a time, and wait for their
"ready". Never run the next step before that "ready" — not even to fetch data for them.

**MCDU cards**: whenever the pilot must type in the MCDU, give them the step's MCDU card — every
value, in MCDU field order and format — never a partial list or "see the OFP". `20-planning`
prints **INIT A / INIT B** (FROM/TO, FLT NBR, CI, CRZ FL, runway/SID, ZFW/ZFWCG, BLOCK in tonnes)
from the OFP (`GET /flight-plan`) and the loadsheet; `30-cockpit-prep` prints **PERF TAKE OFF**
(RWY, V1/VR/V2, FLAPS/THS, FLEX, TRANS ALT, THR RED/ACC, ENG OUT ACC) from the app's perf result
and flight.json, plus the FCU altitude. Both are appended to `<session>/mcdu.txt` (`mcdu.mjs`).
A `?` in a card = the app lacks it: ask the pilot or read the OFP, and say which.

## The pilot's camera — enforced by a lock file

**No automatic camera change while the pilot works the MCDU or taxis.** This is code, not a
convention: `manual(reason)` writes `<session>/PILOT`; while it exists `cam`/`act`/`scene` do
nothing, in every step and every process. Who sets and clears it:

| Phase               | Lock set by                        | Released by                                                                      |
| ------------------- | ---------------------------------- | -------------------------------------------------------------------------------- |
| MCDU INIT A/B       | end of `20-planning`               | `--pilot-ready` on `30-cockpit-prep`, after the pilot's "ready"                  |
| MCDU PERF TAKE OFF  | end of `30-cockpit-prep`           | `--pilot-ready` on `40-before-start`, after the pilot's "ready"                  |
| Taxi → lineup → AP1 | end of `60-after-start` (+ 65, 70) | only `auto()` when AP1 is on (`70-takeoff`); `--pilot-ready` refuses a taxi lock |

run-step prints `camera LOCKED, no cuts this step: pilot …` when a step starts under a lock. If
the pilot asks for no camera changes at any other time: `config.camera = "off"` in flight.json.
Never delete `PILOT` by hand while the pilot is busy.

## Setup (once per machine)

1. App running and connected to the sim: `GET http://127.0.0.1:4380/api/v1/health` →
   `simulator.connection: connected` (SimBridge + SimConnect). The installed app or `pnpm dev`.
2. Pair: ask the user for the 6-digit code in the server window (rotates every **10 min**: use it
   at once) → `PAIR_CODE=123456 node run-step.mjs steps/00-pair.mjs`.
3. Recording only: `winget install --id Gyan.FFmpeg -e` (the scripts find it in WinGet even when it
   is not on PATH); game sound needs a venv with PyAudioWPatch (not soundcard: its loopback drops
   about half the audio as silent gaps and drifts behind the picture):
   `python -m venv .data/sim-sessions/audio-venv && .data/sim-sessions/audio-venv/Scripts/python -m pip install pyaudiowpatch`.
   Find the device MSFS plays on (loopback devices: `python -I -c "import pyaudiowpatch as pa; print([d['name'] for d in pa.PyAudio().get_loopback_device_info_generator()])"`) → `capture.audioDevice`.
4. Copy `flight.example.json` to `<session>/flight.json` and fill it for the flight (below). Check
   the aircraft position (`05-preflight-check` prints heading/altitude) against the gate the user
   says they are at.

## flight.json

| Key                                                                     | Meaning                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `simbriefId`                                                            | SimBrief username or pilot ID (the user's)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `squawk`, `initialAltitudeFt`, `transitionAltitudeFt`, `clearedLevelFt` | ATC / SID values                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `flaps`, `toTrim`                                                       | takeoff config; `toTrim` like `"0.8 UP"` (the app does not compute THS: ask the pilot for the MCDU value)                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `pushback.targetHeading`, `pushback.speed`                              | heading the nose must end on (toward the first taxiway); tug factor, **0.3** (the user wants it slow)                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `taxiClearance`                                                         | must resolve — `08-taxi-route-test` tests it (or `CLEARANCES="a\|b"` to try alternatives)                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `runwayHeading`                                                         | magnetic, for lineup detection                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `camera`                                                                | `auto` (director) or `off` (never touch the sim camera)                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `capture`                                                               | `outputIdx` (monitor), `crop` (`"auto"` default: the MSFS client area found at record start, none when full screen; `"none"` = whole monitor; `"W:H:X:Y"` fixed, goes stale if the sim changes window mode), `encoder` (`h264_nvenc`; `libx264` without NVIDIA), `audioDevice`, `appWidth` (app video width, default 1080; lower = less CPU), `appWindow` (`"x,y"`: where the headed window opens), `appViewport` (`"WxH"` browser size, default `1180x820`), `drawMouse` (default `false`: no mouse pointer in the game video) |
| `watch`                                                                 | `90-watch` only: `startPath` (default `/flight/map`), `maxMinutes` (0 = until STOP or the window closes)                                                                                                                                                                                                                                                                                                                                                                                                                        |

## Running a departure

Before anything: `05-preflight-check`, `08-taxi-route-test` and `06-ui-sanity` (no recording, no
aircraft action). Then, one at a time, waiting for the pilot where marked **PILOT**:

| Step                | Does (through the app)                                                                                                              | Then                                                                        |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `10-cold-dark`      | BAT, EXT PWR (waits for the GPU's AVAIL), APU, crew oxy, ADIRS NAV, signs, nav lights → COLD & DARK; jet bridge, baggage, catering  | —                                                                           |
| `20-planning`       | SimBrief OFP, map, OFP page; W&B Load from SimBrief → FROM OFP → SEND TO AIRCRAFT; INIT card; **locks the camera**                  | **PILOT**: MCDU INIT A/B (give the INIT card), "ready"                      |
| `30-cockpit-prep`   | `--pilot-ready`. Fuel pumps, seat belts, QNH, FCU altitude → COCKPIT PREP; PERF FROM FLIGHT, PERF card; **locks the camera**        | **PILOT**: PERF TAKE OFF (give the card), THS → `toTrim`, "ready"           |
| `40-before-start`   | `--pilot-ready`. Squawk, services away, doors, **waits APU AVAIL**, EXT PWR off, APU bleed, GPU away, beacon → BEFORE START         | —                                                                           |
| `50-pushback-start` | tug, closed-loop steering to `targetHeading`, ENG 2 then ENG 1 during the push, stop, brake, release → ENGINE START                 | —                                                                           |
| `60-after-start`    | NORM, APU off, spoilers, rudder trim, flaps, T.O. trim → AFTER START; lights, autobrake MAX, PWS, T.O CONFIG, taxi route; **locks** | start `65-taxi` first, then **PILOT**: brake off, taxi                      |
| `65-taxi`           | sets the taxi route again (new browser), follows on the map, TAXI checklist when rolling; ends stopped near the route's end         | **PILOT**: stops at the holding point, "ready" (if it does not end: `STOP`) |
| `70-takeoff`        | TCAS, XPDR, lights, cabin call (CALLS ALL) → BEFORE TAKEOFF (no cuts); waits lineup (heading, brake off, < 5 kt) → FLX              | **PILOT**: lines up, releases brakes, rotates at VR, AP1                    |
| (same)              | gear up, AP1, CL, flaps 0, spoilers, lights, STD, cleared level → AFTER TAKEOFF; landing lights at FL100; ends above FL110          | —                                                                           |
| `80-broll`          | clean shots for the edit (`SCENE=gate\|pushback\|climb\|cruise`, `SECONDS`); refuses when nobody is on AP                           | —                                                                           |

Long steps (`50`, `65`, `70`): run with `run_in_background` (output redirected) and a Monitor on
`<session>/logs/<step>.log` (`tail -F … | grep -E --line-buffered` the milestones **and**
`STEP FAILED|WARNING|error`), so you can relay milestones and answer the user meanwhile. Keep
foreground commands under the 10-min tool limit: a timed-out foreground step is killed.

## Watch mode: the pilot flies and uses the app, the session only records

`90-watch` drives nothing: no click, no command, no camera cut, no tug stop on failure. It opens the
app in a **visible** browser window (run-step runs any step exporting `watch = true` headed) where
the pilot uses the app with mouse or touch, and while they fly it:

- with `--record`, records exactly like a flight step: game full screen + sound, that window → the
  PiP in the corner, the touch indicator (ring + control name) on the pilot's own taps;
- logs every app input to `logs/<take>.log` and `logs/<take>.inputs.jsonl` (`{t, kind, …}`, `t` =
  seconds into the take): `tap` (control name), `input` (typed/selected value; passwords never),
  `key` (Enter/Esc/Tab/arrows), `page` (route changes), `request` (every POST/PUT/DELETE the app
  sends, with the command body), `http-error`;
- logs each command's outcome from the server's command log (`confirmed` + round trip, or
  `WARNING … failed|rejected` + code), from any device, so commands sent from a real tablet appear
  too (but only the window's own screen is filmed);
- logs milestones (parking brake, tug, engines running, airborne, AP1, stale data) as cut points for
  `edl.json`.

```sh
node run-step.mjs steps/90-watch.mjs --record --name 91-watch-departure   # run_in_background
```

`--name` names the take (`video/<name>/`, `logs/<name>.log`, `marks.jsonl`), so one session can hold
several watch takes; `compose`/`edit` treat them like steps (keep names sorting in flight order).
It ends on `<session>/STOP`, when the pilot closes the window, or after `MINUTES=` /
`watch.maxMinutes` (0 = no limit). Run it in the background with a Monitor on the log
(`tap|command|milestone|WARNING|STEP FAILED`). Before starting: the app paired in the shared profile
(`00-pair`), and tell the pilot where the window is — `capture.appWindow` (`"x,y"`) puts it on a
second monitor, **outside `capture.crop`**, or it shows up in the game video. The window keeps
drawing when MSFS covers it (no background throttling). `HEADED=0` forces a hidden browser (load tests only: the
pilot then has no window). The pilot's camera: nothing touches it.
After the take, report from the log: inputs that sent nothing, commands that failed or never
settled, HTTP errors — and use `flight-debug` for root causes.

## Hard rules (each one cost a failed take)

- **One step at a time.** All steps share one browser profile: a second browser hangs (also a watch
  take: close its window or STOP it before the next step). To end a
  running step: create `<session>/STOP` — it exits cleanly and indexes its videos. **Never kill**
  it, and never `Stop-Process` by command-line match: the match also kills your own shell, and the
  captures are left unindexed (`compose.mjs` remuxes them, but the app video may be cut short).
  Don't run `compose`/`edit` (NVENC) while a step records.
- **Telemetry from the API** (`tele()`: `/aircraft/state`, `/aircraft/systems`, `/aircraft/autoflight`),
  never from the UI text: the app formats numbers with thin spaces (`1 460`), units and unicode
  signs; parsing them broke gear-up/AP1 detection in flight.
- **Each step is a new browser**: client state (taxi route, W&B OFP) does not survive between
  steps. A step that needs it sets it again (`65-taxi` re-enters the clearance). Inside a step,
  navigate with `go()` (pushState + popstate), never a reload.
- **APU AVAIL from `apu.available`**, not the AVAIL legend text (always present on the button).
  Switching EXT PWR off before it = total power loss.
- **Lever switches** (lights, signs, wipers): click `"<name>: move up/down"`; their position labels
  sit under invisible hit areas. Same for some selectors: pass a `fallback` API command.
- **Toasts** ("SIM LINK DEGRADED", "AIRCRAFT DATA STALE") cover buttons: `press`/`checklist` dismiss
  them first. MSFS sends no sample for 1.5–2.5 s on each camera cut while the screen is captured;
  the app toasts STALE only after 5 s (fix/stale-toast-debounce), so a STALE toast in a take now
  means a real outage — look at it.
- **Tug**: positive steer turns the nose LEFT; the loop reverses itself if the error grows; any
  failure stops the tug (run-step). Speed 0.3.
- **Pilot-confirmed checklist items** (FMGS, TAKEOFF DATA, ANTI ICE…) need the CHECK button;
  sensed ones tick themselves. The app ticks FMGS SET UP in 30: only run it after the pilot's INIT.
- **FROM FLIGHT** (perf) needs the MCDU flight plan, not just the SimBrief OFP: run perf after the
  pilot's INIT.
- MSFS runs on real time: a long session can go from day to night.
- **Recording must leave the sim its CPU** (4-core i7-7700: MSFS alone ~55 %). Every encoder runs
  on the GPU (game: ddagrab → NVENC; app: DevTools screencast → NVENC `app.mkv`), the browser draws
  with ANGLE D3D11 (`RC_BROWSER_GPU=0` = SwiftShader, CPU), and run-step starts everything at
  below-normal priority. When the sim's sound breaks during a take, measure before guessing: game
  fps (frames ÷ duration of `game.mkv`) and exact-zero gaps in `game.wav`, then isolate one part at
  a time with the pilot listening.

## Camera director (`lib.mjs`)

Immersion rules, all built into `cam`/`act`/`scene`/`manual`/`auto`:

- **Cut on action**: `act('overhead' | 'fcu' | 'pedestal' | 'flaps' | 'autobrake' | 'checklist' | 'outside')`
  shows the panel being worked (MSFS instrument views; INSTR n = index n−1).
- **Outside for the big moments**: ground services, doors, pushback, climb — `scene('gate' |
'boarding' | 'pushback' | 'engineStart' | 'climb' | 'cruise', seconds)` plays shot lists with
  varied lengths (drone/showcase ≥ 10 s, cockpit 6–9 s), inside and outside alternating, resuming
  where the scene left off. DRONE is the preferred outside view (no HUD; the user can fly it).
  EXT/FIXED views may show MSFS's instrument HUD.
- **≥ 4 s per shot, never the same view twice in a row.**
- **The pilot's camera is the pilot's**: the `PILOT` lock above (MCDU, taxi until AP1).
- `camera: "off"` in flight.json: nothing touches the sim camera (tests).

## The video

**Preview** (`compose.mjs`): per step, game full frame (1920×1080) with its sound, the app at
576 px bottom right with a thin border, aligned on `marks.jsonl`; written to `segments/<step>.mp4`
and joined in name order into `preview.mp4`. The same pass writes the layers the final cut needs:
`segments/<step>.game.mp4` (game + sound) and `segments/<step>.pip.mp4` (the inset alone, on the
game's timeline). Re-run it after recording more steps (b-roll).

**Mouse pointer**: hidden. The game capture leaves the cursor out (`ddagrab` `draw_mouse=0`), and the
app inset never shows it (the DevTools screencast draws no OS cursor), so a pilot working with the
mouse leaves no pointer in the film. Taps show through the touch indicator instead. Set
`capture.drawMouse: true` to show it. Takes recorded before this change keep their pointer: it is
part of the picture.

**Touch indicator** (`touch-overlay.mjs`, on in every `--record` take): each tap a step makes on
the tablet shows a white ring at the touch point and, above it, a label with the control's
accessible name without the pre-tap state ("Battery 1", "Seat belt signs: move up"), fading out in ~2 s, sized to stay
readable in the 576 px PiP. It is injected into the recording browser only — never the app.
`TOUCH=0` turns it off; `TOUCH=1` shows it without recording (check it with a screenshot).
Actions a step sends straight to the API (`fallback`, `send`) are not taps and show nothing:
when an action matters for the video, make the step tap the control rather than call the API.
Keep `pause` ≥ 1 s after a tap that the video should show (the default `press` pause is 1.2 s).

**Final cut** (`edit.mjs`): write `<session>/edl.json` — start from `edl.example.json` (the
EDDM departure) — check it with `node edit.mjs <session> <session>/edl.json --plan` (prints each
clip's length, phase, title, PiP windows and the total, encodes nothing), then run it without
`--plan`. It needs `compose.mjs` run with this version (it writes `segments/<step>.game.mp4` and
`.pip.mp4` beside the preview; without them the PiP stays on everywhere and edit warns).

Think of the viewer first: someone who has never flown an A320 must always know where the flight
is, what the app just did, and never feel the film rushing. The script enforces the rules below.

- **Intro and outro are mandatory** (`edl.intro`, `edl.outro`: `seg`, `in`, `out`, `title`,
  `sub`; refused if missing). Intro: route, callsign, aircraft over the gate drone shot (~10 s).
  Outro: cruise b-roll (`80-broll`) with the credits line; it adds the phases flown
  (`COLD & DARK › … › AFTER TAKEOFF`) unless `"recap": false`. Both titles stay up for the whole
  shot, with no inset and no progress strip.
- **Real time, no fast-forward — except taxi.** Any `speed` > 1 outside a taxi clip (phase name
  containing "taxi", or `"taxi": true`) is refused. To shorten, **cut** the dead time out: split
  the clip in two around the wait (APU spool-up, boarding, the lineup wait). Taxi straights may go
  ×4–×6; a `» ×6` badge in the strip tells the viewer. Aim for 12–15 min.
- **The phase, always on screen.** Each clip has a `phase` (carried over to the next clips); the
  first clip of a phase gets a lower-third title with the phase name (or its own `title`;
  `"title": ""` for none) and a `sub` with what the app did and the key numbers (FLEX, V-speeds,
  cleared level). A progress strip top left shows `n/N PHASE` and one bar per phase (done, current,
  to come); `edl.phases` fixes the list, `"progress": false` hides it. Use the checklist phases
  (Cold & dark, Planning, Cockpit preparation, Before start, Pushback, Engine start, After start,
  Taxi, Before takeoff, Takeoff, After takeoff); a phase that looks the same on screen as the one
  before (Before start → Pushback) still gets its own: the change of title is the cue.
- **Explain what is happening** with `notes` (`[{ "at": <segment s>, "text", "for": 4 }]`), short
  captions under the strip: "APU starting: about a minute to AVAIL", "Engine 2 start", "Lined up
  on 08L", "Through FL100". One every 20–40 s where the picture alone does not say it; none while
  a phase title is up.
- **Cuts**: fades through black only between phases (and around intro/outro); cuts inside a phase
  are hard cuts. Find cut points from the logs: checklist COMPLETE, `lined up`, `FLX SET`,
  `gear up`, `AP1`.
- **The app inset (PiP) shows while the app is used, and only then.** `pip: "auto"` (default)
  reads the step's log (`pressed`, `checklist`, `page`, watch-mode `tap`/`input`/`key`) and slides
  the inset in 2.5 s before each use and out 4 s after the last; gaps under 12 s keep it up, it
  stays up at least 6 s, and it never slides out-and-in across a cut. So it is always there while
  the app works and it does not blink. `"pip": "on"` keeps it up for a whole clip — the taxi, where
  the app follows the aircraft on the map; `"off"` hides it — the takeoff roll, ground services
  shot from outside, any shot where it covers the action. Never toggle it clip by clip to fill a
  moment: leave `auto` unless the clip has a reason.
- **Charts and documents** the pilot gives (OFP, airport chart, SID chart): a clip with
  `"still": { "file": "assets/…png", "crop": "W:H:X:Y", "from", "to" }` shows the image centred
  over the dimmed game picture, its sound going on. Copy the files into `<session>/assets/`; a
  PDF must be turned into a PNG first (PyMuPDF in a throwaway venv: `page.get_pixmap(dpi=200)`).
  Put each where the flight uses it: the OFP in Planning, the SID when the pilot loads the
  departure (and a note naming it), the airport chart at the start of Taxi. ~15 s each,
  `"pip": "off"` unless the app is in use.
- `ambient`: a step whose sound fills steps recorded without sound.
- Before handing it over, look at frames (`ffmpeg -ss <t> -i final.mp4 -frames:v 1 x.png`): the
  intro, one phase title with the strip, a caption, the inset up and hidden, the outro.

## After a session

Report per step what worked, what failed and why (shots in `<session>/shots/`, logs in
`<session>/logs/`). Bugs in the app found on the way (a control that never confirms, a sensed item
that never ticks) go to the user with the step, the control and the command id — use the
`flight-debug` skill for a recorded `pnpm record` session.
