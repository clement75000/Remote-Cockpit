import { beforeEach, describe, expect, it } from 'vitest';
import type { ReportDto } from '@remote-cockpit/shared';
import {
  captureEvent,
  describe as describeThrown,
  drainPending,
  errorEvent,
  requeue,
  setCaptureRecording,
  useCaptureStore,
} from '../../../shared/diagnostics/client-capture';
import { contextEvent, settingValue } from '../models/device-context';
import { formatElapsed, formatSize, liveElapsed } from '../models/format';
import { buildIssueUrl, digestMarkdown, issueTitle } from '../models/issue-url';
import { describeTap } from '../models/tap-target';

const report = (over: Partial<ReportDto> = {}): ReportDto => ({
  id: '2026-12-03T10-00-00',
  kind: 'recording',
  createdAt: '2026-12-03T10:05:00.000Z',
  description: 'AP1 does not engage\nIt stays off.',
  expected: 'AP1 engages',
  reportedBy: 'Pilot tablet',
  apiVersion: '0.1.0',
  apiCommit: 'abc1234',
  sizeBytes: 2048,
  digest: {
    durationSeconds: 300,
    aircraft: 'A32NX',
    simulator: 'simbridge connected (msfs2024)',
    commands: { total: 4, failed: 1, rejected: 0 },
    failedCommands: ['fcu.toggle (button="AP1") failed NO_READBACK'],
    http: { errors: 0, serverErrors: 0 },
    serverLog: { warnings: 1, errors: 0 },
    serverMessages: ['METAR source unavailable'],
    client: { taps: 12, errors: 0, failedRequests: 0 },
    clientErrors: [],
    notes: 1,
    telemetryGaps: 0,
  },
  ...over,
});
const env = { webCommit: 'abc1234', userAgent: 'Mozilla/5.0 (iPad)', viewport: '1024×768' };

describe('describeTap', () => {
  const host = (html: string): HTMLElement => {
    document.body.innerHTML = html;
    const target = document.querySelector('[data-hit]');
    if (!(target instanceof HTMLElement)) throw new Error('no target');
    return target;
  };

  it('names the control around what was hit, by its accessible name and prior state', () => {
    const hit = host(
      '<button aria-label="AP1" aria-pressed="false"><span data-hit>AP1</span></button>',
    );
    expect(describeTap(hit)).toEqual({ label: 'AP1 (was off)', role: 'button' });
  });

  it('falls back to labelledby, then text, then title', () => {
    expect(
      describeTap(
        host(
          '<span id="l">Strobe</span><div role="switch" aria-labelledby="l" aria-checked="true" data-hit></div>',
        ),
      ),
    ).toEqual({ label: 'Strobe (was on)', role: 'switch' });
    expect(describeTap(host('<a href="/x" data-hit>  Open\n  map </a>'))).toEqual({
      label: 'Open map',
      role: 'link',
    });
    expect(describeTap(host('<button title="Zoom" data-hit></button>'))).toEqual({
      label: 'Zoom',
      role: 'button',
    });
    expect(describeTap(host('<button data-hit></button>'))?.label).toBe('(unnamed)');
  });

  it('ignores taps outside any control', () => {
    expect(describeTap(host('<p data-hit>text</p>'))).toBeNull();
    expect(describeTap(null)).toBeNull();
  });
});

