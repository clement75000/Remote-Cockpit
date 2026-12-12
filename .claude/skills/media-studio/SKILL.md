---
name: media-studio
description: Turn raw flight-sim footage into publishable Remote Cockpit media — a titled final cut that follows the flight phase by phase (from a sim-session recording, or any other video such as OBS or ShadowPlay), a short highlight cut, a vertical short (YouTube Shorts, TikTok, Reels), a set of designed YouTube thumbnails and link/square cards with the Remote Cockpit logo, stills, chapters, and ready-to-paste copy for YouTube, Reddit, Discord/X and the flightsim.to page. Use when the user asks to edit, cut, montage or compose a video, make a trailer, highlight, demo, Short or TikTok, a thumbnail, a social card or branded image, or to write a YouTube description, tags, title, Reddit post or any publication about a recorded flight or the app.
argument-hint: '[project dir | video file] [cut | highlight | publish | card]'
---

# Media studio: raw footage → published Remote Cockpit media

Scripts in `.claude/skills/media-studio/scripts/` (Node + ffmpeg with NVENC; `ff.mjs` finds ffmpeg
in WinGet). The brand kit is `brand/` (logo, colours, type, naming rules: read `brand/brand.md`
before making any image); the copy templates are `templates/publish.md`.

```sh
cd .claude/skills/media-studio/scripts
node compose.mjs <session dir> [--skip a,b]               # sim-session takes → segments/ + preview.mp4
node import.mjs  <project dir> <video> [--name seg] [--app app.mp4 --app-offset s]   # any other video
node sheet.mjs   <video> [--every 30]                      # contact sheets to choose shots
node edit.mjs    <project dir> <edl.json> [--out final.mp4] [--plan]   # the cut + final.chapters.txt
node frames.mjs  <video> <t> [<t> …] [--out dir]           # full-size stills
node card.mjs    <spec.json>                               # thumbnail / card with the logo
node short.mjs   <project dir> <short.json> [--out short.mp4]   # vertical 1080×1920 short
node cover.mjs   <spec.json>                               # 1080×1920 cover for the short
node dropouts.mjs <session dir | game.wav> [--fix]        # sound dropouts per take (compose fixes them)
```

