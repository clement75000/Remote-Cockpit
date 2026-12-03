import type { ReportDto } from '@remote-cockpit/shared';

/** The issue form the URL fills in (`.github/ISSUE_TEMPLATE/in-app-report.yml`). */
export const ISSUE_TEMPLATE = 'in-app-report.yml';

/** Browsers and GitHub accept longer URLs, but some proxies stop near 8 KB. */
const MAX_URL_LENGTH = 7_000;

export interface IssueEnvironment {
  readonly webCommit: string;
  readonly userAgent: string;
  readonly viewport: string;
}

const plural = (n: number, word: string): string => `${String(n)} ${word}${n === 1 ? '' : 's'}`;

/** The figures of the report as Markdown, for the issue's "What the recording shows" field. */
export function digestMarkdown(report: ReportDto): string {
  const d = report.digest;
  const minutes = Math.max(1, Math.round(d.durationSeconds / 60));
  const lines = [
    `Report \`${report.id}\` (${report.kind === 'recording' ? `${String(minutes)} min recording` : 'snapshot, no recording'})`,
    `- Aircraft: ${d.aircraft ?? 'none'} · Simulator: ${d.simulator}`,
    `- Commands: ${String(d.commands.total)} (${String(d.commands.failed)} failed, ${String(d.commands.rejected)} rejected)`,
    ...d.failedCommands.map((c) => `  - \`${c}\``),
    `- Server: ${plural(d.http.errors, 'HTTP error')} (${String(d.http.serverErrors)} 5xx), ${plural(d.serverLog.warnings, 'warning')}, ${plural(d.serverLog.errors, 'error')}`,
    ...d.serverMessages.map((m) => `  - ${m}`),
    `- App: ${plural(d.client.taps, 'tap')}, ${plural(d.client.errors, 'error')}, ${plural(d.client.failedRequests, 'failed request')}`,
    ...d.clientErrors.map((m) => `  - ${m}`),
    `- ${plural(d.notes, 'note')}, ${plural(d.telemetryGaps, 'telemetry gap')}`,
  ];
  return lines.join('\n');
}

/** A short title from the pilot's first line. */
export function issueTitle(description: string): string {
  const first = description.split(/\r?\n/)[0]?.trim() ?? '';
  const short = first.length > 80 ? `${first.slice(0, 77)}…` : first;
  return `[In-app report] ${short || 'Problem report'}`;
}

const SHORTENED = ' … (cut: the full text is in the zip)';

/** `text` cut to `ratio` of its length (at least 40 characters), marked as cut. */
function shorten(text: string, ratio: number): string {
  const keep = Math.max(40, Math.floor(text.length * ratio));
  return text.length <= keep ? text : `${text.slice(0, keep)}${SHORTENED}`;
}

/**
 * The "new issue" URL with the form filled in. When it is too long, the free-text fields are cut
 * in proportion, step by step, until it fits; the zip carries everything anyway.
 */
export function buildIssueUrl(
  projectUrl: string,
  report: ReportDto,
  environment: IssueEnvironment,
): string {
  const free = {
    what: report.description,
    expected: report.expected ?? '',
    digest: digestMarkdown(report),
    environment: `${environment.userAgent} · ${environment.viewport}`,
  };
  const version = `API ${report.apiVersion} (${report.apiCommit}) · web ${environment.webCommit}`;
  const build = (ratio: number): string => {
    // The same content as plain Markdown. GitHub uses `body` when the issue form does not apply
    // (the form not on the default branch yet, a fork) and ignores it when the form does.
    const body = [
      '### What went wrong?',
      shorten(free.what, ratio),
      ...(free.expected ? ['### What did you expect?', shorten(free.expected, ratio)] : []),
      '### Report zip',
      '_Drag the downloaded remote-cockpit-report zip here._',
      '### What the recording shows',
      shorten(free.digest, ratio),
      `Version: ${version}`,
      `Device: ${shorten(free.environment, ratio)}`,
    ].join('\n\n');
    const fields: [string, string][] = [
      ['template', ISSUE_TEMPLATE],
      ['title', issueTitle(report.description)],
      ['labels', 'bug,in-app-report'],
      ['what', shorten(free.what, ratio)],
      ['expected', shorten(free.expected, ratio)],
      ['digest', shorten(free.digest, ratio)],
      ['report-id', report.id],
      ['version', version],
      ['environment', shorten(free.environment, ratio)],
      ['body', body],
    ];
    const query = new URLSearchParams(fields.filter(([, value]) => value !== ''));
    return `${projectUrl}/issues/new?${query.toString()}`;
  };
  let url = build(1);
  for (let ratio = 0.8; url.length > MAX_URL_LENGTH && ratio > 0; ratio -= 0.2) url = build(ratio);
  return url;
}