describe('issue URL', () => {
  it('fills the issue form', () => {
    const url = new URL(buildIssueUrl('https://github.com/o/r', report(), env));
    expect(url.origin + url.pathname).toBe('https://github.com/o/r/issues/new');
    const q = url.searchParams;
    expect(q.get('template')).toBe('in-app-report.yml');
    expect(q.get('title')).toBe('[In-app report] AP1 does not engage');
    expect(q.get('what')).toBe('AP1 does not engage\nIt stays off.');
    expect(q.get('expected')).toBe('AP1 engages');
    expect(q.get('report-id')).toBe('2026-12-03T10-00-00');
    expect(q.get('version')).toBe('API 0.1.0 (abc1234) · web abc1234');
    expect(q.get('digest')).toContain('fcu.toggle (button="AP1") failed NO_READBACK');
    expect(q.get('labels')).toBe('bug,in-app-report');
  });

  it('also writes everything in a plain body, for when the form does not apply (issue #79)', () => {
    const url = new URL(buildIssueUrl('https://github.com/o/r', report(), env));
    const body = url.searchParams.get('body') ?? '';
    expect(body).toContain('### What went wrong?\n\nAP1 does not engage');
    expect(body).toContain('### What did you expect?\n\nAP1 engages');
    expect(body).toContain('Drag the downloaded remote-cockpit-report zip here');
    expect(body).toContain('failed NO_READBACK');
    expect(body).toContain('Version: API 0.1.0 (abc1234) · web abc1234');
  });

  it('leaves out an empty expectation', () => {
    const url = new URL(buildIssueUrl('https://github.com/o/r', report({ expected: null }), env));
    expect(url.searchParams.has('expected')).toBe(false);
  });

  it('cuts long texts until the URL is short enough', () => {
    const long = 'x'.repeat(20_000);
    const url = buildIssueUrl('https://github.com/o/r', report({ description: long }), env);
    expect(url.length).toBeLessThanOrEqual(7_000);
    expect(new URL(url).searchParams.get('what')).toContain('the full text is in the zip');
  });

  it('summarises the digest and titles the issue from the first line', () => {
    expect(digestMarkdown(report())).toContain('5 min recording');
    expect(digestMarkdown(report({ kind: 'snapshot' }))).toContain('snapshot, no recording');
    expect(issueTitle('')).toBe('[In-app report] Problem report');
    expect(issueTitle('y'.repeat(100))).toHaveLength('[In-app report] '.length + 78);
  });
});

describe('format', () => {
  it('formats durations and sizes', () => {
    expect(formatElapsed(187)).toBe('3:07');
    expect(formatElapsed(3723)).toBe('1:02:03');
    expect(formatSize(500)).toBe('500 B');
    expect(formatSize(12_288)).toBe('12 KB');
    expect(formatSize(3_565_158)).toBe('3.4 MB');
  });

  it('advances a running recording between polls', () => {
    const started = '2026-12-03T10:00:00.000Z';
    const now = Date.parse(started) + 65_000;
    expect(liveElapsed(started, 60, true, now)).toBe(65);
    expect(liveElapsed(started, 60, false, now)).toBe(60);
    expect(liveElapsed(null, 0, true, now)).toBe(0);
  });
});

describe('device context', () => {
  it('reports display settings, never identities or functions', () => {
    const event = contextEvent('t', {
      userAgent: 'UA',
      width: 1024,
      height: 768,
      pixelRatio: 2,
      webCommit: 'abc',
      preferences: {
        density: 'cockpit',
        largeText: true,
        theme: { preset: 'night' },
        simBriefPilot: 'jdoe',
        vatsimCid: '123',
        setTheme: () => undefined,
      },
    });
    expect(event).toEqual({
      t: 't',
      type: 'context',
      userAgent: 'UA',
      viewport: '1024×768 @2x',
      webCommit: 'abc',
      settings: { density: 'cockpit', largeText: true, theme: '{"preset":"night"}' },
    });
    expect(settingValue(undefined)).toBe('n/a');
  });
});

describe('client capture', () => {
  beforeEach(() => {
    useCaptureStore.setState({ recording: false, pending: [], recentErrors: [] });
  });

  it('keeps errors always, and queues events only while recording', () => {
    captureEvent({ t: 't', type: 'route', route: '/a' });
    captureEvent(errorEvent('window', new TypeError('x is undefined')));
    expect(drainPending()).toEqual([]);
    expect(useCaptureStore.getState().recentErrors[0]).toMatchObject({
      type: 'error',
      source: 'window',
      message: 'TypeError: x is undefined',
    });
    setCaptureRecording(true);
    captureEvent({ t: 't', type: 'route', route: '/b' });
    const sent = drainPending();
    expect(sent).toHaveLength(1);
    requeue(sent);
    expect(useCaptureStore.getState().pending).toHaveLength(1);
    setCaptureRecording(false);
    expect(useCaptureStore.getState().pending).toEqual([]);
  });

  it('describes anything thrown', () => {
    expect(describeThrown(new Error('boom'))).toBe('boom');
    expect(describeThrown('plain')).toBe('plain');
    expect(describeThrown({ code: 1 })).toBe('{"code":1}');
    expect(describeThrown(undefined)).toBe('unknown error');
    expect(errorEvent('promise', 42)).toMatchObject({ message: '42' });
  });
});
