# Remote-Cockpit — User Tutorial

_Last updated: 2026-12-27. For simulation use only._

This guide is for pilots. It shows how to install Remote-Cockpit with **App Installer**, pair a tablet, and use the app from cold & dark to the stand. Developers who want to run from source should read [running.md](running.md) instead.

## 1. What Remote-Cockpit is and what you need

Remote-Cockpit turns a tablet, phone, second monitor or touchscreen into a remote flight deck and electronic flight bag (EFB) for Microsoft Flight Simulator 2020/2024. A small server runs on the simulator PC, and any browser on your home network connects to it. The first supported aircraft is the FlyByWire A32NX.

What you can do with it:

- Operate the FCU (autopilot), EFIS, radios, overhead panel, thrust levers, flaps, trims, brakes, lights, doors and ground services. The aircraft confirms every press.
- Follow your flight on a moving map with OpenStreetMap airport diagrams, traffic and your route.
- Type an ATC taxi clearance and get a drawn route with hold-short and runway alerts.
- Load flight plans from SimBrief or an MSFS `.pln` file, or follow the A32NX MCDU live.
- Monitor an advisory vertical profile (VNAV), run sensed A320 checklists, and compute takeoff/landing performance and a weight-and-balance loadsheet.
- See VATSIM controllers, ATIS, METARs and network traffic, and check your clearance.

**What you need**

| Item                                    | Needed for                                     | Notes                                               |
| --------------------------------------- | ---------------------------------------------- | --------------------------------------------------- |
| Windows PC running MSFS 2020 or 2024    | Everything                                     | The server runs on this PC                          |
| FlyByWire A32NX                         | Cockpit controls, checklists, W&B, performance | Other aircraft get only generic data                |
| A tablet or browser on the same network | Using the app                                  | Any modern browser; the PC itself works too         |
| MobiFlight WASM module                  | Overhead switches, lights and ECAM keys        | App Installer installs it in one click              |
| FlyByWire SimBridge                     | MCDU, OFP and terrain features                 | Optional: without it the app runs in degraded mode  |
| MSFS Developer Mode                     | Following the MCDU flight plan live            | Optional: SimBrief and `.pln` plans work without it |

Remote-Cockpit is free software (GPL-3.0) and **for simulation use only**. Every performance, VNAV and taxi output is advisory.

## 2. Installing with App Installer

App Installer is a small Windows program, in the style of the FlyByWire installer. It downloads Remote-Cockpit, checks its prerequisites, starts and stops it, and shows the address, a QR code and the pairing code for your tablet. You don't need Node.js or a command line.

### Get App Installer

