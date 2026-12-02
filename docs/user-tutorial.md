# Remote-Cockpit — User Tutorial

_Last updated: 2026-12-02. For simulation use only._

## 1. What Remote-Cockpit is and what you need

Remote-Cockpit turns a tablet, phone, second monitor or touchscreen into a remote flight deck and electronic flight bag (EFB) for Microsoft Flight Simulator 2020/2024. A small server runs on the simulator PC; any browser on your home network connects to it. The first supported aircraft is the FlyByWire A32NX.

What you can do with it:

- Operate the FCU (autopilot), EFIS, radios, overhead panel, thrust levers, flaps, trims, brakes, lights, doors and ground services, with every press confirmed by the aircraft.
- Follow your flight on a moving map with OpenStreetMap airport diagrams, traffic and your route.
- Turn a typed ATC taxi clearance into a drawn route with hold-short and runway alerts.
- Load flight plans from SimBrief or an MSFS `.pln` file, or follow the A32NX MCDU live.
- Monitor an advisory vertical profile (VNAV), run sensed A320 checklists, compute takeoff/landing performance and a weight-and-balance loadsheet.
- See VATSIM controllers, ATIS, METARs and network traffic, and check your clearance.

**Requirements**

| Item                                    | Needed for                                      | Notes                                                |
| --------------------------------------- | ----------------------------------------------- | ---------------------------------------------------- |
| Windows PC running MSFS 2020 or 2024    | Flying                                          | The server talks to the simulator through SimConnect |
| FlyByWire A32NX                         | Cockpit controls, checklists, W&B               | Other aircraft get only generic data                 |
| Node.js 22 or later                     | Running from source                             | Not needed with the packaged installer               |
| pnpm (version pinned in `package.json`) | Running from source                             | `start.ps1` fetches it via `npx` if missing          |
| FlyByWire SimBridge                     | MCDU/OFP features                               | Optional: without it the app runs in degraded mode   |
| MSFS Developer Mode                     | Live FMS (MCDU) flight plan                     | Optional                                             |
| MobiFlight WASM module                  | ECAM control panel keys (CLR, RCL, T.O CONFIG…) | Optional: all other controls use native SimConnect   |
| A tablet or browser on the same network | Using the app                                   | Any modern browser                                   |

Remote-Cockpit is free software (GPL-3.0) and **for simulation use only**. Every performance, VNAV and taxi output is advisory.

## 2. Installing and starting the server

The server runs on the simulator PC. There are two ways to install it: **App Installer** (recommended for flying, no Node.js or command line needed) or **from source** (for developers and testers). Start MSFS before or after — the server reconnects on its own, retrying every 1–30 s.

### Option A — App Installer (recommended)

App Installer is a small Windows program, in the style of the FlyByWire installer, that downloads Remote Cockpit, checks its prerequisites, starts and stops it, and shows the address, a QR code and the pairing code for your tablet.

**1. Get App Installer**

