/**
 * The global alert log (docs/architecture/17-pilot-ux-redesign.md §10.4). Pure: the store wraps
 * these reducers. Two kinds of entries:
 * - conditions, kept in step by their source with `syncAlerts` (link lost, stale data, taxi
 *   deviation): active while the condition lasts, then kept in the history as resolved;
 * - events, added once with `notifyAlert` (a command not confirmed, a checklist now due).
 */
export type AlertSeverity = 'warning' | 'caution' | 'advisory';
export type AlertSource = 'link' | 'telemetry' | 'command' | 'taxi' | 'checklist';

export interface AlertInput {
  /** Stable within the source, e.g. `holdShort:26R`. */
  readonly key: string;
  readonly severity: AlertSeverity;
  readonly text: string;
  readonly detail?: string | null;
  /** The page that deals with it. */
  readonly route?: string | null;
}

export interface AlertEntry {
  readonly id: string;
  readonly source: AlertSource;
  readonly key: string;
  readonly severity: AlertSeverity;
  readonly text: string;
  readonly detail: string | null;
  readonly route: string | null;
  /** Epoch ms when it was raised. */
  readonly at: number;
  /** A condition still true. Events are never active. */
  readonly active: boolean;
  /** The pilot acknowledged it: it leaves the stack, stays in the history. */
  readonly dismissed: boolean;
}

export const MAX_ENTRIES = 50;
/** How long an event stays in the stack before it only lives in the history. */
export const EVENT_SHOWN_MS = 8_000;

const SEVERITY_RANK: Readonly<Record<AlertSeverity, number>> = {
  warning: 0,
  caution: 1,
  advisory: 2,
};

const trim = (entries: readonly AlertEntry[]): readonly AlertEntry[] =>
  entries.length <= MAX_ENTRIES ? entries : entries.slice(entries.length - MAX_ENTRIES);

let counter = 0;
const nextId = (now: number) => `${String(now)}-${String((counter += 1))}`;

const entry = (
  source: AlertSource,
  input: AlertInput,
  now: number,
  active: boolean,
): AlertEntry => ({
  id: nextId(now),
  source,
  key: input.key,
  severity: input.severity,
  text: input.text,
  detail: input.detail ?? null,
  route: input.route ?? null,
  at: now,
  active,
  dismissed: false,
});

/** Makes the source's active conditions exactly `inputs`: new ones raised, gone ones resolved. */
export function syncAlerts(
  entries: readonly AlertEntry[],
  source: AlertSource,
  inputs: readonly AlertInput[],
  now: number,
): readonly AlertEntry[] {
  const next = entries.map((e) => {
    if (e.source !== source || !e.active) return e;
    const input = inputs.find((candidate) => candidate.key === e.key);
    if (!input) return { ...e, active: false };
    const detail = input.detail ?? null;
    if (input.text === e.text && input.severity === e.severity && detail === e.detail) return e;
    return { ...e, text: input.text, severity: input.severity, detail };
  });
  const existing = new Set(next.filter((e) => e.source === source && e.active).map((e) => e.key));
  const added = inputs
    .filter((input) => !existing.has(input.key))
    .map((input) => entry(source, input, now, true));
  const changed = next.some((e, index) => e !== entries[index]);
  if (!changed && added.length === 0) return entries;
  return trim([...next, ...added]);
}

/** Adds a one-off event. */
export function notifyAlert(
  entries: readonly AlertEntry[],
  source: AlertSource,
  input: AlertInput,
  now: number,
): readonly AlertEntry[] {
  return trim([...entries, entry(source, input, now, false)]);
}

export function dismissAlert(entries: readonly AlertEntry[], id: string): readonly AlertEntry[] {
  return entries.map((e) => (e.id === id ? { ...e, dismissed: true } : e));
}

/** What the stack shows: active conditions, then recent events; most severe first. */
export function shownAlerts(entries: readonly AlertEntry[], now: number): readonly AlertEntry[] {
  return entries
    .filter((e) => !e.dismissed && (e.active || now - e.at < EVENT_SHOWN_MS))
    .toSorted((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || b.at - a.at);
}

/** The strip counter: conditions that still need attention. */
export function alertCount(entries: readonly AlertEntry[]): {
  readonly count: number;
  readonly worst: AlertSeverity | null;
} {
  const active = entries.filter((e) => e.active && !e.dismissed && e.severity !== 'advisory');
  const worst = active.some((e) => e.severity === 'warning')
    ? 'warning'
    : active.length > 0
      ? 'caution'
      : null;
  return { count: active.length, worst };
}

/** The history, newest first. */
export const recentAlerts = (
  entries: readonly AlertEntry[],
  limit: number,
): readonly AlertEntry[] => entries.toReversed().slice(0, limit);