1. Download `app-installer-<version>-win-x64.zip` from the [latest App-Installer release](https://github.com/clement75000/App-Installer/releases/latest).
2. Unzip it anywhere, for example `C:\Tools\App Installer`, and run `App Installer.exe`. There is no setup wizard.
3. On first launch it adds an **App Installer** shortcut to the Start menu.

`App Installer.exe` is Electron's official, unmodified executable. It shows Electron's icon, and Windows Smart App Control lets it run even though it is not code-signed.

### Install Remote-Cockpit

1. Select **Remote Cockpit** in the sidebar. Its **Home** page shows the **Installed** and **Available** versions.
2. Choose the channel: **Stable** (recommended) or **Development** (the newest work, which may be broken).
3. Click **Install**. The build is downloaded and checked before it is installed.

### Check the prerequisites

Open the **Prerequisites** tab. Each line reads **OK**, **Missing**, **Needs attention** or **Note**. Use the button on each line to fix it, then click **Check again**.

| Prerequisite           | Why                                                     | Fix                                                                  |
| ---------------------- | ------------------------------------------------------- | -------------------------------------------------------------------- |
| MSFS Community folder  | Where add-ons are installed (Store or Steam, 2020/2024) | **Choose folder** / **Change**                                       |
| MobiFlight WASM module | Reads and sets A32NX switches, lights and ECAM keys     | **Install** / **Update**                                             |
| FlyByWire SimBridge    | MCDU, flight plan and terrain                           | **Start SimBridge**, or **Get the FlyByWire installer**              |
| FlyByWire A32NX        | The supported aircraft                                  | **Get the FlyByWire installer**                                      |
| Coherent GT debugger   | Live MCDU flight plan (MSFS Developer Mode)             | Only answers while MSFS runs: start the sim, then **Check again**    |
| Windows Firewall       | Lets the tablet reach the PC                            | **Allow (asks for administrator)**: adds a rule for private networks |

### Start the server

On **Home**, click **Start**. When the status reads **Running**, the card shows a **QR code**, the address to open on the tablet (for example `http://192.168.1.20:4380`) and the 6-digit **Pairing code**.

You can start MSFS before or after the server; it finds the simulator on its own and reconnects if MSFS restarts. **Stop** shuts the server down, and **Open logs** shows what happened if it stops with an error.

### Updates, settings and uninstalling

- **Updates.** The sidebar shows **Update available** when a newer build exists: click **Update**. If an update misbehaves, **Go back to \<previous version>** restores the previous one.
- **App settings** (stop the server first): **Port** (default 4380), **Reachable from other devices on this network** (on by default; turn it off to allow only this PC), and **Install location**.
- **Installer settings**: theme and accent colour. **GitHub access** appears only if the builds are private; paste the token you were given and click **Save token**.
- **Uninstall** removes the builds and the firewall rule. Tick **Keep my data** to keep your paired devices, checklists and settings for a later reinstall.

Your data lives in `%LOCALAPPDATA%\AppInstaller\apps\remote-cockpit\data\` and the server log in `%LOCALAPPDATA%\AppInstaller\logs\remote-cockpit.log`.

## 3. Pairing a tablet or second screen

Every device must be paired once before it can see or control anything.

1. On the tablet, scan the QR code on App Installer's **Home** page, or type the address shown under it into the browser.
2. The **Pair this device** screen appears. Type the **6-digit pairing code** from App Installer.
3. Check the **Device name** (pre-filled from your browser, for example "iPad") so you can recognise it later.
4. Tap **Pair device**. The app opens on **Home**.

The device remembers the pairing, so you do this only once.

**Tips**

- Add the page to the tablet's home screen for a full-screen, app-like experience.
- Pair as many devices as you like. A tablet for the FCU and a second monitor for the map show the same flight plan, checklist progress and saved camera views.
- To remove a device, open **Settings › LINK** on it and unpair it.

## 4. Your first five minutes

Once paired, do these once and the rest of the app fills itself in:

1. **Pick a size that suits your screen.** Open Settings (gear key, top right) › **PREFS** › **Display and accessibility** and choose **Comfortable** for a tablet, **Cockpit** for a home-cockpit touchscreen or **Compact** for a mouse.
2. **Enter your identities.** In **PREFS › Pilot identity**, enter your SimBrief username or pilot ID, and your VATSIM CID if you fly online.
3. **Load a flight in MSFS** with the A32NX. The connection light in the status strip turns green and the instrument bar at the bottom comes alive.
4. **Press a key and watch it confirm.** Open **FLT › FCU**, turn the ALT knob: the window shows _pending_, then **CONFIRMED** once the aircraft has the new value.
5. **Go back to HOME.** The dashboard always shows the checklist that is due and four shortcut keys for the current phase of flight. When in doubt, start there.

## 5. Finding your way around

Every screen has the same frame: a **status strip** at the top, the **section keys** (on the left; along the bottom on a phone held upright), a row of **page keys** for the current section, the page itself, and an **instrument bar** at the bottom. Only the page scrolls.

### The status strip (top)

Everything in the strip is a button that opens the related page.

| Element                    | Shows                                                    | Tap to open                     |
| -------------------------- | -------------------------------------------------------- | ------------------------------- |
| Menu key                   | —                                                        | Shows or hides the section keys |
| Connection light           | Simulator link state (connected, degraded, disconnected) | Settings › DIAG                 |
| Aircraft                   | The aircraft detected                                    | —                               |
| Phase key                  | Current flight phase (preflight → parked)                | The phase timeline and NEXT     |
| Alert counter              | Active alerts (a bell when none)                         | The alert list                  |
| Four quick keys            | The pages of the current phase (see §6)                  | Those pages, from anywhere      |
| COM1                       | Active and standby COM1 frequencies                      | Flight › RADIO                  |
| VATSIM                     | Your callsign when your CID is online                    | Online › PILOT                  |
| Next checklist (clipboard) | The checklist that is due                                | That checklist                  |
| UTC clock                  | Zulu time                                                | —                               |
| Moon key                   | Night theme on/off                                       | —                               |
| Full-screen key (Alt+F)    | Full screen on/off, where the browser allows it          | —                               |
| Gear key                   | —                                                        | Settings                        |

### The sections

| Key  | Section    | Pages                                             |
| ---- | ---------- | ------------------------------------------------- |
| HOME | Home       | Dashboard                                         |
| FLT  | Flight     | FCU · EFIS · RADIO · F-PLN · VNAV · MAP           |
| ACFT | Aircraft   | F/CTL (thrust, speed brake, flaps, trims, brakes) |
| OVHD | Overhead   | FIRE/FUEL · ELEC/AIR · PRESS/LT                   |
| APT  | Airport    | TAXI · INFO · SERVICES                            |
| OPS  | Operations | CHECKLIST · PERF · W&B · OFP · BRIEF · WX         |
| NET  | Online     | PILOT · ATC · ATIS · TRAFFIC · ASSIST             |
| CAM  | Cameras    | VIEWS                                             |

A section key reopens the page you last used in that section. Pages the current aircraft cannot support are hidden.

### The instrument bar (bottom)

Left to right: **IAS, ALT, V/S, HDG, GS**, the next waypoint, then **FIRE, GEAR, FLAPS, SPLR, BRK, A/BRK, ENG, N1**. Missing or old data shows amber dashes `---`, never a stale value, and **⚠ STALE** appears when the link stops updating.

### Colour language

Colours follow the flight deck: red = warning, amber = caution, green = normal, cyan = selected, magenta = managed (FMS route). A separate colour marks **advisory** values computed by the app. Colour is never the only cue: a label always says the same thing.

### How cockpit controls work

Every switch, knob and key you touch sends a command to the aircraft, then waits up to 1 second for the aircraft to show the new state. The control briefly shows **pending**, then **CONFIRMED** (for example "Altitude: CONFIRMED") or a problem:

- **Rejected**: never sent. The value is out of range, there is no simulator or aircraft, or a rule blocks it (such as "not stopped on the ground" or "door moving").
- **Failed**: sent, but the aircraft did not respond within 1 s, the link dropped, or a newer press on the same control replaced it. Press again.

Some actions are **guarded** and open a confirmation dialog. Cancel has the focus, so nothing is confirmed by accident.

| Action                  | Asks for confirmation when                         |
| ----------------------- | -------------------------------------------------- |
| ENG 1/2 MASTER          | Always (warning if switching OFF in flight)        |
| ENG/APU FIRE pushbutton | Releasing it                                       |
| APU MASTER              | Switching OFF                                      |
| Doors                   | Always (refused while a door is moving)            |
| Parking brake           | Setting ON above 5 kt ground speed                 |
| Transponder             | Codes 7500, 7600 or 7700                           |
| Send loadsheet          | Always (it replaces what the aircraft was loading) |

## 6. Walkthrough: a complete flight

This walkthrough flies the A32NX from cold & dark to the stand. At every step, **HOME** shows four shortcut keys chosen for the current phase, plus **RESUME** to go back to the page you were on.

| Phase                                           | Home shortcuts                    | Status strip keys                |
| ----------------------------------------------- | --------------------------------- | -------------------------------- |
| Cold & dark                                     | OVHD · F-PLN · W&B · SERVICES     | OVHD · LIGHTS · SERVICES · F-PLN |
| Turnaround                                      | W&B · PERF · SERVICES · CHECKLIST | SERVICES · W&B · PERF · OVHD     |
| Pushback                                        | SERVICES · ENG · OVHD · CHECKLIST | SERVICES · ENG · LIGHTS · TAXI   |
| Taxi out                                        | TAXI · LIGHTS · F/CTL · CHECKLIST | TAXI · LIGHTS · F/CTL · EFIS     |
| Takeoff (sterile: NEXT and ALERTS cards hidden) | F/CTL · FCU · LIGHTS · CHECKLIST  | F/CTL · FCU · LIGHTS · EFIS      |
| Climb                                           | FCU · MAP · F-PLN · RADIO         | FCU · MAP · LIGHTS · EFIS        |
| Cruise                                          | FCU · F-PLN · WX · ATIS           | FCU · MAP · F-PLN · EFIS         |
| Descent                                         | FCU · VNAV · F-PLN · RADIO        | FCU · VNAV · F/CTL · LIGHTS      |
| Approach                                        | FCU · F/CTL · LIGHTS · CHECKLIST  | FCU · F/CTL · LIGHTS · EFIS      |
| Landing                                         | F/CTL · FCU · TAXI · CHECKLIST    | F/CTL · FCU · LIGHTS · TAXI      |
| Taxi in                                         | TAXI · LIGHTS · F/CTL · CHECKLIST | TAXI · LIGHTS · F/CTL · EFIS     |
| Parking                                         | SERVICES · CHECKLIST · ENG · OVHD | F/CTL · LIGHTS · OVHD · SERVICES |

The four keys in the status strip follow the phase too: they open the pages the phase's flows work on, one tap from any page. Before an aircraft is detected they are FCU · MAP · EFIS · TAXI.

### Before the flight

1. **Load the plan.** Open **FLT › F-PLN** and tap **Load latest OFP** (SimBrief), or **Open .pln file** for an MSFS flight plan. With MSFS Developer Mode on, the app follows the plan you type into the MCDU instead.
2. **Read the briefing.** **OPS › OFP** shows SimBrief's fuel, weights and times. **OPS › BRIEF** lists departure and arrival threats (wind components, visibility, icing, contamination) from live METARs. **OPS › WX** shows the decoded METARs.
3. **Power up.** On **OVHD › ELEC/AIR**, switch on the batteries and external power. Use **OVHD › FIRE/FUEL** for the ADIRS and fuel pumps, and **OVHD › PRESS/LT** for lights and the APU.
4. **Ground services.** On **APT › SERVICES**, call the jet bridge, GPU, baggage and catering, and open or close the doors.
5. **Load the aircraft.** On **OPS › W&B**, enter passengers, freight and fuel (or prefill them from the SimBrief OFP), check the CG envelope, then send the loadsheet. The aircraft boards and refuels at the rate set on its flyPad.
6. **Compute performance.** On **OPS › PERF › TAKEOFF**, tap **FROM FLIGHT** to fill the runway, weather and weight, then read V1/VR/V2 and FLEX. Type them into the MCDU yourself: the app never writes to the FMS.
7. **Run the checklists.** **OPS › CHECKLIST** opens the one that is due. Items the app can sense tick themselves.

### Start, push and taxi

1. Set the transponder and COM frequencies on **FLT › RADIO**. On VATSIM, check your clearance on **NET › ASSIST**.
2. Push back with the pushback panel on **APT › SERVICES**, then start the engines from **ACFT › F/CTL**.
3. Open **APT › TAXI** and type the ATC clearance, for example `TAXI VIA A A3 B HOLD SHORT 26L`, then tap **Show route**. Or tap **Enter by touch instead**, tap the taxiways as ATC reads them, and tap **SET ROUTE**.
4. Check the read-back, then follow the magenta route. Red and amber alerts warn you of the hold-short point, wrong taxiways, leaving the route and runways ahead.

### Fly

1. Use **FLT › FCU** for speed, heading, altitude, vertical speed, AP1/AP2, A/THR, LOC and APPR, and **FLT › EFIS** for baro, ND mode and range.
2. Watch the flight on **FLT › MAP**: route, traffic, track vector and range rings, in **TRK UP** or **N UP**.
3. In descent, open **FLT › VNAV**: an advisory profile with T/D, deviation and advice such as _DESCEND NOW_, _ON PATH_, _HIGH_ or _EXPEDITE_. Tap **3D** to see the path over the map, with your aircraft above, on or below it.
4. Before landing, compute **OPS › PERF › LANDING**: VLS, VAPP and the landing distance for each flap and autobrake setting.

### After landing

Use **APT › TAXI** for the taxi in, run AFTER LANDING, PARKING and SECURING THE AIRCRAFT, and open the doors from **APT › SERVICES**. Loading a new flight in MSFS starts a fresh checklist session and clears the old plan automatically.

## 7. Page reference

### HOME — Dashboard

The situation at a glance: an aircraft state card (IAS, ALT with ▲/▼ trend, V/S, HDG, GS, AP1/AP2/A/THR/FD/LOC/APPR and the SPD/HDG/ALT targets, shown as dashes when managed), the **CHECKLIST** that is due, flight progress (origin → destination, distance to go, ETA in Zulu), **NEXT** suggestions for the phase, recent **ALERTS**, and the phase shortcut keys with **RESUME**.

### FLT — Flight

- **FCU**: the autopilot panel. SPD/MACH, HDG/TRK, ALT, V/S/FPA knobs and windows, AP1, AP2, A/THR, LOC, APPR, EXPED. To turn a knob, drag your finger up or down its window: up turns it clockwise, and a fast flick turns it faster. The window shows **TURN +12000** while you drag, and the new value is sent once you lift your finger. One detent is a coarse step (±10 kt, ±10°, ±1000 ft, ±500 ft/min or ±0.5° of flight path angle). In TRK-FPA mode the V/S window becomes FPA: it shows and selects an angle, from −9.9° to +9.9°. The ± keys stay for the fine steps.
- **EFIS**: captain and F/O EFIS. Baro (STD/QNH, hPa/inHg), LS, ND mode (LS, VOR, NAV, ARC, PLAN) and range, ND filters (CSTR, WPT, VOR.D, NDB), TERR ON ND, weather radar, the ECAM control panel, display brightness and panel lighting.
- **RADIO**: COM and NAV frequencies with a transfer key, the ATC transponder (code, STBY/AUTO/ON) and TCAS (STBY, TA, TA/RA; THRT/ALL/ABV/BLW).
- **F-PLN**: load a plan (**Load latest OFP**, **Open .pln file**) and read the legs in MCDU style. Every device shows the same active leg. The page says where the plan came from: SimBrief, `.pln`, or the aircraft FMS followed live.
- **VNAV**: advisory vertical profile. An advice banner, readouts (deviation, distances to TOC/TOD/BOD, required V/S), a side view with your aircraft and the FMS T/D for comparison, and the constraints with predicted altitudes.
  - **3D** replaces the side view with the path over a tilted map; **PROFILE** goes back. The purple ribbon is the computed path, and the magenta line on the ground is the route. The line from your aircraft to the path is your deviation. ▽ is a ceiling, △ a floor, and amber means the profile does not meet the constraint.
  - **BEHIND**, **SIDE** and **TOP** choose the view and return to the aircraft. You can also drag, zoom and tilt the map by hand; **RECENTER** follows the aircraft again.
  - **TERRAIN** shows the real shape of the ground, and is on at first. Tap it for a flat map: this is quicker to draw and downloads less. The app remembers your choice. The shading is only light and shade: it does not warn you of terrain, and **TERRAIN NOT FOR CLEARANCE** means just that. Mountains hide the parts of the path behind them; turn the view, or switch the terrain off, to see them.
  - **VERT ×5** means that heights are drawn five times taller than they are. The scale changes with the zoom.
- **MAP**: moving map. The layer button toggles Base map, Airport diagram, Airport labels, Flight plan, Taxi route, Traffic, VATSIM traffic, ATC coverage, Track vector and Range rings. Buttons zoom in and out, recentre on the aircraft and switch **TRK UP** / **N UP**. Traffic labels read like TCAS: `AFR1234 +05↑`.

### ACFT — Aircraft › F/CTL

Thrust levers and pitch trim, ENG 1/2 MASTER and engine mode, speed brake, flaps, rudder trim, autobrake, parking brake, anti-skid and landing gear, with flaps, spoiler and gear indicators.

### OVHD — Overhead

Three full-screen pages, laid out as on the real overhead:

- **FIRE/FUEL**: ADIRS, engine and APU fire, hydraulics, fuel pumps.
- **ELEC/AIR**: batteries (with voltmeters), external power, generators, bleed and packs, zone temperatures.
- **PRESS/LT**: oxygen, calls, wipers, anti-ice, cabin pressure, exterior and interior lights, signs, APU.

### APT — Airport

- **TAXI**: airport diagram and taxi assistant. Type the clearance (`TAXI [TO …] VIA <taxiways> [CROSS RUNWAY …] [HOLD SHORT …]`) or enter it by touch, and read the read-back before moving. Runway crossings not in your clearance are flagged **NOT cleared, ask ATC**. Alerts: limit ahead, limit reached or passed, off route (more than 15 m), wrong taxiway, runway ahead, on runway.
- **INFO**: the airport's runways and facts.
- **SERVICES**: the **AIRCRAFT** view (the aircraft from above, with each door, vehicle, refuelling and boarding marked where it happens: tap a door or vehicle to work it), then doors, jet bridge, GPU, baggage, catering and the pushback tug.

### OPS — Operations

- **CHECKLIST**: the 15 A320 normal checklists, from COLD & DARK to SECURING THE AIRCRAFT. About two thirds of the items are sensed and tick as **AUTO**; tap an item to check it, tap again to uncheck. Only the checklist marked **DUE** senses. **Focus mode** shows one large line at a time (Space/Enter to check, Backspace to undo, Esc to leave). The ⋯ menu resets a checklist. Progress is shared by all devices and survives restarts.
- **PERF**: **TAKEOFF** takes the runway, weather, runway condition (RWYCC), weight, CONF and thrust, and gives V1/VR/V2, FLEX or TOGA, TODR/ASDR and margins, with **TAKEOFF POSSIBLE / NOT POSSIBLE**. **LANDING** gives VLS, VAPP and the landing distance for each CONF and autobrake setting. **FROM FLIGHT** fills the entries from the plan, airport data, METAR and loadsheet, and says where each came from.
- **W&B**: enter passengers, bag weights, forward/aft freight and fuel. The loadsheet (ZFW, TOW, LW and CGs) updates as you type and is plotted on the **CG ENVELOPE**. A loadsheet that breaks a limit cannot be sent. The page also shows what is actually on board and the aircraft's own CG.
- **OFP**: SimBrief's fuel plan, weights, cost index, times and printed weather.
- **BRIEF**: departure and arrival briefings with weather threats (crosswind, tailwind, gusts, visibility, icing, contamination, IFR alternate).
- **WX**: decoded live METARs for your airports, with the raw report always shown.

Cards that show a weight have a **kg/lb** switch, and cards that show a distance have an **m/ft** switch. The choice applies everywhere.

### NET — Online (VATSIM)

These pages only read public VATSIM data, while you have them open; the app never transmits anything to VATSIM.

- **PILOT**: your status by CID (flying, controlling, prefiled, offline), callsign, filed plan, assigned squawk and public stats.
- **ATC**: online controllers by airport and sector, with frequencies. The **COM1 STBY** key puts a frequency in COM1 standby; you still swap and call.
- **ATIS**: ATIS and METAR for your airports.
- **TRAFFIC**: network pilots nearby. Aircraft already shown in the sim by vPilot/xPilot are not listed twice.
- **ASSIST**: type your clearance (cleared to, runway, SID, initial climb, departure frequency, squawk, taxi) and the app checks it against your transponder, FCU altitude and COM1.

### CAM — Cameras › VIEWS

Switch the MSFS camera: cockpit seats, instrument views, quickviews, external views and **AIRCRAFT CAMERAS** (the aircraft's fixed cameras: passenger windows, and shots of the fuselage, wing and tail; CAM 1 to CAM 19 on the A32NX), plus **RESET VIEW** and **RETURN** (back to the previous view).

**TRAVELLING** plays a cinematic camera move around the aircraft: one press, and the camera flies on its own, then brings back your view. Ground plans (a walk-around of the aircraft before the flight, gate orbit, crane reveal, a high arc, nose gear and engine close-ups when parked; taxiway roadside and taxi follow when taxiing; a take-off chase on the roll) and flight plans (orbits, flybys, a tail chase, a look at the gear on approach) are greyed out when they don't fit what the aircraft is doing; the reason is written under the key. **About moves** writes what each move does under its key. **Fixed cuts** (in flight) cuts between seven still cameras around the aircraft, and **Seats & windows** (any time) goes from the cockpit seats to the passenger windows over the engine, the wing, aft and forward. **Exterior cams** (any time) goes through the aircraft's own cameras around it, CAM 1 to 13. All three hold each shot 6 s; change it with the **Hold 6 s** key in the TRAVELLING header, or in **PREFS › Cameras** (2 to 30 s). **STOP** ends a move at once and brings back your view. Picking any other view, in the app or in MSFS, also ends it, and you keep that view. Use it to film your flights: start the screen recorder, then press a plan when you have a moment. If textures blink during a move, set anti-aliasing to **FXAA** in MSFS (Options › Graphics): TAA does not cope with a camera moved this way.

Each cockpit card also has a camera button. **SAVE CURRENT VIEW** stores what MSFS shows now, and **ADD A VIEW** picks any view by name. A card holds up to six views, and the first two appear as one-tap chips. Saved views are kept per aircraft and shared by all your devices. Turn on **Follow** in settings to jump to a card's view whenever you press one of its controls. (MSFS custom cameras Alt+0–9 cannot be loaded.)

## 8. Settings and personalisation

Open Settings from the gear key at the right of the status strip. Preferences are saved per device.

| Page                                  | What you set                                                                                                                        |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| **PREFS › Appearance**                | Theme preset or a custom accent colour (light or dark)                                                                              |
| **PREFS › Display and accessibility** | Touch target size, large text, second pane, screen awake, haptics, confirmations                                                    |
| **PREFS › Pilot identity**            | SimBrief username or pilot ID; VATSIM CID                                                                                           |
| **PREFS › Cameras**                   | Follow: show a card's saved view when you press its controls; how long Fixed cuts, Seats & windows and Exterior cams hold each shot |
| **LINK**                              | Simulator link state; this device; unpair this device                                                                               |
| **DIAG**                              | Live aircraft status and how long commands take to confirm                                                                          |
| **ABOUT**                             | Version, credits, licence and the Ko-fi support link                                                                                |

**Themes.** Dark (default), Day, Night (amber accent, red-shifted greys for dark cockpits), Glass cockpit (cyan on blue-black) and High contrast. Custom colours are adjusted automatically to stay readable, and the page tells you what it changed. The moon key in the status strip toggles Night in one tap. Warning, caution and status colours keep their meaning in every theme.

**Touch target size.** **Compact** for a mouse and second monitors, **Comfortable** for tablets, **Cockpit** for large keys on a home-cockpit touchscreen. **Large text** scales text ×1.25 with cockpit-size keys.

**Second pane.** On screens 1920 px or wider, pin **Checklist**, **Flight plan** or **Moving map** beside the main page, for example the checklist next to the map. Choose **None** to turn it off.

**Other options.** Keep the screen awake while connected to the simulator, vibrate on a confirmed press (where the device supports it), and ask for confirmation before guarded actions.

## 9. Troubleshooting and limits

### Common problems

| Symptom                                              | Likely cause                                     | Fix                                                                                                                           |
| ---------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Tablet cannot open the page                          | Not reachable from the network, or firewall      | In App Installer, turn on **Reachable from other devices** and fix the **Windows Firewall** prerequisite. Use the same Wi-Fi. |
| Pairing code rejected                                | Mistyped code                                    | Re-read the 6 digits on App Installer's **Home** page                                                                         |
| Server stops right after Start                       | Port in use, or a startup error                  | Click **Open logs**; try another **Port** in the app settings                                                                 |
| Connection light shows disconnected                  | MSFS not running, or no flight loaded            | Load a flight in MSFS; the server reconnects on its own                                                                       |
| Connection shows degraded, MCDU/OFP features missing | SimBridge not running                            | **Start SimBridge** from the Prerequisites tab                                                                                |
| F-PLN says "FMS link: Developer Mode off"            | MSFS Developer Mode is off                       | Turn it on to follow the MCDU, or load from SimBrief / `.pln`                                                                 |
| F-PLN empty though you imported a plan               | The app follows the MCDU, which is still empty   | Enter the plan in the MCDU (INIT / F-PLN)                                                                                     |
| A press shows "failed"                               | The aircraft did not respond within 1 s          | Press again; if it keeps failing, check **Settings › DIAG**                                                                   |
| Overhead switches or ECAM keys do nothing            | MobiFlight WASM module missing or outdated       | **Install** / **Update** it from the Prerequisites tab, then restart MSFS                                                     |
| Amber `---` and ⚠ STALE                              | Data stopped updating                            | Check the Wi-Fi link and that the server still reads **Running**                                                              |
| No airport diagram                                   | OpenStreetMap unreachable                        | Check the PC's internet access; an airport is kept once it has loaded                                                         |
| The ground stays flat in VNAV 3D                     | Terrain tiles unreachable, or **TERRAIN** is off | Check the internet access of the tablet, which loads them itself; move or zoom the map after 30 seconds                       |
| SimBrief load fails                                  | Wrong username or pilot ID                       | Correct it in **Settings › PREFS › Pilot identity**                                                                           |

### Reporting a problem

Report problems from the app itself. The report carries what is needed to find and fix the problem: what you tapped, what the server and the aircraft did, and any error.

1. Open **Settings › ISSUE** (or **Settings › ABOUT › Report a problem**) and tap **Start recording**. A **REC** timer appears in the status strip, on every device.
2. Fly until the problem happens. Right after it, tap a quick note such as **This button did nothing**, or type your own. Tap **REC** to get back to the page.
3. Tap **Stop and report**, then write what went wrong and what you expected.
4. Tap **Download the report (.zip)**, then **Open the GitHub issue**. The issue is already filled in. Drag the zip into it and press **Create**. You need a free GitHub account.

If the problem has already happened, tap **Report without recording**: the report then holds the app's current state and its recent errors. If a page crashes, its error screen has a **Report this problem** button that does the same.

The issue is public. The report holds the app's logs, the aircraft's state and the flight plan. It never holds device tokens, network addresses, or your SimBrief and VATSIM identities. The last 10 reports also stay on the PC, in the app's data folder under `recordings`.

`RemoteCockpitRecorder.exe` is no longer needed.

Report security problems privately through the repository's **Security** tab, not as a public issue.

### Limits to know

- Full cockpit control, checklists, W&B and performance are for the **FlyByWire A32NX** only.
- VNAV, performance, taxi routes and briefing wind components are **advisory** and for simulation only. They never replace ATC, charts or the aircraft.
- Nothing is written to the FMS: type speeds and plans into the MCDU yourself.
- SimBrief and `.pln` plans carry no procedure constraints; only the live MCDU link shows them.
- VATSIM features are read-only and identified by your CID; there is no VATSIM login.
- TAFs are shown as text only; winds aloft are not available yet.