A **project** is a folder: a sim-session folder (`.data/sim-sessions/<date>/`, gitignored) or a new
one under `.data/media/<name>/`. Everything made goes in it: `segments/`, `edit/`, `assets/` (the
user's charts, OFP screenshots), `edl.json`, `final.mp4`, `highlight.mp4`, `publish/`.

Never run `compose`/`edit` (NVENC) while sim-session is recording.

## 1. Sources

- **sim-session take** (`video/<take>/{game.mkv, app.mkv, game.wav}`, `marks.jsonl`, `logs/`):
  `compose.mjs <session>` writes per take `segments/<take>.mp4` (preview: game 1920×1080 with its
  sound, the app at 576 px bottom right), and the layers the cut needs: `<take>.game.mp4` and
  `<take>.pip.mp4` (the inset alone, on the game's timeline). Re-run after recording more takes.
  **Sound dropouts**: when the PC is overloaded while recording (drone and external views, the
  climb, long flights), `game.wav` gets short runs of digital silence, heard in the cut as a
  stutter ("the sound lags"). compose fills them first (`dropouts.mjs`: each run of 4 ms–1.5 s
  gets the steady engine/wind sound just before it, crossfaded) into `game.fixed.wav`, prints how
  many and where, and builds the segments from it; the raw `game.wav` stays as recorded. Check a
  session with `node dropouts.mjs <session>`. If a user hears it in a cut made from older
  segments, re-run compose, then every render (final, highlight, short).
  The take's log (`logs/<take>.log`: taps, pages, commands, milestones; times = seconds into the
  take, ~1 s after the segment's) is the map for the cut. `logs/<take>.shots.jsonl` holds the
  **best takes** (see §2).
- **Any other video**: `import.mjs <project> <video>` → `segments/<name>.game.mp4` (letterboxed to
  1920×1080, 30 fps, its own sound). With `--app` and `--app-offset`, also the inset layer. No log
  comes with it: ask the user what happens when, or watch the contact sheets.

## 2. Find the story

Before writing an EDL, know the footage:

- `sheet.mjs` on `game.mkv` (or the imported segment): read the sheets for camera views, exterior
  shots (intro, outro, thumbnail background) and dead stretches.
- The log: phases from commands and milestones (brake, tug, engines, airborne, AP1), checklist
  pages, `WARNING` lines (cut around failures, or tell the user).
- **Best takes** (`logs/<take>.shots.jsonl`, written by sim-session from the pilot's camera actions;
  times are take seconds like the log, so segment time ≈ `t0`/`t1` + the take's shift): list them
  before writing the EDL.
  - `"keep": "must"`: a travelling plan the pilot played from CAM › VIEWS (gate orbit, crane
    reveal, flyby, tail chase…). They set it up for the film, so it goes in the final cut
    **whole, in real time**, with its own clip if needed. edit.mjs refuses a cut that drops one,
    cuts into it or speeds it up (even in taxi), and slides the inset out over it in `auto`.
    Only the user can let one go: list its id (`"<seg>@<t0>"`, printed by the error) in
    `edl.dropShots`. They are the first choice for the intro and outro, the highlight cut, the
    short's `full` clips and the thumbnail background.
  - `"keep": "pick"`: a view the pilot chose on the CAM page (drone, an external quickview…).
    Prefer these over other footage for exterior shots. `cutShort` = a travelling plan they
    stopped early: use it only if it looks good.
- Facts for titles and copy: the app's OFP / briefing pages are in `app.mkv`: grab a frame
  (`frames.mjs`) to read the callsign, route, runway, SID, cruise level. Ask the user for
  anything not on screen (callsign wording, livery author and link, scenery add-ons; "no scenery"
  means default scenery, nothing to credit).
- Time bases: segment time ≈ log time − 1.5 s; `app.mkv` time = segment time − appOffset, where
  appOffset = (appStartMs − gameStartMs) / 1000 from `marks.jsonl` (≈ −1.3 s, so app ≈ log time).
- Not every step is in the log: MCDU typing in the sim leaves no taps. Find those on the sheets or
  frames of `game.mkv`, and check that each caption appears when its page is actually on screen.
- **A stretch the user wants out** ("cut where the plane loses the GPS track"): find it in the
  log first (autopilot mode changes, HDG pulled and pushed back to NAV, a leg the FMS flew wrong),
  then confirm on `app.mkv` frames: the app's status bar shows the leg, heading and modes every
  second. Cut from the last normal moment before it to the first one after it (aircraft back on
  the route), inside the same phase with a hard cut, and name the stretch in a comment in the EDL
  source; don't caption it in the video.
- **No manual drone moves.** Outside the travelling plans, the pilot flies the drone or free
  camera by hand to set up the next shot (after a plan "gives the camera back", between plans, the
  `DRONE` picks in shots.jsonl): jerky pans, the drone HUD (compass top left, bar at the bottom).
  None of it goes in any cut. A drone hold (camera still) is fine, and so are the pilot's head
  turns in the cockpit (looking out at a turn, down at the pedestal): they stay (the user's call). Before writing the EDL, measure
  motion per half second over every clip range with `ffmpeg -ss a -to b -i <seg>.game.mp4 -an -vf "fps=2,scale=192:108,tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG" -f null -`;
  sustained runs above ~4 that are not inside a must best take are camera moves (one or two
  samples are a camera cut). Confirm each on a 1 fps contact sheet, then end the clip before the
  move or split the clip around it. Clip edges go on the camera cut (`<seg>.game.mp4.cuts.json`)
  or on the log time of the plan's start or end. Taxi clips at ×6 count too: a drone sweep there
  flashes past.

## 3. The cut (`edit.mjs`)

Write `<project>/edl.json` (start from `edl.example.json`), check it with `--plan` (each clip's
length, phase, title, inset windows, the total, and `final.chapters.txt`), then encode.

Think of the viewer first: someone who has never flown an A320 must always know where the flight
is, what the app just did, and never feel the film rushing. The script enforces these rules:

- **Intro and outro are mandatory** (`edl.intro`, `edl.outro`: `seg`, `in`, `out`, `title`, `sub`).
  Intro: route, callsign, aircraft over an exterior shot (~10 s). Outro: a strong closing shot
  with the credits line; it adds the phases flown unless `"recap": false`. Both titles stay up for
  the whole shot, with no inset and no strip. Titles must never cover the aircraft: check a frame
  and set `"titleAt": "top" | "middle" | "bottom"` to put them in the empty sky or ground.
- **Real time, no fast-forward — except taxi.** `speed` > 1 outside a taxi clip is refused. Cut the
  dead time out instead (split the clip around the wait). Taxi straights ×4–×6, with a `» ×6`
  badge. Full cut: aim for 12–15 min; the cruise gets only a few minutes (a few cockpit and
  exterior views, the app at work), but preparation steps the user cares about (the full MCDU
  setup: INIT, fuel, departure, PERF, F-PLN review) stay complete even if the cut runs longer.
- **The phase, always on screen.** Each clip has a `phase` (carried over); the first clip of a
  phase gets a lower-third title (the phase name, or `title`; `"title": ""` for none) and a `sub`
  with what the app did and the key numbers. The progress strip top left shows `n/N PHASE` and one
  bar per phase; `edl.phases` fixes the list, `"progress": false` hides it.
- **Explain** with `notes` (`[{ "at": <segment s>, "text", "for": 4 }]`): short captions under the
  strip where the picture alone does not say it, one every 20–40 s.
- **Cuts**: fades through black only between phases and around intro/outro; hard cuts inside a
  phase.
- **The app inset shows while the app is used, and only then.** `"pip": "auto"` reads the log
  (`pressed`, `checklist`, `page`, `tap`, `input`, `key`), slides in 2.5 s before each use and out
  4 s after; gaps under 12 s keep it up, it stays ≥ 6 s, and never slides out-and-in across a cut.
  `"on"` for a whole clip (taxi with the map following), `"off"` where it covers the action
  (takeoff roll, exterior shots). Leave `auto` unless the clip has a reason.
- **The inset never hides the aircraft.** In outside views (sky at the top, no dark cockpit
  panel at the bottom) where bottom-right holds the subject (busy with detail), edit.mjs moves the
  inset to the emptiest allowed corner, usually top-right in the sky; cockpit shots keep it
  bottom-right, and it does not jump corners across a cut without a big gain. `--plan` prints the
  corner per clip. Override with `"pipAt": "br" | "bl" | "tr"` and shrink it with `"pipSize"`
  (px, default 576). Bottom-left is never used under a lower-third title; top-right not with
  `"logo": true`. Check the exterior shots' frames after the render: at the gate and in the
  pushback the aircraft often fills the lower right and the automatic corner still lands on the
  nose or the tug; `"pipSize": 420` in br usually clears it.
- **Documents** (OFP, SID, airport chart): `"still": { "file": "assets/…png", "crop", "from",
"to" }` shows them centred over the dimmed picture, sound going on. A PDF becomes a PNG first
  (PyMuPDF in a throwaway venv in the scratchpad: `page.get_pixmap(dpi=200)`). Put each where the
  flight uses it: OFP in Planning, SID when the departure is loaded, airport chart at Taxi, then
  every arrival chart in order (STAR in Descent; initial/RNAV approach and the final ILS chart in
  Approach), the aerodrome and parking charts at Taxi in. Don't skip one: the user names them.
  - A still is scaled to fit 1720×1000 and centred; it can land on the progress strip (top left,
    to y≈150 with a caption) or the logo. To move it, make a PNG with a transparent margin (ffmpeg
    `color=c=black@0` canvas + `overlay`) so the chart sits where you want: e.g. a 3440×2000
    canvas maps 2:1 onto the 1720×1000 box at (100, 40) in the frame.
  - Portrait charts whose map labels run sideways (DFS/AIP Germany SIDs): rotate them to
    landscape (`transpose=1`) so the routes read straight and the chart fills the frame.
  - Keep a caption short enough not to run into the still; check the frame.
  - Draw the flown route on SID, STAR and approach charts so a viewer can follow it: take the
    waypoints from the MCDU F-PLN frame, find them on the chart (crop with a 100 px grid), and
    trace a see-through route-green line (`#3DDC84`, ~55 % opacity, light white halo, small
    waypoint dots; Pillow in the scratchpad venv) over the chart's own lines, so its headings and
    distances stay readable. Check the crop before placing it.
- **Brand**: `"logo": true` puts the logo small, top right, on every clip but intro and outro.
- `ambient`: a take whose sound fills takes recorded without sound.
- **No shot under a second.** A camera change just inside a clip's in or out point (or two close
  together) flashes a shot nobody can read. edit.mjs splits every clip at the simulator's camera
  changes (scene detection on `segments/<seg>.game.mp4`, once, cached in `<file>.cuts.json`) and
  cuts out each shot shorter than `edl.minShot` (1 s on screen, after speed); an edge that runs
  straight into the next clip of the same segment is not a cut. `--plan` lists what it cut. The
  short trims each clip to its longest shot. Intro and outro keep their longest shot.
- **No long silence.** Walk-arounds, crane reveals and high orbits are often near silent. Find
  silences in the render (`ffmpeg -i final.mp4 -af silencedetect=noise=-45dB:d=2 -f null -`), then
  give those clips an ambience bed: `edl.beds` names a few seconds of steady, clean sound from the
  same take (apron at the gate, wind and engines in flight, the arrival apron; measure RMS per
  second with `astats` and pick a stretch with no voice, click or camera change) with a `gain` in
  dB that sits ~10 dB under the scene's normal level, and the clip says `"bed": "<name>"` (or
  `{ "name", "gain" }`). The bed is looped with 2 s crossfades, ducked by the clip's own sound
  (sidechain), and runs on across hard cuts. Re-run silencedetect after the render: what remains
  should be under 2 s.

Check frames before handing over (`ffmpeg -ss <t> -i final.mp4 -frames:v 1 x.png`): the intro, a
phase title with the strip, a caption, a still, the inset up and hidden, the outro. If
`final.mp4` is open in a player the final join fails ("Permission denied"): write `--out
final-v2.mp4` (if every clip already encoded, just re-run the concat of `edit/list.txt`, but only
if no other cut, e.g. the highlight, was rendered since: they share `edit/`).
Never pipe the render through `tail`/`head`: an ffmpeg error vanishes. Log to a file and read its
end (`… > render.log 2>&1; echo "exit $?" >> render.log`). Text in titles, captions and cards is
written literally (`%` and `\` are escaped for drawtext). The video titles' font (Bahnschrift) has
no arrow: "ATHENS → CORFU" prints a box, so write "ATHENS – CORFU" in edit.mjs titles and
captions (card.mjs and cover.mjs use Segoe UI, where "→" is fine).

- **A failed join loses the clips.** If the final's join fails and another cut was rendered
  since (the highlight, the short's parts live elsewhere), `edit/` holds that cut's clips: render
  the final again in full, to `final-v2.mp4` if `final.mp4` is still open. Render cuts one after
  another, each to its end, and check each log's `exit` line.
- **Every re-render moves the chapters.** After any change to the final (a cut, a shot removed),
  copy the new `<out>.chapters.txt` times into `youtube.md` and check the other copy files for the
  old length; the copy names the file to upload when it is not `final.mp4`.
- **Size is expected.** The cut is H.264 at constant quality (NVENC `-cq 21`), about 8–9 Mbps at
  1080p30, so ~1.9 GB for 30 min: the right master for YouTube (which recommends ~8 Mbps and
  re-encodes anyway). For Reddit (1 GB) post the highlight; for a lighter full copy, re-encode the
  final in HEVC (`hevc_nvenc`, about half the size at the same look) rather than cutting quality
  before YouTube does.

**Highlight cut** (Reddit, Discord, X, Shorts): a second EDL, `edl-highlight.json` →
`--out highlight.mp4`, 60–120 s: intro (5 s), 4–6 moments where the app visibly does something
(inset on), the takeoff, outro (5 s). **Plenty of camera takes**: each phase gets ~5 s of one of
the travelling plans the pilot played (crane reveal, gate orbit, taxi follow, high arc on the
runway, air flyby, head-on pass…), cut next to that phase's app moment with the inset off. Pick
the best 5 s of each plan on a 1 fps sheet. These are excerpts, so the plans stay in `dropShots`;
shorten the app moments (8 s is enough) to make room rather than going past 120 s. A near-silent
excerpt (crane, orbit) gets a `bed`.

**Vertical short** (YouTube Shorts, TikTok, Reels): `short.json` → `short.mjs` → `short.mp4`,
1080×1920, 45–75 s, hard cuts, game sound. One clip per step, chronological:

- `"layout": "full"` for exterior shots (the hook first, ~4 s with the route as `title`; the
  closing shot with "REMOTE COCKPIT", the tagline and "On flightsim.to"): the game is cropped to a
  9:16 column centred on `"x"` (0–1); check a frame with a 10 % grid so the aircraft is inside.
- `"layout": "split"` (default) where the app is used: a yellow `label` (phase · key fact) and one
  or two white `text` lines (`"Gear up and AP1\nfrom the tablet"`), the game at 1080×640, the
  full `app.mkv` below it at 920 px, the logo under it.
- Text stays out of the platform overlays (top 130 px, bottom ~330 px, right-hand buttons).
- Its copy goes in `publish/shorts.md`: title ≤ 100, caption with credits, then a **Tags**
  section: the YouTube tags field (≤ 500 characters, multi-word tags count their quotes), 5
  TikTok hashtags plus optional ones, up to 30 for Instagram Reels.
- **Covers** (`cover.mjs`, one spec per cover in `publish/specs/short-cover-N.json` →
  `publish/short-cover-N.png`): make 4, one per kind of moment, so the user picks. Every cover
  **showcases Remote Cockpit**: the logo at the top, a yellow line, **REMOTE COCKPIT** as the
  headline, the tagline. The yellow line says what the tablet does in that shot ("ATC TAXI ROUTE
  ON THE AIRPORT MAP", "GROUND SERVICES FROM THE TABLET"), the route for a pure exterior shot, or
  a branding line ("FREE FOR MSFS 2020 & 2024"). Layouts: `full` (exterior shot cropped to 9:16
  around `x`), `card` (an app crop, e.g. the taxi map, framed over the blurred cockpit), `split`
  (cockpit at full width over the whole app page, like a frame of the short). **Frame the
  aircraft whole**, under the text block, not cut by the edges: a 9:16 column is only 576 px of
  the 1920, so a wide aircraft (side view, wings) needs `"zoom"` < 1 in `full` (the wider shot
  sits sharp in a band centred at `"y"`, ~0.64, over the same column blurred; e.g. `"x": 0.63,
"zoom": 0.42`), and `split` takes a `"crop"` window like the thumbnails. Pick the frame where
  the whole aircraft is in the shot (no jet bridge or vehicle cutting it). Text stays in the
  centre band that YouTube's Shorts grid (~2:3, y 150–1770) and feeds (3:4, y 240–1680) crop to, logo included (at the top of the frame it is cut in half on YouTube); Read each PNG before handing over.

## 4. Publish kit (`<project>/publish/`)

Make every piece; the user picks what to post. Follow `templates/publish.md` and `brand/brand.md`.

| File                                        | How                                                                                                                                                            |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `thumbnail-1…N.png` 1280×720 (N ≥ 4)        | `card.mjs`, specs `specs/thumbnail-N.json`: a set of distinct, designed thumbnails (below)                                                                     |
| `card-1200x630.png`                         | same spec, `"size": "1200x630"` (link previews, Discord, forums)                                                                                               |
| `square-1080.png`                           | `"size": "1080x1080"` (X, Instagram, Reddit image post)                                                                                                        |
| `stills/`                                   | `frames.mjs`: 3–6 frames for the flightsim.to gallery                                                                                                          |
| `youtube.md`                                | title, description (download link, chapters, flight, thanks, credits, disclaimer), tags                                                                        |
| `reddit.md`, `social.md`, `flightsim-to.md` | from the templates                                                                                                                                             |
| `shorts.md`                                 | title, caption (credits, disclaimer, full links), tags and hashtags for `short.mp4`                                                                            |
| `highlight.md`                              | everything to post `highlight.mp4`: file facts and where it fits, a timeline, a YouTube title/description/chapters/tags, Reddit, X, Discord, LinkedIn/Facebook |
| `highlight-thumbnail-1…N.png` (N ≥ 4)       | `card.mjs`, specs `specs/highlight-thumbnail-N.json`: the highlight's own set, other moments than the full flight's                                            |
| `short-cover-1…4.png` 1080×1920             | `cover.mjs`, specs in `specs/short-cover-N.json`: four covers that showcase Remote Cockpit                                                                     |

**Card layout** (`card.mjs` lays it out; don't fight it in the spec): one margin on all four
sides (48 px at 1280); the headline, sub line and inset frame share the left edge; the logo's top
is level with the headline's cap top, its right edge on the margin; the headline is sized to the
room left of the logo (≤ 84 px: bigger runs into the aircraft); the inset sits bottom-left on the
margin, ≤ 34 % of the width, under the text. What the spec controls is the picture: choose a
background where the aircraft is centre-right, clear of the text and the inset, frame it with the
background's `"crop"` window, and crop the inset to what matters (the inset's `"crop"`).

**Thumbnails: always a set of at least four, each one designed.** One thumbnail is never enough:
the user picks (and can A/B test them on YouTube). Every one is a different concept, not the same
picture with other words:

- **A different moment and background for each**: e.g. the departure (exterior at the gate or on
  the takeoff roll), a travelling plan from the best takes (crane reveal, high orbit, tail chase),
  the cruise over the scenery, the approach or landing, the arrival at the gate. Best takes
  (`"must"`, `"pick"`) first; never two backgrounds from the same shot.
- **A different inset for each**, matched to the moment: the app page that was in use then (taxi
  map at Taxi, overhead or ground services at the gate, FCU or VNAV in climb or descent, the
  moving map in cruise), cropped tight to the part that reads at small size.
- **A different headline for each**, naming the route or a place, never a flight phase
  ("LGAV → LGKR / FULL FLIGHT", "OVER ATHENS / ABOVE THE CLOUDS", "CORFU AHEAD / RUNWAY 34",
  "ATHENS / GATE B7"; not "CLIMB", "CRUISE", "APPROACH", "PUSHBACK", "TAKEOFF").
- **Designed, not just assembled**: pick frames by eye (sheets, then 5–10 candidate `frames.mjs`
  stills per concept) for light, colour and a sharp aircraft; prefer golden light, contrast
  against sky or sea, the aircraft big and centre-right with a clear diagonal or leading line;
  no motion blur, no camera mid-move, no HUD or sim UI. Reject a frame where the text side is
  busy or bright.
- **Position the aircraft, don't settle for the raw frame.** The layout is fixed (text block top
  left, inset bottom left, logo top right), so the aircraft goes centre-right: in the right
  ~60 % of the frame, its nose and fuselage clear of the headline, sub line and inset (a wingtip
  or fin edge behind the gradient is acceptable), not cut by the frame edge except a wingtip.
  Frame it with `"background": { …, "crop": [x0, y0, x1, y1] }` (fractions of the shot; keep
  x1 − x0 = y1 − y0 so it stays 16:9): a window that starts at the left edge and ends before the
  right one moves the aircraft right and makes it bigger (e.g. `[0, 0.04, 0.84, 0.88]`); a small
  aircraft gets a tighter window around it (`[0.03, 0.18, 0.73, 0.88]`). Zoom no tighter than
  ~0.65 (the picture softens). Render, Read, adjust the window, repeat until every element
  sits right. An inset that doesn't read at small size (a dense grid, a thin strip) gets another
  app page.
- **A different headline for the highlight set**: its thumbnails use other moments than the full
  flight's ("ATHENS → CORFU / IN 2 MINUTES", "ATHENS / RUNWAY 21L"), so the two videos
  look different side by side; files `highlight-thumbnail-N.png`, specs
  `specs/highlight-thumbnail-N.json`.
- **Check at the size people see it**: scale each PNG to 320×180 (ffmpeg `scale=320:-1`) and Read
  it: the headline must read, the aircraft must be recognisable, the inset must still say "app".
  Redo any that fail.

Hand them over side by side with one line each (concept, moment, why it works) and say which you
recommend as the main one. The link card and square reuse the recommended concept's spec with
`"size"`.

Copy rules (each one came from the user):

- **The aim is to showcase Remote Cockpit**: name it first, say what the app did in the video.
- **The thumbnail headline names the flight: the route, an airport, a gate, a runway, a place**
  ("LFPG → LFLL / FULL FLIGHT", "ATHENS / GATE B7"). Never a flight phase (climb, cruise,
  descent, approach, pushback, takeoff…) and never a claim about what the tablet does; the app is
  identified by its name in the sub line and the logo.
- **Always include** the download link (flightsim.to page above), thanks to the FlyByWire team and
  to each livery author (with the livery's link: ask the user; never invent an author's name; if
  the user says to leave the livery out, it is mentioned nowhere: no credit, no airline tags),
  the credits for charts and flight planning, and the non-affiliation disclaimer. In **every**
  copy file, `flightsim-to.md` and `shorts.md` included (grep them for the author's name before
  handing over); write links in full, with no trailing punctuation.
- Facts come from the logs and the app's screens; a number you cannot check is left out.
- Check the limits: YouTube title ≤ 100 characters, description ≤ 5000, tags ≤ 500; Reddit video
  ≤ 15 min / 1 GB; X 280 characters.
- Show every image to yourself (Read the PNG) before handing it over: text inside the frame, not
  over the logo or the inset.

Hand over with one line naming the audience, the paths, and anything the user must decide
(subreddit, livery author name, which card to post). Publishing itself is the user's: never upload
or post.
