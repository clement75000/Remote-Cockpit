import { afterEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { AppProviders } from '../../../app/AppProviders';
import { QueryClient } from '@tanstack/react-query';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { RunwayMarginDiagram } from '../components/RunwayMarginDiagram';
import { aircraftTipY, designatorY, GEOMETRY } from '../components/RunwayDrawingShapes';
import { DEFAULT_LANDING_DRAFT, DEFAULT_TAKEOFF_DRAFT } from '../models/performance-draft';
import { inputsLine, landingComputation, takeoffComputation } from '../models/performance-view';
import { prefillFromFlight, type FlightEnd } from '../models/prefill';
import { landingDiagram, runwayDesignator, takeoffDiagram } from '../models/runway-diagram';
import { parseStored } from '../state/performance-store';

/** Issue #115: the runway margin diagram and the declared distances (ADR-0018 amendment 1). */

const takeoffOf = (patch: Partial<typeof DEFAULT_TAKEOFF_DRAFT>) => {
  const computation = takeoffComputation({ ...DEFAULT_TAKEOFF_DRAFT, ...patch }, 'FBW_A32NX');
  if (computation.kind !== 'result') throw new Error(computation.kind);
  return computation.result;
};
const landingOf = (patch: Partial<typeof DEFAULT_LANDING_DRAFT>) => {
  const computation = landingComputation({ ...DEFAULT_LANDING_DRAFT, ...patch }, 'FBW_A32NX');
  if (computation.kind !== 'result') throw new Error(computation.kind);
  return computation.result;
};

afterEach(() => {
  usePreferencesStore.setState({ lengthUnit: 'm' });
});

describe('takeoffDiagram', () => {
  it('draws the runway, stopway and clearway, with TODR and ASDR against TODA and ASDA', () => {
    const result = takeoffOf({ lengthM: 2_500, clearwayM: 300, stopwayM: 100 });
    expect(result.todaM).toBe(2_800);
    expect(result.asdaM).toBe(2_600);
    const diagram = takeoffDiagram(result, 'LFPG 27L');
    expect(diagram.extent).toBe(2_800);
    expect(diagram.areas).toEqual([
      { kind: 'runway', from: 0, to: 2_500 },
      { kind: 'stopway', from: 2_500, to: 2_600 },
      { kind: 'clearway', from: 2_500, to: 2_800 },
    ]);
    expect(diagram.bars.map((bar) => [bar.label, bar.availableLabel, bar.available])).toEqual([
      ['TODR', 'TODA', 2_800],
      ['ASDR', 'ASDA', 2_600],
      ['TORR', 'TORA', 2_500],
    ]);
    expect(diagram.designator).toBe('27L');
    expect(diagram.bars.every((bar) => bar.within)).toBe(true);
    expect(diagram.markers.map((marker) => marker.kind)).toEqual(['aircraft', 'liftoff']);
    expect(diagram.margin).toBe(result.marginM);
  });

  it('keeps a distance beyond the runway inside the drawing, marked exceeded', () => {
    const diagram = takeoffDiagram(takeoffOf({ weightKg: 79_000, lengthM: 1_200 }), null);
    const todr = diagram.bars[0];
    expect(todr?.within).toBe(false);
    expect(todr?.to).toBeLessThanOrEqual(diagram.extent);
    expect(diagram.extent).toBeLessThanOrEqual(1_200 * 1.5);
    expect(diagram.margin).toBeLessThan(0);
  });

  it('draws the takeoff run when a clearway makes it the limit', () => {
    const result = takeoffOf({ weightKg: 79_000, lengthM: 1_400, clearwayM: 700, stopwayM: 1_000 });
    const diagram = takeoffDiagram(result, null);
    const torr = diagram.bars[2];
    expect(torr).toMatchObject({ label: 'TORR', within: false, available: 1_400 });
    expect(diagram.limiting).toBe(2);
    expect(diagram.margin).toBe(1_400 - result.torrM);
  });

  it('reads the runway designator from the entries place', () => {
    expect(runwayDesignator('LFPG 27L')).toBe('27L');
    expect(runwayDesignator('KJFK RW4R')).toBe('04R');
    expect(runwayDesignator('EGLL')).toBeNull();
    expect(runwayDesignator(null)).toBeNull();
  });

  it('makes an unreachable distance the limit, so no bracket goes on another column', () => {
    const result = takeoffOf({ weightKg: 79_000, lengthM: 1_200 });
    const diagram = takeoffDiagram({ ...result, todrM: 99_999 }, null);
    expect(diagram.bars[0]?.required).toBeNull();
    expect(diagram.limiting).toBe(0);
  });
});

describe('runway drawing geometry', () => {
  it('keeps the designator clear of the aircraft at brake release', () => {
    const y = (metres: number) => GEOMETRY.start - metres / 10;
    const tip = aircraftTipY({ kind: 'aircraft', at: 0 }, y);
    const baseline = designatorY('takeoff', y(0));
    // Text sits above its baseline: the baseline must be above the aircraft's tip.
    expect(baseline).toBeLessThanOrEqual(tip - 2);
    // Landing: the aircraft is below the runway, the designator just above its start.
    const approachTip = aircraftTipY({ kind: 'aircraft', at: -1 }, y);
    expect(approachTip).toBeGreaterThan(GEOMETRY.start);
    expect(designatorY('landing', y(0))).toBeLessThan(GEOMETRY.start);
  });
});

describe('landingDiagram', () => {
  it('measures from the displaced threshold, with the touchdown point', () => {
    const result = landingOf({ lengthM: 3_000, displacedThresholdM: 400 });
    expect(result.ldaM).toBe(2_600);
    const diagram = landingDiagram(result, 'EGLL 9L');
    expect(diagram.areas).toEqual([
      { kind: 'displaced', from: 0, to: 400 },
      { kind: 'runway', from: 400, to: 3_000 },
    ]);
    const [ldr, actual] = diagram.bars;
    expect(ldr).toMatchObject({ label: 'LDR', from: 400, available: 2_600, within: true });
    expect(ldr?.required).toBe(result.selected.requiredM);
    expect(actual?.required).toBe(result.selected.distanceM);
    const touchdown = diagram.markers.find((marker) => marker.kind === 'touchdown');
    expect(touchdown?.at).toBe(400 + result.selected.airDistanceM);
    expect(diagram.markers.find((marker) => marker.kind === 'threshold')?.at).toBe(400);
  });
});

describe('declared distances in the entries', () => {
  it('reads drafts stored before them, with none', () => {
    const stored = parseStored({
      takeoff: Object.fromEntries(
        Object.entries(DEFAULT_TAKEOFF_DRAFT).filter(([key]) => key !== 'clearwayM'),
      ),
    });
    expect(stored.takeoff).toEqual(DEFAULT_TAKEOFF_DRAFT);
  });

  it('lists them in the computed-for line when set', () => {
    expect(inputsLine({ ...DEFAULT_TAKEOFF_DRAFT, clearwayM: 200 })).toContain(' · CWY 200 m · ');
    expect(inputsLine({ ...DEFAULT_TAKEOFF_DRAFT, displacedThresholdM: 200 })).not.toContain(
      'DTHR',
    );
    expect(inputsLine({ ...DEFAULT_LANDING_DRAFT, displacedThresholdM: 300 }, 'ft')).toContain(
      'DTHR 984 ft',
    );
  });

  it('clears those typed for another runway when the flight fills a new one', () => {
    const flight: FlightEnd = {
      icao: 'LFPG',
      runway: '27L',
      elevationFt: null,
      airport: {
        icao: 'LFPG',
        iata: null,
        name: 'LFPG',
        reference: { lat: 49, lon: 2.5 },
        elevationFt: null,
        runways: [
          {
            id: 'r',
            name: '09R/27L',
            ends: [
              { designator: '09R', threshold: { lat: 49, lon: 2.5 }, headingTrue: 88 },
              { designator: '27L', threshold: { lat: 49, lon: 2.6 }, headingTrue: 268 },
            ],
            centerline: [],
            widthM: 45,
            lengthM: 4_200,
            surface: null,
          },
        ],
        taxiways: [],
        areas: [],
        stands: [],
        holdingPoints: [],
        hotspots: [],
        source: { provider: 'test', attribution: 'test', fetchedAt: 1 },
        quality: {
          unnamedTaxiways: 0,
          taxiGraphComponents: 1,
          largestComponentShare: 1,
          warnings: [],
        },
      },
      metar: null,
      weightKg: null,
      weightSource: null,
    };
    const typed = { ...DEFAULT_TAKEOFF_DRAFT, place: 'EGLL 27R', clearwayM: 300, stopwayM: 60 };
    const moved = prefillFromFlight(typed, flight);
    expect(moved.draft).toMatchObject({ lengthM: 4_200, clearwayM: 0, stopwayM: 0 });
    expect(moved.sources.at(-1)).toMatch(/^Clearway, stopway, displaced threshold: cleared/);
    const same = prefillFromFlight({ ...typed, place: 'LFPG 27L' }, flight);
    expect(same.draft).toMatchObject({ clearwayM: 300, stopwayM: 60 });
  });
});

describe('RunwayMarginDiagram', () => {
  it('writes every distance, its limit and the margin, in the pilot unit', () => {
    usePreferencesStore.setState({ lengthUnit: 'ft' });
    const result = landingOf({ lengthM: 1_700, braking: 'LO' });
    render(
      <AppProviders queryClient={new QueryClient()}>
        <RunwayMarginDiagram diagram={landingDiagram(result, 'EGLL 27L')} place="EGLL 27L" />
      </AppProviders>,
    );
    expect(screen.getByRole('heading', { name: 'LANDING RUNWAY · EGLL 27L' })).toBeDefined();
    const rows = within(screen.getByRole('table', { name: 'LANDING RUNWAY distances' }))
      .getAllByRole('row')
      .slice(1)
      .map((row) => row.textContent);
    expect(rows[0]).toMatch(/^LDR\d+ ftLDA 5577 ftLONG$/);
    expect(rows[1]).toMatch(/^ACTUAL\d+ ftLDA 5577 ft(OK|LONG)$/);
    // In the headline and beside the bracket on the drawing.
    expect(screen.getAllByText(/^−\d+ ft$/).length).toBeGreaterThan(0);
    expect(screen.getByText('short on LDR / LDA')).toBeDefined();
    expect(screen.getByText(/^Approach from the bottom/)).toBeDefined();
  });
});
