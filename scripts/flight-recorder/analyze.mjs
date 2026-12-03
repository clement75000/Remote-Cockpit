// @ts-check
/**
 * Summarises a flight-recorder session into `summary.md`: one made by record.mjs, or an in-app
 * problem report (Settings › Report a problem, apps/api/src/diagnostics), which adds `ui.jsonl`
 * (what each device saw: taps, pages, API calls, errors) and `report.json` (the pilot's words).
 *
 *   node scripts/flight-recorder/analyze.mjs            # latest recording
 *   node scripts/flight-recorder/analyze.mjs <dir>      # a given recording
 *   node scripts/flight-recorder/analyze.mjs --list     # every recording, newest first
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// import.meta.url is undefined in the bundled recorder .exe (build-exe.mjs), which never uses root.
const root = import.meta.url
  ? join(dirname(fileURLToPath(import.meta.url)), '..', '..')
  : process.cwd();
export const RECORDINGS_DIR = join(root, '.data', 'recordings');

/** Seconds around a note in which events are attributed to it. */
const NOTE_BEFORE_S = 30;
const NOTE_AFTER_S = 15;
const TELEMETRY_GAP_S = 5;
const SLOW_REQUEST_MS = 1_000;
/** A tap not followed by a command or write request within this time may not have left the UI. */
const TAP_FOLLOW_S = 3;
/** Taps that only move around the app: never expected to reach the API. */
const NAVIGATION_ROLES = new Set(['link', 'tab', 'menuitem', 'summary', 'option']);
/** The in-app recorder's own page: its taps (note, stop, report) are not the pilot's problem. */
const REPORT_ROUTE = '/settings/report';
/** A tap on the app itself, not on the recorder's own controls. */
const pilotTap = (e) => e.type === 'click' && e.route !== REPORT_ROUTE;

export function describeCommand(command) {
  if (!command || typeof command !== 'object') return String(command);
  const { type, ...args } = command;
  const values = Object.entries(args).map(([k, v]) => `${k}=${String(v)}`);
  return `${String(type)}${values.length ? ` (${values.join(', ')})` : ''}`;
}

export function listRecordings() {
  if (!existsSync(RECORDINGS_DIR)) return [];
  return readdirSync(RECORDINGS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(RECORDINGS_DIR, entry.name))
    .sort()
    .reverse();
}

function readJsonl(path) {
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .flatMap((line) => {
      try {
        return [JSON.parse(line)];
      } catch {
        return [];
      }
    });
}

const PREFIX = /^(api|web) \| /;

/** api.log lines are `<iso> [api | ]<pino JSON or text>`. */
function readServerLog(path) {
  if (!existsSync(path)) return { entries: [], text: [] };
  /** @type {any[]} */
  const entries = [];
  /** @type {{ t: string, source: string, line: string }[]} */
  const text = [];
  for (const raw of readFileSync(path, 'utf8').split(/\r?\n/)) {
    if (!raw) continue;
    const space = raw.indexOf(' ');
    const t = raw.slice(0, space);
    const rest = raw.slice(space + 1);
    const source = PREFIX.exec(rest)?.[1] ?? 'api';
    const body = rest.replace(PREFIX, '');
    try {
      if (body.startsWith('{')) {
        entries.push({ ...JSON.parse(body), _t: t });
        continue;
      }
    } catch {
      /* not JSON */
    }
    text.push({ t, source, line: body });
  }
  return { entries, text };
}

const ms = (iso) => new Date(iso).getTime();
const route = (url) =>
  String(url ?? '')
    .split('?')[0]
    .replace(/\/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, '/:id')
    .replace(/\/[0-9a-z_-]{20,}/gi, '/:id')
    .replace(/\/\d+(?=\/|$)/g, '/:n');
