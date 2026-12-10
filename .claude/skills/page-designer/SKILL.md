---
name: page-designer
description: Audit and refactor one Remote Cockpit page from a visual and pilot perspective — layout at every screen size (phone, tablet portrait/landscape, desktop, ultrawide, short landscape), wasted space, alignment, element and type sizes, touch-screen use at every size (targets, no hover-only, fat-finger safety, gestures), viewport fit (whole page visible without vertical scrolling when possible), scroll regions, hierarchy, colour semantics — then rewrite the page's components so the UI is coherent, efficient and visually appealing. Use when the user asks to redesign, polish, clean up, tidy, improve the layout or look of a page/screen/route, mentions wasted space, misalignment, things too big/small, or gives a page URL or route to "design" or "fix the UI" of.
argument-hint: '<page url or route, e.g. /flight/fcu or http://localhost:5173/airport/taxi> [focus notes]'
---

# Page designer: measure → critique as a pilot → refactor → verify

Argument: a page URL or route (`$ARGUMENTS`). A bare route (`/ops/performance`) is resolved against
`http://localhost:5173`. Anything after the route is the user's focus ("too much empty space on
tablet", "make it work one-handed"). If no route is given, ask which page.

The design source of truth is [docs/architecture/17-pilot-ux-redesign.md](../../../docs/architecture/17-pilot-ux-redesign.md)
(§2 human-factors rules, §6 design system, §7 responsive strategy, §8 wireframes). Read §2, §6, §7 and
the §8 wireframe for this page, if there is one, before judging anything. Also respect the memories
"pilot-first UI, dedicated pages" and "unit switches on cards".

## 1. Locate the page

1. Map the route to code: [apps/web/src/app/navigation/sections.tsx](../../../apps/web/src/app/navigation/sections.tsx)
   → the page component → its feature folder `apps/web/src/features/<feature>/` (`components/`,
   `hooks/`, `models/`). Read every component the page renders, and the shared shell pieces it sits in
   (`app/shell/SectionLayout.tsx`, page keys, status strip) so you know what space is really yours.
2. Note the page's **dominant element** (§2.4: FCU windows, checklist line, map…) and its job:
   what does the pilot need from it, in which phase, at a glance vs. while working it.

## 2. Measure — every size class

Never start a mock API on the user's ports (4380/5173): a leftover one hijacks their real-simulator
session. Reuse a server only if the user started it. Otherwise start your own on isolated ports in the
background, note the PIDs, and **stop them when you are done** (on Windows the pnpm/cmd/tsx tree
outlives the shell that started it):

```sh
RC_PORT=4390 pnpm --filter @remote-cockpit/api dev:mock
RC_API_URL=http://127.0.0.1:4390 pnpm --filter @remote-cockpit/web exec vite --port 5183 --strictPort --bypass-lock   # --bypass-lock: runs beside your own `pnpm dev`; not `dev -- …`: vite gets a literal `--` and ignores the port
```

and pass `--base http://localhost:5183` to the audit. For the taxi page use `RC_MOCK_SCENARIO=ground`. Then:

```sh
node .claude/skills/page-designer/scripts/audit.mjs <route> [--sizes xs,xs-land,sm,md,lg,xl,xxl] [--theme night] [--density cockpit]
```

In Git Bash, prefix with `MSYS_NO_PATHCONV=1`, otherwise `/flight/fcu` is rewritten into a Windows
path (PowerShell is fine as is). It pairs with code 424242, screenshots the page at each size class (§7: xs 360×740, xs-land 800×375,
sm 600×960, md 820×1180, lg 1180×820, xl 1440×900, xxl 2560×1080) and writes `report.md` +
`report.json` under `.data/page-designer/<route>/<timestamp>/`: horizontal overflow, targets < 44 px,
text < 13 px, clipped text, whether the **window** scrolls (content escaping every scroll region —
usually `position: absolute` elements with no positioned ancestor; must always be 0), whether `main`
scrolls, scroll regions, font-size and gap inventory,
off-grid gaps, number of distinct left edges and near-miss alignments, rough content coverage.