1. Download `app-installer-<version>-win-x64.zip` from the [latest App-Installer release](https://github.com/clement75000/App-Installer/releases/latest).
2. Unzip it anywhere (for example `C:\Tools\App Installer`) and run `App Installer.exe`. There is no setup wizard.
3. On first launch it adds an **App Installer** shortcut to the Start menu. If you move the folder later, the shortcut follows.

`App Installer.exe` is Electron's official, unmodified executable, so it shows Electron's icon and Windows Smart App Control lets it run even though it is not code-signed. To update App Installer itself, replace the folder with a newer zip; your apps and data are kept.

**2. Install Remote Cockpit**

1. Select **Remote Cockpit** in the sidebar. Its **Home** page shows the **Installed** and **Available** versions.
2. Choose the channel: **Stable** (built from `main`) or **Development** (built from `dev`; the newest work, which may be broken).
3. Click **Install**. The build is downloaded, its SHA-256 checked, and installed under `%LOCALAPPDATA%\AppInstaller\apps\remote-cockpit\`.

The sidebar later shows **Update available** when a newer build exists: click **Update**. If an update misbehaves, **Go back to \<previous version>** restores the previous build.

**3. Check the prerequisites**

Open the **Prerequisites** tab and click **Check again** after each fix. Each line is marked **OK**, **Missing**, **Needs attention** or **Note**.

| Prerequisite           | Why                                                                        | One-click fix                                                                                   |
| ---------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| MSFS Community folder  | Where add-ons are installed; detected from MSFS 2024/2020 (Store or Steam) | **Choose folder** / **Change**                                                                  |
| MobiFlight WASM module | Reads and sets A32NX switches and lights (and ECAM keys)                   | **Install** / **Update**                                                                        |
| FlyByWire SimBridge    | MCDU, flight plan and terrain                                              | **Start SimBridge**, or **Get the FlyByWire installer**                                         |
| FlyByWire A32NX        | The supported aircraft                                                     | **Get the FlyByWire installer**                                                                 |
| Coherent GT debugger   | Live FMS flight plan (MSFS Developer Mode, port 19999)                     | None: only answers while MSFS runs; start the sim and check again                               |
| Windows Firewall       | Lets the tablet reach port 4380                                            | **Allow (asks for administrator)** — creates a rule named "Remote Cockpit" for private networks |

**4. Start the server**

On **Home**, click **Start**. When the status reads **Running**, the card shows a **QR code**, the address to open on the tablet (e.g. `http://192.168.1.20:4380`) and the **Pairing code**. Scan the QR code with the tablet and go to section 3. **Stop** shuts the server down; **Open logs** shows its log if it stops with an error.

**Settings for the app** (stop it first to change them):

- **Port** — default 4380.
- **Reachable from other devices on this network (tablet, phone)** — on by default; turn it off to allow only this PC.
- **Install location** — move builds and data to another folder; a running app is stopped and restarted.

**Installer settings** hold the theme (System, Light, Dark, accent colour) and **GitHub access**, which you only need if the builds are private: paste a GitHub token with **Contents: Read-only** access to App-Installer and click **Save token**. When the builds are public, this section is hidden.

**Uninstall** removes the builds and the firewall rule. Tick **Keep my data (paired devices, settings and caches) for a later reinstall** to keep your pairings.

All files live in `%LOCALAPPDATA%\AppInstaller`: builds in `apps\remote-cockpit\versions\`, data (pairings, plan, checklists) in `apps\remote-cockpit\data\`, logs in `logs\remote-cockpit.log`.

### Option B — From source

Use this for development, mock mode or to run an unreleased branch. Requires Node.js 22+ and pnpm.

### Get the code

```powershell
git clone https://github.com/clement75000/Remote-Cockpit.git
cd Remote-Cockpit
```

The remaining steps in this option all run from this folder.

### Choose a mode

| Mode     | Simulator                | Web app address                      | Use it for                                    |
| -------- | ------------------------ | ------------------------------------ | --------------------------------------------- |
| **prod** | Real MSFS                | `http://<this-pc>:4380`              | Normal flying from a tablet on the LAN        |
| **dev**  | Real MSFS                | `http://localhost:5173` (hot reload) | Developing against the simulator              |
| **mock** | Simulated A32NX, no MSFS | `http://localhost:5173`              | Trying the app or demos without the simulator |

### Start it on Windows (recommended)

Open PowerShell in the repository folder:

```powershell
.\start.ps1                # prod: build, then serve on http://<this-pc>:4380 for the LAN
.\start.ps1 prod -Local    # prod, reachable from this PC only
.\start.ps1 prod -NoBuild  # prod, reuse the last build (faster restart)
.\start.ps1 mock           # simulated A32NX, pairing code 424242
```

The script installs dependencies on first run, loads optional overrides from a root `.env` file in prod, and restores your PowerShell window when it exits. Press **Ctrl+C** to stop the server.

The first line printed tells you the mode, the simulator provider and the airport data source. In prod and dev, the server window also shows the **6-digit pairing code** you need in the next step.

### Start it with pnpm (any OS)

```sh
pnpm install
pnpm build && pnpm --filter @remote-cockpit/api start   # prod on :4380
pnpm dev                                                # dev
node scripts/dev.mjs --mock                             # mock
```

`pnpm start` listens on `127.0.0.1` only. Set `RC_HOST=0.0.0.0` to reach it from a tablet; `start.ps1` prod does this for you.

### Try it without the simulator

Mock mode flies a simulated A32NX near Paris with mock airports, METARs and a mock VATSIM network. Pick the scenario before starting:

```powershell
$env:RC_MOCK_SCENARIO='ground'; .\start.ps1 mock   # parked, good for the taxi assistant
$env:RC_MOCK_TIME_SCALE='3'; .\start.ps1 mock      # run the airborne scenario 3× faster
```

Never use mock mode on an untrusted network: its pairing code is fixed and public.

### Allow the tablet through the firewall

When running from source in prod, Windows may ask whether Node.js may accept connections. Allow it on **private** networks, or the tablet cannot reach port 4380. (App Installer users: use the **Windows Firewall** prerequisite instead.)

## 3. Pairing a tablet or second screen

Every device must be paired once before it can see or control anything.

1. Find the simulator PC's local IP address (for example, run `ipconfig` and read the IPv4 address, such as `192.168.1.20`).
2. On the tablet, scan App Installer's QR code, or open `http://192.168.1.20:4380` (prod) or `http://localhost:5173` on the PC itself (dev/mock).
3. The **Pair this device** screen appears. Type the **6-digit code** shown on App Installer's Home page or in the server window (`424242` in mock mode).
4. Check the **Device name** (pre-filled from your browser, e.g. "iPad") so you can recognise the device later.
5. Tap **Pair device**. The app opens on **Home**.

The pairing is remembered on the device. The server stores only a hash of each device's token, in the data folder (`.data` by default).

**Tips**

- Add the page to the home screen of your tablet for a full-screen, app-like experience.
- Pair as many devices as you like: a tablet for the FCU and a second monitor for the map both show the same flight plan, checklist progress and camera views.
- To remove a device, open **Settings › LINK** on it and choose to unpair it.

## 4. Finding your way around

Every screen has the same frame: a **status strip** at the top, the **section keys**, a row of **page keys** for the current section, the page itself, and an **instrument bar** at the bottom. Only the page scrolls; the rest never moves.

### The status strip (top)

Everything in the strip is a button that opens the related page.

| Element                                | Shows                                                    | Tap to open                     |
| -------------------------------------- | -------------------------------------------------------- | ------------------------------- |
| Menu key                               | —                                                        | Shows or hides the section keys |
| Connection light                       | Simulator link state (connected, degraded, disconnected) | Settings › DIAG                 |
| Aircraft                               | The aircraft detected                                    | —                               |
| Phase chip                             | Current flight phase (preflight → parked)                | Home                            |
| Alert counter                          | Active alerts                                            | The alert list                  |
| Quick keys **FCU · MAP · EFIS · TAXI** | —                                                        | Those pages, from anywhere      |
| COM1                                   | Active and standby COM1 frequencies                      | Flight › RADIO                  |
| VATSIM                                 | Your callsign when your CID is online                    | Online › PILOT                  |
| Next checklist                         | The checklist that is due                                | That checklist                  |
| UTC clock                              | Zulu time                                                | —                               |
| Moon key                               | Night theme on/off                                       | —                               |
| Gear key                               | —                                                        | Settings                        |

### The sections

| Key  | Section    | Pages                                             |
| ---- | ---------- | ------------------------------------------------- |
| HOME | Home       | Dashboard                                         |
| FLT  | Flight     | FCU · EFIS · RADIO · F-PLN · VNAV · MAP           |
| ACFT | Aircraft   | F/CTL (thrust, speed brake, flaps, trims, brakes) |
| OVHD | Overhead   | FIRE/FUEL · ELEC/AIR · PRESS/LT                   |
| CAM  | Cameras    | VIEWS                                             |
| APT  | Airport    | TAXI · INFO · SERVICES                            |
| OPS  | Operations | CHECKLIST · PERF · W&B · OFP · BRIEF · WX         |
| NET  | Online     | PILOT · ATC · ATIS · TRAFFIC · ASSIST             |

A section key reopens the page you last used in that section. Pages the current aircraft cannot support are hidden automatically. Old bookmarks (`/flight-deck/…`, `/navigation/…`) are redirected to the new pages.

### The instrument bar (bottom)

Left to right: **IAS, ALT, V/S, HDG, GS**, the next waypoint, then **FIRE, GEAR, FLAPS, SPLR, BRK, A/BRK, ENG, N1**. Missing or old data shows amber dashes `---`, never a stale value, and **⚠ STALE** appears when the link stops updating.

### Colour language

Colours follow the flight deck: red = warning, amber = caution, green = normal, cyan = selected, magenta = managed (FMS route), and a separate colour marks **advisory** values computed by the app. Colour is never the only cue; labels always say the same thing.

## 5. Walkthrough: a complete flight

This walkthrough flies the A32NX from cold & dark to the stand. Home always shows four shortcut keys chosen for the current phase, plus **RESUME** to go back to the page you were on.

| Phase                                           | Home shortcuts                    |
| ----------------------------------------------- | --------------------------------- |
| Cold & dark                                     | OVHD · F-PLN · W&B · SERVICES     |
| Turnaround                                      | W&B · PERF · SERVICES · CHECKLIST |
| Pushback                                        | ENG · TAXI · CHECKLIST · RADIO    |
| Taxi out                                        | TAXI · CHECKLIST · RADIO · FCU    |
| Takeoff (sterile: NEXT and ALERTS cards hidden) | FCU · RADIO · CHECKLIST · MAP     |
| Climb                                           | FCU · MAP · F-PLN · RADIO         |
| Cruise                                          | FCU · F-PLN · WX · ATIS           |
| Descent                                         | FCU · VNAV · F-PLN · RADIO        |
| Approach                                        | FCU · RADIO · CHECKLIST · MAP     |

### Before the flight

1. **Set your identities once.** In **Settings › PREFS › Pilot identity**, enter your SimBrief username or pilot ID and, if you fly online, your VATSIM CID (**Save CID**).
2. **Load the plan.** Open **FLT › F-PLN** and tap **Load latest OFP** (SimBrief), or **Open .pln file** for an MSFS flight plan. If MSFS Developer Mode is on, the app instead follows the plan you type into the MCDU.
3. **Read the briefing.** **OPS › OFP** shows SimBrief's fuel, weights and times; **OPS › BRIEF** lists departure and arrival threats (wind components, visibility, icing, contamination) from live METARs; **OPS › WX** shows the decoded METARs.
4. **Power up.** On **OVHD › ELEC/AIR** switch on the batteries and external power; use **OVHD › FIRE/FUEL** for the ADIRS and fuel pumps, and **OVHD › PRESS/LT** for lights and the APU.
5. **Ground services.** On **APT › SERVICES** call the jet bridge, GPU, baggage and catering, and open or close doors (doors always ask for confirmation).
6. **Load the aircraft.** On **OPS › W&B**, enter passengers, freight and fuel (or prefill from the SimBrief OFP), check the CG envelope, then send the loadsheet. The aircraft boards and refuels at the rate set on its flyPad.
7. **Compute performance.** On **OPS › PERF › TAKEOFF**, tap **FROM FLIGHT** to fill runway, weather and weight, then read V1/VR/V2 and FLEX. Type them into the MCDU yourself: the app never writes to the FMS.
8. **Run the checklists.** **OPS › CHECKLIST** opens the one that is due; items the app can sense tick themselves.

### Start, push and taxi

1. Set the transponder and COM frequencies on **FLT › RADIO** (on VATSIM, check **NET › ASSIST** against your clearance).
2. Push back from **APT › SERVICES** (pushback panel), then start the engines from **ACFT › F/CTL** — ENG MASTER switches always ask for confirmation.
3. Open **APT › TAXI**, type the ATC clearance, e.g. `TAXI VIA A A3 B HOLD SHORT 26L`, and tap **Show route** — or tap **Enter by touch instead** and tap the taxiways as ATC reads them, then **SET ROUTE**. Check the read-back, then follow the magenta route. Red and amber alerts warn you of the hold-short point, wrong taxiways, going off route and runways ahead.

### Fly

1. Use **FLT › FCU** for speed, heading, altitude, vertical speed, AP1/AP2, A/THR, LOC and APPR; **FLT › EFIS** for baro, ND mode and range.
2. Watch the flight on **FLT › MAP** (route, traffic, track vector, range rings; **TRK UP** / **N UP**).
3. In descent, open **FLT › VNAV**: an advisory profile with T/D, deviation and advice such as _DESCEND NOW_, _ON PATH_, _HIGH_ or _EXPEDITE_.
4. Before landing, compute **OPS › PERF › LANDING** (VLS, VAPP and the distance for each flap/autobrake combination).

### After landing

Use **APT › TAXI** for the taxi in, run AFTER LANDING, PARKING and SECURING THE AIRCRAFT, and open the doors from **APT › SERVICES**. Loading a new flight in MSFS starts a fresh checklist session and clears the old plan automatically.

## 6. Section reference

### How cockpit controls work

Every switch, knob and key you touch sends a command to the aircraft, then waits up to 1 second for the aircraft to show the new state. The control briefly shows **pending**, then **CONFIRMED** (e.g. "Altitude: CONFIRMED") or a problem:

- **Rejected** — never sent: value out of range, no simulator or aircraft, or a rule such as "not stopped on the ground" or "door moving".
- **Failed** — sent, but the aircraft did not respond in 1 s, the link dropped, or a newer press on the same control replaced it.

Some actions are **guarded** and open a confirmation dialog (Cancel has the focus, so nothing is confirmed by accident):

| Action                  | Asks for confirmation when                         |
| ----------------------- | -------------------------------------------------- |
| ENG 1/2 MASTER          | Always (warning if switching OFF in flight)        |
| ENG/APU FIRE pushbutton | Releasing it                                       |
| APU MASTER              | Switching OFF                                      |
| Doors                   | Always (refused while a door is moving)            |
| Parking brake           | Setting ON above 5 kt ground speed                 |
| Transponder             | Codes 7500, 7600 or 7700                           |
| Send loadsheet          | Always (it replaces what the aircraft was loading) |

### HOME — Dashboard

The situation in two seconds: an aircraft state card (IAS, ALT with ▲/▼ trend, V/S, HDG, GS, AP1/AP2/A/THR/FD/LOC/APPR and the SPD/HDG/ALT targets, dashes when managed), the **CHECKLIST** that is due, flight progress (origin → destination, distance to go, ETA in Zulu), **NEXT** suggestions for the phase, recent **ALERTS**, and the phase shortcut keys with **RESUME**.

### FLT — Flight

- **FCU** — the autopilot panel: SPD/MACH, HDG/TRK, ALT, V/S/FPA knobs and windows, AP1, AP2, A/THR, LOC, APPR, EXPED.
- **EFIS** — captain and F/O EFIS: baro (STD/QNH, hPa/inHg), LS, ND mode (LS, VOR, NAV, ARC, PLAN) and range, ND filters (CSTR, WPT, VOR.D, NDB), TERR ON ND, weather radar, ECAM control panel, display brightness and panel lighting.
- **RADIO** — COM and NAV frequencies with a transfer key, ATC transponder (code, STBY/AUTO/ON) and TCAS (STBY, TA, TA/RA; THRT/ALL/ABV/BLW).
- **F-PLN** — load a plan (**Load latest OFP**, **Open .pln file**) and read the legs table in MCDU style. The active leg is computed on the server, so every device shows the same one. The panel states the source: SimBrief, `.pln`, or the aircraft FMS followed live.
- **VNAV** — advisory vertical profile: advice banner, readouts (deviation, distances to TOC/TOD/BOD, required V/S), a side view with your aircraft and the FMS T/D for comparison, and the constraints with predicted altitudes.
- **MAP** — moving map. Use the layer button to toggle: Base map, Airport diagram, Airport labels, Flight plan, Taxi route, Traffic, VATSIM traffic, ATC coverage, Track vector, Range rings. Buttons zoom in/out, recentre on the aircraft and switch **TRK UP** / **N UP**. Traffic labels read like TCAS: `AFR1234 +05↑`.

### ACFT — Aircraft › F/CTL

Thrust levers and pitch trim, ENG 1/2 MASTER and engine mode, speed brake, flaps, rudder trim, autobrake, parking brake, anti-skid and landing gear, with flaps, spoiler and gear indicators.

### OVHD — Overhead

Three full-screen pages, laid out as on the real overhead:

- **FIRE/FUEL** — ADIRS, engine and APU fire, hydraulics, fuel pumps.
- **ELEC/AIR** — batteries (with voltmeters), external power, generators, bleed and packs, zone temperatures.
- **PRESS/LT** — oxygen, calls, wipers, anti-ice, cabin pressure, exterior and interior lights, signs, APU.

### CAM — Cameras › VIEWS

Switch the MSFS camera: cockpit seats, instrument views, quickviews and external views, plus **RESET VIEW** and **RETURN** (back to the previous view). Each cockpit card also has a camera button: **SAVE CURRENT VIEW** stores what MSFS shows now, **ADD A VIEW** picks any view by name. Up to six views per card; the first two appear as one-tap chips. Saved views are kept per aircraft and simulator version and shared by all your devices. Turn on **Follow** in settings to jump to a card's view whenever you press one of its controls. (MSFS custom cameras Alt+0–9 cannot be loaded.)

### APT — Airport

- **TAXI** — airport diagram plus the taxi assistant. Type the clearance (format: `TAXI [TO …] VIA <taxiways> [CROSS RUNWAY …] [HOLD SHORT …]`) or enter it by touch. Read the canonical read-back before moving. Runway crossings not in your clearance are flagged **NOT cleared, ask ATC**. Alerts: limit ahead, limit reached/passed, off route (> 15 m), wrong taxiway, runway ahead, on runway.
- **INFO** — the airport's runways and facts.
- **SERVICES** — doors, jet bridge, GPU, baggage, catering and the pushback tug.

### OPS — Operations

- **CHECKLIST** — the 15 A320 normal checklists, from COLD & DARK to SECURING THE AIRCRAFT. About two thirds of items are sensed and tick as **AUTO**; tap an item to check it, tap again to uncheck. Only the checklist marked **DUE** senses. **Focus mode** shows one large line at a time (Space/Enter to check, Backspace to undo, Esc to leave). The ⋯ menu resets a checklist. Progress is shared by all devices and survives restarts.
- **PERF** — **TAKEOFF**: runway, weather, RWYCC, weight, CONF, thrust → V1/VR/V2, FLEX or TOGA, TODR/ASDR and margins, with **TAKEOFF POSSIBLE / NOT POSSIBLE**. **LANDING**: VLS, VAPP and landing distance for each CONF × autobrake. **FROM FLIGHT** fills the entries from the plan, airport data, METAR and loadsheet and says where each came from.
- **W&B** — enter passengers, bag weights, forward/aft freight and fuel. The loadsheet (ZFW, TOW, LW and CGs) updates on every keystroke, plotted on the **CG ENVELOPE**. A loadsheet that breaks a limit cannot be sent. The page also shows what is actually on board and the aircraft's own CG.
- **OFP** — SimBrief's fuel plan, weights, cost index, times and printed weather.
- **BRIEF** — departure and arrival briefings with weather threats (crosswind, tailwind, gusts, visibility, icing, contamination, IFR alternate).
- **WX** — decoded live METARs for your airports, with the raw report always shown.

### NET — Online (VATSIM)

Data is fetched only while you use these pages, at most every 15 s. The app never transmits anything to VATSIM.

- **PILOT** — your status by CID (flying, controlling, prefiled, offline), callsign, filed plan, assigned squawk and public stats.
- **ATC** — online controllers by airport and sector with frequencies. The **COM1 STBY** key puts a frequency in COM1 standby; you still swap and call.
- **ATIS** — ATIS and METAR for your airports.
- **TRAFFIC** — network pilots nearby (duplicates already injected by vPilot/xPilot are removed).
- **ASSIST** — type your clearance (cleared to, runway, SID, initial climb, departure frequency, squawk, taxi) and the app checks it against your transponder, FCU altitude and COM1.

## 7. Settings and personalisation

Open Settings from the gear key at the right of the status strip. Preferences are saved per device.

| Page                                  | What you set                                                                     |
| ------------------------------------- | -------------------------------------------------------------------------------- |
| **PREFS › Appearance**                | Theme preset or a custom accent colour (light or dark)                           |
| **PREFS › Display and accessibility** | Touch target size, large text, second pane, screen awake, haptics, confirmations |
| **PREFS › Pilot identity**            | SimBrief username or pilot ID; VATSIM CID                                        |
| **PREFS › Cameras**                   | Follow: show a card's saved view when you press its controls                     |
| **LINK**                              | Simulator provider and link state; this device's id; unpair this device          |
| **DIAG**                              | Live aircraft status and command round-trip times (p50, p95, max)                |
| **ABOUT**                             | Version, credits, licence and the Ko-fi support link                             |

**Themes.** Dark (default), Day, Night (amber accent, red-shifted greys for dark cockpits), Glass cockpit (cyan on blue-black) and High contrast. Custom themes are adjusted automatically to meet WCAG AA contrast; the page tells you what it changed. The moon key in the status strip toggles Night in one tap. Warning, caution and status colours keep their meaning in every theme.

**Touch target size.** **Compact** for mouse and second monitors, **Comfortable** for tablets, **Cockpit** for large keys on a home-cockpit touchscreen. **Large text** scales text ×1.25 with cockpit-size keys.

**Second pane.** On screens 1920 px or wider, pin **Checklist**, **Flight plan** or **Moving map** beside the main page (e.g. the checklist next to the map). Choose **None** to turn it off.

**Other options.** Keep the screen awake while connected to the simulator; vibrate on a confirmed press (where the device supports it); ask for confirmation before guarded or destructive actions.

## 8. Troubleshooting, recording and limits

### Common problems

| Symptom                                              | Likely cause                                  | Fix                                                                                                                                                                                                                       |
| ---------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tablet cannot open the page                          | Server bound to 127.0.0.1, or firewall        | App Installer: turn on _Reachable from other devices_ and fix the **Windows Firewall** prerequisite. From source: start with `.\start.ps1` (not `-Local`) or set `RC_HOST=0.0.0.0`, and allow Node.js on private networks |
| Pairing code rejected                                | Wrong or expired code                         | Re-read the 6 digits in the server window; in mock mode use `424242`                                                                                                                                                      |
| Connection light shows disconnected                  | MSFS not running or SimConnect not ready      | Load a flight in MSFS; the server retries automatically                                                                                                                                                                   |
| Connection shows degraded, MCDU/OFP features missing | SimBridge not running                         | Start FlyByWire SimBridge (default `http://127.0.0.1:8380`)                                                                                                                                                               |
| F-PLN says "FMS link: Developer Mode off"            | MSFS Developer Mode is off                    | Turn it on, or import from SimBrief / `.pln` instead                                                                                                                                                                      |
| F-PLN empty though you imported a plan               | The FMS link follows the MCDU, which is empty | Enter the plan in the MCDU (INIT / F-PLN), or set `RC_FMS_LINK=off`                                                                                                                                                       |
| A press shows "failed"                               | The aircraft did not respond within 1 s       | Check DIAG round-trip times; press again                                                                                                                                                                                  |
| ECAM keys (CLR, RCL, T.O CONFIG) do nothing          | MobiFlight WASM module missing                | Install the MobiFlight WASM module in MSFS                                                                                                                                                                                |
| Amber `---` and ⚠ STALE                              | Data stopped updating                         | Check the server window and the Wi-Fi link                                                                                                                                                                                |
| No airport diagram                                   | Overpass/OpenStreetMap unreachable            | Check internet access; layouts are cached in `.data/airports` once fetched                                                                                                                                                |
| SimBrief load fails                                  | Wrong username / pilot ID                     | Correct it in Settings › PREFS › Pilot identity                                                                                                                                                                           |

### Configuration

All settings are optional environment variables (in prod, put them in a root `.env` file; see `.env.example`):

| Variable                    | Values                                        | Default                 |
| --------------------------- | --------------------------------------------- | ----------------------- |
| `RC_HOST` / `RC_PORT`       | bind address / port                           | `127.0.0.1` / `4380`    |
| `RC_SIM_PROVIDER`           | `none` · `mock` · `simbridge`                 | `simbridge`             |
| `RC_SIMBRIDGE_URL`          | SimBridge address                             | `http://127.0.0.1:8380` |
| `RC_FMS_LINK`               | `auto` · `on` · `off`                         | `auto`                  |
| `RC_AIRPORT_DATA`           | `overpass` · `mock` · `none`                  | `overpass`              |
| `RC_NETWORK` / `RC_WEATHER` | `vatsim` · `mock` · `none`                    | `vatsim`                |
| `RC_MAP_TILES`              | `openstreetmap` · `custom` · `none`           | `openstreetmap`         |
| `RC_DATA_DIR`               | folder for pairings, plan, checklists, caches | `.data`                 |
| `RC_PROCESS_PRIORITY`       | `below-normal` · `normal`                     | `below-normal`          |
| `RC_LOG_LEVEL`              | log level                                     | `info`                  |

The server runs at below-normal priority by default so MSFS always gets the CPU first.

### Recording a session for a bug report

1. Start Remote Cockpit as usual, then run `pnpm record` (or double-click `RemoteCockpitRecorder.exe` if you were given one; on first launch choose SmartScreen › **More info** › **Run anyway**).
2. Enter the 6-digit pairing code.
3. Fly. When something looks wrong, type a short note and press Enter.
4. Type `stop` (or Ctrl+C). The recording is saved as a folder under `.data/recordings/` (or a zip next to the `.exe`). Attach it to your report, plus the server window's text if the problem is on the server side.

Report security problems privately through the repository's **Security** tab, not as a public issue.

### Limits to know

- Full cockpit control, checklists, W&B and performance are for the **FlyByWire A32NX** only.
- VNAV, performance, taxi routes and briefing wind components are **advisory** and for simulation only; they never replace ATC, charts or the aircraft.
- Nothing is written to the FMS: type speeds and plans into the MCDU yourself.
- SimBrief and `.pln` plans carry no procedure constraints; only the live FMS link shows them.
- VATSIM features are read-only, identified by CID; there is no VATSIM login.
- TAFs are shown as text only; winds aloft are not available yet.