/** Compact aircraft state for the report; falls back to raw JSON for unknown shapes. */
function describePosition(state) {
  const p = state?.position;
  if (!p) return cell(JSON.stringify(state));
  const n = (value, digits = 0) => (typeof value === 'number' ? value.toFixed(digits) : '?');
  return `${n(p.lat, 5)}, ${n(p.lon, 5)} · ${n(p.altitudeMsl)} ft · hdg ${n(p.heading)} · GS ${n(p.groundSpeed)} kt · IAS ${n(p.indicatedAirspeed)} kt · VS ${n(p.verticalSpeed)} ft/min${state.onGround === true ? ' · on ground' : ''}`;
}
const level = (n) => (n >= 60 ? 'fatal' : n >= 50 ? 'error' : n >= 40 ? 'warn' : 'info');
const cell = (value) =>
  String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .slice(0, 200);

/** One `ui.jsonl` event in words. */
function describeUi(e) {
  const device = e.device ? ` [${cell(e.device)}]` : '';
  switch (e.type) {
    case 'click':
      return `tap “${cell(e.label)}” (${cell(e.role)}) on ${cell(e.route)}${device}`;
    case 'route':
      return `page ${cell(e.route)}${device}`;
    case 'http':
      return `app ${cell(e.method)} ${cell(e.path)} → ${e.status ?? 'no answer'}${e.code ? ` ${cell(e.code)}` : ''} (${e.ms} ms)${device}`;
    case 'error':
      return `**app error** (${cell(e.source)}) ${cell(e.message)} on ${cell(e.route)}${device}`;
    case 'ws':
      return `app telemetry link ${cell(e.state)}${device}`;
    default:
      return `${cell(e.type)}${device}`;
  }
}

/** What the devices saw: who they are, their errors, failed calls, and taps that went nowhere. */
function uiSection(ui, commands, completed, rel) {
  const out = ['## What the app saw (ui.jsonl)', ''];
  // One line per device and build: a report repeats the reporter's context.
  const devices = new Map(
    ui
      .filter((e) => e.type === 'context')
      .map((c) => [`${c.device}|${c.viewport}|${c.webCommit}|${c.userAgent}`, c]),
  );
  for (const c of devices.values())
    out.push(
      `- Device ${cell(c.device)}: ${cell(c.viewport)}, web ${cell(c.webCommit)}, ${cell(c.userAgent)}, settings ${cell(JSON.stringify(c.settings))}`,
    );
  out.push('');
  const errors = ui.filter((e) => e.type === 'error');
  out.push(`### App errors (${errors.length})`, '');
  if (errors.length === 0) out.push('_None._');
  for (const e of errors) {
    out.push(`- ${rel(e.t)} ${describeUi(e)}`);
    const stack = String(e.stack ?? '')
      .split('\n')
      .slice(0, 6)
      .join(' ⏎ ');
    if (stack) out.push(`  - stack: ${cell(stack)}`);
    if (e.componentStack)
      out.push(
        `  - components: ${cell(String(e.componentStack).trim().split('\n').slice(0, 6).join(' ⏎ '))}`,
      );
  }
  out.push('');
  const failed = ui.filter((e) => e.type === 'http' && (e.status === null || e.status >= 400));
  out.push(`### API calls that failed in the app (${failed.length})`, '');
  if (failed.length === 0) out.push('_None._');
  for (const e of failed.slice(0, 30)) out.push(`- ${rel(e.t)} ${describeUi(e)}`);
  out.push('');
  const writes = [
    ...commands.map((c) => ms(c.t)),
    ...completed.filter((r) => r.method !== 'GET').map((r) => ms(r.t)),
    ...ui.filter((e) => e.type === 'http' && e.method !== 'GET').map((e) => ms(e.t)),
  ];
  const deadTaps = ui.filter(
    (e) =>
      pilotTap(e) &&
      !NAVIGATION_ROLES.has(e.role) &&
      !writes.some((w) => w >= ms(e.t) && w - ms(e.t) <= TAP_FOLLOW_S * 1000),
  );
  const taps = ui.filter(pilotTap).length;
  out.push(
    `### Taps with no command or write request within ${TAP_FOLLOW_S} s (${deadTaps.length} of ${taps})`,
    '',
    '_Expected for controls that only change the view (filters, unit switches, dialogs); suspicious for cockpit controls._',
    '',
  );
  for (const e of deadTaps.slice(0, 40)) out.push(`- ${rel(e.t)} ${describeUi(e)}`);
  out.push('');
  out.push('### Timeline (pages, taps, telemetry link)', '');
  for (const e of ui.filter((x) => ['click', 'route', 'ws'].includes(x.type)).slice(0, 200))
    out.push(`- ${rel(e.t)} ${describeUi(e)}`);
  out.push('');
  return out;
}

