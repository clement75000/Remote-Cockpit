import { Body1, Button } from '@fluentui/react-components';
import { ArrowDownload20Regular, Open20Regular } from '@fluentui/react-icons';
import { useState } from 'react';
import type { ReportDto } from '@remote-cockpit/shared';
import { PROJECT_URL } from '../../settings';
import { WEB_COMMIT } from '../../../shared/diagnostics/build-info';
import { downloadReport } from '../hooks/download-report';
import { buildIssueUrl } from '../models/issue-url';
import { formatSize } from '../models/format';
import { useReportStyles } from './report-styles';

export interface ReportResultProps {
  readonly report: ReportDto;
  readonly onClose: () => void;
}

/** The two steps that send a report: save the zip, then open the issue it is attached to. */
export function ReportResult({ report, onClose }: ReportResultProps) {
  const styles = useReportStyles();
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const issueUrl = buildIssueUrl(PROJECT_URL, report, {
    webCommit: WEB_COMMIT,
    userAgent: navigator.userAgent,
    viewport: `${String(window.innerWidth)}×${String(window.innerHeight)}`,
  });
  const download = () => {
    setDownloadError(null);
    downloadReport(report.id).catch((error: unknown) => {
      setDownloadError(error instanceof Error ? error.message : String(error));
    });
  };
  return (
    <div className={styles.form}>
      <Body1 as="p" className={styles.text} role="status">
        Report <span className={styles.mono}>{report.id}</span> is ready (
        {formatSize(report.sizeBytes)}). It is also kept on the simulator PC.
      </Body1>
      <ol className={styles.steps}>
        <li>
          <Button
            appearance="primary"
            className={styles.button}
            icon={<ArrowDownload20Regular />}
            onClick={download}
          >
            Download the report (.zip)
          </Button>
          {downloadError ? <p role="alert">{downloadError}</p> : null}
        </li>
        <li>
          <Button
            as="a"
            href={issueUrl}
            target="_blank"
            rel="noopener noreferrer"
            appearance="primary"
            className={styles.button}
            icon={<Open20Regular />}
            aria-label="Open the GitHub issue (opens in a new tab)"
          >
            Open the GitHub issue
          </Button>
        </li>
        <li>
          <Body1>
            Drag the downloaded zip into the issue, then press <strong>Create</strong>. A GitHub
            account is needed.
          </Body1>
        </li>
      </ol>
      <p className={styles.muted}>
        The issue is public. The report holds the app&apos;s logs, the aircraft&apos;s state and the
        flight plan. It never holds device tokens, network addresses or your SimBrief and VATSIM
        identities.
      </p>
      <Button className={styles.button} onClick={onClose}>
        Done
      </Button>
    </div>
  );
}
