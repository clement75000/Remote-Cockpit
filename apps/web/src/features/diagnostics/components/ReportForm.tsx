import { Button, Field, Textarea } from '@fluentui/react-components';
import { useState } from 'react';
import type { ReportDto } from '@remote-cockpit/shared';
import { useCaptureStore } from '../../../shared/diagnostics/client-capture';
import { deviceContext } from '../hooks/use-client-capture';
import { useRecordingActions, useRecordingStatus } from '../hooks/use-recording';
import { useReportStyles } from './report-styles';

export interface ReportFormProps {
  readonly initialDescription?: string;
  readonly onReported: (report: ReportDto) => void;
  readonly onCancel: () => void;
}

/**
 * What went wrong, in the pilot's words. Sending closes the recording (or, without one, takes a
 * snapshot of the app's state with this device's recent errors) into a report.
 */
export function ReportForm({ initialDescription = '', onReported, onCancel }: ReportFormProps) {
  const styles = useReportStyles();
  const { report } = useRecordingActions();
  const status = useRecordingStatus().data;
  const [description, setDescription] = useState(initialDescription);
  const [expected, setExpected] = useState('');

  const submit = () => {
    const startedAt = status?.startedAt ? Date.parse(status.startedAt) : Number.POSITIVE_INFINITY;
    // Errors the recording already holds are not sent twice.
    const recentErrors = useCaptureStore
      .getState()
      .recentErrors.filter((error) => Date.parse(error.t) < startedAt);
    report.mutate(
      {
        description: description.trim(),
        ...(expected.trim() ? { expected: expected.trim() } : {}),
        context: deviceContext(),
        ...(recentErrors.length > 0 ? { recentErrors } : {}),
      },
      { onSuccess: onReported },
    );
  };

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        if (description.trim()) submit();
      }}
    >
      <Field label="What went wrong?" required hint="What you did, and what happened.">
        <Textarea
          value={description}
          maxLength={4_000}
          resize="vertical"
          onChange={(_, data) => {
            setDescription(data.value);
          }}
        />
      </Field>
      <Field label="What did you expect? (optional)">
        <Textarea
          value={expected}
          maxLength={2_000}
          resize="vertical"
          onChange={(_, data) => {
            setExpected(data.value);
          }}
        />
      </Field>
      {report.isError ? (
        <p className={styles.text} role="alert">
          The report could not be made: {report.error.message}
        </p>
      ) : null}
      <div className={styles.actions}>
        <Button
          type="submit"
          appearance="primary"
          className={styles.button}
          disabled={!description.trim() || report.isPending}
        >
          {report.isPending ? 'Preparing the report…' : 'Create the report'}
        </Button>
        <Button className={styles.button} onClick={onCancel} disabled={report.isPending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
