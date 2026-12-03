import { useState } from 'react';
import type { ReportDto } from '@remote-cockpit/shared';
import { Card } from '../../../shared/components/Card';
import { useRecordingStatus } from '../hooks/use-recording';
import { PastReports } from './PastReports';
import { RecordingControls } from './RecordingControls';
import { ReportForm } from './ReportForm';
import { ReportResult } from './ReportResult';
import { useReportStyles } from './report-styles';

type Step =
  | { readonly kind: 'controls' }
  | { readonly kind: 'form' }
  | { readonly kind: 'done'; readonly report: ReportDto };

/**
 * Settings › Report a problem (ADR-0023): record, describe, then send the zip in a GitHub issue,
 * so the problem can be found in the code.
 */
export function ReportPage() {
  const styles = useReportStyles();
  const status = useRecordingStatus().data;
  const [step, setStep] = useState<Step>({ kind: 'controls' });
  return (
    <section className={styles.page} aria-labelledby="report-title">
      <h2 id="report-title">Report a problem</h2>
      <Card
        id="report-recording-title"
        icon="report"
        title={
          step.kind === 'done'
            ? 'Send the report'
            : step.kind === 'form'
              ? 'Describe the problem'
              : 'Record the problem'
        }
        titleStyle="sentence"
        headingLevel="h3"
        density="comfortable"
      >
        {step.kind === 'controls' ? (
          <RecordingControls
            status={status}
            onReport={() => {
              setStep({ kind: 'form' });
            }}
          />
        ) : step.kind === 'form' ? (
          <ReportForm
            onReported={(report) => {
              setStep({ kind: 'done', report });
            }}
            onCancel={() => {
              setStep({ kind: 'controls' });
            }}
          />
        ) : (
          <ReportResult
            report={step.report}
            onClose={() => {
              setStep({ kind: 'controls' });
            }}
          />
        )}
      </Card>
      <Card
        id="report-past-title"
        icon="reports"
        title="Earlier reports"
        titleStyle="sentence"
        headingLevel="h3"
        density="comfortable"
      >
        <PastReports />
      </Card>
    </section>
  );
}