**Look at every screenshot** with Read — the numbers are hints, the pictures are the evidence. Also run
once with `--density cockpit` (largest targets, large text) and in light + night themes if colour is in scope.

## 3. Critique — write the findings before touching code

Judge each size class against this checklist. Be concrete: element, size class, measured value, why
it hurts the pilot.

**Pilot perspective**

- One glance, one meaning: is the dominant element the biggest, highest-contrast thing? Is the rest quieter?
- Primary actions where the hands are: bottom third / edges on handheld sizes; nothing critical hidden behind scroll.
- Flight controls (FCU, radios, AP keys) never scroll at any size (§2.7). Long content scrolls in its own region; `main` never scrolls.
- Spatial stability: controls don't move with phase or data; values don't reflow when digits change (tabular nums, fixed-width readouts).
- Readability in flight: values ≥ 16 px, readouts use the type ramp (`readout-hero/xl/l`, `label-key`, `label-caption`), labels above values, units visible.
- Colour carries meaning only (Airbus: magenta managed, cyan selected/armed, green active, amber caution, red warning) and never alone (glyph/word too). No decoration with status colours.
- Every state from §6.6 (armed, pending, failed, stale, unavailable) has room in the layout and doesn't shift it.
- Weight cards have kg/lb, distance cards have m/ft `UnitSwitch` in the header.
- Fewer taps: related info together, no duplicate readouts, no panel that should be its own page stacked under another.

**Visual perspective**

- Wasted space: empty columns, cards stretched with nothing in them, max-width columns on xl/xxl leaving half the screen blank, oversized padding on xs, low coverage. Use the space: more columns, side-by-side panels, a secondary pane on xxl — or deliberately centre with a reason.
- Cramped space: overflow, clipped text, controls squeezed below target size, two rows of wrapped chips.
- Alignment: shared left/right edges and baselines across cards; near-miss edges (< 6 px apart) are bugs; equal-height cards in a row; labels and values on one grid.
- Rhythm: only 4 px grid spacing tokens (4/8/12/16/24/32/48), gutters 16/24/32 by size class, 8 px between targets (12 between critical ones). One gap per level of hierarchy.
- Sizes: touch targets from `touchTarget.*` (standard/flightControl/critical per role), consistent sizes for same-role elements, no more than ~4 font sizes on a page.
- Shape: radii 6 (keys) / 10 (panels); elevation by surface step, not shadow; one card style per page.
- Short landscape (xs-land, < 500 px tall): page keys and readouts shrink, panels go beside rather than below.
- Container queries for components, media queries only for the shell (§7).

**Touch screen first (always — every size class, desktop included)**

- Assume a finger, not a mouse: tablets, phones and mounted cockpit touchscreens at any width. Desktop
  mouse use is the secondary case; a design must never depend on it.
- No hover-only affordances: nothing revealed, explained or made clickable only on `:hover`
  (tooltips must also open on tap/long-press or have a visible alternative). Use `@media (hover: hover)`
  only to _add_ polish, and `(pointer: coarse)` to enlarge where useful.
- Target sizes from `touchTarget.*` by role, the whole visible key is the hit area (no tiny icon inside
  a big box that only reacts on the icon), 8 px between targets (12 between critical ones), no adjacent
  destructive and routine keys. Check the audit at `--density cockpit` too.
- Fat-finger safety: no precision gestures (tiny sliders, drag handles, double-tap, small close "×").
  Prefer steppers, segmented keys and big toggles; give sliders large thumbs plus +/- keys. Irreversible
  actions guarded (§2.8).
- Feedback on touch: instant pressed state (§6.5), pending/confirmed state visible next to the finger,
  not only in a far-away toast; nothing important hidden under the hand (labels above or beside, not below).
- Reach: primary actions in the bottom third and edges on handheld sizes (§2.5); avoid top-corner-only
  controls on large tablets.
