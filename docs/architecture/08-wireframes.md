# 08 — Wireframes

> Deliverable covered: **(11) Wireframes**

These are low-fidelity ASCII wireframes. They define layout and hierarchy, not final visuals. The visual language is in [09-design-system](09-design-system.md).

## W-1 Shell: tablet landscape (≥ 1024 px)

```
┌───────────────────────────────────────────────────────────────────────────────┐
│ SIM ●  A32NX  │ TAXI OUT │ 14:32Z │ COM1 121.900 │ Next: BEFORE T/O │ ☀ ◐ ☾ │  status strip (48px)
├────┬──────────────────────────────────────────────────────────────────────────┤
│ ✈  │                                                                          │
│ FD │                        PRIMARY MODULE                                    │
│    │                                                                          │
│ 🧭 │                                                                          │
│NAV │                                                                          │
│    │                                                                          │
│ 📋 │                                                                          │
│OPS │                                                                          │
│    │                                                                          │
│ 📡 │                                                                    [⚡]  │  quick-action FAB
│ONL │                                                                          │
└────┴──────────────────────────────────────────────────────────────────────────┘
 rail 72px
```

## W-2 Flight Deck › FCU (tablet landscape)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  SPD/MACH        HDG/TRK            ALT              V/S-FPA                │
│ ┌────────┐     ┌────────┐       ┌──────────┐      ┌────────┐                │
│ │  250 ● │     │  ---  ●│       │  35000 ● │      │ -----  │   ● = managed  │
│ └────────┘     └────────┘       └──────────┘      └────────┘                │
│ [ - ][ + ]     [ - ][ + ]       [100|1000]        [ - ][ + ]                │
│ [PUSH][PULL]   [PUSH][PULL]     [ - ][ + ]        [PUSH][PULL]              │
│                                 [PUSH][PULL]                                │
│ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌───────┐             │
│ │ LOC  │ │ AP1 ▬│ │ AP2  │ │A/THR▬│ │ EXPED│ │ APPR │ │SPD/MCH│  64px each  │
│ └──────┘ └──────┘ └──────┘ └──────┘ └──────┘ └──────┘ └───────┘             │
│  ▬ = green annunciator bar (read-back)     ⟳ pending   ✕ failed (amber)     │
└─────────────────────────────────────────────────────────────────────────────┘
```

## W-3 Navigation › Airport map + Taxi Assistant (split view)

```
┌───────────────────────────────────────────────────┬─────────────────────────┐
│                                         N↑  [⊕]   │ TAXI CLEARANCE          │
│     ═══════════════ 26L ═══════════════           │ ┌─────────────────────┐ │
│        ║ ▌hold short (red)                        │ │ A A3 B HS 26L       │ │
│        ║B                                         │ └─────────────────────┘ │
│   ─────╫──────── A ━━━━━━━━━━━━━┓                 │ [A][A3][B] ▸ HS 26L     │
│        ║                        ┃A3               │                         │
│        ║                    ✈ ━━┛  (magenta)      │ REMAINING   1.8 km      │
│   ▭▭▭ apron ▭▭▭   ▢ G12  ▢ G14                    │ NEXT        A3 → B      │
│                                                   │ STATUS      ON ROUTE ✓  │
│   ⚠ HS-1 hotspot                                  │                         │
│ ┌───────────────────────────────────────────────┐ │ [CLEAR]  [AUTO-CTR ●]   │
│ │ ⚠ OFF ROUTE — expected A3, on A   (amber)     │ │                         │
│ └───────────────────────────────────────────────┘ │                         │
└───────────────────────────────────────────────────┴─────────────────────────┘
```

## W-4 Navigation › VNAV

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ ALT 23 450 ▼1800   SEL FL200 (cyan)   MNGD FL110 (magenta)   ADVISORY       │
│ NEXT CONSTRAINT: KERAX ≤ FL110   38 NM   REQ V/S -1650 fpm                  │
├─────────────────────────────────────────────────────────────────────────────┤
│ FL350 ─────────────────────╮ TOD                                            │
│                             ╲                                               │
│                         ✈ ── ╲        ▽ KERAX FL110                         │
│                                ╲_______▽______                              │
│                                               ╲  BOD ▽ 3000                 │
│ 0 ─────┬──────┬──────┬──────┬──────┬──────┬────╲──┬──── NM to go            │
│       120    100    80     60     40     20      0                          │
│ DEV  +350 ft HIGH  (amber when > 500 ft)                                    │
└─────────────────────────────────────────────────────────────────────────────┘
```