/** @param {string} dir */
export function analyzeRecording(dir) {
  const sessionPath = join(dir, 'session.json');
  const session = existsSync(sessionPath) ? JSON.parse(readFileSync(sessionPath, 'utf8')) : {};
  const ws = readJsonl(join(dir, 'ws.jsonl'));
  const commands = readJsonl(join(dir, 'commands.jsonl'));
  const notes = readJsonl(join(dir, 'notes.jsonl'));
  const ui = readJsonl(join(dir, 'ui.jsonl'));
  const reportPath = join(dir, 'report.json');
  const report = existsSync(reportPath) ? JSON.parse(readFileSync(reportPath, 'utf8')) : null;
  const { entries: logs, text: textLines } = readServerLog(join(dir, 'api.log'));

  const start = ms(session.startedAt ?? ws[0]?.t ?? logs[0]?._t ?? new Date().toISOString());
  const end = ms(session.endedAt ?? new Date().toISOString());
  const rel = (iso) => {
    const s = Math.max(0, Math.round((ms(iso) - start) / 1000));
    return `T+${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };

  // ----------------------------------------------------------------- HTTP requests
  /** @type {Map<string, { method: string, url: string }>} */
  const requests = new Map();
  /** @type {{ t: string, method: string, route: string, url: string, status: number, ms: number, reqId: string }[]} */
  const completed = [];
  for (const entry of logs) {
    if (entry.msg === 'incoming request' && entry.req)
      requests.set(entry.reqId, { method: entry.req.method, url: entry.req.url });
    if (entry.msg === 'request completed' && entry.res) {
      const req = requests.get(entry.reqId);
      // Started before the recording, or the in-app recorder's own traffic: not the pilot's.
      if (!req || req.url.startsWith('/api/v1/diagnostics/')) continue;
      completed.push({
        t: entry._t,
        method: req.method,
        url: req.url,
        route: route(req.url),
        status: entry.res.statusCode,
        ms: Math.round(entry.responseTime ?? 0),
        reqId: entry.reqId,
      });
    }
  }
  const httpErrors = completed.filter((r) => r.status >= 400);
  const slow = completed.filter((r) => r.ms >= SLOW_REQUEST_MS && !r.url.includes('/tiles/'));

  // ----------------------------------------------------------------- warnings / errors
  /** @type {Map<string, { level: string, count: number, first: string, last: string, example: string }>} */
  const problems = new Map();
  for (const entry of logs) {
    if (typeof entry.level !== 'number' || entry.level < 40) continue;
    const key = `${level(entry.level)}|${String(entry.msg)}|${String(entry.err?.message ?? '')}`;
    const existing = problems.get(key);
    if (existing) {
      existing.count += 1;
      existing.last = entry._t;
    } else {
      const stack = String(entry.err?.stack ?? '')
        .split('\n')
        .slice(0, 3)
        .join(' ⏎ ');
      problems.set(key, {
        level: level(entry.level),
        count: 1,
        first: entry._t,
        last: entry._t,
        example: [entry.err?.message, stack].filter(Boolean).join(' — '),
      });
    }
  }
  const textProblems = textLines.filter((l) =>
    /\b(error|failed|exception|ECONNREFUSED|EADDRINUSE)\b/i.test(l.line),
  );

  // ----------------------------------------------------------------- commands
  /** @type {Map<string, any>} final record per command id */
  const finalById = new Map();
  for (const record of commands) finalById.set(record.id, record);
  const finals = [...finalById.values()];
  /** @type {Map<string, { total: number, confirmed: number, failed: number, rejected: number, pending: number, rtts: number[] }>} */
  const byType = new Map();
  for (const record of finals) {
    const type = String(record.command?.type ?? '?');
    const row = byType.get(type) ?? {
      total: 0,
      confirmed: 0,
      failed: 0,
      rejected: 0,
      pending: 0,
      rtts: [],
    };
    row.total += 1;
    row[record.status] = (row[record.status] ?? 0) + 1;
    if (typeof record.roundTripMs === 'number') row.rtts.push(record.roundTripMs);
    byType.set(type, row);
  }
  const badCommands = finals.filter((r) => r.status !== 'confirmed');
  const p95 = (values) => {
    if (values.length === 0) return '';
    const sorted = [...values].sort((a, b) => a - b);
    return String(
      Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 0),
    );
  };

  // ----------------------------------------------------------------- telemetry
  const connection = ws.filter((m) => m.channel === 'simulator.connection');
  const recorderEvents = ws.filter((m) => m.kind === 'recorder' || m.kind === 'error');
  const positions = ws.filter((m) => m.channel === 'aircraft.position' && m.payload);
  /** @type {{ from: string, seconds: number }[]} */
  const gaps = [];
  for (let i = 1; i < positions.length; i += 1) {
    const seconds = (ms(positions[i].t) - ms(positions[i - 1].t)) / 1000;
    if (seconds >= TELEMETRY_GAP_S)
      gaps.push({ from: positions[i - 1].t, seconds: Math.round(seconds) });
  }
  const channelsWithData = new Set(
    ws
      .filter((m) => m.payload != null && !(Array.isArray(m.payload) && m.payload.length === 0))
      .map((m) => m.channel),
  );
  const identity =
    ws.filter((m) => m.channel === 'aircraft.identity' && m.payload).at(-1)?.payload ?? null;

  // ----------------------------------------------------------------- report
  const out = [];
  const minutes = Math.round((end - start) / 60_000);
  out.push(`# Flight recording ${basename(dir)}`, '');
  out.push(`- Mode: **${String(session.mode ?? '?')}**, API ${String(session.apiUrl ?? '?')}`);
  out.push(
    `- Code: ${String(session.gitBranch ?? '?')} @ ${String(session.gitCommit ?? '?')}${session.gitDirty ? ' (uncommitted changes)' : ''}`,
  );
  out.push(
    `- Duration: ${minutes} min (${String(session.startedAt ?? '?')} → ${String(session.endedAt ?? 'not closed cleanly')})`,
  );
  out.push(`- Aircraft: ${identity ? cell(JSON.stringify(identity)) : 'never detected'}`);
  out.push(
    `- Notes: ${notes.length} · commands: ${finals.length} (${badCommands.length} not confirmed) · HTTP errors: ${httpErrors.length} · log warnings/errors: ${[...problems.values()].reduce((n, p) => n + p.count, 0)}`,
  );
  out.push('');

  if (report) {
    out.push(`## The pilot's report (${String(report.kind ?? '?')})`, '');
    out.push(
      `> ${String(report.description ?? '')
        .split(/\r?\n/)
        .join('\n> ')}`,
      '',
    );
    if (report.expected) out.push(`Expected: ${String(report.expected)}`, '');
    out.push(
      `Reported from ${String(report.reportedBy ?? '?')} at ${String(report.createdAt ?? '?')}; API ${String(report.apiVersion ?? '?')} (${String(report.apiCommit ?? '?')}).`,
      '',
    );
    if (report.kind === 'snapshot')
      out.push(
        '_A snapshot: nothing was recording. ws.jsonl holds the state of every channel at the time of the report, and ui.jsonl the device and its recent errors._',
        '',
      );
  }

  out.push('## Pilot notes and what happened around them', '');
  if (notes.length === 0) out.push('_No notes were taken._', '');
  for (const note of notes) {
    const t = ms(note.t);
    const near = (iso) => ms(iso) >= t - NOTE_BEFORE_S * 1000 && ms(iso) <= t + NOTE_AFTER_S * 1000;
    out.push(`### ${rel(note.t)} — “${note.text}”`, '');
    const position = note.context?.position;
    if (position) out.push(`- Aircraft: ${describePosition(position)}`);
    /** @type {[number, string][]} */
    const window = [];
    const add = (iso, text) => window.push([ms(iso), `- ${rel(iso)} ${text}`]);
    const cmds = commands.filter((c) => near(c.t));
    for (const c of cmds)
      add(
        c.t,
        `command ${describeCommand(c.command)} → **${c.status}**${c.outcome ? ` (${cell(c.outcome.code)} ${cell(c.outcome.detail)})` : ''}`,
      );
    for (const r of completed.filter((x) => near(x.t) && (x.status >= 400 || x.method !== 'GET')))
      add(r.t, `HTTP ${r.method} ${r.url} → ${r.status} (${r.ms} ms, ${r.reqId})`);
    for (const e of logs.filter((x) => near(x._t) && x.level >= 40))
      add(
        e._t,
        `${level(e.level)}: ${cell(e.msg)}${e.err?.message ? ` — ${cell(e.err.message)}` : ''}`,
      );
    for (const m of connection.filter((x) => near(x.t)))
      add(m.t, `simulator ${cell(JSON.stringify(m.payload))}`);
    for (const e of ui.filter((x) => near(x.t) && x.type !== 'context')) add(e.t, describeUi(e));
    for (const [, line] of window.sort((a, b) => a[0] - b[0])) out.push(line);
    if (cmds.length === 0 && !completed.some((x) => near(x.t) && x.method !== 'GET')) {
      const taps = ui.filter((x) => near(x.t) && pilotTap(x));
      out.push(
        taps.length > 0
          ? `- No command or write request reached the API in this window, yet the pilot tapped ${taps.map((x) => `“${cell(x.label)}”`).join(', ')}: look in the web app (the button's handler, its enabled state, the command it builds).`
          : '- No command or write request reached the API in this window: the action may never have left the UI.',
      );
    }
    out.push('');
  }

  out.push('## Commands', '');
  if (byType.size === 0) out.push('_No aircraft commands were sent._', '');
  else {
    out.push(
      '| Command | Sent | Confirmed | Failed | Rejected | Still pending | p95 round trip (ms) |',
      '|---|---|---|---|---|---|---|',
    );
    for (const [type, row] of [...byType].sort((a, b) => b[1].total - a[1].total))
      out.push(
        `| ${type} | ${row.total} | ${row.confirmed} | ${row.failed} | ${row.rejected} | ${row.pending} | ${p95(row.rtts)} |`,
      );
    out.push('');
  }
  if (badCommands.length > 0) {
    out.push(
      '### Not confirmed',
      '',
      '| When | Command | Status | Code | Detail |',
      '|---|---|---|---|---|',
    );
    for (const r of badCommands)
      out.push(
        `| ${rel(r.t)} | ${cell(describeCommand(r.command))} | ${r.status} | ${cell(r.outcome?.code)} | ${cell(r.outcome?.detail)} |`,
      );
    out.push('');
  }

  out.push('## HTTP errors', '');
  if (httpErrors.length === 0) out.push('_None._', '');
  else {
    /** @type {Map<string, { count: number, first: string, reqId: string }>} */
    const grouped = new Map();
    for (const r of httpErrors) {
      const key = `${r.method} ${r.route} → ${r.status}`;
      const row = grouped.get(key) ?? { count: 0, first: r.t, reqId: r.reqId };
      row.count += 1;
      grouped.set(key, row);
    }
    out.push('| Request | Count | First | First reqId |', '|---|---|---|---|');
    for (const [key, row] of grouped)
      out.push(`| ${cell(key)} | ${row.count} | ${rel(row.first)} | ${cell(row.reqId)} |`);
    out.push('');
  }
  if (slow.length > 0) {
    out.push(`### Slow requests (≥ ${SLOW_REQUEST_MS} ms)`, '');
    for (const r of slow.slice(0, 15))
      out.push(`- ${rel(r.t)} ${r.method} ${r.url} → ${r.status} in ${r.ms} ms`);
    out.push('');
  }

  out.push('## Server warnings and errors', '');
  if (problems.size === 0 && textProblems.length === 0) out.push('_None._', '');
  else {
    out.push('| Level | Message | Count | First | Last | Example |', '|---|---|---|---|---|---|');
    for (const [key, p] of [...problems].sort((a, b) => b[1].count - a[1].count))
      out.push(
        `| ${p.level} | ${cell(key.split('|')[1])} | ${p.count} | ${rel(p.first)} | ${rel(p.last)} | ${cell(p.example)} |`,
      );
    out.push('');
    for (const l of textProblems.slice(0, 20))
      out.push(`- ${rel(l.t)} ${l.source}: ${cell(l.line)}`);
    if (textProblems.length > 0) out.push('');
  }

  out.push('## Simulator link and telemetry', '');
  for (const m of connection)
    out.push(`- ${rel(m.t)} ${m.kind} ${cell(JSON.stringify(m.payload))}`);
  for (const m of recorderEvents)
    out.push(
      `- ${rel(m.t)} recorder WebSocket ${cell(m.event ?? m.code)}${m.code && m.event ? ` (close ${m.code})` : ''}${m.message ? ` ${cell(m.message)}` : ''}`,
    );
  out.push(
    `- Position samples: ${positions.length}${
      gaps.length
        ? `; gaps ≥ ${TELEMETRY_GAP_S} s: ${gaps
            .slice(0, 10)
            .map((g) => `${rel(g.from)} (${g.seconds} s)`)
            .join(', ')}`
        : '; no gaps'
    }`,
  );
  const silent = [
    'aircraft.identity',
    'aircraft.position',
    'aircraft.autoflight',
    'aircraft.systems',
    'flightPlan',
    'vnav.status',
    'traffic',
  ].filter((c) => !channelsWithData.has(c));
  out.push(`- Channels that never carried data: ${silent.length ? silent.join(', ') : 'none'}`);
  out.push('');

  if (ui.length > 0) out.push(...uiSection(ui, commands, completed, rel));

  out.push('## Files', '');
  out.push(
    '`session.json`, `api.log` (pino JSON; find a request by its reqId), `ws.jsonl`, `commands.jsonl`, `notes.jsonl`' +
      (ui.length > 0 ? ', `ui.jsonl` (what each device saw; `t` is on the server clock)' : '') +
      (report ? ', `report.json`' : '') +
      ' in this folder.',
    '',
  );

  const summaryPath = join(dir, 'summary.md');
  writeFileSync(summaryPath, out.join('\n'));
  return summaryPath;
}

// CLI
if (import.meta.url && resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  const arg = process.argv[2];
  if (arg === '--list') {
    for (const dir of listRecordings()) {
      const notes = readJsonl(join(dir, 'notes.jsonl')).length;
      console.log(
        `${dir}  (${notes} notes${existsSync(join(dir, 'summary.md')) ? '' : ', no summary yet'})`,
      );
    }
  } else {
    const dir = arg ? resolve(arg) : listRecordings()[0];
    if (!dir || !existsSync(dir)) {
      console.error('No recording found. Record one with `pnpm record` first.');
      process.exit(1);
    }
    console.log(analyzeRecording(dir));
  }
}
