import { Body1, Button, makeStyles, tokens } from '@fluentui/react-components';
import { useEffect, useState } from 'react';
import { useRouteError } from 'react-router';
import type { ReportDto } from '@remote-cockpit/shared';
import { captureEvent, describe, errorEvent } from '../../../shared/diagnostics/client-capture';
import { ReportForm } from './ReportForm';
import { ReportResult } from './ReportResult';
import { useReportStyles } from './report-styles';

const useStyles = makeStyles({
  root: {
    height: '100%',
    overflowY: 'auto',
    padding: tokens.spacingHorizontalXL,
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground1,
  },
});

/**
 * Shown instead of a page that crashed: the error, Reload, and a report of it in two taps. The
 * error is kept with this device's recent ones, so the report carries its stack.
 */
export function RouteErrorPage() {
  const styles = useStyles();
  const report = useReportStyles();
  const error = useRouteError();
  const [step, setStep] = useState<'error' | 'form' | ReportDto>('error');
  useEffect(() => {
    captureEvent(errorEvent('react', error));
  }, [error]);
  return (
    <main className={styles.root}>
      <section className={report.page} aria-labelledby="crash-title">
        <h1 id="crash-title">Something went wrong</h1>
        <Body1 as="p" className={report.text}>
          This page stopped working: {describe(error)}
        </Body1>
        {step === 'error' ? (
          <div className={report.actions}>
            <Button
              appearance="primary"
              className={report.button}
              onClick={() => {
                window.location.reload();
              }}
            >
              Reload the app
            </Button>
            <Button
              className={report.button}
              onClick={() => {
                setStep('form');
              }}
            >
              Report this problem
            </Button>
          </div>
        ) : step === 'form' ? (
          <ReportForm
            initialDescription={`The page ${window.location.pathname} crashed: ${describe(error)}\n\nWhat I was doing: `}
            onReported={setStep}
            onCancel={() => {
              setStep('error');
            }}
          />
        ) : (
          <ReportResult
            report={step}
            onClose={() => {
              window.location.reload();
            }}
          />
        )}
      </section>
    </main>
  );
}