`PROFILE | 3D` in the heading replaces the side view with the path over a tilted map ([ADR-0025](../adr/0025-vnav-path-in-3d.md)). The readouts above and the constraint table below stay. `TERRAIN` switches between the real shape of the ground and a flat map.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ VERT ×5 ADVISORY                                                            │
│ TERRAIN NOT FOR CLEARANCE                                                   │
│   ○ T/D FL350                                                               │
│ ━━┿━━━━━╲                                                                   │
│ ░░│░░░░░░╲  +350 ft HIGH                                                    │
│ ░░│░░░░░░░╲━━ ✈ ━╲          KERAX FL110                            [BEHIND] │
│ ░░│░░░░░░░░░░ ┆ ░░╲━━━━━━━━━━━━━ ▽ ━━━╲     ○ BOD 3000             [ SIDE ] │
│ ──┴────────── ┴ ──────────────── ┴ ────╲━━━━┿━━━                   [ TOP  ] │
│               route on the ground (magenta)                       [TERRAIN] │
│                                                                    [+] [−]  │
└─────────────────────────────────────────────────────────────────────────────┘
```

## W-5 Operations › Weight & Balance

```
┌──────────────────────────────────┬──────────────────────────────────────────┐
│ PAX        [ 168 ] / 174   ±     │      CG ENVELOPE (%MAC)                  │
│ CARGO FWD  [ 2100 ] kg     ±     │  t  ┌───────────────────────┐            │
│ CARGO AFT  [ 2600 ] kg     ±     │ 78  │   ╱‾‾‾‾‾‾‾‾‾‾‾‾‾‾╲ ●TOW│            │
│ BLOCK FUEL [ 9800 ] kg     ±     │     │  ╱    ● ZFW       ╲   │            │
│──────────────────────────────────│ 40  │ ╱__________________╲  │            │
│ ZFW   62 120 / 62 500  ✓         │     └───────────────────────┘            │
│ TOW   71 620 / 78 000  ✓         │       18   24   30   36   42             │
│ LW    66 410 / 66 000  ✕ MLW     │                                          │
│ ZFWCG 27.4 %   TOCG 28.1 %  ✓    │ [ SEND TO AIRCRAFT ]  (guarded)          │
└──────────────────────────────────┴──────────────────────────────────────────┘
```

## W-6 Online › Controllers (tablet portrait)

```
┌────────────────────────────────┐
│ SIM ● A32NX  14:32Z   ☀ ◐ ☾   │
├────────────────────────────────┤
│ EGLL  ATIS K  "...RWY 27L..."  │
│ ┌────────────────────────────┐ │
│ │ DEL  EGLL_DEL   121.955 📋 │ │  tap 📋 → set COM1 STBY (guarded, with confirm)
│ │ GND  EGLL_N_GND 121.705 📋 │ │
│ │ TWR  EGLL_N_TWR 118.505 📋 │ │
│ │ APP  EGLL_F_APP 120.405 📋 │ │
│ │ CTR  LON_S_CTR  129.425 📋 │ │
│ └────────────────────────────┘ │
├────────────────────────────────┤
│  ✈ FD   🧭 NAV   📋 OPS   📡 ONL│  bottom bar on portrait
└────────────────────────────────┘
```

## W-7 Second monitor (ultrawide) layout

```
┌──────────────────────┬─────────────────────────────────┬───────────────────┐
│ FCU (W-2 compact)    │ Moving map / Airport map        │ Checklist (current)│
│                      │                                 │ VNAV mini-profile  │
└──────────────────────┴─────────────────────────────────┴───────────────────┘
```

### Rationale

| Lens            | Rationale                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------------ |
| Aviation        | FCU order matches the Airbus glareshield left-to-right; managed dots and annunciator bars reproduce the real cues. |
| UX              | Critical values sit top-left; actions are grouped by task; alerts appear in a fixed location.                      |
| Technical       | Layout regions map to independent feature components (split panes, lazy-loaded).                                   |
| Maintainability | Wireframes are text in Git, so they are reviewed in PRs alongside the code.                                        |
| Scalability     | The same regions recompose for portrait, landscape and ultrawide.                                                  |