- Gestures don't fight the page: `touch-action` set on maps and steppers so swipes don't scroll or zoom the
  page, no accidental text selection on keys (`user-select: none`), no pull-to-refresh or double-tap zoom
  on controls, inputs open the right on-screen keyboard (`inputMode="numeric"`) and the keyboard doesn't
  cover the field being edited.
- Verify by tapping: in the e2e/audit runs, use `hasTouch: true` contexts and `tap()` on the page's key
  controls where practical.

**Fit without vertical scrolling (goal at every size class, when possible)**

- Aim: the whole page fits its viewport with no vertical scroll — neither `main` nor any region — so the
  pilot sees everything at a glance. For each size class, record the overflow (`content Npx in Mpx` in
  the scroll-regions list) and say how many pixels must be won back.
- Win height in this order, stopping as soon as it fits:
  1. Remove waste: oversized padding/margins, redundant headings or captions, duplicate readouts,
     empty rows, decorative dividers, help text that can become a tooltip or `aria-describedby`.
  2. Use the width: reflow stacked cards into columns or a denser grid (`auto-fit, minmax(…)`), put
     label and value side by side instead of stacked when width allows, panels beside rather than below.
  3. Tighten within the rules: step spacing down one token (24→16→12), use the next smaller readout
     size for secondary values — never below 16 px for in-flight values, 13 px anywhere, or below the
     `touchTarget.*` size for the control's role.
  4. Progressive disclosure: collapse secondary sections (accordion, tabs, a "details" sheet), keep
     primary content always visible.
  5. Move a large secondary feature to its own page (ask the user first — see the pilot-first memory).
- Scrolling stays acceptable — and is then confined to **one** clearly bounded region — only for
  inherently long lists (F-PLN, checklists, METAR/ATIS text, traffic, logs), or when fitting would
  break a size/readability floor. Flight controls and the dominant element never scroll (§2.7). Never
  shrink text or targets below the floors to avoid a scroll.
- State in the findings, per size class: "fits", "fits after …", or "scrolls: <region>, because …".

Present the findings to the user as a short ranked list (worst first) with the proposed layout per size
class — a small ASCII sketch per class is best. If the redesign changes what is on the page or moves
features between pages, ask before implementing; pure layout/spacing/sizing fixes can go ahead.

## 4. Refactor

- Keep the architecture rules in CLAUDE.md: components < 200 lines (split them), pure layout logic in
  `models/`, presentational components don't fetch, features import each other only via `index.ts`.
- Styling with Fluent `makeStyles`, `tokens.*`, `aviationVars.*`, `touchTarget.*` from
  `packages/ui/src/theme` — **no colour literals** outside the theme (lint enforces it). A new reusable
  layout primitive (card grid, readout block) goes in `packages/ui`, not copied between features.
- Grids use `minmax(0, 1fr)`; use `container-type: inline-size` + `@container` for component adaptation;
  `100dvh` shell; `env(safe-area-inset-*)` where the page touches screen edges.
- Keep accessibility: keyboard order follows visual order, every control has an accessible name,
  contrast checked in all themes (new token pairs → `CONTRAST_REQUIREMENTS`).
- Don't change behaviour, commands or data flow while redesigning; if one is needed, call it out.

## 5. Verify

1. Re-run `audit.mjs` on the same route and compare against the first report: overflow, small targets,
   tiny text and `main` scrolling must be zero (or justified); coverage and edge count should improve.
   Scroll regions should be gone at every size class where fitting was possible; any that remain must
   match the justified ones from the findings and be a single bounded region.
   Look at the new screenshots side by side with the old ones.
2. `pnpm lint`, `pnpm typecheck`, `pnpm vitest run apps/web` (update tests that assert on structure),
   and the page's e2e spec plus `apps/web/e2e/mobile-layout.spec.ts`
   (`E2E_WEB_PORT=5183 E2E_API_PORT=4390 pnpm e2e <spec>`).
3. Report to the user: what changed per size class, before/after screenshot paths (absolute), remaining
   issues you chose not to fix and why. Don't commit unless asked.
