import { Body1, Button } from '@fluentui/react-components';
import { ArrowDownload20Regular } from '@fluentui/react-icons';
import { useState } from 'react';
import { downloadReport } from '../hooks/download-report';
import { useReports } from '../hooks/use-recording';
import { formatSize } from '../models/format';
import { useReportStyles } from './report-styles';

/** Reports kept on the simulator PC (the newest ten), to download again. */
export function PastReports() {
  const styles = useReportStyles();
  const reports = useReports();
  const [error, setError] = useState<string | null>(null);
  const list = reports.data ?? [];
  if (list.length === 0) {
    return (
      <p className={styles.muted}>{reports.isError ? reports.error.message : 'No reports yet.'}</p>
    );
  }
  return (
    <>
      <ul className={styles.list}>
        {list.map((report) => (
          <li key={report.id} className={styles.item}>
            <Body1 as="p" className={styles.itemText}>
              <span className={styles.mono}>{report.id}</span> · {formatSize(report.sizeBytes)}
              <br />
              {report.description.split(/\r?\n/)[0]}
            </Body1>
            <Button
              className={styles.button}
              icon={<ArrowDownload20Regular />}
              aria-label={`Download report ${report.id}`}
              onClick={() => {
                setError(null);
                downloadReport(report.id).catch((e: unknown) => {
                  setError(e instanceof Error ? e.message : String(e));
                });
              }}
            >
              Download
            </Button>
          </li>
        ))}
      </ul>
      {error ? <p role="alert">{error}</p> : null}
    </>
  );
}
